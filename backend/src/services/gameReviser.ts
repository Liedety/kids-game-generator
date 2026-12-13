import {
  GameDefinitionSchema,
  stripEmojis,
  stripEmojisDeep,
  type GameDefinition,
  type GameMode,
  type GenerateGameRequest,
  type ReviseGameRequest,
  type ThemeConfig,
} from "@kids-game/shared";
import { z } from "zod";
import { AppError } from "../errors.js";
import { classifyGameModeWithLlm, generateGame } from "./gameGenerator.js";
import {
  applySharedRevisionFields,
  buildBlueprintReviserSystemPrompt,
  buildReviserSystemPrompt,
  buildShooterReviserSystemPrompt,
  formatZodIssues,
  getGenreHandler,
  reviseFreeGameWithDiff,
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
  freeModeEnabled?: boolean;
  themeConfig?: ThemeConfig;
}

const ReviseEnvelopeSchema = z.object({
  definition: z.unknown().optional(),
  blueprint: z.unknown().optional(),
  changeSummary: z.string().min(2).max(240),
});

const MODE_RU_ACCUSATIVE: Record<GameMode, string> = {
  platformer: "платформер",
  shooter: "шутер",
  puzzle: "головоломку",
  free: "свободную игру",
};

const NEXT_MODE_CYCLE: Record<GameMode, GameMode> = {
  platformer: "shooter",
  shooter: "puzzle",
  puzzle: "platformer",
  free: "platformer",
};

function detectRequestedGenreSwitch(
  instruction: string,
  currentMode: GameMode,
  freeModeEnabled: boolean
): GameMode | null {
  const text = instruction.toLowerCase();
  const matches: GameMode[] = [];
  if (
    /шутер|стрелялк|волн[а-яё]*\s+враг|стрелять\s+по\s+волн|космическ[а-яё]*\s+бой|космобо|аркад[а-яё]*\s+шутер|галаг|spaceshooter|space\s+shooter/.test(
      text
    )
  ) {
    matches.push("shooter");
  }
  if (
    /головоломк|сокобан|пазл|двигать\s+ящик|толкать\s+ящик|ящик[а-яё]*\s+на\s+плит|sokoban|puzzle/.test(
      text
    )
  ) {
    matches.push("puzzle");
  }
  if (
    /платформер|обби|раннер|джампер|прыгать\s+по\s+платформ|бегать\s+и\s+прыгать|platformer|obby|runner|jumper/.test(
      text
    )
  ) {
    matches.push("platformer");
  }
  if (
    freeModeEnabled &&
    /вид[а-яё]*\s+сверху|топдаун|top[\s-]?down|лабиринт|догонялк|арен[а-яё]*\s+выжив|островн[а-яё]*\s+квест|свободн[а-яё]*\s+режим/.test(
      text
    )
  ) {
    matches.push("free");
  }
  if (matches.length === 1 && matches[0] !== currentMode) {
    return matches[0];
  }
  return null;
}

function isFullRemakeInstruction(instruction: string): boolean {
  return /поменя[а-яё]*\s+жанр|смен[а-яё]*\s+жанр|другой\s+жанр|другую\s+игру|новую\s+игру|передела[а-яё]*\s+(полностью|всю|игру)|сделай\s+совсем\s+друг|вместо\s+этой\s+игры|измени\s+жанр/i.test(
    instruction
  );
}

export async function reviseGame(
  currentDefinition: GameDefinition,
  input: ReviseGameRequest,
  llmClient: LlmClient,
  options?: ReviseGameOptions
): Promise<ReviseGameResult> {
  const snapshot = structuredClone(currentDefinition);
  const maxRetries = options?.maxRetries ?? llmClient.config.maxRetries;
  const freeModeEnabled = options?.freeModeEnabled ?? false;

  let targetMode: GameMode | null = detectRequestedGenreSwitch(
    input.instruction,
    snapshot.mode,
    freeModeEnabled
  );
  if (!targetMode && isFullRemakeInstruction(input.instruction)) {
    const classified = await classifyGameModeWithLlm(
      {
        freeIdea: input.instruction,
        hero: snapshot.hero.name,
        themeId: snapshot.themeId,
      },
      llmClient,
      {
        headers: options?.headers,
        simulateError: options?.simulateError,
        freeModeEnabled,
      }
    );
    if (classified.mode !== snapshot.mode && (classified.mode !== "free" || freeModeEnabled)) {
      targetMode = classified.mode;
    } else if (
      /поменя[а-яё]*\s+жанр|смен[а-яё]*\s+жанр|другой\s+жанр|измени\s+жанр/i.test(
        input.instruction
      )
    ) {
      targetMode = NEXT_MODE_CYCLE[snapshot.mode];
    }
  }

  if (targetMode && targetMode !== snapshot.mode) {
    const genInput: GenerateGameRequest = {
      mode: targetMode,
      themeId: snapshot.themeId,
      hero: input.hero?.trim() || snapshot.hero.name,
      difficulty: input.difficulty ?? snapshot.difficulty,
      ...(input.goal?.trim() ? { goal: input.goal.trim() } : {}),
      freeIdea: `Переделай игру «${snapshot.title}» (${snapshot.summary}) в новый жанр. Пожелание игрока: ${input.instruction}`,
      ...(snapshot.coverArt ? { coverArt: snapshot.coverArt } : {}),
    };
    const nextDef = await generateGame(genInput, llmClient, {
      maxRetries,
      simulateError: options?.simulateError,
      headers: options?.headers,
      freeModeEnabled,
      themeConfig: options?.themeConfig,
    });
    const cleanInstruction = stripEmojis(input.instruction).slice(0, 140);
    return {
      definition: nextDef,
      changeSummary: `Жанр изменён на ${MODE_RU_ACCUSATIVE[targetMode]}: ${cleanInstruction}`,
    };
  }

  if (snapshot.mode === "free") {
    if (!freeModeEnabled) {
      throw new AppError({
        statusCode: 403,
        code: "FREE_MODE_DISABLED",
        message: "Свободный режим сейчас отключён.",
      });
    }
    return reviseFreeGameWithDiff(snapshot, input, llmClient, {
      maxRetries,
      simulateError: options?.simulateError,
      headers: options?.headers,
    });
  }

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
