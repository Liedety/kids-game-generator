import { randomUUID } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import {
  type GameDefinition,
  GameDefinitionSchema,
  type GameMode,
  type GameRecord,
  type GameStatus,
  GenerateGameRequestSchema,
  ReviseGameRequestSchema,
} from "@kids-game/shared";
import { AppError } from "../errors.js";
import { generateGame } from "../services/gameGenerator.js";
import { reviseGame } from "../services/gameReviser.js";

interface GameRow {
  id: string;
  author_id: string;
  author_nickname: string;
  status: GameStatus;
  version: number;
  theme_id: string;
  mode: GameMode;
  title: string;
  summary: string;
  definition_json: string;
  last_change_summary: string | null;
  plays_count: number;
  likes_count: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

function mapRowToGameRecord(row: GameRow, likedByMe = false): GameRecord {
  const definition = GameDefinitionSchema.parse(
    JSON.parse(row.definition_json) as unknown
  );
  return {
    id: row.id,
    authorId: row.author_id,
    authorNickname: row.author_nickname,
    status: row.status,
    version: row.version,
    themeId: row.theme_id,
    mode: row.mode,
    title: row.title,
    summary: row.summary,
    definition,
    lastChangeSummary: row.last_change_summary,
    playsCount: row.plays_count,
    likesCount: row.likes_count,
    likedByMe,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
  };
}

export const gamesAiRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    "/api/games/generate",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "5 minutes",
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
        { headers: request.headers, themeConfig }
      );

      const id = randomUUID();
      const now = new Date().toISOString();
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
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "5 minutes",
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
        .get(request.params.id) as GameRow | undefined;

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

      const currentDefinition = GameDefinitionSchema.parse(
        JSON.parse(row.definition_json) as unknown
      );

      const revised = await reviseGame(
        currentDefinition,
        parsed.data,
        app.ctx.llmClient,
        { headers: request.headers }
      );

      const nextVersion = row.version + 1;
      const now = new Date().toISOString();
      const definitionJson = JSON.stringify(revised.definition);

      app.ctx.db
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
           WHERE id = ?`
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
          row.id
        );

      const updatedRow = app.ctx.db
        .prepare(
          `SELECT g.*, u.nickname AS author_nickname
           FROM games g
           JOIN users u ON u.id = g.author_id
           WHERE g.id = ?`
        )
        .get(row.id) as GameRow;

      const likedRow = app.ctx.db
        .prepare(
          "SELECT 1 AS liked FROM game_likes WHERE game_id = ? AND user_id = ?"
        )
        .get(row.id, request.user.id) as { liked: number } | undefined;

      return { game: mapRowToGameRecord(updatedRow, Boolean(likedRow)) };
    }
  );
};
