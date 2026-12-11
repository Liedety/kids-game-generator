import {
  BIOME_TYPES,
  BOSS_PATTERNS,
  COVER_ART_IDS,
  ENEMY_SPRITES,
  GOAL_SPRITES,
  HERO_ACTIONS,
  HERO_SPRITES,
  ITEM_SPRITES,
  PLATFORM_KINDS,
  POWERUP_TYPES,
  PROJECTILE_KINDS,
  WEATHER_TYPES,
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

export function buildReviserSystemPrompt(): string {
  return [
    "Ты — ИИ-редактор модульных многоуровневых 2D пиксель-платформеров для детей 6–13 лет.",
    "Тебе передают текущий платформер GameDefinition (mode='platformer', с массивом levels или одиночным level) и просьбу ребёнка по изменению (например: добавить батуты, врагов, стрельбу, пауэр-апы, мини-босса, сменить биом, героя или поджанр).",
    "Точечно обнови JSON уровней, героя, палитры или параметров так, чтобы все уровни остались полностью проходимыми (шаги между платформами <= 42px по X и <= 28px по Y). Если в игре есть массив levels, сохраняй все уровни и синхронизируй level = levels[0].",
    "Верни СТРОГО один JSON-объект:",
    '{ "definition": <GameDefinition>, "changeSummary": "<1 короткое предложение на русском о том, что изменилось>" }',
    "",
    "ПОЛНЫЙ КАТАЛОГ ВАЛИДНЫХ ЗНАЧЕНИЙ:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.action: ${HERO_ACTIONS.join(", ")}`,
    `- hero.projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    `- enemies[].sprite: ${ENEMY_SPRITES.join(", ")} (behavior: patrol | jumper | flyer)`,
    `- level.itemSprite: ${ITEM_SPRITES.join(", ")}`,
    `- level.goal.sprite: ${GOAL_SPRITES.join(", ")}`,
    `- platforms[].kind: ${PLATFORM_KINDS.join(", ")}`,
    `- levels[].biome: ${BIOME_TYPES.join(", ")}`,
    `- levels[].weather: ${WEATHER_TYPES.join(", ")}`,
    `- levels[].powerUps[].kind: ${POWERUP_TYPES.join(", ")}`,
    `- levels[].boss.pattern: ${BOSS_PATTERNS.join(", ")}`,
    "",
    "ПРАВИЛА:",
    "1. Возраст 6–13 лет: никакой жестокости, контактов или ссылок.",
    "2. СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в тексте, ни в полях.",
    "3. Сохраняй mode: 'platformer' и используй только валидные спрайты, биомы, погоду, пауэр-апы и виды платформ из каталога выше.",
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
        maxTokens: 8500,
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
          if (typeof err.cause === "string" && err.cause.length > 0) {
            messages.push({
              role: "assistant",
              content: err.cause.slice(0, 4000),
            });
          }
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
