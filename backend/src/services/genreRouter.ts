import {
  RoutedGameModeSchema,
  stripEmojis,
  type GenerateGameRequest,
  type GenerationRouteMeta,
  type RoutedGameMode,
} from "@kids-game/shared";
import { AppError } from "../errors.js";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";

export const CLASSIFIER_CONFIDENCE_THRESHOLD = 0.65;
export const CLASSIFIER_MAX_TOKENS = 120;
export const CLASSIFIER_TIMEOUT_MS = 6000;

export interface RouteGameModeOptions {
  freeModeEnabled?: boolean;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export interface RouteGameModeResult {
  mode: RoutedGameMode;
  meta: GenerationRouteMeta;
  prebuiltRawJson?: unknown;
}

const CLASSIC_MODES = new Set<RoutedGameMode>(["platformer", "shooter", "puzzle"]);

const SHOOTER_KEYWORD_RE =
  /шутер|стрел|бластер|волн[а-яё]*\s+враг|космобо|лазер.*враг|нло.*атак/;
const PUZZLE_KEYWORD_RE =
  /головоломк|сокобан|(?:толка|двиг)[а-яё]*\s+(?:ящик|книг|сундук|бочк)|ящик[а-яё]*\s+на\s+(?:плит|кнопк|цел)|пазл|загадк|двиг.*книг|кристалл.*плит/;
const PLATFORMER_KEYWORD_RE =
  /платформер|обби|раннер|джампер|прыг[а-яё]*\s+по\s+платформ|бег[а-яё]*\s+и\s+прыг|полос[а-яё]*\s+препятств|паркур/;
const FREE_V2_STRONG_RE =
  /вид[а-яё]*\s+сверху|топдаун|top[\s-]?down|руби[а-яё]*\s+(?:ящик|бочк|контейнер)|лома[а-яё]*\s+(?:ящик|бочк|контейнер)|отража[а-яё]*\s+(?:выстрел|пул)|с\s+фонар|(?:относ|принос|доста)[а-яё]*\s+[^.]{0,30}на\s+баз|нажимн[а-яё]*\s+плит|секретн[а-яё]*\s+плит|скольз[а-яё]*\s+по\s+льду[^.]{0,40}ускорит|ускорител[а-яё]*[^.]{0,40}(?:станц|льду|дрон|батаре)|мечом[^.]{0,50}(?:ящик|турел)/;
const EXPLICIT_CLASSIC_MODE_RE =
  /платформер|обби|раннер|джампер|прыг[а-яё]*\s+по\s+платформ|паркур|шутер|космобо|сокобан|головоломк|пазл/;
const FREE_KEYWORD_RE = new RegExp(
  `${FREE_V2_STRONG_RE.source}|лабиринт|догонялк|салк|прятк|выживан|арен[а-яё]*\\s+выжив|поиск\\s+сокровищ|сокровищ[а-яё]*\\s+в\\s+лабиринт|бродилк|квест\\s+сверху|островн[а-яё]*\\s+квест`
);

const FATAL_CLASSIFIER_ERRORS = new Set([
  "LLM_TIMEOUT",
  "LLM_SIMULATED_ERROR",
  "LLM_CONFIG_ERROR",
  "LLM_NETWORK_ERROR",
]);

function extractIdeaText(input: GenerateGameRequest): string {
  return `${input.freeIdea ?? ""} ${input.goal ?? ""} ${input.customTheme ?? ""}`
    .toLowerCase()
    .trim();
}

/**
 * Explicit keyword-based mode detection.
 * Returns null if no strong genre keyword matches.
 */
export function detectModeByKeywords(
  input: GenerateGameRequest,
  freeModeEnabled: boolean
): RoutedGameMode | null {
  const text = extractIdeaText(input);
  if (!text) return null;

  if (freeModeEnabled && FREE_KEYWORD_RE.test(text)) {
    return "free";
  }
  if (SHOOTER_KEYWORD_RE.test(text)) {
    return "shooter";
  }
  if (PUZZLE_KEYWORD_RE.test(text)) {
    return "puzzle";
  }
  if (PLATFORMER_KEYWORD_RE.test(text)) {
    return "platformer";
  }
  return null;
}

function isFullGamePayload(obj: Record<string, unknown>): boolean {
  return (
    typeof obj.title === "string" &&
    (Array.isArray(obj.levels) ||
      (typeof obj.level === "object" && obj.level !== null) ||
      Array.isArray(obj.waves) ||
      Array.isArray(obj.rooms) ||
      Array.isArray(obj.stages))
  );
}

function buildClassifierSystemPrompt(freeModeEnabled: boolean): string {
  if (freeModeEnabled) {
    return [
      "Выбери наиболее подходящий жанр 2D-игры по идее ребёнка 6–13 лет.",
      "Доступные жанры:",
      '- "platformer": ТОЛЬКО вид сбоку с бегом и прыжками по платформам (обби, паркур, джампер, раннер).',
      '- "shooter": ТОЛЬКО аркадный космический/воздушный волновой тир без карты комнат, без сбора батареек/предметов, без льда, ускорителей, ящиков и плит.',
      '- "puzzle": ТОЛЬКО пошаговая головоломка-сокобан (толкать ящики на плиты-цели, без боя, меча и врагов).',
      '- "free": игра с видом сверху (top-down) — лабиринт, догонялки, арена выживания, исследование замка/станции/комнат/пещер/музея/островов, ближний бой мечом, разрушаемые ящики/бочки с бонусами, отражение выстрелов турелей, фонарь в темноте, нажимные плиты, ускорители, скользкий лёд, доставка предметов на базу, сбор батареек/сокровищ с отстрелом от врагов и финальный мини-босс.',
      'Верни СТРОГО ОДИН JSON-объект вида {"mode":"platformer"|"shooter"|"puzzle"|"free","confidence":0.0..1.0,"reason":"короткая причина на русском"} без пояснений и эмодзи.',
    ].join("\n");
  }

  return [
    "Выбери наиболее подходящий жанр 2D-игры по идее ребёнка 6–13 лет.",
    "Доступные жанры:",
    '- "platformer": бег, прыжки по платформам, полоса препятствий (обби), вертикальный подъём (джампер), автобег (раннер).',
    '- "shooter": аркадный космический/воздушный волновой шутер, стрельба по волнам врагов и боссу.',
    '- "puzzle": головоломка / сокобан, двигать ящики/книги/кристаллы на плиты-цели, лёд, ключи и ворота.',
    'Верни СТРОГО ОДИН JSON-объект вида {"mode":"platformer"|"shooter"|"puzzle","confidence":0.0..1.0,"reason":"короткая причина на русском"} без пояснений и эмодзи.',
  ].join("\n");
}

function cleanReason(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = stripEmojis(raw).replace(/\s+/g, " ").trim().slice(0, 160);
  return cleaned.length > 0 ? cleaned : undefined;
}

function parseConfidence(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.min(1, raw));
  }
  if (typeof raw === "string" && raw.trim() !== "") {
    const parsed = Number(raw.trim());
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.min(1, parsed));
    }
  }
  return 1;
}

export async function routeGameMode(
  input: GenerateGameRequest,
  llmClient: LlmClient,
  options?: RouteGameModeOptions
): Promise<RouteGameModeResult> {
  const freeModeEnabled = options?.freeModeEnabled ?? false;

  if (input.mode !== undefined) {
    const requested = String(input.mode).trim().toLowerCase();
    if (requested === "free" && !freeModeEnabled) {
      throw new AppError({
        statusCode: 403,
        code: "FREE_MODE_DISABLED",
        message: "Свободный режим сейчас отключён.",
      });
    }
    const parsedExplicit = RoutedGameModeSchema.safeParse(requested);
    if (parsedExplicit.success) {
      return {
        mode: parsedExplicit.data,
        meta: {
          mode: parsedExplicit.data,
          source: "explicit",
          confidence: 1,
          freeModeEnabled,
        },
      };
    }
  }

  const ideaParts: string[] = [];
  if (input.freeIdea) ideaParts.push(`Идея: ${input.freeIdea}`);
  if (input.customTheme) ideaParts.push(`Тема: ${input.customTheme}`);
  if (input.themeId && input.themeId !== "custom") {
    ideaParts.push(`themeId: ${input.themeId}`);
  }
  if (input.hero) ideaParts.push(`Герой: ${input.hero}`);
  if (input.goal) ideaParts.push(`Цель: ${input.goal}`);

  const messages: LlmMessage[] = [
    {
      role: "system",
      content: buildClassifierSystemPrompt(freeModeEnabled),
    },
    {
      role: "user",
      content: ideaParts.join("\n") || "Приключение с героем",
    },
  ];

  try {
    const raw = await llmClient.chatJson<unknown>(messages, {
      expectJson: true,
      disableReasoning: true,
      maxTokens: CLASSIFIER_MAX_TOKENS,
      temperature: 0,
      timeoutMs: CLASSIFIER_TIMEOUT_MS,
      simulateError: options?.simulateError,
      headers: options?.headers,
    });

    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const obj = raw as Record<string, unknown>;
      const rawModeStr =
        typeof obj.mode === "string" ? obj.mode.trim().toLowerCase() : undefined;
      const parsedMode = RoutedGameModeSchema.safeParse(rawModeStr);

      if (isFullGamePayload(obj)) {
        const inferred: RoutedGameMode = parsedMode.success
          ? parsedMode.data
          : Array.isArray(obj.waves)
            ? "shooter"
            : Array.isArray(obj.rooms)
              ? "puzzle"
              : Array.isArray(obj.stages) && freeModeEnabled
                ? "free"
                : "platformer";
        const safeInferred: RoutedGameMode =
          inferred === "free" && !freeModeEnabled ? "platformer" : inferred;
        return {
          mode: safeInferred,
          prebuiltRawJson: raw,
          meta: {
            mode: safeInferred,
            source: "llm",
            confidence: 1,
            freeModeEnabled,
          },
        };
      }

      if (parsedMode.success) {
        const confidence = parseConfidence(obj.confidence);
        const reason = cleanReason(obj.reason);

        if (!freeModeEnabled) {
          if (CLASSIC_MODES.has(parsedMode.data)) {
            return {
              mode: parsedMode.data,
              meta: {
                mode: parsedMode.data,
                source: "llm",
                confidence,
                ...(reason ? { reason } : {}),
                freeModeEnabled: false,
              },
            };
          }
          // LLM returned "free" while feature flag is disabled -> fall through to 3-genre keyword fallback
        } else {
          if (parsedMode.data === "free") {
            return {
              mode: "free",
              meta: {
                mode: "free",
                source: "llm",
                confidence,
                ...(reason ? { reason } : {}),
                rawMode: "free",
                freeModeEnabled: true,
              },
            };
          }

          if (confidence < CLASSIFIER_CONFIDENCE_THRESHOLD) {
            const explicitClassicKeyword = detectModeByKeywords(input, false);
            if (explicitClassicKeyword) {
              return {
                mode: explicitClassicKeyword,
                meta: {
                  mode: explicitClassicKeyword,
                  source: "keyword",
                  confidence,
                  ...(reason ? { reason } : {}),
                  rawMode: parsedMode.data,
                  freeModeEnabled: true,
                },
              };
            }
            return {
              mode: "free",
              meta: {
                mode: "free",
                source: "llm_low_confidence",
                confidence,
                ...(reason ? { reason } : {}),
                rawMode: parsedMode.data,
                freeModeEnabled: true,
              },
            };
          }

          const ideaText = extractIdeaText(input);
          if (
            FREE_V2_STRONG_RE.test(ideaText) &&
            !EXPLICIT_CLASSIC_MODE_RE.test(ideaText)
          ) {
            return {
              mode: "free",
              meta: {
                mode: "free",
                source: "keyword",
                confidence,
                ...(reason ? { reason } : {}),
                rawMode: parsedMode.data,
                freeModeEnabled: true,
              },
            };
          }

          return {
            mode: parsedMode.data,
            meta: {
              mode: parsedMode.data,
              source: "llm",
              confidence,
              ...(reason ? { reason } : {}),
              rawMode: parsedMode.data,
              freeModeEnabled: true,
            },
          };
        }
      }
    }
  } catch (err) {
    if (
      err instanceof LlmError &&
      (FATAL_CLASSIFIER_ERRORS.has(err.code) ||
        (err.code === "LLM_HTTP_ERROR" &&
          (err.statusCode === 401 ||
            err.statusCode === 402 ||
            err.statusCode === 429)))
    ) {
      throw err;
    }
  }

  const keywordMatch = detectModeByKeywords(input, freeModeEnabled);
  if (keywordMatch) {
    return {
      mode: keywordMatch,
      meta: {
        mode: keywordMatch,
        source: "keyword",
        confidence: 0.75,
        freeModeEnabled,
      },
    };
  }

  const fallbackMode: RoutedGameMode = freeModeEnabled ? "free" : "platformer";
  return {
    mode: fallbackMode,
    meta: {
      mode: fallbackMode,
      source: "default",
      confidence: freeModeEnabled ? 0.4 : 0.5,
      freeModeEnabled,
    },
  };
}
