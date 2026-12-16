import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import Fastify, {
  type FastifyInstance,
  type FastifyPluginAsync,
  type FastifyRequest,
  type preHandlerHookHandler,
} from "fastify";
import { ZodError } from "zod";
import type { UserProfile } from "@kids-game/shared";
import { loadConfig, type AppConfig } from "./config.js";
import { createDbClient, type SqliteDatabase } from "./db/client.js";
import { seedSampleGames } from "./db/seed.js";
import { AppError, toApiErrorResponse } from "./errors.js";
import { authRoutes } from "./routes/auth.js";
import { catalogRoutes } from "./routes/catalog.js";
import { gamesAiRoutes } from "./routes/gamesAi.js";
import { gamesCatalogRoutes } from "./routes/gamesCatalog.js";
import { healthRoutes } from "./routes/health.js";
import { themesRoutes } from "./routes/themes.js";
import { voiceRoutes } from "./routes/voice.js";
import { createAuthService, type AuthService } from "./services/authService.js";
import {
  createAiModerationService,
  type AiModerationService,
} from "./services/aiModerationService.js";
import { LlmClient, LlmError } from "./services/llmClient.js";
import {
  createModerationService,
  type ModerationService,
} from "./services/moderationService.js";
import {
  createProgressionService,
  type ProgressionService,
} from "./services/progressionService.js";
import {
  createThemeLoader,
  type ThemeLoader,
} from "./services/themeLoader.js";
import {
  createVoiceService,
  type VoiceService,
} from "./services/voiceService.js";

export interface AppContext {
  config: AppConfig;
  db: SqliteDatabase;
  themeLoader: ThemeLoader;
  moderationService: ModerationService;
  aiModerationService: AiModerationService;
  authService: AuthService;
  progressionService: ProgressionService;
  llmClient: LlmClient;
  voiceService: VoiceService;
  requireAuth: preHandlerHookHandler;
  optionalAuth: preHandlerHookHandler;
  now: () => Date;
}

export interface BuildAppOptions {
  config?: Partial<AppConfig>;
  logger?: boolean;
  now?: () => Date;
  seed?: boolean;
  extraPlugins?: FastifyPluginAsync[];
  llmClient?: LlmClient;
  voiceService?: VoiceService;
  llmFetch?: typeof fetch;
  sttFetch?: typeof fetch;
}

declare module "fastify" {
  interface FastifyInstance {
    ctx: AppContext;
  }
  interface FastifyRequest {
    user: UserProfile | null;
  }
}

function extractBearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header || typeof header !== "string") {
    return null;
  }
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export async function buildApp(
  options: BuildAppOptions = {}
): Promise<FastifyInstance> {
  const baseConfig = loadConfig();
  const config: AppConfig = {
    ...baseConfig,
    ...options.config,
    llm: {
      ...baseConfig.llm,
      ...options.config?.llm,
    },
    stt: {
      ...baseConfig.stt,
      ...options.config?.stt,
    },
  };

  const now = options.now ?? (() => new Date());
  const db = createDbClient(config.databasePath);
  let dbClosed = false;

  try {
    if (options.seed !== false) {
      seedSampleGames(db);
    }

    const themeLoader = createThemeLoader(config.themesDir);
    const moderationService = createModerationService(config.bannedWordsPath);
    const authService = createAuthService(db, moderationService, {
      now,
    });
    const progressionService = createProgressionService(db, { now });
    const llmClient =
      options.llmClient ??
      new LlmClient({
        baseUrl: config.llm.baseUrl,
        apiKey: config.llm.apiKey,
        model: config.llm.model,
        timeoutMs: config.llm.timeoutMs,
        maxRetries: config.llm.maxRetries,
        allowTestHeaders: config.allowTestHeaders,
        fetchImpl: options.llmFetch,
      });
    const aiModerationService = createAiModerationService(llmClient);
    const voiceService =
      options.voiceService ??
      createVoiceService({
        sttConfig: config.stt,
        llmClient,
        themeLoader,
        moderationService,
        freeModeEnabled: config.freeModeEnabled,
        fetchImpl: options.sttFetch,
      });

    const optionalAuth: preHandlerHookHandler = async (request) => {
      if (request.user) {
        return;
      }
      const token = extractBearerToken(request);
      if (!token) {
        request.user = null;
        return;
      }
      request.user = authService.authenticateToken(token);
    };

    const requireAuth: preHandlerHookHandler = async (request) => {
      if (request.user) {
        return;
      }
      const token = extractBearerToken(request);
      if (!token) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы выполнить это действие.",
        });
      }
      const user = authService.authenticateToken(token);
      if (!user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Сессия не найдена или устарела. Войди заново по никнейму.",
        });
      }
      request.user = user;
    };

    const app = Fastify({
      logger: options.logger ?? false,
      trustProxy: config.trustProxy,
    });

    const ctx: AppContext = {
      config,
      db,
      themeLoader,
      moderationService,
      aiModerationService,
      authService,
      progressionService,
      llmClient,
      voiceService,
      requireAuth,
      optionalAuth,
      now,
    };

    app.decorate("ctx", ctx);
    app.decorateRequest("user", null);

    app.addHook("onClose", async () => {
      if (!dbClosed) {
        dbClosed = true;
        db.close();
      }
    });

    await app.register(cors, {
      origin: (origin, cb) => {
        if (!origin) {
          cb(null, true);
          return;
        }
        if (
          config.corsOrigins.includes("*") ||
          config.corsOrigins.includes(origin)
        ) {
          cb(null, true);
          return;
        }
        cb(null, false);
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "x-simulate-llm-error",
      ],
      credentials: false,
    });

    await app.register(rateLimit, {
      global: true,
      max: 300,
      timeWindow: "1 minute",
      errorResponseBuilder: (_request, context) =>
        new AppError({
          statusCode: context.statusCode,
          code: "RATE_LIMITED",
          message:
            "Слишком много запросов. Подожди немного и попробуй ещё раз.",
          retryable: true,
        }),
    });

    await app.register(multipart, {
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
    });

    // CapacitorHttp on Android often sends a default Content-Type (text/plain,
    // application/x-www-form-urlencoded, or empty application/json) on bodyless
    // DELETE/POST requests. Handle those gracefully instead of returning 415/400.
    app.addContentTypeParser(
      "application/json",
      { parseAs: "string" },
      (_req, body, done) => {
        if (typeof body !== "string" || body.trim() === "") {
          done(null, undefined);
          return;
        }
        try {
          done(null, JSON.parse(body));
        } catch (err) {
          const parseErr = err as Error & { statusCode?: number; code?: string };
          parseErr.statusCode = 400;
          parseErr.code = "FST_ERR_CTP_INVALID_JSON_BODY";
          done(parseErr);
        }
      }
    );

    app.addContentTypeParser(
      ["text/plain", "application/x-www-form-urlencoded"],
      { parseAs: "string" },
      (_req, body, done) => {
        done(null, typeof body === "string" && body.trim() ? body : undefined);
      }
    );

    app.setErrorHandler((err, request, reply) => {
      if (err instanceof AppError) {
        return reply.code(err.statusCode).send(toApiErrorResponse(err));
      }

      if (err instanceof LlmError) {
        const statusCode =
          err.code === "LLM_TIMEOUT"
            ? 504
            : err.code === "LLM_HTTP_ERROR"
              ? err.statusCode === 429
                ? 429
                : 502
              : (err.statusCode ?? 502);
        const clientRetryable =
          err.retryable ||
          (err.code === "LLM_HTTP_ERROR" &&
            err.statusCode !== 401 &&
            err.statusCode !== 400);
        request.log.warn(
          {
            event: "llm_error",
            code: err.code,
            upstreamStatus: err.statusCode,
            statusCode,
            retryable: clientRetryable,
            cause:
              typeof err.cause === "string"
                ? err.cause
                : err.cause instanceof Error
                  ? err.cause.message
                  : undefined,
          },
          err.message
        );
        return reply.code(statusCode).send(
          toApiErrorResponse(
            new AppError({
              statusCode,
              code: err.code,
              message: err.message,
              retryable: clientRetryable,
            })
          )
        );
      }

      if (err instanceof ZodError) {
        return reply.code(400).send(
          toApiErrorResponse(
            new AppError({
              statusCode: 400,
              code: "VALIDATION_ERROR",
              message:
                err.issues[0]?.message ?? "Проверь правильность введённых данных.",
            })
          )
        );
      }

      const fastifyErr = err as {
        statusCode?: number;
        code?: string;
        message?: string;
      };

      if (
        fastifyErr?.code === "FST_REQ_FILE_TOO_LARGE" ||
        fastifyErr?.statusCode === 413
      ) {
        return reply.code(413).send(
          toApiErrorResponse(
            new AppError({
              statusCode: 413,
              code: "FILE_TOO_LARGE",
              message: "Файл слишком большой (максимум 5 МБ).",
            })
          )
        );
      }

      if (
        typeof fastifyErr?.statusCode === "number" &&
        fastifyErr.statusCode >= 400 &&
        fastifyErr.statusCode < 500
      ) {
        return reply.code(fastifyErr.statusCode).send(
          toApiErrorResponse(
            new AppError({
              statusCode: fastifyErr.statusCode,
              code: fastifyErr.code ?? "BAD_REQUEST",
              message: fastifyErr.message ?? "Некорректный запрос.",
            })
          )
        );
      }

      app.log.error(err);
      return reply.code(500).send(
        toApiErrorResponse(
          new AppError({
            statusCode: 500,
            code: "INTERNAL_ERROR",
            message: "Что-то пошло не так на сервере. Попробуй ещё раз.",
            retryable: true,
          })
        )
      );
    });

    await app.register(healthRoutes);
    await app.register(themesRoutes);
    await app.register(authRoutes);
    await app.register(gamesCatalogRoutes);
    await app.register(catalogRoutes);
    await app.register(gamesAiRoutes);
    await app.register(voiceRoutes);

    if (options.extraPlugins) {
      for (const plugin of options.extraPlugins) {
        await app.register(plugin);
      }
    }

    return app;
  } catch (err) {
    if (!dbClosed) {
      dbClosed = true;
      db.close();
    }
    throw err;
  }
}
