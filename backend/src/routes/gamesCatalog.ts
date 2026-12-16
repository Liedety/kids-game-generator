import { randomUUID } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import {
  EMOJI_REGEX,
  GameDefinitionSchema,
  type DeleteGameResponse,
  type GameResponse,
  type ModerationViolation,
  type MyGamesResponse,
} from "@kids-game/shared";
import {
  mapGameRowToCatalogItem,
  mapGameRowToRecord,
  safeMapGameRowToRecord,
  type GameJoinRow,
} from "../db/gameMapper.js";
import { AppError } from "../errors.js";
import { extractAiRateLimitKey } from "./gamesAi.js";

export {
  mapGameRowToCatalogItem,
  mapGameRowToRecord,
  type GameJoinRow,
};

const GAME_SELECT_SQL = `
  SELECT
    g.id,
    g.author_id,
    u.nickname AS author_nickname,
    g.status,
    g.version,
    g.theme_id,
    g.mode,
    g.title,
    g.summary,
    g.definition_json,
    g.last_change_summary,
    g.plays_count,
    g.likes_count,
    EXISTS (
      SELECT 1 FROM game_likes gl
      WHERE gl.game_id = g.id AND gl.user_id = ?
    ) AS liked_by_me,
    g.created_at,
    g.updated_at,
    g.published_at
  FROM games g
  JOIN users u ON u.id = g.author_id
`;

export const gamesCatalogRoutes: FastifyPluginAsync = async (app) => {
  const findMineStmt = app.ctx.db.prepare<[string, string], GameJoinRow>(
    `${GAME_SELECT_SQL}
     WHERE g.author_id = ?
     ORDER BY g.updated_at DESC, g.created_at DESC`
  );

  const findByIdStmt = app.ctx.db.prepare<[string, string], GameJoinRow>(
    `${GAME_SELECT_SQL}
     WHERE g.id = ?`
  );

  const publishGameStmt = app.ctx.db.prepare<[string, string, string]>(
    `UPDATE games
     SET status = 'published',
         published_at = COALESCE(published_at, ?),
         updated_at = ?
     WHERE id = ?`
  );

  const deleteGameStmt = app.ctx.db.prepare<[string]>(
    `DELETE FROM games WHERE id = ?`
  );

  const insertRemixStmt = app.ctx.db.prepare<
    [string, string, string, number, string, string, string, string, string, string, string, string]
  >(
    `INSERT INTO games (
       id, author_id, status, version, theme_id, mode, title, summary,
       definition_json, last_change_summary, plays_count, likes_count,
       created_at, updated_at, published_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, NULL)`
  );

  app.get(
    "/api/games/mine",
    { preHandler: [app.ctx.requireAuth] },
    async (request): Promise<MyGamesResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы увидеть свои игры.",
        });
      }

      const rows = findMineStmt.all(request.user.id, request.user.id);
      const games = rows.flatMap((row) => {
        const mapped = safeMapGameRowToRecord(row);
        if (!mapped) {
          request.log.warn({ gameId: row.id }, "Skipping corrupted game in my games");
          return [];
        }
        return [mapped];
      });
      return {
        games,
      };
    }
  );

  app.get<{ Params: { id: string } }>(
    "/api/games/:id",
    { preHandler: [app.ctx.optionalAuth] },
    async (request): Promise<GameResponse> => {
      const viewerId = request.user?.id ?? "";
      const row = findByIdStmt.get(viewerId, request.params.id);

      if (!row) {
        throw new AppError({
          statusCode: 404,
          code: "GAME_NOT_FOUND",
          message: "Игра не найдена.",
        });
      }

      if (
        row.status === "draft" &&
        (!request.user || request.user.id !== row.author_id)
      ) {
        throw new AppError({
          statusCode: 403,
          code: "FORBIDDEN",
          message: "Черновик игры может просматривать только её автор.",
        });
      }

      return {
        game: mapGameRowToRecord(row),
      };
    }
  );

  app.post<{ Params: { id: string } }>(
    "/api/games/:id/publish",
    { preHandler: [app.ctx.requireAuth] },
    async (request): Promise<GameResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы опубликовать игру.",
        });
      }

      const row = findByIdStmt.get(request.user.id, request.params.id);
      if (!row) {
        throw new AppError({
          statusCode: 404,
          code: "GAME_NOT_FOUND",
          message: "Игра не найдена.",
        });
      }

      if (row.author_id !== request.user.id) {
        throw new AppError({
          statusCode: 403,
          code: "FORBIDDEN",
          message: "Опубликовать игру может только её автор.",
        });
      }

      let rawDefinition: unknown;
      try {
        rawDefinition = JSON.parse(row.definition_json);
      } catch {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message: "Игра не прошла проверку структуры перед публикацией.",
          violations: [
            {
              type: "invalid_schema",
              field: "definition",
              reason: "Некорректный JSON описания игры",
            },
          ],
        });
      }

      const schemaResult = GameDefinitionSchema.safeParse(rawDefinition);
      if (!schemaResult.success) {
        const schemaViolations: ModerationViolation[] =
          schemaResult.error.issues.map((issue) => ({
            type: "invalid_schema",
            field:
              issue.path.length > 0 ? issue.path.join(".") : "definition",
            reason: issue.message,
          }));

        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message: "Игра не прошла проверку структуры перед публикацией.",
          violations: schemaViolations,
        });
      }

      const definition = schemaResult.data;
      const violations: ModerationViolation[] = [];

      const defCheck = app.ctx.moderationService.moderateGameDefinition(definition);
      violations.push(...defCheck.violations);

      if (row.title !== definition.title) {
        violations.push(
          ...app.ctx.moderationService.moderateText(row.title, "title").violations
        );
      }
      if (row.summary !== definition.summary) {
        violations.push(
          ...app.ctx.moderationService.moderateText(row.summary, "summary")
            .violations
        );
      }

      if (
        EMOJI_REGEX.test(JSON.stringify(definition)) ||
        EMOJI_REGEX.test(row.title) ||
        EMOJI_REGEX.test(row.summary)
      ) {
        violations.push({
          type: "invalid_schema",
          field: "definition",
          reason: "Эмодзи в описании и текстах игры запрещены",
        });
      }

      if (violations.length > 0) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "Игра не прошла проверку безопасности перед публикацией. Убери контакты, ссылки и запрещённые слова.",
          violations,
        });
      }

      const aiPublishModeration =
        await app.ctx.aiModerationService.checkGameOutput(
          definition,
          `${row.title} ${row.summary}`,
          { headers: request.headers }
        );
      if (!aiPublishModeration.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "Игра не прошла проверку детской безопасности перед публикацией.",
          violations: aiPublishModeration.violations,
        });
      }

      const wasDraft = row.status === "draft";
      const nowIso = app.ctx.now().toISOString();
      publishGameStmt.run(nowIso, nowIso, row.id);

      const updatedRow = findByIdStmt.get(request.user.id, row.id);
      if (!updatedRow) {
        throw new AppError({
          statusCode: 404,
          code: "GAME_NOT_FOUND",
          message: "Игра не найдена.",
        });
      }

      const progressionEvent = wasDraft
        ? (app.ctx.progressionService.recordAction(
            request.user.id,
            "publish_game"
          ) ?? undefined)
        : undefined;

      return {
        game: mapGameRowToRecord(updatedRow),
        progressionEvent,
      };
    }
  );

  app.post<{ Params: { id: string } }>(
    "/api/games/:id/remix",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 20,
          timeWindow: "5 minutes",
          keyGenerator: (request) => extractAiRateLimitKey(app, request),
        },
      },
    },
    async (request, reply): Promise<GameResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы сделать ремикс игры.",
        });
      }

      const row = findByIdStmt.get(request.user.id, request.params.id);
      if (!row) {
        throw new AppError({
          statusCode: 404,
          code: "GAME_NOT_FOUND",
          message: "Игра не найдена.",
        });
      }

      if (row.status !== "published" && row.author_id !== request.user.id) {
        throw new AppError({
          statusCode: 403,
          code: "FORBIDDEN",
          message: "Ремикс можно сделать только из опубликованной игры.",
        });
      }

      if (row.mode === "free" && !app.ctx.config.freeModeEnabled) {
        throw new AppError({
          statusCode: 403,
          code: "FREE_MODE_DISABLED",
          message: "Свободный режим сейчас отключён.",
        });
      }

      let rawDefinition: unknown;
      try {
        rawDefinition = JSON.parse(row.definition_json);
      } catch {
        throw new AppError({
          statusCode: 422,
          code: "INVALID_GAME_DEFINITION",
          message: "Исходная игра повреждена и не может быть скопирована.",
        });
      }
      const remixDefParsed = GameDefinitionSchema.safeParse(rawDefinition);
      if (!remixDefParsed.success) {
        throw new AppError({
          statusCode: 422,
          code: "INVALID_GAME_DEFINITION",
          message: "Исходная игра повреждена и не может быть скопирована.",
        });
      }
      const remixViolations: ModerationViolation[] = [
        ...app.ctx.moderationService.moderateGameDefinition(remixDefParsed.data)
          .violations,
      ];
      if (row.title !== remixDefParsed.data.title) {
        remixViolations.push(
          ...app.ctx.moderationService.moderateText(row.title, "title")
            .violations
        );
      }
      if (row.summary !== remixDefParsed.data.summary) {
        remixViolations.push(
          ...app.ctx.moderationService.moderateText(row.summary, "summary")
            .violations
        );
      }
      if (remixViolations.length > 0) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "Эту игру нельзя скопировать: она не прошла проверку детской безопасности.",
          violations: remixViolations,
        });
      }

      const newId = randomUUID();
      const nowIso = app.ctx.now().toISOString();
      const remixNote = `Ремикс игры автора ${row.author_nickname}`;

      insertRemixStmt.run(
        newId,
        request.user.id,
        "draft",
        1,
        row.theme_id,
        row.mode,
        row.title,
        row.summary,
        row.definition_json,
        remixNote,
        nowIso,
        nowIso
      );

      const createdRow = findByIdStmt.get(request.user.id, newId);
      if (!createdRow) {
        throw new AppError({
          statusCode: 500,
          code: "REMIX_FAILED",
          message: "Не удалось создать копию игры.",
        });
      }

      reply.code(201);
      return {
        game: mapGameRowToRecord(createdRow),
      };
    }
  );

  app.delete<{ Params: { id: string } }>(
    "/api/games/:id",
    { preHandler: [app.ctx.requireAuth] },
    async (request): Promise<DeleteGameResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы удалить игру.",
        });
      }

      const row = findByIdStmt.get(request.user.id, request.params.id);
      if (!row) {
        throw new AppError({
          statusCode: 404,
          code: "GAME_NOT_FOUND",
          message: "Игра не найдена.",
        });
      }

      if (row.author_id !== request.user.id) {
        throw new AppError({
          statusCode: 403,
          code: "FORBIDDEN",
          message: "Удалить игру может только её автор.",
        });
      }

      deleteGameStmt.run(row.id);

      return {
        deleted: true,
        id: row.id,
      };
    }
  );
};
