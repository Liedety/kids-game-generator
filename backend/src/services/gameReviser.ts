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
  validateAndSanitizeHtmlGame,
} from "./htmlGameValidator.js";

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
    "Ты — ИИ-редактор HTML5 Canvas игр для детей 6–13 лет.",
    "Тебе передают текущую игру GameDefinition (включая её рабочий htmlCode) и просьбу ребёнка по улучшению.",
    "Точечно доработай htmlCode и поля игры так, чтобы она осталась полностью рабочей и весёлой, сохранив всё хорошее, что не просили убирать.",
    "Верни СТРОГО один JSON-объект:",
    '{ "definition": <GameDefinition>, "changeSummary": "<1 короткое дружелюбное предложение о том, что изменилось, на русском>" }',
    "",
    "ПРАВИЛА:",
    "1. Возраст 6–13 лет: никакой жестокости, контактов, внешних ссылок, fetch/localStorage/eval.",
    "2. СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в тексте, ни в htmlCode.",
    "3. Сохраняй адаптивность canvas, touch + клавиатуру и вызовы window.GameKit?.sfx(...).",
    "4. Верни строго валидный JSON с рабочим JS без синтаксических ошибок.",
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
        maxTokens: 12000,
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
        if (!obj.mode) obj.mode = "html5";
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
            content: `Исправь JSON по ошибкам схемы Zod и верни { "definition": ..., "changeSummary": "..." } без эмодзи: ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      const cleanDef = validateAndSanitizeHtmlGame(parsedDef.data);
      const cleanSummary = stripEmojis(rawSummary) || "Игра обновлена";

      return {
        definition: cleanDef,
        changeSummary: cleanSummary,
      };
    } catch (err) {
      if (err instanceof LlmError) {
        if (
          (err.code === "LLM_INVALID_JSON" ||
            err.code === "LLM_EMPTY_RESPONSE" ||
            err.code === "LLM_HTML_SYNTAX_ERROR" ||
            err.code === "LLM_SECURITY_VALIDATION") &&
          attempt < maxRetries
        ) {
          lastError = err;
          messages.push({
            role: "user",
            content: `Ошибка в обновлённом коде (${err.message}). Исправь и верни строго JSON { "definition": <GameDefinition>, "changeSummary": "..." }.`,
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
