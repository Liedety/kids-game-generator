import {
  GameDefinitionSchema,
  stripEmojis,
  stripEmojisDeep,
  type GameDefinition,
  type ReviseGameRequest,
} from "@kids-game/shared";
import { z } from "zod";
import {
  applySharedRevisionFields,
  buildBlueprintReviserSystemPrompt,
  buildReviserSystemPrompt,
  buildShooterReviserSystemPrompt,
  formatZodIssues,
  getGenreHandler,
} from "./genres/index.js";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";

export {
  buildBlueprintReviserSystemPrompt,
  buildReviserSystemPrompt,
  buildShooterReviserSystemPrompt,
};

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
  definition: z.unknown().optional(),
  blueprint: z.unknown().optional(),
  changeSummary: z.string().min(2).max(240),
});

export async function reviseGame(
  currentDefinition: GameDefinition,
  input: ReviseGameRequest,
  llmClient: LlmClient,
  options?: ReviseGameOptions
): Promise<ReviseGameResult> {
  const snapshot = structuredClone(currentDefinition);
  const maxRetries = options?.maxRetries ?? llmClient.config.maxRetries;
  const handler = getGenreHandler(snapshot.mode);
  const prepared = handler.buildReviserPrompts(snapshot, input);

  const messages: LlmMessage[] = [
    { role: "system", content: prepared.systemPrompt },
    { role: "user", content: prepared.userPrompt },
  ];

  let lastError: LlmError | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const rawJson = await llmClient.chatJson<unknown>(messages, {
        expectJson: true,
        disableReasoning: true,
        maxTokens: prepared.maxTokens,
        temperature: 0.45,
        simulateError: options?.simulateError,
        headers: options?.headers,
      });

      const envelopeParsed = ReviseEnvelopeSchema.safeParse(rawJson);
      const rawObj =
        rawJson && typeof rawJson === "object" && !Array.isArray(rawJson)
          ? (rawJson as Record<string, unknown>)
          : undefined;
      const candidateBpRaw = envelopeParsed.success
        ? envelopeParsed.data.blueprint
        : rawObj?.blueprint;
      const candidateDefRaw = envelopeParsed.success
        ? (envelopeParsed.data.definition ?? rawJson)
        : (rawObj?.definition ?? rawJson);
      const rawSummary = envelopeParsed.success
        ? envelopeParsed.data.changeSummary
        : `Игра обновлена: ${input.instruction}`;

      if (candidateBpRaw !== undefined) {
        const sanitizedBp = stripEmojisDeep(candidateBpRaw);
        const bpResult = handler.parseAndBuildReviseBlueprint(
          sanitizedBp,
          snapshot
        );
        if (bpResult.ok) {
          const cleanSummary =
            stripEmojis(rawSummary) || handler.defaultReviseSummary;
          return {
            definition: bpResult.definition,
            changeSummary: cleanSummary,
          };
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

      const sanitizedDef = stripEmojisDeep(candidateDefRaw);
      if (
        sanitizedDef &&
        typeof sanitizedDef === "object" &&
        !Array.isArray(sanitizedDef)
      ) {
        const obj = sanitizedDef as Record<string, unknown>;
        obj.mode = handler.mode;
        applySharedRevisionFields(obj, snapshot);
      }

      const parsedDef = GameDefinitionSchema.safeParse(sanitizedDef);

      if (!parsedDef.success) {
        const errSummary = formatZodIssues(parsedDef.error.issues);
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          `Обновлённая игра (${handler.mode}) не прошла проверку схемы: ${errSummary}`,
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
            content: `Исправь JSON по ошибкам схемы Zod и верни ${prepared.expectedShapeHint} без эмодзи: ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      const cleanDef = handler.validateDefinition(parsedDef.data);
      const cleanSummary =
        stripEmojis(rawSummary) || handler.defaultReviseSummary;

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
          if (typeof err.cause === "string" && err.cause.length > 0) {
            messages.push({
              role: "assistant",
              content: err.cause.slice(0, 4000),
            });
          }
          messages.push({
            role: "user",
            content: `Ошибка в обновлённом JSON (${err.message}). Исправь и верни строго JSON ${prepared.expectedShapeHint}.`,
          });
          continue;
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
