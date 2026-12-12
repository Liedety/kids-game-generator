import type { FastifyPluginAsync } from "fastify";
import {
  LoginPinRequestSchema,
  RedeemTransferRequestSchema,
  RegisterNicknameRequestSchema,
  UpdatePinRequestSchema,
  type AuthSessionResponse,
  type CheckNicknameResponse,
  type SuggestNicknameResponse,
  type TransferCodeResponse,
  type UserPinResponse,
  type UserProfile,
} from "@kids-game/shared";
import { AppError } from "../errors.js";
import { extractAiRateLimitKey } from "./gamesAi.js";

export const LOGIN_PIN_NICK_MAX_FAILURES = 5;
export const LOGIN_PIN_NICK_WINDOW_MS = 10 * 60 * 1000;

export const authRoutes: FastifyPluginAsync = async (app) => {
  const failedPinAttemptsByNick = new Map<
    string,
    { count: number; resetAt: number }
  >();
  app.post(
    "/api/auth/register-nickname",
    {
      config: {
        rateLimit: {
          max: 25,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
    const parsed = RegisterNicknameRequestSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      throw new AppError({
        statusCode: 400,
        code: "INVALID_NICKNAME",
        message: "Никнейм должен содержать от 3 до 20 символов.",
      });
    }

    const session: AuthSessionResponse = app.ctx.authService.registerNickname(
      parsed.data.nickname,
      parsed.data.pin
    );
    return reply.code(201).send(session);
  });

  app.get(
    "/api/auth/check-nickname",
    {
      config: {
        rateLimit: {
          max: 60,
          timeWindow: "5 minutes",
        },
      },
    },
    async (request): Promise<CheckNicknameResponse> => {
      const rawNickname =
        typeof (request.query as { nickname?: unknown })?.nickname === "string"
          ? ((request.query as { nickname?: string }).nickname ?? "")
          : "";
      return app.ctx.authService.checkNickname(rawNickname);
    }
  );

  app.post(
    "/api/auth/login-pin",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request): Promise<AuthSessionResponse> => {
      const parsed = LoginPinRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "INVALID_PIN",
          message: "Введи корректный ник и 4-значный PIN.",
        });
      }

      const nowMs = app.ctx.now().getTime();
      if (failedPinAttemptsByNick.size > 1000) {
        for (const [key, entry] of failedPinAttemptsByNick) {
          if (nowMs >= entry.resetAt) {
            failedPinAttemptsByNick.delete(key);
          }
        }
      }

      const nickKey = parsed.data.nickname.trim().toLowerCase();
      const existingFailures = failedPinAttemptsByNick.get(nickKey);
      if (existingFailures && nowMs >= existingFailures.resetAt) {
        failedPinAttemptsByNick.delete(nickKey);
      } else if (
        existingFailures &&
        existingFailures.count >= LOGIN_PIN_NICK_MAX_FAILURES
      ) {
        throw new AppError({
          statusCode: 429,
          code: "RATE_LIMITED",
          message:
            "Слишком много неверных попыток PIN для этого ника. Подожди 10 минут и попробуй снова.",
          retryable: true,
        });
      }

      try {
        const session = app.ctx.authService.loginWithPin(
          parsed.data.nickname,
          parsed.data.pin
        );
        failedPinAttemptsByNick.delete(nickKey);
        return session;
      } catch (err) {
        if (
          err instanceof AppError &&
          (err.code === "INVALID_PIN" ||
            err.code === "USER_NOT_FOUND" ||
            err.code === "PIN_NOT_SET")
        ) {
          const current = failedPinAttemptsByNick.get(nickKey);
          if (!current || nowMs >= current.resetAt) {
            failedPinAttemptsByNick.set(nickKey, {
              count: 1,
              resetAt: nowMs + LOGIN_PIN_NICK_WINDOW_MS,
            });
          } else {
            current.count += 1;
          }
        }
        throw err;
      }
    }
  );

  app.get(
    "/api/auth/pin",
    { preHandler: [app.ctx.requireAuth] },
    async (request): Promise<UserPinResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы увидеть PIN.",
        });
      }
      return app.ctx.authService.getOrCreateUserPin(request.user.id);
    }
  );

  app.put(
    "/api/auth/pin",
    { preHandler: [app.ctx.requireAuth] },
    async (request): Promise<UserPinResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы изменить PIN.",
        });
      }
      const parsed = UpdatePinRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "INVALID_PIN",
          message: "PIN должен состоять из 4 цифр.",
        });
      }
      return app.ctx.authService.updateUserPin(request.user.id, parsed.data.pin);
    }
  );

  app.get(
    "/api/auth/suggest-nickname",
    async (): Promise<SuggestNicknameResponse> => {
      return {
        nickname: app.ctx.authService.suggestNickname(),
      };
    }
  );

  app.get(
    "/api/auth/me",
    { preHandler: [app.ctx.requireAuth] },
    async (request): Promise<{ user: UserProfile }> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы продолжить.",
        });
      }
      return { user: request.user };
    }
  );

  app.post(
    "/api/auth/transfer-code",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "5 minutes",
          keyGenerator: (request) => extractAiRateLimitKey(app, request),
        },
      },
    },
    async (request, reply): Promise<TransferCodeResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы создать код переноса.",
        });
      }
      const result = app.ctx.authService.createTransferCode(request.user.id);
      return reply.code(201).send(result);
    }
  );

  app.post(
    "/api/auth/redeem-transfer",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request): Promise<AuthSessionResponse> => {
      const parsed = RedeemTransferRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "TRANSFER_CODE_INVALID",
          message: "Введи корректный код переноса (от 4 символов).",
        });
      }
      return app.ctx.authService.redeemTransferCode(parsed.data.code);
    }
  );
};
