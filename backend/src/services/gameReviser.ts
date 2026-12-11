import {
  COVER_ART_IDS,
  type GameDefinition,
  GameDefinitionSchema,
  type ReviseGameRequest,
} from "@kids-game/shared";
import { z } from "zod";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";
import {
  stripEmojis,
  stripEmojisDeep,
  validateAndSanitizePlatformerGame,
} from "./platformerValidator.js";

export interface ReviseGameResult {
  definition: GameDefinition;
  changeSummary: string;
}

export interface ReviseGameOptions {
  maxRetries?: number;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
}

const ReviseEnvelopeSchema = z.object({
  definition: z.unknown(),
  changeSummary: z.string().min(2).max(240),
});

const VALID_COVER_ARTS = new Set<string>(COVER_ART_IDS);

function buildReviserSystemPrompt(): string {
  return [
    "Ты — ИИ-редактор модульных 2D пиксель-платформеров для детей 6–13 лет.",
    "Тебе передают текущий платформер GameDefinition (mode='platformer') и просьбу ребёнка по изменению (например: добавить батуты, врагов, сменить героя, переключить поджанр или усложнить уровень).",
    "Точечно обнови JSON уровня, героя, палитры или параметров так, чтобы уровень остался полностью проходимым (шаги между платформами <= 45px по X и <= 30px по Y).",
    "Верни СТРОГО один JSON-объект:",
    '{ "definition": <GameDefinition>, "changeSummary": "<1 короткое предложение на русском о том, что изменилось>" }',
    "",
    "ПРАВИЛА:",
    "1. Возраст 6–13 лет: никакой жестокости, контактов или ссылок.",
    "2. СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в тексте, ни в полях.",
    "3. Сохраняй mode: 'platformer' и валидные спрайты/механики движка.",
  ].join("\n");
}

function buildReviserUserPrompt(
  snapshot: GameDefinition,
  input: ReviseGameRequest
): string {
  const edits: string[] = [`Что поменять: ${input.instruction}`];
  if (input.hero) edits.push(`Герой: ${input.hero}`);
  if (input.difficulty) edits.push(`Сложность: ${input.difficulty}`);
  if (input.goal) edits.push(`Новая цель: ${input.goal}`);

  return [
    "Пожелания ребёнка:",
    ...edits,
    "",
    "Текущая игра:",
    JSON.stringify(snapshot),
  ].join("\n");
}

function formatZodIssues(
  issues: Array<{ path: (string | number)[]; message: string }>
): string {
  return issues
    .slice(0, 8)
    .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
    .join("; ");
}

export async function reviseGame(
  currentDefinition: GameDefinition,
  input: ReviseGameRequest,
  llmClient: LlmClient,
  options?: ReviseGameOptions
): Promise<ReviseGameResult> {
  const snapshot = structuredClone(currentDefinition);
  const maxRetries = options?.maxRetries ?? llmClient.config.maxRetries;

  const messages: LlmMessage[] = [
    { role: "system", content: buildReviserSystemPrompt() },
    { role: "user", content: buildReviserUserPrompt(snapshot, input) },
  ];

  let lastError: LlmError | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const rawJson = await llmClient.chatJson<unknown>(messages, {
        expectJson: true,
        disableReasoning: true,
        maxTokens: 6000,
        temperature: 0.45,
        simulateError: options?.simulateError,
        headers: options?.headers,
      });

      const envelopeParsed = ReviseEnvelopeSchema.safeParse(rawJson);
      const candidateDefRaw = envelopeParsed.success
        ? envelopeParsed.data.definition
        : rawJson;
      const rawSummary = envelopeParsed.success
        ? envelopeParsed.data.changeSummary
        : `Игра обновлена: ${input.instruction}`;

      const sanitizedDef = stripEmojisDeep(candidateDefRaw);
      if (sanitizedDef && typeof sanitizedDef === "object" && !Array.isArray(sanitizedDef)) {
        const obj = sanitizedDef as Record<string, unknown>;
        obj.mode = "platformer";
        if (obj.coverArt === undefined && snapshot.coverArt) {
          obj.coverArt = snapshot.coverArt;
        } else if (
          obj.coverArt !== undefined &&
          obj.coverArt !== null &&
          !VALID_COVER_ARTS.has(String(obj.coverArt))
        ) {
          obj.coverArt = snapshot.coverArt ?? null;
        }
      }

      const parsedDef = GameDefinitionSchema.safeParse(sanitizedDef);

      if (!parsedDef.success) {
        const errSummary = formatZodIssues(parsedDef.error.issues);
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          `Обновлённый платформер не прошёл проверку схемы: ${errSummary}`,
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
            content: `Исправь JSON по ошибкам схемы Zod и верни { "definition": ..., "changeSummary": "..." } без эмодзи: ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      const cleanDef = validateAndSanitizePlatformerGame(parsedDef.data);
      const cleanSummary = stripEmojis(rawSummary) || "Игра обновлена";

      return {
        definition: cleanDef,
        changeSummary: cleanSummary,
      };
    } catch (err) {
      if (err instanceof LlmError) {
        if (
          (err.code === "LLM_INVALID_JSON" || err.code === "LLM_EMPTY_RESPONSE") &&
          attempt < maxRetries
        ) {
          lastError = err;
          messages.push({
            role: "user",
            content: `Ошибка в обновлённом JSON (${err.message}). Исправь и верни строго JSON { "definition": <GameDefinition>, "changeSummary": "..." }.`,
          });
          continue;
        }
        if (!err.retryable) {
          throw new LlmError(err.code, err.message, true, err.statusCode, err);
        }
        throw err;
      }
      throw new LlmError(
        "LLM_REVISION_FAILED",
        "Не удалось применить правки к игре. Старая версия сохранена.",
        true,
        502,
        err
      );
    }
  }

  throw (
    lastError ??
    new LlmError(
      "LLM_REVISION_FAILED",
      "Не удалось применить правки к игре. Старая версия сохранена.",
      true,
      502
    )
  );
}

export class GameReviser {
  constructor(private readonly llmClient: LlmClient) {}

  revise(
    currentDefinition: GameDefinition,
    input: ReviseGameRequest,
    options?: ReviseGameOptions
  ): Promise<ReviseGameResult> {
    return reviseGame(currentDefinition, input, this.llmClient, options);
  }
}
