import {
  GameDefinitionSchema,
  GameModeSchema,
  stripEmojisDeep,
  type GameDefinition,
  type GameMode,
  type GenerateGameRequest,
  type ThemeConfig,
} from "@kids-game/shared";
import {
  buildGameGeneratorSystemPrompt,
  buildShooterGeneratorSystemPrompt,
  formatZodIssues,
  getGenreHandler,
  normalizeGenerateCoverArt,
  pickSuggestedBlockRhythms,
  pickSuggestedShooterWaveRhythm,
  resolveTargetLevelCount,
} from "./genres/index.js";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";

export {
  buildGameGeneratorSystemPrompt,
  buildShooterGeneratorSystemPrompt,
  pickSuggestedBlockRhythms,
  pickSuggestedShooterWaveRhythm,
  resolveTargetLevelCount,
};

export interface GenerateGameOptions {
  maxRetries?: number;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
  themeConfig?: ThemeConfig;
}

function fallbackDetectMode(input: GenerateGameRequest): GameMode {
  const text = `${input.freeIdea ?? ""} ${input.goal ?? ""} ${input.customTheme ?? ""}`.toLowerCase();
  if (/шутер|стрел|бластер|волн\w*\s+враг|космобо|лазер.*враг|нло.*атак/.test(text)) {
    return "shooter";
  }
  if (/головоломк|сокобан|ящик|пазл|загадк|двиг.*книг|кристалл.*плит/.test(text)) {
    return "puzzle";
  }
  return "platformer";
}

function isFullGamePayload(obj: Record<string, unknown>): boolean {
  return (
    typeof obj.title === "string" &&
    (Array.isArray(obj.levels) ||
      (typeof obj.level === "object" && obj.level !== null) ||
      Array.isArray(obj.waves) ||
      Array.isArray(obj.rooms))
  );
}

const FATAL_CLASSIFIER_ERRORS = new Set([
  "LLM_TIMEOUT",
  "LLM_SIMULATED_ERROR",
  "LLM_CONFIG_ERROR",
  "LLM_NETWORK_ERROR",
]);

export async function classifyGameModeWithLlm(
  input: GenerateGameRequest,
  llmClient: LlmClient,
  options?: GenerateGameOptions
): Promise<{ mode: GameMode; prebuiltRawJson?: unknown }> {
  const ideaParts: string[] = [];
  if (input.freeIdea) ideaParts.push(`Идея: ${input.freeIdea}`);
  if (input.customTheme) ideaParts.push(`Тема: ${input.customTheme}`);
  if (input.themeId && input.themeId !== "custom") ideaParts.push(`themeId: ${input.themeId}`);
  if (input.hero) ideaParts.push(`Герой: ${input.hero}`);
  if (input.goal) ideaParts.push(`Цель: ${input.goal}`);

  const messages: LlmMessage[] = [
    {
      role: "system",
      content: [
        "Выбери наиболее подходящий жанр 2D-игры по идее ребёнка 6–13 лет.",
        "Доступные жанры:",
        '- "platformer": бег, прыжки по платформам, полоса препятствий (обби), вертикальный подъём (джампер), автобег (раннер).',
        '- "shooter": аркадный космический/воздушный волновой шутер, стрельба по волнам врагов и боссу.',
        '- "puzzle": головоломка / сокобан, двигать ящики/книги/кристаллы на плиты-цели, лёд, ключи и ворота.',
        'Верни СТРОГО ОДИН JSON-объект вида {"mode":"platformer"|"shooter"|"puzzle"} без пояснений и эмодзи.',
      ].join("\n"),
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
      maxTokens: 32,
      temperature: 0.1,
      simulateError: options?.simulateError,
      headers: options?.headers,
    });
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const obj = raw as Record<string, unknown>;
      const rawMode =
        typeof obj.mode === "string" ? obj.mode.trim().toLowerCase() : undefined;
      const parsedMode = GameModeSchema.safeParse(rawMode);
      const isFull = isFullGamePayload(obj);
      if (isFull) {
        const inferred: GameMode = parsedMode.success
          ? parsedMode.data
          : Array.isArray(obj.waves)
            ? "shooter"
            : Array.isArray(obj.rooms)
              ? "puzzle"
              : "platformer";
        return { mode: inferred, prebuiltRawJson: raw };
      }
      if (parsedMode.success) {
        return { mode: parsedMode.data };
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

  return { mode: fallbackDetectMode(input) };
}

export async function generateGame(
  input: GenerateGameRequest,
  llmClient: LlmClient,
  options?: GenerateGameOptions
): Promise<GameDefinition> {
  let resolvedMode: GameMode;
  let prebuiltRawJson: unknown;
  if (input.mode) {
    resolvedMode = input.mode;
  } else {
    const classified = await classifyGameModeWithLlm(input, llmClient, options);
    resolvedMode = classified.mode;
    prebuiltRawJson = classified.prebuiltRawJson;
  }
  const handler = getGenreHandler(resolvedMode);
  const maxRetries = options?.maxRetries ?? llmClient.config.maxRetries;
  const prompts = handler.buildGeneratorPrompts(input, options?.themeConfig);
  const messages: LlmMessage[] = [
    { role: "system", content: prompts.systemPrompt },
    { role: "user", content: prompts.userPrompt },
  ];

  let lastError: LlmError | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const rawJson =
        attempt === 0 && prebuiltRawJson !== undefined
          ? prebuiltRawJson
          : await llmClient.chatJson<unknown>(messages, {
              expectJson: true,
              disableReasoning: true,
              maxTokens: 3200,
              temperature: 0.65,
              simulateError: options?.simulateError,
              headers: options?.headers,
            });

      const sanitized = stripEmojisDeep(rawJson);

      if (handler.isBlueprintGeneratePayload(sanitized)) {
        const bpResult = handler.parseAndBuildGenerateBlueprint(sanitized, input);
        if (bpResult.ok) {
          return bpResult.definition;
        }
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          bpResult.errorMessage,
          true,
          502
        );
        if (attempt < maxRetries) {
          messages.push({
            role: "assistant",
            content: JSON.stringify(rawJson).slice(0, 4000),
          });
          messages.push({
            role: "user",
            content: bpResult.retryPrompt,
          });
          continue;
        }
        throw lastError;
      }

      if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
        const obj = sanitized as Record<string, unknown>;
        obj.mode = handler.mode;
        normalizeGenerateCoverArt(obj, input.coverArt);
      }

      const parsed = GameDefinitionSchema.safeParse(sanitized);

      if (!parsed.success) {
        const errSummary = formatZodIssues(parsed.error.issues);
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          `Сгенерированная игра (${handler.mode}) не прошла проверку схемы: ${errSummary}`,
          true,
          502
        );
        if (attempt < maxRetries) {
          messages.push({
            role: "assistant",
            content: JSON.stringify(rawJson).slice(0, 4000),
          });
          messages.push({
            role: "user",
            content: `Исправь JSON по ошибкам схемы Zod и верни строго один корректный JSON GameDefinition (mode="${handler.mode}") без эмодзи: ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      return handler.validateDefinition(parsed.data);
    } catch (err) {
      if (
        err instanceof LlmError &&
        (err.code === "LLM_INVALID_JSON" || err.code === "LLM_EMPTY_RESPONSE")
      ) {
        lastError = err;
        if (attempt < maxRetries) {
          if (typeof err.cause === "string" && err.cause.length > 0) {
            messages.push({
              role: "assistant",
              content: err.cause.slice(0, 4000),
            });
          }
          messages.push({
            role: "user",
            content: `Предыдущий ответ содержит ошибку (${err.message}). Верни строго один ${handler.generateInvalidJsonHint} без пояснений вокруг.`,
          });
          continue;
        }
        throw err;
      }
      throw err;
    }
  }

  throw (
    lastError ??
    new LlmError(
      "LLM_GENERATION_FAILED",
      `Не удалось сгенерировать игру (${handler.mode}).`,
      true,
      502
    )
  );
}

export class GameGenerator {
  constructor(private readonly llmClient: LlmClient) {}

  generate(
    input: GenerateGameRequest,
    options?: GenerateGameOptions
  ): Promise<GameDefinition> {
    return generateGame(input, this.llmClient, options);
  }
}
