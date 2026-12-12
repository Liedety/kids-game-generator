import type { FastifyPluginAsync } from "fastify";
import {
  VoiceRefineTextRequestSchema,
  type VoiceParseIdeaResponse,
  type VoiceRefineTextResponse,
} from "@kids-game/shared";
import { AppError } from "../errors.js";
import { extractAiRateLimitKey } from "./gamesAi.js";

export const voiceRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    "/api/voice/parse-idea",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 25,
          timeWindow: "5 minutes",
          keyGenerator: (request) => extractAiRateLimitKey(app, request),
        },
      },
    },
    async (request): Promise<VoiceParseIdeaResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы использовать голосовой ввод.",
        });
      }

      const file = await request.file();
      if (!file) {
        throw new AppError({
          statusCode: 400,
          code: "AUDIO_REQUIRED",
          message: "Прикрепи аудиофайл в поле audio.",
        });
      }

      const buffer = await file.toBuffer();
      return app.ctx.voiceService.parseIdeaFromAudio(
        {
          buffer,
          filename: file.filename,
          mimetype: file.mimetype,
        },
        { headers: request.headers }
      );
    }
  );

  app.post(
    "/api/voice/refine-text",
    {
      preHandler: [app.ctx.optionalAuth],
      config: {
        rateLimit: {
          max: 15,
          timeWindow: "5 minutes",
          keyGenerator: (request) => extractAiRateLimitKey(app, request),
        },
      },
    },
    async (request): Promise<VoiceRefineTextResponse> => {
      const parsedBody = VoiceRefineTextRequestSchema.safeParse(request.body);
      if (!parsedBody.success) {
        throw new AppError({
          statusCode: 400,
          code: "VALIDATION_ERROR",
          message: "Передай распознанную фразу для уточнения.",
        });
      }

      return app.ctx.voiceService.refineTranscript(parsedBody.data, {
        headers: request.headers,
      });
    }
  );
};
