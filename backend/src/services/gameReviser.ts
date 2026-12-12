import {
  BACKDROP_TYPES,
  BG_MOTIF_TYPES,
  BIOME_TYPES,
  BOSS_PATTERNS,
  COVER_ART_IDS,
  ENEMY_SPRITES,
  GOAL_SPRITES,
  HAZARD_STYLE_TYPES,
  HERO_ACCESSORY_TYPES,
  HERO_ACTIONS,
  HERO_HAT_TYPES,
  HERO_SPRITES,
  HORIZONTAL_BLOCK_TYPES,
  ITEM_SPRITES,
  PLATFORM_KINDS,
  POWERUP_TYPES,
  PROJECTILE_KINDS,
  PROP_STYLE_TYPES,
  PlatformerBlueprintSchema,
  SHOOTER_BOSS_ATTACK_PATTERNS,
  SHOOTER_DROP_KINDS,
  SHOOTER_WAVE_PATTERNS,
  ShooterBlueprintSchema,
  TILE_STYLE_TYPES,
  VERTICAL_BLOCK_TYPES,
  WEATHER_TYPES,
  type GameDefinition,
  GameDefinitionSchema,
  type ReviseGameRequest,
} from "@kids-game/shared";
import { z } from "zod";
import {
  buildPlatformerFromBlueprint,
  buildShooterFromBlueprint,
} from "./builders/index.js";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";
import {
  stripEmojis,
  stripEmojisDeep,
  validateAndSanitizePlatformerGame,
} from "./platformerValidator.js";
import { validateAndSanitizeShooterGame } from "./shooterValidator.js";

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

const VALID_COVER_ARTS = new Set<string>(COVER_ART_IDS);

export function buildBlueprintReviserSystemPrompt(): string {
  return [
    "Ты — ИИ-редактор компактных сценариев 2D пиксель-платформеров (PlatformerBlueprint) для детей 6–13 лет.",
    "Тебе передают текущий сценарий blueprint (3–5 уровней из строительных блоков) и просьбу ребёнка (сменить биом, погоду, добавить блоки, пауэр-апы, стрельбу, героя, мини-босса).",
    "Точечно обнови PlatformerBlueprint и верни СТРОГО один JSON-объект:",
    '{ "blueprint": <PlatformerBlueprint>, "changeSummary": "<1 короткое предложение на русском о том, что изменилось>" }',
    "",
    "КАТАЛОГ БЛОКОВ И ЗНАЧЕНИЙ:",
    `- Горизонтальные блоки (classic, obby, runner): ${HORIZONTAL_BLOCK_TYPES.join(", ")}`,
    `- Вертикальные блоки (jumper): ${VERTICAL_BLOCK_TYPES.join(", ")}`,
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")}`,
    `- hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")} + hero.accessoryColor (#RRGGBB)`,
    `- hero.customSpriteHalf (только для экзотических героев вне каталога, 12x6 из [.1234], 1 на игру)`,
    `- hero.action: ${HERO_ACTIONS.join(", ")}`,
    `- hero.projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    `- enemySprite / bossSprite: ${ENEMY_SPRITES.join(", ")}`,
    `- itemSprite: ${ITEM_SPRITES.filter((s) => s !== "key").join(", ")}`,
    `- goalSprite: ${GOAL_SPRITES.join(", ")}`,
    `- biome: ${BIOME_TYPES.join(", ")}`,
    `- weather: ${WEATHER_TYPES.join(", ")} (для помещений indoor_wall ставь "none")`,
    `- visualStyle: backdrop (${BACKDROP_TYPES.join("|")}), bgMotif (${BG_MOTIF_TYPES.join("|")}), tileStyle (${TILE_STYLE_TYPES.join("|")}), propStyle (${PROP_STYLE_TYPES.join("|")}), hazardStyle (${HAZARD_STYLE_TYPES.join("|")})`,
    `- powerUp: ${POWERUP_TYPES.join(", ")}`,
    `- bossPattern: ${BOSS_PATTERNS.join(", ")}`,
    "",
    "ПРАВИЛА:",
    "1. Возраст 6–13 лет: никакой жестокости, контактов или ссылок.",
    "2. СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в тексте, ни в полях.",
    "3. Поля introLine и victoryLine (до 70 символов каждое): обновляй их, если меняется герой, цель или сюжет.",
  ].join("\n");
}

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
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")}`,
    `- hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")} + hero.accessoryColor (#RRGGBB)`,
    `- hero.customSpriteHalf (только для экзотических героев вне каталога, 12x6 из [.1234], 1 на игру)`,
    `- hero.action: ${HERO_ACTIONS.join(", ")}`,
    `- hero.projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    `- enemies[].sprite: ${ENEMY_SPRITES.join(", ")} (behavior: patrol | jumper | flyer)`,
    `- level.itemSprite: ${ITEM_SPRITES.filter((s) => s !== "key").join(", ")}`,
    `- level.goal.sprite: ${GOAL_SPRITES.join(", ")}`,
    `- platforms[].kind: ${PLATFORM_KINDS.join(", ")}`,
    `- levels[].biome: ${BIOME_TYPES.join(", ")}`,
    `- levels[].weather: ${WEATHER_TYPES.join(", ")} (для indoor_wall ставь "none")`,
    `- levels[].visualStyle: backdrop (${BACKDROP_TYPES.join("|")}), bgMotif (${BG_MOTIF_TYPES.join("|")}), tileStyle (${TILE_STYLE_TYPES.join("|")}), propStyle (${PROP_STYLE_TYPES.join("|")}), hazardStyle (${HAZARD_STYLE_TYPES.join("|")})`,
    `- levels[].powerUps[].kind: ${POWERUP_TYPES.join(", ")}`,
    `- levels[].boss.pattern: ${BOSS_PATTERNS.join(", ")}`,
    "",
    "ПРАВИЛА:",
    "1. Возраст 6–13 лет: никакой жестокости, контактов или ссылок.",
    "2. СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в тексте, ни в полях.",
    "3. Сохраняй mode: 'platformer' и используй только валидные спрайты, биомы, погоду, пауэр-апы и виды платформ из каталога выше.",
    "4. Поля introLine и victoryLine (до 70 символов каждое): обновляй их, если меняется герой, цель или сюжет.",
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

export function buildShooterReviserSystemPrompt(): string {
  return [
    "Ты — ИИ-редактор аркадных волновых шутеров (Radiant-lite, ShooterBlueprint) для детей 6–13 лет.",
    "Верни СТРОГО один JSON-объект:",
    '{ "blueprint": <ShooterBlueprint>, "changeSummary": "<1 короткое предложение на русском о том, что изменилось>" }',
    "",
    "ПОЛНЫЙ КАТАЛОГ ПОЛЕЙ ShooterBlueprint:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")}`,
    `- hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")}`,
    "- hero.accessoryColor: #RRGGBB (контрастный цвет аксессуара)",
    "- hero.color: #RRGGBB (основной цвет героя)",
    `- hero.projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    "- hero.customSpriteHalf (опционально): ровно 12 строк по 6 символов из [.1234] (левая половина 12x12, зеркалится). Используй ТОЛЬКО если ребёнок попросил экзотического героя, которого нет в hero.sprite.",
    `- biome: ${BIOME_TYPES.join(", ")}`,
    `- weather: ${WEATHER_TYPES.join(", ")}`,
    "- palette: { sky, ground, platform, accent, hazard } (цвета #RRGGBB)",
    "- accentColor: #RRGGBB",
    `- waves[] (5–7 волн): pattern (${SHOOTER_WAVE_PATTERNS.join(", ")}), enemySprite (${ENEMY_SPRITES.join(", ")}), count (3..9), speed (18..60), fireRate (0..2.0), drop (${SHOOTER_DROP_KINDS.join(", ")})`,
    `- boss: { name, sprite (${ENEMY_SPRITES.join(", ")}), hp (6..20), speed (18..52), fireRate (0.4..2.0), attackPattern (${SHOOTER_BOSS_ATTACK_PATTERNS.join(", ")}) }`,
    "- introLine / victoryLine (опционально): 1 короткое предложение до 70 символов для карточки старта и финала; сохраняй или обновляй по смыслу правки.",
    "",
    "Меняй только то, о чём попросил ребёнок, сохраняя остальные поля текущего шутера.",
    "СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS). Возраст 6–13 лет, никаких ссылок и контактов.",
  ].join("\n");
}

export async function reviseGame(
  currentDefinition: GameDefinition,
  input: ReviseGameRequest,
  llmClient: LlmClient,
  options?: ReviseGameOptions
): Promise<ReviseGameResult> {
  const snapshot = structuredClone(currentDefinition);
  const maxRetries = options?.maxRetries ?? llmClient.config.maxRetries;
  const isShooter = snapshot.mode === "shooter";
  const hasBlueprint = isShooter
    ? Boolean(snapshot.shooterBlueprint)
    : Boolean(snapshot.blueprint);

  const userPrompt = isShooter
    ? [
        "Пожелания ребёнка:",
        `Что поменять: ${input.instruction}`,
        ...(input.hero ? [`Герой: ${input.hero}`] : []),
        ...(input.difficulty ? [`Сложность: ${input.difficulty}`] : []),
        ...(input.goal ? [`Новая цель: ${input.goal}`] : []),
        "",
        "Текущий шутер:",
        JSON.stringify(snapshot.shooterBlueprint ?? snapshot),
      ].join("\n")
    : hasBlueprint
      ? [
          "Пожелания ребёнка:",
          `Что поменять: ${input.instruction}`,
          ...(input.hero ? [`Герой: ${input.hero}`] : []),
          ...(input.difficulty ? [`Сложность: ${input.difficulty}`] : []),
          ...(input.goal ? [`Новая цель: ${input.goal}`] : []),
          "",
          "Текущий сценарий blueprint:",
          JSON.stringify(snapshot.blueprint),
        ].join("\n")
      : buildReviserUserPrompt(snapshot, input);

  const messages: LlmMessage[] = [
    {
      role: "system",
      content: isShooter
        ? buildShooterReviserSystemPrompt()
        : hasBlueprint
          ? buildBlueprintReviserSystemPrompt()
          : buildReviserSystemPrompt(),
    },
    { role: "user", content: userPrompt },
  ];

  let lastError: LlmError | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const rawJson = await llmClient.chatJson<unknown>(messages, {
        expectJson: true,
        disableReasoning: true,
        maxTokens: hasBlueprint ? 3200 : 8500,
        temperature: 0.45,
        simulateError: options?.simulateError,
        headers: options?.headers,
      });

      const envelopeParsed = ReviseEnvelopeSchema.safeParse(rawJson);
      const candidateBpRaw = envelopeParsed.success
        ? envelopeParsed.data.blueprint
        : undefined;
      const candidateDefRaw = envelopeParsed.success
        ? (envelopeParsed.data.definition ?? rawJson)
        : rawJson;
      const rawSummary = envelopeParsed.success
        ? envelopeParsed.data.changeSummary
        : `Игра обновлена: ${input.instruction}`;

      if (candidateBpRaw !== undefined) {
        const sanitizedBp = stripEmojisDeep(candidateBpRaw);
        if (isShooter) {
          if (sanitizedBp && typeof sanitizedBp === "object" && !Array.isArray(sanitizedBp)) {
            const obj = sanitizedBp as Record<string, unknown>;
            obj.mode = "shooter";
            if (obj.seed === undefined && snapshot.shooterBlueprint?.seed !== undefined) {
              obj.seed = snapshot.shooterBlueprint.seed;
            }
            if (obj.introLine === undefined && snapshot.introLine) {
              obj.introLine = snapshot.introLine;
            }
            if (obj.victoryLine === undefined && snapshot.victoryLine) {
              obj.victoryLine = snapshot.victoryLine;
            }
          }
          const parsedShooterBp = ShooterBlueprintSchema.safeParse(sanitizedBp);
          if (parsedShooterBp.success) {
            const built = buildShooterFromBlueprint(parsedShooterBp.data);
            const cleanDef = validateAndSanitizeShooterGame(built);
            const cleanSummary = stripEmojis(rawSummary) || "Шутер обновлён";
            return { definition: cleanDef, changeSummary: cleanSummary };
          }
          const errSummary = formatZodIssues(parsedShooterBp.error.issues);
          lastError = new LlmError(
            "LLM_SCHEMA_VALIDATION",
            `Обновлённый шутер не прошёл проверку схемы: ${errSummary}`,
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
              content: `Исправь JSON сценария ShooterBlueprint по ошибкам схемы Zod: ${errSummary}`,
            });
            continue;
          }
          throw lastError;
        }
        if (sanitizedBp && typeof sanitizedBp === "object" && !Array.isArray(sanitizedBp)) {
          const obj = sanitizedBp as Record<string, unknown>;
          obj.mode = "platformer";
          if (obj.seed === undefined && snapshot.blueprint?.seed !== undefined) {
            obj.seed = snapshot.blueprint.seed;
          }
          if (obj.coverArt === undefined && snapshot.coverArt !== undefined) {
            obj.coverArt = snapshot.coverArt;
          }
          if (obj.introLine === undefined && snapshot.introLine) {
            obj.introLine = snapshot.introLine;
          }
          if (obj.victoryLine === undefined && snapshot.victoryLine) {
            obj.victoryLine = snapshot.victoryLine;
          }
        }
        const parsedBp = PlatformerBlueprintSchema.safeParse(sanitizedBp);
        if (parsedBp.success) {
          const built = buildPlatformerFromBlueprint(parsedBp.data);
          const cleanDef = validateAndSanitizePlatformerGame(built);
          const cleanSummary = stripEmojis(rawSummary) || "Игра обновлена";
          return { definition: cleanDef, changeSummary: cleanSummary };
        }
        const errSummary = formatZodIssues(parsedBp.error.issues);
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          `Обновлённый сценарий платформера не прошёл проверку схемы: ${errSummary}`,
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
            content: `Исправь JSON сценария blueprint по ошибкам схемы Zod и верни { "blueprint": ..., "changeSummary": "..." } без эмодзи: ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      const sanitizedDef = stripEmojisDeep(candidateDefRaw);
      if (sanitizedDef && typeof sanitizedDef === "object" && !Array.isArray(sanitizedDef)) {
        const obj = sanitizedDef as Record<string, unknown>;
        obj.mode = isShooter ? "shooter" : "platformer";
        if (obj.coverArt === undefined && snapshot.coverArt) {
          obj.coverArt = snapshot.coverArt;
        } else if (
          obj.coverArt !== undefined &&
          obj.coverArt !== null &&
          !VALID_COVER_ARTS.has(String(obj.coverArt))
        ) {
          obj.coverArt = snapshot.coverArt ?? null;
        }
        if (obj.introLine === undefined && snapshot.introLine) {
          obj.introLine = snapshot.introLine;
        }
        if (obj.victoryLine === undefined && snapshot.victoryLine) {
          obj.victoryLine = snapshot.victoryLine;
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
