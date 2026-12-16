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
  type GenerateGameRequest,
  type ThemeConfig,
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

export function createIpRateLimiter(
  app: FastifyInstance,
  max: number,
  windowMs: number
): preHandlerHookHandler {
  const ipBuckets = new Map<string, { count: number; resetAt: number }>();

  return async (request) => {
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
        resetAt: nowMs + windowMs,
      });
      return;
    }
    if (existing.count >= max) {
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
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wordMatchesThemeText(text: string, word: string): boolean {
  const stem =
    word.length >= 7 ? word.slice(0, -2) : word.length >= 5 ? word.slice(0, -1) : word;
  return text.includes(stem);
}

export function resolveThemeFromGenerateInput(
  input: GenerateGameRequest,
  themes: readonly ThemeConfig[]
): { themeId?: string; themeConfig?: ThemeConfig } {
  if (input.themeId && input.themeId !== "custom") {
    return {
      themeId: input.themeId,
      themeConfig: themes.find((theme) => theme.id === input.themeId),
    };
  }

  const text = [input.customTheme, input.freeIdea, input.goal]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/ё/g, "е")
    .trim();

  if (!text) {
    return input.themeId ? { themeId: input.themeId } : {};
  }

  for (const theme of themes) {
    const idLower = theme.id.toLowerCase();
    const idPhrase = idLower.replace(/-/g, " ");
    const idMatch =
      idLower.length <= 4
        ? new RegExp(`(^|[^a-zа-яё0-9])${escapeRegExp(idLower)}($|[^a-zа-яё0-9])`, "i").test(text)
        : text.includes(idLower) || text.includes(idPhrase);

    const titleLower = theme.title.toLowerCase().replace(/ё/g, "е");
    const titleWords = titleLower
      .split(/[^a-zа-я0-9]+/)
      .filter((word) => word.length >= 3);
    const titleMatch =
      text.includes(titleLower) ||
      (titleWords.length > 0 && titleWords.every((word) => wordMatchesThemeText(text, word)));

    if (idMatch || titleMatch) {
      return {
        themeId: theme.id,
        themeConfig: theme,
      };
    }
  }

  return input.themeId ? { themeId: input.themeId } : {};
}

export const gamesAiRoutes: FastifyPluginAsync = async (app) => {
  const enforceAiIpRateLimit = createIpRateLimiter(
    app,
    AI_IP_RATE_LIMIT_MAX,
    AI_IP_RATE_LIMIT_WINDOW_MS
  );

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
        themeId: parsed.data.themeId,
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

      const aiInputModeration =
        await app.ctx.aiModerationService.checkUserInput({
          context: "game_create",
          fields: {
            themeId: parsed.data.themeId,
            customTheme: parsed.data.customTheme,
            hero: parsed.data.hero,
            goal: parsed.data.goal,
            freeIdea: parsed.data.freeIdea,
          },
          headers: request.headers,
        });
      if (!aiInputModeration.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "Идея не прошла проверку безопасности. Придумай доброе детское приключение!",
          violations: aiInputModeration.violations,
        });
      }

      const resolvedTheme = resolveThemeFromGenerateInput(
        parsed.data,
        app.ctx.themeLoader.getThemes()
      );
      const effectiveInput: GenerateGameRequest = resolvedTheme.themeId
        ? { ...parsed.data, themeId: resolvedTheme.themeId }
        : parsed.data;

      const genStartedAt = Date.now();
      const definition: GameDefinition = await generateGame(
        effectiveInput,
        app.ctx.llmClient,
        {
          headers: request.headers,
          themeConfig: resolvedTheme.themeConfig,
          freeModeEnabled: app.ctx.config.freeModeEnabled,
          db: app.ctx.db,
        }
      );
      const genElapsedMs = Date.now() - genStartedAt;

      if (definition.themeId === "custom" && resolvedTheme.themeConfig) {
        definition.themeId = resolvedTheme.themeConfig.id;
      }

      const defParsed = GameDefinitionSchema.safeParse(definition);
      if (!defParsed.success) {
        throw new AppError({
          statusCode: 422,
          code: "INVALID_GAME_DEFINITION",
          message:
            "Сгенерированная игра не прошла проверку формата. Попробуй ещё раз.",
          retryable: true,
        });
      }
      const validDefinition = defParsed.data;

      const outputModeration =
        app.ctx.moderationService.moderateGameDefinition(validDefinition);
      if (!outputModeration.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "Сгенерированная игра не прошла проверку безопасности. Попробуй сформулировать идею иначе.",
          violations: outputModeration.violations,
        });
      }

      const aiOutputModeration =
        await app.ctx.aiModerationService.checkGameOutput(
          validDefinition,
          undefined,
          { headers: request.headers }
        );
      if (!aiOutputModeration.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "Сгенерированная игра не прошла проверку детской безопасности. Попробуй сформулировать идею иначе.",
          violations: aiOutputModeration.violations,
        });
      }

      const id = randomUUID();
      const now = app.ctx.now().toISOString();
      const definitionJson = JSON.stringify(validDefinition);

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
          validDefinition.themeId,
          validDefinition.mode,
          validDefinition.title,
          validDefinition.summary,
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
        themeId: validDefinition.themeId,
        mode: validDefinition.mode,
        title: validDefinition.title,
        summary: validDefinition.summary,
        definition: validDefinition,
        lastChangeSummary: null,
        playsCount: 0,
        likesCount: 0,
        likedByMe: false,
        createdAt: now,
        updatedAt: now,
        publishedAt: null,
      };

      request.log.info(
        {
          event: "game_generated",
          gameId: id,
          status: validDefinition.generationMeta?.status,
          retries: validDefinition.generationMeta?.retries,
          autofixApplied: validDefinition.generationMeta?.autofixApplied,
          validationMs: validDefinition.generationMeta?.validationMs,
          elapsedMs: genElapsedMs,
          themeId: validDefinition.themeId,
          twist: validDefinition.stickerPlatformer?.twist,
        },
        "Game generated"
      );

      const progressionEvent =
        app.ctx.progressionService.recordAction(request.user.id, "create_game") ??
        undefined;

      return reply.code(201).send({ game, progressionEvent });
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

      const aiInputModeration =
        await app.ctx.aiModerationService.checkUserInput({
          context: "game_revise",
          fields: {
            hero: parsed.data.hero,
            goal: parsed.data.goal,
            instruction: parsed.data.instruction,
          },
          headers: request.headers,
        });
      if (!aiInputModeration.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "Правка не прошла проверку безопасности. Предыдущая версия игры сохранена.",
          violations: aiInputModeration.violations,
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
      const currentThemeConfig =
        currentDefinition.themeId && currentDefinition.themeId !== "custom"
          ? app.ctx.themeLoader.getThemeById(currentDefinition.themeId)
          : undefined;

      const revised = await reviseGame(
        currentDefinition,
        parsed.data,
        app.ctx.llmClient,
        {
          headers: request.headers,
          themeConfig: currentThemeConfig,
          freeModeEnabled: app.ctx.config.freeModeEnabled,
          db: app.ctx.db,
        }
      );

      const revisedDefParsed = GameDefinitionSchema.safeParse(revised.definition);
      if (!revisedDefParsed.success) {
        throw new AppError({
          statusCode: 422,
          code: "INVALID_GAME_DEFINITION",
          message:
            "Обновлённая структура игры не прошла проверку формата. Предыдущая версия сохранена.",
          retryable: true,
        });
      }
      const validRevisedDefinition = revisedDefParsed.data;

      const outputDefModeration =
        app.ctx.moderationService.moderateGameDefinition(validRevisedDefinition);
      const outputSummaryModeration = app.ctx.moderationService.moderateText(
        revised.changeSummary,
        "changeSummary"
      );
      const outputViolations = [
        ...outputDefModeration.violations,
        ...outputSummaryModeration.violations,
      ];
      if (
        hasEmoji(JSON.stringify(validRevisedDefinition)) ||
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

      const aiOutputModeration =
        await app.ctx.aiModerationService.checkGameOutput(
          validRevisedDefinition,
          revised.changeSummary,
          { headers: request.headers }
        );
      if (!aiOutputModeration.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message:
            "Обновлённая версия игры не прошла проверку детской безопасности. Предыдущая версия сохранена.",
          violations: aiOutputModeration.violations,
        });
      }

      const nextVersion = row.version + 1;
      const now = app.ctx.now().toISOString();
      const definitionJson = JSON.stringify(validRevisedDefinition);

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
          validRevisedDefinition.themeId,
          validRevisedDefinition.mode,
          validRevisedDefinition.title,
          validRevisedDefinition.summary,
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

      request.log.info(
        {
          event: "game_revised",
          gameId: row.id,
          version: nextVersion,
          themeId: validRevisedDefinition.themeId,
          twist: validRevisedDefinition.stickerPlatformer?.twist,
        },
        "Game revised"
      );

      const progressionEvent =
        app.ctx.progressionService.recordAction(request.user.id, "revise_game") ??
        undefined;

      return {
        game: mapGameRowToRecord(updatedRow, Boolean(likedRow)),
        progressionEvent,
      };
    }
  );
};
