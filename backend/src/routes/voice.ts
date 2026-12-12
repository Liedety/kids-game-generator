import type { FastifyPluginAsync } from "fastify";
import {
  VoiceRefineTextRequestSchema,
  type VoiceParseIdeaResponse,
  type VoiceRefineTextResponse,
} from "@kids-game/shared";
import { AppError } from "../errors.js";
import { createIpRateLimiter, extractAiRateLimitKey } from "./gamesAi.js";

export const VOICE_PARSE_IP_RATE_LIMIT_MAX = 20;
export const VOICE_REFINE_IP_RATE_LIMIT_MAX = 30;
export const VOICE_IP_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;

export const voiceRoutes: FastifyPluginAsync = async (app) => {
  const enforceVoiceParseIpRateLimit = createIpRateLimiter(
    app,
    VOICE_PARSE_IP_RATE_LIMIT_MAX,
    VOICE_IP_RATE_LIMIT_WINDOW_MS
  );
  const enforceVoiceRefineIpRateLimit = createIpRateLimiter(
    app,
    VOICE_REFINE_IP_RATE_LIMIT_MAX,
    VOICE_IP_RATE_LIMIT_WINDOW_MS
  );

  app.post(
    "/api/voice/parse-idea",
    {
      preHandler: [app.ctx.optionalAuth, enforceVoiceParseIpRateLimit],
      config: {
        rateLimit: {
          max: 25,
          timeWindow: "5 minutes",
          keyGenerator: (request) => extractAiRateLimitKey(app, request),
        },
      },
    },
    async (request): Promise<VoiceParseIdeaResponse> => {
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
      preHandler: [app.ctx.optionalAuth, enforceVoiceRefineIpRateLimit],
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
