import { randomUUID } from "node:crypto";
import type {
  FastifyInstance,
  FastifyPluginAsync,
  FastifyRequest,
  preHandlerHookHandler,
} from "fastify";
import {
  type GameDefinition,
  GameDefinitionSchema,
  type GameRecord,
  GenerateGameRequestSchema,
  hasEmoji,
  ReviseGameRequestSchema,
} from "@kids-game/shared";
import { mapGameRowToRecord, type GameRowBase } from "../db/gameMapper.js";
import { AppError } from "../errors.js";
import { generateGame } from "../services/gameGenerator.js";
import { reviseGame } from "../services/gameReviser.js";

export const AI_IP_RATE_LIMIT_MAX = 60;
export const AI_IP_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;

export function extractAiRateLimitKey(
  app: FastifyInstance,
  request: FastifyRequest
): string {
  if (request.user?.id) {
    return `user:${request.user.id}`;
  }
  const header = request.headers.authorization;
  if (typeof header === "string") {
    const match = header.match(/^Bearer\s+(.+)$/i);
    const token = match ? match[1].trim() : "";
    if (token) {
      const user = app.ctx.authService.authenticateToken(token);
      if (user) {
        request.user = user;
        return `user:${user.id}`;
      }
    }
  }
  return `ip:${request.ip}`;
}

export const gamesAiRoutes: FastifyPluginAsync = async (app) => {
  const ipBuckets = new Map<string, { count: number; resetAt: number }>();

  const enforceAiIpRateLimit: preHandlerHookHandler = async (request) => {
    const nowMs = app.ctx.now().getTime();
    if (ipBuckets.size > 1000) {
      for (const [key, entry] of ipBuckets) {
        if (nowMs >= entry.resetAt) {
          ipBuckets.delete(key);
        }
      }
    }
    const ipKey = request.ip || "unknown";
    const existing = ipBuckets.get(ipKey);
    if (!existing || nowMs >= existing.resetAt) {
      ipBuckets.set(ipKey, {
        count: 1,
        resetAt: nowMs + AI_IP_RATE_LIMIT_WINDOW_MS,
      });
      return;
    }
    if (existing.count >= AI_IP_RATE_LIMIT_MAX) {
      throw new AppError({
        statusCode: 429,
        code: "RATE_LIMITED",
        message:
          "Слишком много запросов с этого адреса. Подожди немного и попробуй ещё раз.",
        retryable: true,
      });
    }
    existing.count += 1;
  };

  app.post(
    "/api/games/generate",
    {
      preHandler: [app.ctx.requireAuth, enforceAiIpRateLimit],
      config: {
        rateLimit: {
          max: 30,
          timeWindow: "5 minutes",
          keyGenerator: (request) => extractAiRateLimitKey(app, request),
        },
      },
    },
    async (request, reply) => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы создать игру.",
        });
      }

      const rawBody =
        request.body && typeof request.body === "object" && !Array.isArray(request.body)
          ? (request.body as Record<string, unknown>)
          : undefined;
      if (
        typeof rawBody?.mode === "string" &&
        rawBody.mode.trim().toLowerCase() === "free" &&
        !app.ctx.config.freeModeEnabled
      ) {
        throw new AppError({
          statusCode: 403,
          code: "FREE_MODE_DISABLED",
          message: "Свободный режим сейчас отключён.",
        });
      }

      const parsed = GenerateGameRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "VALIDATION_ERROR",
          message:
            parsed.error.issues[0]?.message ??
            "Укажи тему, цель или идею для игры.",
        });
      }

      const moderation = app.ctx.moderationService.moderateFields({
        customTheme: parsed.data.customTheme,
        hero: parsed.data.hero,
        goal: parsed.data.goal,
        freeIdea: parsed.data.freeIdea,
      });
      if (!moderation.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "В описании игры есть недопустимые слова или контакты. Попробуй сформулировать иначе.",
          violations: moderation.violations,
        });
      }

      const themeConfig =
        parsed.data.themeId && parsed.data.themeId !== "custom"
          ? app.ctx.themeLoader.getThemeById(parsed.data.themeId)
          : undefined;

      const definition: GameDefinition = await generateGame(
        parsed.data,
        app.ctx.llmClient,
        {
          headers: request.headers,
          themeConfig,
          freeModeEnabled: app.ctx.config.freeModeEnabled,
        }
      );

      const outputModeration =
        app.ctx.moderationService.moderateGameDefinition(definition);
      if (!outputModeration.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "Сгенерированная игра не прошла проверку безопасности. Попробуй сформулировать идею иначе.",
          violations: outputModeration.violations,
        });
      }

      const id = randomUUID();
      const now = app.ctx.now().toISOString();
      const definitionJson = JSON.stringify(definition);

      app.ctx.db
        .prepare(
          `INSERT INTO games (
            id, author_id, status, version, theme_id, mode,
            title, summary, definition_json, last_change_summary,
            plays_count, likes_count, created_at, updated_at, published_at
          ) VALUES (?, ?, 'draft', 1, ?, ?, ?, ?, ?, NULL, 0, 0, ?, ?, NULL)`
        )
        .run(
          id,
          request.user.id,
          definition.themeId,
          definition.mode,
          definition.title,
          definition.summary,
          definitionJson,
          now,
          now
        );

      const game: GameRecord = {
        id,
        authorId: request.user.id,
        authorNickname: request.user.nickname,
        status: "draft",
        version: 1,
        themeId: definition.themeId,
        mode: definition.mode,
        title: definition.title,
        summary: definition.summary,
        definition,
        lastChangeSummary: null,
        playsCount: 0,
        likesCount: 0,
        likedByMe: false,
        createdAt: now,
        updatedAt: now,
        publishedAt: null,
      };

      return reply.code(201).send({ game });
    }
  );

  app.post<{ Params: { id: string } }>(
    "/api/games/:id/revise",
    {
      preHandler: [app.ctx.requireAuth, enforceAiIpRateLimit],
      config: {
        rateLimit: {
          max: 30,
          timeWindow: "5 minutes",
          keyGenerator: (request) => extractAiRateLimitKey(app, request),
        },
      },
    },
    async (request) => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы редактировать игру.",
        });
      }

      const row = app.ctx.db
        .prepare(
          `SELECT g.*, u.nickname AS author_nickname
           FROM games g
           JOIN users u ON u.id = g.author_id
           WHERE g.id = ?`
        )
        .get(request.params.id) as GameRowBase | undefined;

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
          message: "Редактировать игру может только её автор.",
        });
      }

      const parsed = ReviseGameRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "VALIDATION_ERROR",
          message:
            parsed.error.issues[0]?.message ??
            "Проверь параметры редактирования игры.",
        });
      }

      const moderation = app.ctx.moderationService.moderateFields({
        hero: parsed.data.hero,
        goal: parsed.data.goal,
        instruction: parsed.data.instruction,
      });
      if (!moderation.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "В правках есть недопустимые слова или контакты. Предыдущая версия игры сохранена.",
          violations: moderation.violations,
        });
      }

      let rawDefinition: unknown;
      try {
        rawDefinition = JSON.parse(row.definition_json) as unknown;
      } catch {
        throw new AppError({
          statusCode: 422,
          code: "INVALID_GAME_DEFINITION",
          message: "Сохранённая структура игры повреждена или устарела.",
        });
      }

      const currentDefParsed = GameDefinitionSchema.safeParse(rawDefinition);
      if (!currentDefParsed.success) {
        throw new AppError({
          statusCode: 422,
          code: "INVALID_GAME_DEFINITION",
          message: "Сохранённая структура игры повреждена или устарела.",
        });
      }
      const currentDefinition = currentDefParsed.data;

      if (currentDefinition.mode === "free" && !app.ctx.config.freeModeEnabled) {
        throw new AppError({
          statusCode: 403,
          code: "FREE_MODE_DISABLED",
          message: "Свободный режим сейчас отключён.",
        });
      }

      const revised = await reviseGame(
        currentDefinition,
        parsed.data,
        app.ctx.llmClient,
        {
          headers: request.headers,
          freeModeEnabled: app.ctx.config.freeModeEnabled,
        }
      );

      const outputDefModeration =
        app.ctx.moderationService.moderateGameDefinition(revised.definition);
      const outputSummaryModeration = app.ctx.moderationService.moderateText(
        revised.changeSummary,
        "changeSummary"
      );
      const outputViolations = [
        ...outputDefModeration.violations,
        ...outputSummaryModeration.violations,
      ];
      if (
        hasEmoji(JSON.stringify(revised.definition)) ||
        hasEmoji(revised.changeSummary)
      ) {
        outputViolations.push({
          type: "invalid_schema",
          field: "definition",
          reason: "Эмодзи запрещены в описании игры.",
        });
      }
      if (outputViolations.length > 0) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "Обновлённая версия игры не прошла проверку безопасности. Предыдущая версия сохранена.",
          violations: outputViolations,
        });
      }

      const nextVersion = row.version + 1;
      const now = app.ctx.now().toISOString();
      const definitionJson = JSON.stringify(revised.definition);

      const updateResult = app.ctx.db
        .prepare(
          `UPDATE games
           SET version = ?,
               theme_id = ?,
               mode = ?,
               title = ?,
               summary = ?,
               definition_json = ?,
               last_change_summary = ?,
               updated_at = ?
           WHERE id = ? AND version = ?`
        )
        .run(
          nextVersion,
          revised.definition.themeId,
          revised.definition.mode,
          revised.definition.title,
          revised.definition.summary,
          definitionJson,
          revised.changeSummary,
          now,
          row.id,
          row.version
        );

      if (updateResult.changes === 0) {
        throw new AppError({
          statusCode: 409,
          code: "VERSION_CONFLICT",
          message:
            "Игра уже была изменена другим запросом. Обнови страницу и попробуй ещё раз.",
          retryable: true,
        });
      }

      const updatedRow = app.ctx.db
        .prepare(
          `SELECT g.*, u.nickname AS author_nickname
           FROM games g
           JOIN users u ON u.id = g.author_id
           WHERE g.id = ?`
        )
        .get(row.id) as GameRowBase | undefined;

      if (!updatedRow) {
        throw new AppError({
          statusCode: 404,
          code: "GAME_NOT_FOUND",
          message: "Игра не найдена.",
        });
      }

      const likedRow = app.ctx.db
        .prepare(
          "SELECT 1 AS liked FROM game_likes WHERE game_id = ? AND user_id = ?"
        )
        .get(row.id, request.user.id) as { liked: number } | undefined;

      return { game: mapGameRowToRecord(updatedRow, Boolean(likedRow)) };
    }
  );
};
