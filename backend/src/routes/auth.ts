import type { FastifyPluginAsync } from "fastify";
import {
  ClaimQuestRequestSchema,
  DeleteAccountRequestSchema,
  LoginPinRequestSchema,
  PurchaseAvatarRequestSchema,
  RedeemTransferRequestSchema,
  RegisterNicknameRequestSchema,
  UpdateAvatarRequestSchema,
  UpdatePinRequestSchema,
  UpdateSecuritySettingsRequestSchema,
  type AuthSessionResponse,
  type CheckNicknameResponse,
  type ClaimQuestResponse,
  type DeleteAccountResponse,
  type ProgressionSummary,
  type PurchaseAvatarResponse,
  type RevokeOtherSessionsResponse,
  type SuggestNicknameResponse,
  type TransferCodeResponse,
  type UpdateAvatarResponse,
  type UpdateSecuritySettingsResponse,
  type UserPinResponse,
  type UserProfile,
} from "@kids-game/shared";
import { AppError } from "../errors.js";
import { extractAiRateLimitKey } from "./gamesAi.js";

export const LOGIN_PIN_NICK_MAX_FAILURES = 5;
export const LOGIN_PIN_NICK_WINDOW_MS = 10 * 60 * 1000;

export const authRoutes: FastifyPluginAsync = async (app) => {
  const getPinAttemptStmt = app.ctx.db.prepare<[string], { count: number; reset_at: number }>(
    "SELECT count, reset_at FROM pin_login_attempts WHERE nick_key = ?"
  );
  const upsertPinAttemptStmt = app.ctx.db.prepare<[string, number, number]>(
    `INSERT INTO pin_login_attempts (nick_key, count, reset_at)
     VALUES (?, ?, ?)
     ON CONFLICT(nick_key) DO UPDATE SET
       count = excluded.count,
       reset_at = excluded.reset_at`
  );
  const deletePinAttemptStmt = app.ctx.db.prepare<[string]>(
    "DELETE FROM pin_login_attempts WHERE nick_key = ?"
  );
  const prunePinAttemptsStmt = app.ctx.db.prepare<[number]>(
    "DELETE FROM pin_login_attempts WHERE reset_at <= ?"
  );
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

    const aiNickModeration = await app.ctx.aiModerationService.checkUserInput({
      context: "nickname",
      fields: { nickname: parsed.data.nickname },
      headers: request.headers,
      timeoutMs: 4000,
    });
    if (!aiNickModeration.ok) {
      throw new AppError({
        statusCode: 422,
        code: "MODERATION_REJECTED",
        message:
          "Этот никнейм не подходит для детской платформы. Выбери другой ник.",
        violations: aiNickModeration.violations,
        suggestedNicknames: app.ctx.authService.suggestAvailableNicknames(3),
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
      prunePinAttemptsStmt.run(nowMs);

      const nickKey = parsed.data.nickname.trim().toLowerCase();
      const existingFailures = getPinAttemptStmt.get(nickKey);
      if (existingFailures && nowMs >= existingFailures.reset_at) {
        deletePinAttemptStmt.run(nickKey);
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
        deletePinAttemptStmt.run(nickKey);
        return session;
      } catch (err) {
        if (
          err instanceof AppError &&
          (err.code === "INVALID_PIN" ||
            err.code === "USER_NOT_FOUND" ||
            err.code === "PIN_NOT_SET")
        ) {
          const current = getPinAttemptStmt.get(nickKey);
          if (!current || nowMs >= current.reset_at) {
            upsertPinAttemptStmt.run(nickKey, 1, nowMs + LOGIN_PIN_NICK_WINDOW_MS);
          } else {
            upsertPinAttemptStmt.run(nickKey, current.count + 1, current.reset_at);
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

  app.post(
    "/api/auth/delete-account",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request): Promise<DeleteAccountResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы удалить профиль.",
        });
      }
      const parsed = DeleteAccountRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "INVALID_PIN",
          message: "Введи 4-значный код профиля для удаления.",
        });
      }
      return app.ctx.authService.deleteAccountWithPin(
        request.user.id,
        parsed.data.pin
      );
    }
  );

  app.post(
    "/api/auth/avatars/purchase",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 30,
          timeWindow: "1 minute",
        },
      },
    },
    async (request): Promise<PurchaseAvatarResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы открыть персонажа.",
        });
      }
      const parsed = PurchaseAvatarRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "INVALID_AVATAR",
          message: "Некорректный персонаж для покупки.",
        });
      }
      return app.ctx.authService.purchaseAvatar(
        request.user.id,
        parsed.data.avatarId
      );
    }
  );

  app.put(
    "/api/auth/avatar",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 60,
          timeWindow: "1 minute",
        },
      },
    },
    async (request): Promise<UpdateAvatarResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы выбрать персонажа.",
        });
      }
      const parsed = UpdateAvatarRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "INVALID_AVATAR",
          message: "Некорректный персонаж.",
        });
      }
      return app.ctx.authService.updateUserAvatar(
        request.user.id,
        parsed.data.avatarId
      );
    }
  );

  app.put(
    "/api/auth/security",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 30,
          timeWindow: "1 minute",
        },
      },
    },
    async (request): Promise<UpdateSecuritySettingsResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы изменить настройки доступа.",
        });
      }
      const parsed = UpdateSecuritySettingsRequestSchema.safeParse(
        request.body ?? {}
      );
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "INVALID_PAYLOAD",
          message: "Некорректные настройки безопасности.",
        });
      }
      return app.ctx.authService.updateSecuritySettings(
        request.user.id,
        parsed.data.allowPinLogin
      );
    }
  );

  app.post(
    "/api/auth/logout-others",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "5 minutes",
        },
      },
    },
    async (request): Promise<RevokeOtherSessionsResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы управлять устройствами.",
        });
      }
      const authHeader = request.headers.authorization;
      const rawToken =
        typeof authHeader === "string"
          ? authHeader.replace(/^Bearer\s+/i, "").trim()
          : "";
      return app.ctx.authService.revokeOtherSessions(request.user.id, rawToken);
    }
  );

  app.get(
    "/api/progression",
    { preHandler: [app.ctx.requireAuth] },
    async (request): Promise<ProgressionSummary> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы увидеть свой ранг и задания.",
        });
      }
      return app.ctx.progressionService.getSummary(request.user.id);
    }
  );

  app.post(
    "/api/progression/claim",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 30,
          timeWindow: "1 minute",
        },
      },
    },
    async (request): Promise<ClaimQuestResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы забирать награды за задания.",
        });
      }
      const parsed = ClaimQuestRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "INVALID_PAYLOAD",
          message: "Укажи корректное задание.",
        });
      }
      return app.ctx.progressionService.claimQuest(
        request.user.id,
        parsed.data.questId
      );
    }
  );
};
