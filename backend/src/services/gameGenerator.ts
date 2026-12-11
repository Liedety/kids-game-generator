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
  type GenerateGameRequest,
  type ThemeConfig,
} from "@kids-game/shared";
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
    "Твоя задача — превратить идею ребёнка в увлекательный, полностью проходимый многоуровневый 2D платформер (3–5 уровней в массиве levels) и вернуть СТРОГО ОДИН валидный JSON-объект GameDefinition без пояснений вокруг.",
    "",
    "ДОСТУПНЫЕ ПОДЖАНРЫ (выбери лучший под идею ребёнка):",
    "- classic: горизонтальное приключение (width 480..720, height 144), сбор монет, ключей, враги, флаг/трофей.",
    "- obby: полоса препятствий над лавой/шипами (width 560..800, height 144), чекпоинты, исчезающие и движущиеся плитки, переключатели мостов, телепорты.",
    "- jumper: вертикальный подъём вверх (width 160, height 380..540), спаун внизу (y=height-32), цель на самом верху (y=24..34), пружины bounce.",
    "- runner: автобег слева направо (width 760..1000, height 120), прыжки через ямы и врагов, ускоряющие ленты и пружины.",
    "",
    "ПОЛНЫЙ КАТАЛОГ ВАЛИДНЫХ ЗНАЧЕНИЙ:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.action: ${HERO_ACTIONS.join(", ")} (dash — рывок на кнопке B, shoot — стрельба на кнопке B)`,
    `- hero.projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    `- enemies[].sprite: ${ENEMY_SPRITES.join(", ")} (behavior: patrol | jumper | flyer)`,
    `- level.itemSprite: ${ITEM_SPRITES.join(", ")}`,
    `- level.goal.sprite: ${GOAL_SPRITES.join(", ")}`,
    `- platforms[].kind: ${PLATFORM_KINDS.join(", ")} (solid, bounce [bounceForce 190..250], moving [moveAxis x|y, moveRange 20..50, moveSpeed 18..36], disappearing, ice, conveyor [conveyorSpeed -40..40], hazard)`,
    `- levels[].biome: ${BIOME_TYPES.join(", ")}`,
    `- levels[].weather: ${WEATHER_TYPES.join(", ")}`,
    `- levels[].powerUps[].kind: ${POWERUP_TYPES.join(", ")}`,
    `- levels[].boss.pattern: ${BOSS_PATTERNS.join(", ")} (мини-босс 16x16 на последнем уровне с hp 3..6)`,
    "",
    "ПРОГРЕССИЯ 3–5 УРОВНЕЙ (levels):",
    "1. Создавай по умолчанию 3 уровня (или до 5, если ребёнок просит больше) с нарастающей сложностью.",
    "2. Меняй biome, weather и короткое название name между уровнями (например: уровень 1 — знакомство и пауэр-ап, уровень 2 — переключатель моста и ключи к замку, уровень 3 — финальный мини-босс boss перед целью).",
    "3. Заполни поле levels (массив из 3..5 уровней) и продублируй levels[0] в поле level для совместимости.",
    "",
    "ПРАВИЛА ПРОХОДИМОСТИ (КАМЕРА 160x120):",
    "1. Высота героя ~8px. Обычный прыжок поднимает до ~35px и перелетает яму ~55px (с двойным прыжком ~68px вверх).",
    "2. Никаких невозможных прыжков: делай шаги между платформами <= 42px по X и <= 28px по Y (для vertical jumper — шаг по Y от 26px до 34px).",
    "3. Обязательно ставь твёрдую платформу прямо под spawn (y = spawn.y + 11..14) и под goal, без hazard рядом со spawn и goal.",
    "4. Все patrol-враги, чекпоинты, переключатели (switches) и наземный босс должны стоять на твёрдых платформах (y = platform.y - 8, для босса y = platform.y - 16).",
    "5. Цвета (palette.sky/ground/platform/accent/hazard и accentColor) — матовые ретро-оттенки #RRGGBB (избегай кислотного неона).",
    "6. ПОЛНЫЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): нигде в полях не используй эмодзи.",
    "7. Безопасность для детей: никакой жестокости, контактов, ссылок или телефонов.",
    "",
    "СХЕМА JSON:",
    '{ "mode":"platformer", "subgenre":"classic|obby|jumper|runner", "title":"...", "summary":"...", "genre":"...", "themeId":"...", "accentColor":"#RRGGBB", "controlsHint":"...", "difficulty":"easy|normal|hard", "palette":{"sky":"#...","ground":"#...","platform":"#...","accent":"#...","hazard":"#..."}, "hero":{"name":"...","sprite":"cat","color":"#...","speed":76,"jumpForce":156,"gravity":325,"maxJumps":2,"dashEnabled":true,"action":"dash|shoot","projectileKind":"star"}, "level": <levels[0]>, "levels":[ { "name":"Уровень 1", "biome":"forest", "weather":"clouds", "width":560, "height":144, "spawn":{"x":18,"y":104}, "goal":{"x":520,"y":68,"sprite":"flag"}, "itemSprite":"coin", "platforms":[...], "enemies":[...], "coins":[...], "checkpoints":[...], "teleports":[...], "keys":[{"x":240,"y":76}], "switches":[{"x":150,"y":90,"bridgeX":200,"bridgeY":98,"bridgeW":44}], "powerUps":[{"x":100,"y":86,"kind":"shield"}], "boss":{"x":440,"y":82,"sprite":"dragon","hp":4,"pattern":"hop","speed":28,"range":40} } ] }',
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

function buildUserPrompt(input: GenerateGameRequest): string {
  const parts: string[] = ["Создай многоуровневый 2D пиксель-платформер (3–5 уровней) по идее ребёнка:"];
  if (input.freeIdea) parts.push(`- Главная идея ребёнка: ${input.freeIdea}`);
  if (input.customTheme) parts.push(`- Мир / тема: ${input.customTheme}`);
  if (input.themeId && input.themeId !== "custom") parts.push(`- themeId: ${input.themeId}`);
  if (input.hero) parts.push(`- Главный герой: ${input.hero}`);
  if (input.goal) parts.push(`- Цель игры: ${input.goal}`);
  parts.push(
    "Сделай 3 увлекательных уровня с разными биомами и погодой, добавь ключи/переключатели/пауэр-апы и мини-босса на финальном уровне. Верни строго ОДИН JSON-объект без эмодзи."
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
        maxTokens: 8500,
        temperature: 0.65,
        simulateError: options?.simulateError,
        headers: options?.headers,
      });

      const sanitized = stripEmojisDeep(rawJson);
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
