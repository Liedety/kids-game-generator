import type { FastifyPluginAsync } from "fastify";
import {
  VoiceRefineTextRequestSchema,
  type VoiceParseIdeaResponse,
  type VoiceRefineTextResponse,
} from "@kids-game/shared";
import { AppError } from "../errors.js";
import { MAX_AUDIO_BYTES } from "../services/voiceService.js";
import { createIpRateLimiter, extractAiRateLimitKey } from "./gamesAi.js";

export const VOICE_PARSE_IP_RATE_LIMIT_MAX = 50;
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
      bodyLimit: 8 * 1024 * 1024,
      preHandler: [app.ctx.optionalAuth, enforceVoiceParseIpRateLimit],
      config: {
        rateLimit: {
          max: (request) => (request.user ? 25 : 10),
          timeWindow: "5 minutes",
          keyGenerator: (request) => extractAiRateLimitKey(app, request),
        },
      },
    },
    async (request): Promise<VoiceParseIdeaResponse> => {
      if (request.isMultipart()) {
        const file = await request.file();
        if (!file) {
          throw new AppError({
            statusCode: 400,
            code: "AUDIO_REQUIRED",
            message: "Прикрепи аудиофайл в поле audio.",
          });
        }

        const buffer = await file.toBuffer();
        const result = await app.ctx.voiceService.parseIdeaFromAudio(
          {
            buffer,
            filename: file.filename,
            mimetype: file.mimetype,
          },
          { headers: request.headers }
        );
        const aiVoiceMod = await app.ctx.aiModerationService.checkUserInput({
          context: "voice",
          fields: { transcript: result.rawIdea || result.transcript },
          headers: request.headers,
        });
        if (!aiVoiceMod.ok) {
          throw new AppError({
            statusCode: 422,
            code: "MODERATION_REJECTED",
            message: "В голосовой идее есть недопустимый смысл для детской игры.",
            violations: aiVoiceMod.violations,
          });
        }
        return result;
      }

      const body = request.body as {
        audioBase64?: unknown;
        filename?: unknown;
        mimetype?: unknown;
      } | null;

      if (!body || typeof body.audioBase64 !== "string" || !body.audioBase64.trim()) {
        throw new AppError({
          statusCode: 400,
          code: "AUDIO_REQUIRED",
          message: "Прикрепи аудиофайл в поле audio.",
        });
      }

      const stripped = body.audioBase64
        .trim()
        .replace(/^data:[^;]+;base64,/, "");
      const buffer = Buffer.from(stripped, "base64");
      if (buffer.length === 0) {
        throw new AppError({
          statusCode: 400,
          code: "AUDIO_REQUIRED",
          message: "Запись пустая. Скажи идею ещё раз.",
        });
      }
      if (buffer.length > MAX_AUDIO_BYTES) {
        throw new AppError({
          statusCode: 413,
          code: "AUDIO_TOO_LARGE",
          message: "Запись слишком длинная.",
        });
      }

      const filename =
        typeof body.filename === "string" && body.filename.trim()
          ? body.filename.trim().slice(0, 64)
          : "idea.m4a";
      const mimetype =
        typeof body.mimetype === "string" && body.mimetype.trim()
          ? body.mimetype.trim().slice(0, 64)
          : "audio/mp4";

      const result = await app.ctx.voiceService.parseIdeaFromAudio(
        {
          buffer,
          filename,
          mimetype,
        },
        { headers: request.headers }
      );
      const aiVoiceMod = await app.ctx.aiModerationService.checkUserInput({
        context: "voice",
        fields: { transcript: result.rawIdea || result.transcript },
        headers: request.headers,
      });
      if (!aiVoiceMod.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message: "В голосовой идее есть недопустимый смысл для детской игры.",
          violations: aiVoiceMod.violations,
        });
      }
      return result;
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

      const result = await app.ctx.voiceService.refineTranscript(parsedBody.data, {
        headers: request.headers,
      });
      const aiRefineMod = await app.ctx.aiModerationService.checkUserInput({
        context: "voice",
        fields: { transcript: result.refinedText },
        headers: request.headers,
      });
      if (!aiRefineMod.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message: "В голосовой идее есть недопустимый смысл для детской игры.",
          violations: aiRefineMod.violations,
        });
      }
      return result;
    }
  );
};
