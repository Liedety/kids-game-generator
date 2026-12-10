import {
  type GameDefinition,
  GameDefinitionSchema,
  type ReviseGameRequest,
} from "@kids-game/shared";
import { z } from "zod";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";
import {
  stripEmojis,
  stripEmojisDeep,
  validateAndFixGame,
} from "./passabilityValidators.js";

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

function buildReviserSystemPrompt(): string {
  return [
    "Ты — ИИ-редактор 2D-игр для детей 6–13 лет.",
    "Тебе передают текущую компактную спецификацию игры GameDefinition и пожелания ребёнка по правке.",
    "Твоя задача — точечно обновить игру (сохранив всё, что не просили менять) и вернуть ОДИН JSON-объект:",
    '{ "definition": <GameDefinition>, "changeSummary": "<короткое описание правок на русском>" }',
    "",
    "ПРАВИЛА:",
    "1. Возраст 6–13 лет: никакой жестокости, контактов, ссылок, ругательств.",
    "2. СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в definition, ни в changeSummary.",
    "3. Сохраняй mode, themeId и структуру уровней, если в инструкции явно не просят поменять их.",
    "4. Верни строго валидный JSON без пояснений вокруг.",
  ].join("\n");
}

function buildReviserUserPrompt(
  snapshot: GameDefinition,
  input: ReviseGameRequest
): string {
  const edits: string[] = [`Инструкция: ${input.instruction}`];
  if (input.hero) edits.push(`Новый герой / имя: ${input.hero}`);
  if (input.difficulty) edits.push(`Новая сложность: ${input.difficulty}`);
  if (input.goal) edits.push(`Новая цель: ${input.goal}`);

  return [
    "Пожелания к правке:",
    ...edits,
    "",
    "Текущая игра (v1):",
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
        simulateError: options?.simulateError,
        headers: options?.headers,
      });

      const envelopeParsed = ReviseEnvelopeSchema.safeParse(rawJson);
      const candidateDefRaw = envelopeParsed.success
        ? envelopeParsed.data.definition
        : rawJson;
      const rawSummary = envelopeParsed.success
        ? envelopeParsed.data.changeSummary
        : `Игра обновлена по запросу: ${input.instruction}`;

      const sanitizedDef = stripEmojisDeep(candidateDefRaw);
      const parsedDef = GameDefinitionSchema.safeParse(sanitizedDef);

      if (!parsedDef.success) {
        const errSummary = formatZodIssues(parsedDef.error.issues);
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          `Обновлённая игра не прошла проверку схемы: ${errSummary}`,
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
            content: `Исправь JSON строго по ошибкам схемы Zod и верни { "definition": ..., "changeSummary": "..." } без эмодзи: ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      const fixedDef = validateAndFixGame(parsedDef.data);
      const cleanSummary = stripEmojis(rawSummary) || "Игра обновлена";

      return {
        definition: fixedDef,
        changeSummary: cleanSummary,
      };
    } catch (err) {
      if (err instanceof LlmError) {
        if (err.code === "LLM_INVALID_JSON" && attempt < maxRetries) {
          lastError = err;
          messages.push({
            role: "user",
            content:
              'Ответ не удалось распарсить как JSON. Верни строго объект { "definition": <GameDefinition>, "changeSummary": "..." }.',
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
