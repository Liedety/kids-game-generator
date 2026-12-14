import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  GameModeSchema,
  hasEmoji,
  stripEmojis,
  type GameMode,
  type ThemeConfig,
  type VoiceParseIdeaResponse,
  VoiceParseIdeaResponseSchema,
  type VoiceRefineTextRequest,
  type VoiceRefineTextResponse,
  VoiceRefineTextResponseSchema,
} from "@kids-game/shared";
import type { SttConfig } from "../config.js";
import { AppError } from "../errors.js";
import { isLocalOllamaUrl, LlmClient } from "./llmClient.js";
import type { ModerationService } from "./moderationService.js";
import type { ThemeLoader } from "./themeLoader.js";

export const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

export interface AudioUploadInput {
  buffer: Buffer;
  filename?: string;
  mimetype?: string;
}

export interface VoiceParseOptions {
  headers?: Record<string, string | string[] | undefined>;
}

export interface VoiceService {
  transcribeAudio(audio: AudioUploadInput): Promise<string>;
  parseIdeaFromAudio(
    audio: AudioUploadInput,
    options?: VoiceParseOptions
  ): Promise<VoiceParseIdeaResponse>;
  refineTranscript(
    input: VoiceRefineTextRequest,
    options?: VoiceParseOptions
  ): Promise<VoiceRefineTextResponse>;
}

export interface CreateVoiceServiceDeps {
  sttConfig: SttConfig;
  llmClient: LlmClient;
  themeLoader: ThemeLoader;
  moderationService: ModerationService;
  freeModeEnabled?: boolean;
  fetchImpl?: typeof fetch;
  sttMaxRetries?: number;
  sttRetryBaseDelayMs?: number;
}

function isAbortOrTimeout(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === "TimeoutError" ||
    err.name === "AbortError" ||
    /timed?\s*out|abort/i.test(err.message)
  );
}

function normalizeNullableString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = stripEmojis(value).trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

const FALLBACK_THEME_KEYWORDS: Record<string, RegExp> = {
  space: /космос|космич|ракет|планет|звезд|звёзд|нло|метеор|астронавт|лун|орбит/i,
  "magic-forest": /лес|волшеб|маг|лис|призрак|портал|чар|фея|дерев/i,
  pirates: /пират|мор|корабл|остров|сокровищ|краб|сундук|бухт|капитан/i,
  detectives: /сыщик|детектив|улик|лабиринт|тайн|замок|музе|пицц/i,
};

function hasSimulatedLlmErrorHeader(
  headers: Record<string, string | string[] | undefined> | undefined
): boolean {
  if (!headers) return false;
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== "x-simulate-llm-error") continue;
    const raw = Array.isArray(value) ? value[0] : value;
    if (raw && raw !== "false" && raw !== "0") return true;
  }
  return false;
}

function detectModeFallback(lower: string): GameMode | null {
  if (/платформер|обби|раннер|джампер|прыг|бег|башн|босс/i.test(lower)) {
    return "platformer";
  }
  return "platformer";
}

function extractIdeaFallback(
  transcript: string,
  themes: readonly ThemeConfig[]
): Record<string, unknown> {
  const lower = transcript.toLowerCase();
  let matchedThemeId: string | null = null;

  for (const theme of themes) {
    if (
      lower.includes(theme.title.toLowerCase()) ||
      lower.includes(theme.id.toLowerCase())
    ) {
      matchedThemeId = theme.id;
      break;
    }
    const regex = FALLBACK_THEME_KEYWORDS[theme.id];
    if (regex && regex.test(lower)) {
      matchedThemeId = theme.id;
      break;
    }
  }

  return {
    mode: detectModeFallback(lower),
    themeId: matchedThemeId,
    customTheme: matchedThemeId ? null : transcript.slice(0, 80) || null,
    hero: null,
    goal: transcript.slice(0, 180) || null,
  };
}

export function createVoiceService(deps: CreateVoiceServiceDeps): VoiceService {
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const baseUrl = deps.sttConfig.baseUrl.replace(/\/+$/, "");
  const sttMaxRetries =
    deps.sttMaxRetries !== undefined &&
    Number.isFinite(deps.sttMaxRetries) &&
    deps.sttMaxRetries >= 0
      ? Math.floor(deps.sttMaxRetries)
      : 2;
  const sttRetryBaseDelayMs =
    deps.sttRetryBaseDelayMs !== undefined &&
    Number.isFinite(deps.sttRetryBaseDelayMs) &&
    deps.sttRetryBaseDelayMs >= 0
      ? deps.sttRetryBaseDelayMs
      : 250;

  async function sleepMs(ms: number): Promise<void> {
    if (ms <= 0) return;
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

const execFileAsync = promisify(execFile);

const MAX_FFMPEG_CONCURRENCY = 3;
let activeFfmpegJobs = 0;
const ffmpegWaiters: Array<() => void> = [];

async function withFfmpegSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeFfmpegJobs >= MAX_FFMPEG_CONCURRENCY) {
    await new Promise<void>((resolve) => {
      ffmpegWaiters.push(resolve);
    });
  }
  activeFfmpegJobs += 1;
  try {
    return await fn();
  } finally {
    activeFfmpegJobs -= 1;
    const next = ffmpegWaiters.shift();
    if (next) next();
  }
}

function detectRawAudioFormat(
  filename?: string,
  mimetype?: string
): "wav" | "mp3" | "m4a" | "ogg" | "webm" {
  const hint = `${filename ?? ""} ${mimetype ?? ""}`.toLowerCase();
  if (hint.includes("wav")) return "wav";
  if (hint.includes("mp3") || hint.includes("mpeg")) return "mp3";
  if (hint.includes("ogg") || hint.includes("opus")) return "ogg";
  if (hint.includes("webm")) return "webm";
  return "m4a";
}

async function convertAudioToWavBase64(
  buffer: Buffer,
  filename?: string,
  mimetype?: string
): Promise<{ data: string; format: "wav" | "mp3" | "m4a" | "ogg" | "webm" }> {
  const id = randomUUID();
  const rawExt = path.extname(filename || "").toLowerCase();
  const ext = /^\.(m4a|mp4|webm|ogg|wav|mp3)$/.test(rawExt)
    ? rawExt
    : mimetype?.includes("webm")
      ? ".webm"
      : ".m4a";
  const inPath = path.join(os.tmpdir(), `kg-in-${id}${ext}`);
  const outPath = path.join(os.tmpdir(), `kg-out-${id}.wav`);
  try {
    await fs.writeFile(inPath, buffer);
    await withFfmpegSlot(() =>
      execFileAsync(
        "ffmpeg",
        ["-y", "-i", inPath, "-ar", "16000", "-ac", "1", "-f", "wav", outPath],
        { timeout: 8000 }
      )
    );
    const wavBuf = await fs.readFile(outPath);
    if (wavBuf.length > 44) {
      return { data: wavBuf.toString("base64"), format: "wav" };
    }
  } catch {
    // Fallback cleanly if ffmpeg is unavailable or test payload is synthetic
  } finally {
    await fs.rm(inPath, { force: true }).catch(() => {});
    await fs.rm(outPath, { force: true }).catch(() => {});
  }
  return {
    data: buffer.toString("base64"),
    format: detectRawAudioFormat(filename, mimetype),
  };
}

  async function transcribeViaOpenRouterAudio(audio: AudioUploadInput): Promise<string> {
    const llmBaseUrl = deps.llmClient.config.baseUrl.replace(/\/+$/, "");
    const llmKey = deps.llmClient.config.apiKey.trim();
    const { data, format } = await convertAudioToWavBase64(
      audio.buffer,
      audio.filename,
      audio.mimetype
    );

    const envSttModel = process.env.STT_OPENROUTER_MODEL?.trim();
    const sttModels = Array.from(
      new Set([
        ...(envSttModel ? [envSttModel] : []),
        "openai/whisper-large-v3-turbo",
        "nvidia/parakeet-tdt-0.6b-v3",
      ])
    );

    let lastStatus = 0;

    // 1. Primary: OpenRouter multimodal audio LLM with Russian meme/character prompt
    const envChatModel = process.env.STT_AUDIO_LLM_MODEL?.trim();
    const candidateModels = Array.from(
      new Set([
        ...(envChatModel ? [envChatModel] : []),
        "google/gemini-3.5-flash-lite",
        "google/gemini-3.1-flash-lite",
      ])
    );

    for (const model of candidateModels) {
      try {
        const res = await fetchImpl(`${llmBaseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${llmKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0,
            max_tokens: 240,
            reasoning: { enabled: false },
            messages: [
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: "Точно расшифруй русскую детскую речь из аудио без комментариев и кавычек. Сохраняй названия популярных персонажей и мемов (Тун-Тун Сахур, Балерина Капучино, Тралалеро Тралала, Бомбардиро Крокодило, Капибара, Майнкрафт, Роблокс, Хагги Вагги, Лабубу). Если на записи только тишина или неразборчивый шум — ответь ровно одним словом: ТИШИНА.",
                  },
                  {
                    type: "input_audio",
                    input_audio: { data, format },
                  },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(deps.sttConfig.timeoutMs),
        });

        lastStatus = res.status;
        if (!res.ok) continue;

        const payload = (await res.json()) as {
          choices?: Array<{ message?: { content?: unknown } }>;
        };
        const content = payload.choices?.[0]?.message?.content;
        const text =
          typeof content === "string"
            ? content
            : Array.isArray(content)
              ? content
                  .map((p) => (typeof (p as { text?: unknown }).text === "string" ? (p as { text: string }).text : ""))
                  .join(" ")
              : "";
        const cleaned = stripEmojis(text).replace(/^["«]+|["»]+$/g, "").trim();

        if (!cleaned || /^тишина[.!]?$/i.test(cleaned)) {
          throw new AppError({
            statusCode: 400,
            code: "EMPTY_TRANSCRIPT",
            message: "Не расслышал слова. Нажми на микрофон и скажи чуть громче.",
          });
        }
        return cleaned;
      } catch (err) {
        if (err instanceof AppError) throw err;
        if (isAbortOrTimeout(err)) {
          throw new AppError({
            statusCode: 504,
            code: "STT_TIMEOUT",
            message: "Распознавание речи заняло слишком много времени. Попробуй ещё раз.",
            retryable: true,
            cause: err,
          });
        }
      }
    }

    // 2. Fallback: OpenRouter dedicated STT endpoint (JSON + input_audio, Russian supported)
    for (const model of sttModels) {
      try {
        const res = await fetchImpl(`${llmBaseUrl}/audio/transcriptions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${llmKey}`,
          },
          body: JSON.stringify({
            model,
            language: "ru",
            input_audio: { data, format },
          }),
          signal: AbortSignal.timeout(deps.sttConfig.timeoutMs),
        });
        lastStatus = res.status;
        if (!res.ok) continue;
        const payload = (await res.json()) as { text?: unknown };
        const raw = typeof payload.text === "string" ? payload.text : "";
        const cleaned = stripEmojis(raw).replace(/^["«]+|["»]+$/g, "").trim();
        const isWhisperSilenceHallucination =
          /^(продолжение следует|спасибо за просмотр|субтитры|редактор субтитров|подписывайтесь)/i.test(cleaned);
        if (!cleaned || isWhisperSilenceHallucination) {
          throw new AppError({
            statusCode: 400,
            code: "EMPTY_TRANSCRIPT",
            message: "Не расслышал слова. Нажми на микрофон и скажи чуть громче.",
          });
        }
        return cleaned;
      } catch (err) {
        if (err instanceof AppError) throw err;
        if (isAbortOrTimeout(err)) {
          throw new AppError({
            statusCode: 504,
            code: "STT_TIMEOUT",
            message: "Распознавание речи заняло слишком много времени. Попробуй ещё раз.",
            retryable: true,
            cause: err,
          });
        }
      }
    }

    throw new AppError({
      statusCode: 502,
      code: "STT_UNAVAILABLE",
      message: `Не удалось распознать голос (HTTP ${lastStatus || 502}). Нажми и попробуй ещё раз.`,
      retryable: true,
    });
  }

  async function transcribeAudio(audio: AudioUploadInput): Promise<string> {
    if (!audio.buffer || audio.buffer.byteLength === 0) {
      throw new AppError({
        statusCode: 400,
        code: "EMPTY_AUDIO",
        message: "Нажми на микрофон и скажи идею громче.",
      });
    }

    if (audio.buffer.byteLength > MAX_AUDIO_BYTES) {
      throw new AppError({
        statusCode: 413,
        code: "FILE_TOO_LARGE",
        message: "Запись слишком длинная.",
      });
    }

    const apiKey = deps.sttConfig.apiKey.trim();
    if (!apiKey && !isLocalOllamaUrl(baseUrl)) {
      if (deps.llmClient.config.apiKey.trim()) {
        return transcribeViaOpenRouterAudio(audio);
      }
      throw new AppError({
        statusCode: 502,
        code: "STT_CONFIG_ERROR",
        message: "Голосовой сервис не настроен (отсутствует STT_API_KEY).",
        retryable: true,
      });
    }

    const headers: Record<string, string> = {};
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    let response: Response | null = null;
    for (let attempt = 0; attempt <= sttMaxRetries; attempt += 1) {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(audio.buffer)], {
        type: audio.mimetype || "audio/webm",
      });
      formData.append("file", blob, audio.filename || "idea.webm");
      formData.append("model", deps.sttConfig.model);
      formData.append("language", "ru");

      try {
        response = await fetchImpl(`${baseUrl}/audio/transcriptions`, {
          method: "POST",
          headers,
          body: formData,
          signal: AbortSignal.timeout(deps.sttConfig.timeoutMs),
        });
      } catch (err) {
        if (isAbortOrTimeout(err)) {
          throw new AppError({
            statusCode: 504,
            code: "STT_TIMEOUT",
            message: "Распознавание речи заняло слишком много времени. Попробуй ещё раз.",
            retryable: true,
            cause: err,
          });
        }
        if (attempt < sttMaxRetries) {
          await sleepMs(sttRetryBaseDelayMs * (attempt + 1));
          continue;
        }
        throw new AppError({
          statusCode: 502,
          code: "STT_UNAVAILABLE",
          message: "Не удалось связаться с сервисом распознавания речи.",
          retryable: true,
          cause: err,
        });
      }

      if (response.ok) {
        break;
      }

      const retryableStatus = response.status === 429 || response.status >= 500;
      if (retryableStatus && attempt < sttMaxRetries) {
        await sleepMs(sttRetryBaseDelayMs * (attempt + 1));
        continue;
      }

      throw new AppError({
        statusCode: 502,
        code: "STT_UNAVAILABLE",
        message: `Ошибка сервиса распознавания речи (HTTP ${response.status}).`,
        retryable: retryableStatus,
      });
    }

    if (!response || !response.ok) {
      throw new AppError({
        statusCode: 502,
        code: "STT_UNAVAILABLE",
        message: "Не удалось связаться с сервисом распознавания речи.",
        retryable: true,
      });
    }

    const contentType = response.headers.get("content-type") ?? "";
    let rawText = "";
    if (contentType.includes("application/json")) {
      try {
        const data = (await response.json()) as { text?: unknown };
        rawText = typeof data.text === "string" ? data.text : "";
      } catch {
        throw new AppError({
          statusCode: 502,
          code: "STT_UNAVAILABLE",
          message: "Сервис распознавания речи вернул некорректный ответ.",
          retryable: true,
        });
      }
    } else {
      const bodyText = await response.text();
      try {
        const parsed = JSON.parse(bodyText) as { text?: unknown };
        rawText = typeof parsed.text === "string" ? parsed.text : bodyText;
      } catch {
        rawText = bodyText;
      }
    }

    const transcript = stripEmojis(rawText).trim();
    if (!transcript) {
      throw new AppError({
        statusCode: 400,
        code: "EMPTY_TRANSCRIPT",
        message: "Не удалось расслышать слова на записи. Попробуй сказать чуть громче.",
      });
    }

    return transcript;
  }

  async function parseIdeaFromAudio(
    audio: AudioUploadInput,
    options?: VoiceParseOptions
  ): Promise<VoiceParseIdeaResponse> {
    const transcript = await transcribeAudio(audio);

    const transcriptModeration = deps.moderationService.moderateText(
      transcript,
      "transcript"
    );
    if (!transcriptModeration.ok) {
      throw new AppError({
        statusCode: 422,
        code: "MODERATION_REJECTED",
        message: "В голосовой идее есть недопустимые слова или контакты.",
        violations: transcriptModeration.violations,
      });
    }

    const themes = deps.themeLoader.getThemes();
    const knownThemeIds = new Set(themes.map((t) => t.id));
    const themesHint = themes
      .map((t) => `${t.id} (${t.title}: ${t.description})`)
      .join("; ");

    const modeSchemaText = '"platformer" | null';
    const modeRuleText =
      '1. Все игры создаются в жанре 2D-платформер, поэтому указывай mode = "platformer" (или null если идея неясна).';

    let extracted: Record<string, unknown>;
    try {
      extracted = await deps.llmClient.chatJson<Record<string, unknown>>(
        [
          {
            role: "system",
            content: [
              "Ты помогаешь ребёнку 6–13 лет превратить голосовую фразу в параметры 2D-игры.",
              "Извлеки из текста JSON-объект:",
              `{ "mode": ${modeSchemaText}, "themeId": string | null, "customTheme": string | null, "hero": string | null, "goal": string | null }`,
              "",
              `Доступные themeId: ${themesHint || "нет"}`,
              "Правила:",
              modeRuleText,
              "2. Если идея подходит под одну из доступных тем, укажи её точный id в themeId и null в customTheme.",
              "3. Если не подходит ни под одну, поставь themeId = null и кратко опиши тему в customTheme.",
              "4. Язык русский, СТРОГО БЕЗ ЭМОДЗИ.",
              "5. Верни только JSON.",
            ].join("\n"),
          },
          {
            role: "user",
            content: `Расшифровка голоса: ${transcript}`,
          },
        ],
        {
          expectJson: true,
          disableReasoning: true,
          maxTokens: 256,
          temperature: 0.2,
          headers: options?.headers,
        }
      );
    } catch (err) {
      if (
        deps.llmClient.config.allowTestHeaders &&
        hasSimulatedLlmErrorHeader(options?.headers)
      ) {
        throw err;
      }
      extracted = extractIdeaFallback(transcript, themes);
    }

    const rawMode =
      typeof extracted.mode === "string"
        ? extracted.mode.trim().toLowerCase()
        : extracted.mode;
    const parsedMode = GameModeSchema.safeParse(rawMode);
    const mode: GameMode | null =
      parsedMode.success && parsedMode.data === "platformer"
        ? "platformer"
        : rawMode === null
          ? null
          : "platformer";

    const rawThemeId = normalizeNullableString(extracted.themeId, 40);
    let themeId: string | null = null;
    let customTheme = normalizeNullableString(extracted.customTheme, 80);

    if (rawThemeId) {
      if (knownThemeIds.has(rawThemeId)) {
        themeId = rawThemeId;
      } else if (!customTheme) {
        customTheme = rawThemeId;
      }
    }

    const hero = normalizeNullableString(extracted.hero, 60);
    const goal = normalizeNullableString(extracted.goal, 180);

    const fieldsModeration = deps.moderationService.moderateFields({
      customTheme,
      hero,
      goal,
    });
    if (!fieldsModeration.ok) {
      throw new AppError({
        statusCode: 422,
        code: "MODERATION_REJECTED",
        message: "Некоторые слова из идеи не подходят для детской игры.",
        violations: fieldsModeration.violations,
      });
    }

    return VoiceParseIdeaResponseSchema.parse({
      transcript,
      ...(mode ? { mode } : {}),
      themeId,
      customTheme,
      hero,
      goal,
      rawIdea: transcript,
    });
  }

  async function refineTranscript(
    input: VoiceRefineTextRequest,
    options?: VoiceParseOptions
  ): Promise<VoiceRefineTextResponse> {
    if (hasEmoji(input.transcript)) {
      throw new AppError({
        statusCode: 422,
        code: "MODERATION_REJECTED",
        message: "В голосовой идее запрещены эмодзи.",
        violations: [
          {
            type: "invalid_schema",
            field: "transcript",
            reason: "Эмодзи запрещены",
          },
        ],
      });
    }

    const cleanedRaw = stripEmojis(input.transcript).trim();
    if (!cleanedRaw) {
      return VoiceRefineTextResponseSchema.parse({
        refinedText: "",
        changed: false,
      });
    }

    const rawModeration = deps.moderationService.moderateText(
      cleanedRaw,
      "transcript"
    );
    if (!rawModeration.ok) {
      throw new AppError({
        statusCode: 422,
        code: "MODERATION_REJECTED",
        message: "В голосовой идее есть недопустимые слова или контакты.",
        violations: rawModeration.violations,
      });
    }

    for (const alt of input.alternatives ?? []) {
      if (hasEmoji(alt)) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message: "В голосовой идее запрещены эмодзи.",
          violations: [
            {
              type: "invalid_schema",
              field: "alternatives",
              reason: "Эмодзи запрещены",
            },
          ],
        });
      }
      const altModeration = deps.moderationService.moderateText(
        alt,
        "alternatives"
      );
      if (!altModeration.ok) {
        throw new AppError({
          statusCode: 422,
          code: "MODERATION_REJECTED",
          message: "В голосовой идее есть недопустимые слова или контакты.",
          violations: altModeration.violations,
        });
      }
    }

    const uniqueAlts = Array.from(
      new Set(
        [cleanedRaw, ...(input.alternatives ?? [])]
          .map((item) => stripEmojis(item).trim())
          .filter((item) => item.length > 0)
      )
    ).slice(0, 6);

    const taskLabel =
      input.context === "edit"
        ? "просьба по изменению детской 2D-игры"
        : "идея новой детской 2D-игры";

    try {
      const result = await deps.llmClient.chatJson<{ refinedText?: unknown }>(
        [
          {
            role: "system",
            content: [
              `Ты помогаешь ребёнку 6–13 лет — это ${taskLabel}, полученная после голосового ввода.`,
              "Распознавание детской речи часто путает похожие звуки и слова (например: «лабот» -> «робот», «рыцаль» -> «рыцарь», «капибала» -> «капибара», «космас» / «в космах» -> «космос» / «в космосе», «лаба» -> «лава», «манеты» -> «монеты», «батуд» -> «батут», лишние паузы или оговорки).",
              "Объедини основной вариант и альтернативные гипотезы распознавания, аккуратно восстанови задуманную ребёнком фразу на естественном русском языке в 1 короткое предложение или словосочетание (до 220 символов), не придумывая лишних деталей, если смысл и так ясен.",
              "ПРАВИЛА:",
              "1. Язык русский, СТРОГО БЕЗ ЭМОДЗИ.",
              "2. Если фраза уже понятна и не содержит ошибок — верни её практически без изменений.",
              '3. Верни СТРОГО один JSON-объект: { "refinedText": "..." }.',
            ].join("\n"),
          },
          {
            role: "user",
            content: [
              `Основной текст: ${cleanedRaw}`,
              uniqueAlts.length > 1
                ? `Альтернативные гипотезы ASR: ${uniqueAlts.join(" | ")}`
                : "",
            ]
              .filter(Boolean)
              .join("\n"),
          },
        ],
        {
          expectJson: true,
          disableReasoning: true,
          maxTokens: 256,
          temperature: 0.2,
          headers: options?.headers,
        }
      );

      const candidate =
        typeof result.refinedText === "string"
          ? stripEmojis(result.refinedText).trim().slice(0, 320)
          : "";

      if (!candidate) {
        return VoiceRefineTextResponseSchema.parse({
          refinedText: cleanedRaw,
          changed: false,
        });
      }

      const refinedModeration = deps.moderationService.moderateText(
        candidate,
        "transcript"
      );
      if (!refinedModeration.ok) {
        return VoiceRefineTextResponseSchema.parse({
          refinedText: cleanedRaw,
          changed: false,
        });
      }

      return VoiceRefineTextResponseSchema.parse({
        refinedText: candidate,
        changed: candidate.toLowerCase() !== cleanedRaw.toLowerCase(),
      });
    } catch {
      return VoiceRefineTextResponseSchema.parse({
        refinedText: cleanedRaw,
        changed: false,
      });
    }
  }

  return {
    transcribeAudio,
    parseIdeaFromAudio,
    refineTranscript,
  };
}
