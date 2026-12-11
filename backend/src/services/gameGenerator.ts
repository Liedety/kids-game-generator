import {
  BACKDROP_TYPES,
  BG_MOTIF_TYPES,
  BIOME_TYPES,
  BOSS_PATTERNS,
  COVER_ART_IDS,
  ENEMY_SPRITES,
  GOAL_SPRITES,
  HAZARD_STYLE_TYPES,
  HERO_ACTIONS,
  HERO_SPRITES,
  HORIZONTAL_BLOCK_TYPES,
  ITEM_SPRITES,
  PLATFORM_KINDS,
  POWERUP_TYPES,
  PROJECTILE_KINDS,
  PROP_STYLE_TYPES,
  PlatformerBlueprintSchema,
  TILE_STYLE_TYPES,
  VERTICAL_BLOCK_TYPES,
  WEATHER_TYPES,
  type GameDefinition,
  GameDefinitionSchema,
  type GenerateGameRequest,
  type ThemeConfig,
} from "@kids-game/shared";
import { buildPlatformerFromBlueprint } from "./builders/index.js";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";
import {
  stripEmojisDeep,
  validateAndSanitizePlatformerGame,
} from "./platformerValidator.js";

export interface GenerateGameOptions {
  maxRetries?: number;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
  themeConfig?: ThemeConfig;
}

const VALID_COVER_ARTS = new Set<string>(COVER_ART_IDS);

export function buildGameGeneratorSystemPrompt(themeConfig?: ThemeConfig): string {
  const lines: string[] = [
    "Ты — геймдизайнер 2D пиксель-платформеров для детей 6–13 лет в стиле Game Boy Color.",
    "Твоя задача — превратить идею ребёнка в увлекательный многоуровневый сценарий PlatformerBlueprint (3–5 уровней из готовых строительных блоков) и вернуть СТРОГО ОДИН валидный JSON-объект без пояснений вокруг.",
    "",
    "ДОСТУПНЫЕ ПОДЖАНРЫ (выбери лучший под идею ребёнка):",
    "- classic: горизонтальное приключение, сбор монет, ключей, враги, флаг/трофей.",
    "- obby: полоса препятствий над лавой/шипами, чекпоинты, исчезающие плитки, переключатели мостов.",
    "- jumper: вертикальный подъём снизу вверх, пружины и босс на вершине.",
    "- runner: автобег слева направо, прыжки через ямы, ускоряющие ленты и пружины.",
    "",
    "СТРОИТЕЛЬНЫЕ БЛОКИ УРОВНЕЙ (levels[].blocks, 5–7 блоков на уровень):",
    `- Горизонтальные (classic, obby, runner): ${HORIZONTAL_BLOCK_TYPES.join(", ")}`,
    "  * Начинай с start, в середине чередуй разные испытания (gap, stairs, bridge_chasm, key_high, hazard_moving, bounce), на последнем уровне заканчивай boss_goal, на остальных — goal.",
    `- Вертикальные (только для subgenre=jumper): ${VERTICAL_BLOCK_TYPES.join(", ")}`,
    "  * Начинай с v_start, в середине чередуй v_climb и v_bounce, заканчивай v_boss_top.",
    "",
    "ПОЛНЫЙ КАТАЛОГ ВАЛИДНЫХ ЗНАЧЕНИЙ:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.action: ${HERO_ACTIONS.join(", ")} (dash — рывок на кнопке B, shoot — стрельба на кнопке B)`,
    `- hero.projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    `- levels[].enemySprite / bossSprite: ${ENEMY_SPRITES.join(", ")}`,
    `- levels[].itemSprite: ${ITEM_SPRITES.join(", ")}`,
    `- levels[].goalSprite: ${GOAL_SPRITES.join(", ")}`,
    `- platforms[].kind (используется билдером): ${PLATFORM_KINDS.join(", ")}`,
    `- levels[].biome: ${BIOME_TYPES.join(", ")}`,
    `- levels[].weather: ${WEATHER_TYPES.join(", ")} (для помещений indoor_wall ставь "none")`,
    `- levels[].visualStyle (конструктор слоёв под любой сеттинг — ОБЯЗАТЕЛЬНО подбирай под тему каждого уровня):`,
    `  * backdrop: ${BACKDROP_TYPES.join(", ")}`,
    `  * bgMotif: ${BG_MOTIF_TYPES.join(", ")}`,
    `  * tileStyle: ${TILE_STYLE_TYPES.join(", ")}`,
    `  * propStyle: ${PROP_STYLE_TYPES.join(", ")}`,
    `  * hazardStyle: ${HAZARD_STYLE_TYPES.join(", ")}`,
    "  Примеры visualStyle: школа -> {backdrop:'indoor_wall', bgMotif:'chalkboard_windows', tileStyle:'wood_desk', propStyle:'books_chalk', hazardStyle:'tacks'} + itemSprite:'book'; лаборатория -> {backdrop:'indoor_wall', bgMotif:'lab_monitors', tileStyle:'metal', propStyle:'monitors', hazardStyle:'electric'} + itemSprite:'potion'/'gear'; город -> {backdrop:'sky_day', bgMotif:'city', tileStyle:'brick', propStyle:'lamps', hazardStyle:'electric'}; библиотека -> {backdrop:'indoor_wall', bgMotif:'bookshelves', tileStyle:'wood_desk', propStyle:'books_chalk', hazardStyle:'tacks'}; сладкий мир -> {backdrop:'sky_day', bgMotif:'candy_hills', tileStyle:'candy', propStyle:'candy_canes', hazardStyle:'acid'} + itemSprite:'candy'.",
    `- levels[].powerUp: ${POWERUP_TYPES.join(", ")}`,
    `- levels[].bossPattern: ${BOSS_PATTERNS.join(", ")} (мини-босс на последнем уровне с bossHp 3..6)`,
    "",
    "ПРАВИЛА:",
    "1. Создавай ровно столько уровней (1–5), сколько указано в запросе (обычно 3–5), меняя biome, visualStyle (backdrop, bgMotif, tileStyle, propStyle, hazardStyle), weather, itemSprite, enemySprite и набор blocks от уровня к уровню.",
    "2. Не пиши вручную массивы platforms/coins/enemies — только компактный список blocks в каждом уровне!",
    "3. Цвета (palette.sky/ground/platform/accent/hazard и accentColor) — матовые ретро-оттенки #RRGGBB.",
    "4. ПОЛНЫЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в тексте, ни в полях.",
    "5. Безопасность для детей: никакой жестокости, контактов, ссылок или телефонов.",
    "",
    "СХЕМА JSON (PlatformerBlueprint):",
    '{ "mode":"platformer", "subgenre":"classic|obby|jumper|runner", "title":"...", "summary":"...", "genre":"...", "themeId":"...", "accentColor":"#RRGGBB", "controlsHint":"...", "difficulty":"easy|normal|hard", "seed":4217, "palette":{"sky":"#...","ground":"#...","platform":"#...","accent":"#...","hazard":"#..."}, "hero":{"name":"...","sprite":"cat","color":"#...","speed":76,"jumpForce":156,"gravity":325,"maxJumps":2,"dashEnabled":true,"action":"dash|shoot","projectileKind":"star"}, "levels":[ { "name":"Уровень 1", "biome":"forest", "weather":"clouds", "visualStyle":{"backdrop":"sky_day","bgMotif":"trees","tileStyle":"grass","propStyle":"flowers","hazardStyle":"thorns"}, "itemSprite":"coin", "enemySprite":"slime", "goalSprite":"flag", "powerUp":"shield", "blocks":["start","gap","stairs","key_high","goal"] }, { "name":"Уровень 2", "biome":"castle", "weather":"rain", "visualStyle":{"backdrop":"sky_night","bgMotif":"castle","tileStyle":"stone","propStyle":"torches","hazardStyle":"spikes"}, "itemSprite":"gem", "enemySprite":"bat", "goalSprite":"chest", "powerUp":"superJump", "blocks":["start","bridge_chasm","hazard_moving","bounce","goal"] }, { "name":"Финал", "biome":"lava", "weather":"embers", "visualStyle":{"backdrop":"cave","bgMotif":"volcano","tileStyle":"dark_rock","propStyle":"torches","hazardStyle":"lava"}, "itemSprite":"crown", "enemySprite":"golem", "goalSprite":"trophy", "powerUp":"speed", "bossSprite":"dragon", "bossPattern":"hop", "bossHp":4, "blocks":["start","stairs","hazard_moving","boss_goal"] } ] }',
  ];

  if (themeConfig) {
    lines.push(
      "",
      `ВЫБРАННАЯ ТЕМА (${themeConfig.id} — ${themeConfig.title}):`,
      `- Описание: ${themeConfig.description}`,
      `- Рекомендуемый accentColor: ${themeConfig.accentColor}`,
      `- Рекомендуемая палитра: ${JSON.stringify(themeConfig.palette)}`,
      `- Рекомендуемые герои: ${themeConfig.suggestedHeroes.map((h) => `${h.name} (${h.sprite})`).join(", ")}`,
      `- Рекомендуемые цели: ${themeConfig.suggestedGoals.join("; ")}`,
      `- Предпочтительные враги: ${themeConfig.preferredSprites.enemies.join(", ")}`,
      `- Предпочтительные предметы: ${themeConfig.preferredSprites.items.join(", ")}`,
      `- Предпочтительные финальные цели: ${themeConfig.preferredSprites.goals.join(", ")}`
    );
  }

  return lines.join("\n");
}

export function resolveTargetLevelCount(
  input: GenerateGameRequest,
  rng: () => number = Math.random
): number {
  const text = `${input.freeIdea ?? ""} ${input.goal ?? ""} ${input.customTheme ?? ""}`;
  const match = text.match(
    /(?:^|[^\d])([1-5])\s*(?:уровн|этап|локац|глав|level)/i
  );
  if (match) {
    return Number(match[1]);
  }
  return 3 + Math.min(2, Math.floor(rng() * 3));
}

function buildUserPrompt(input: GenerateGameRequest): string {
  const targetLevels = resolveTargetLevelCount(input);
  const parts: string[] = [
    `Создай многоуровневый 2D пиксель-платформер (${targetLevels} ур.) по идее ребёнка:`,
  ];
  if (input.freeIdea) parts.push(`- Главная идея ребёнка: ${input.freeIdea}`);
  if (input.customTheme) parts.push(`- Мир / тема: ${input.customTheme}`);
  if (input.themeId && input.themeId !== "custom") parts.push(`- themeId: ${input.themeId}`);
  if (input.hero) parts.push(`- Главный герой: ${input.hero}`);
  if (input.goal) parts.push(`- Цель игры: ${input.goal}`);
  parts.push(
    `Сделай ровно ${targetLevels} увлекательных уровня(ей) с разными биомами и погодой, добавь ключи/переключатели/пауэр-апы и мини-босса на финальном уровне. Верни строго ОДИН JSON-объект без эмодзи.`
  );
  return parts.join("\n");
}

function formatZodIssues(
  issues: Array<{ path: (string | number)[]; message: string }>
): string {
  return issues
    .slice(0, 8)
    .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
    .join("; ");
}

export async function generateGame(
  input: GenerateGameRequest,
  llmClient: LlmClient,
  options?: GenerateGameOptions
): Promise<GameDefinition> {
  const maxRetries = options?.maxRetries ?? llmClient.config.maxRetries;
  const messages: LlmMessage[] = [
    { role: "system", content: buildGameGeneratorSystemPrompt(options?.themeConfig) },
    { role: "user", content: buildUserPrompt(input) },
  ];

  let lastError: LlmError | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const rawJson = await llmClient.chatJson<unknown>(messages, {
        expectJson: true,
        disableReasoning: true,
        maxTokens: 3200,
        temperature: 0.65,
        simulateError: options?.simulateError,
        headers: options?.headers,
      });

      const sanitized = stripEmojisDeep(rawJson);
      let isBlueprintPayload = false;
      if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
        const obj = sanitized as Record<string, unknown>;
        obj.mode = "platformer";
        if (input.coverArt) {
          obj.coverArt = input.coverArt;
        } else if (
          obj.coverArt !== undefined &&
          obj.coverArt !== null &&
          !VALID_COVER_ARTS.has(String(obj.coverArt))
        ) {
          obj.coverArt = null;
        }
        isBlueprintPayload =
          Array.isArray(obj.levels) &&
          obj.levels.length > 0 &&
          typeof obj.levels[0] === "object" &&
          obj.levels[0] !== null &&
          Array.isArray((obj.levels[0] as Record<string, unknown>).blocks);
      }

      if (isBlueprintPayload) {
        const parsedBp = PlatformerBlueprintSchema.safeParse(sanitized);
        if (parsedBp.success) {
          const built = buildPlatformerFromBlueprint(parsedBp.data);
          return validateAndSanitizePlatformerGame(built);
        }
        const errSummary = formatZodIssues(parsedBp.error.issues);
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          `Сценарий платформера не прошёл проверку схемы: ${errSummary}`,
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
            content: `Исправь JSON сценария PlatformerBlueprint по ошибкам схемы Zod и верни строго один корректный JSON без эмодзи: ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      const parsed = GameDefinitionSchema.safeParse(sanitized);

      if (!parsed.success) {
        const errSummary = formatZodIssues(parsed.error.issues);
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          `Сгенерированный платформер не прошёл проверку схемы: ${errSummary}`,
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
            content: `Исправь JSON по ошибкам схемы Zod и верни строго один корректный JSON GameDefinition (mode="platformer") без эмодзи: ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      return validateAndSanitizePlatformerGame(parsed.data);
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
            content: `Предыдущий ответ содержит ошибку (${err.message}). Верни строго один валидный JSON GameDefinition для 2D платформера без пояснений вокруг.`,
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
      "Не удалось сгенерировать платформер.",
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
