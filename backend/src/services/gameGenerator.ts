import {
  GameDefinitionSchema,
  stripEmojisDeep,
  type GameDefinition,
  type GameMode,
  type GenerateGameRequest,
  type GenerationRouteMeta,
  type RoutedGameMode,
  type ThemeConfig,
} from "@kids-game/shared";
import { AppError } from "../errors.js";
import {
  buildGameGeneratorSystemPrompt,
  buildShooterGeneratorSystemPrompt,
  formatZodIssues,
  generateFreeGameWithPipeline,
  GENRE_REGISTRY,
  normalizeGenerateCoverArt,
  pickSuggestedBlockRhythms,
  pickSuggestedShooterWaveRhythm,
  resolveTargetLevelCount,
} from "./genres/index.js";
import { routeGameMode } from "./genreRouter.js";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";

export {
  buildGameGeneratorSystemPrompt,
  buildShooterGeneratorSystemPrompt,
  pickSuggestedBlockRhythms,
  pickSuggestedShooterWaveRhythm,
  resolveTargetLevelCount,
  routeGameMode,
};

export interface GenerateGameOptions {
  maxRetries?: number;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
  themeConfig?: ThemeConfig;
  freeModeEnabled?: boolean;
}

export async function classifyGameModeWithLlm(
  input: GenerateGameRequest,
  llmClient: LlmClient,
  options?: GenerateGameOptions
): Promise<{
  mode: RoutedGameMode;
  meta: GenerationRouteMeta;
  prebuiltRawJson?: unknown;
}> {
  return routeGameMode(input, llmClient, {
    freeModeEnabled: options?.freeModeEnabled ?? false,
    simulateError: options?.simulateError,
    headers: options?.headers,
  });
}

function attachGenerationMeta(
  definition: GameDefinition,
  routeMeta: GenerationRouteMeta,
  retries: number
): GameDefinition {
  return {
    ...definition,
    generationMeta: {
      ...definition.generationMeta,
      route: routeMeta,
      status: definition.generationMeta?.status ?? "llm",
      retries: definition.generationMeta?.retries ?? retries,
    },
  };
}

export async function generateGame(
  input: GenerateGameRequest,
  llmClient: LlmClient,
  options?: GenerateGameOptions
): Promise<GameDefinition> {
  const routed = await routeGameMode(input, llmClient, {
    freeModeEnabled: options?.freeModeEnabled ?? false,
    simulateError: options?.simulateError,
    headers: options?.headers,
  });
  const resolvedMode = routed.mode;
  const prebuiltRawJson = routed.prebuiltRawJson;

  if (resolvedMode === "free") {
    if (!options?.freeModeEnabled) {
      throw new AppError({
        statusCode: 403,
        code: "FREE_MODE_DISABLED",
        message: "Свободный режим сейчас отключён.",
      });
    }
    const freeDef = await generateFreeGameWithPipeline(input, llmClient, {
      maxRetries: options?.maxRetries,
      simulateError: options?.simulateError,
      headers: options?.headers,
      themeConfig: options?.themeConfig,
      prebuiltRawJson,
    });
    return attachGenerationMeta(
      freeDef,
      routed.meta,
      freeDef.generationMeta?.retries ?? 0
    );
  }

  const handler = GENRE_REGISTRY[resolvedMode];
  if (!handler) {
    throw new AppError({
      statusCode: 501,
      code: "FREE_MODE_NOT_IMPLEMENTED",
      message: "Свободный режим ещё не подключён к генератору.",
    });
  }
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
          return attachGenerationMeta(bpResult.definition, routed.meta, attempt);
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

      return attachGenerationMeta(
        handler.validateDefinition(parsed.data),
        routed.meta,
        attempt
      );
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
