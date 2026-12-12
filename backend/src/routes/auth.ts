import type { FastifyPluginAsync } from "fastify";
import {
  RedeemTransferRequestSchema,
  RegisterNicknameRequestSchema,
  type AuthSessionResponse,
  type SuggestNicknameResponse,
  type TransferCodeResponse,
  type UserProfile,
} from "@kids-game/shared";
import { AppError } from "../errors.js";
import { extractAiRateLimitKey } from "./gamesAi.js";

export const authRoutes: FastifyPluginAsync = async (app) => {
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
      parsed.data.nickname
    );
    return reply.code(201).send(session);
  });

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
