import {
  GameDefinitionSchema,
  StickerPlatformerBlueprintSchema,
  stripEmojis,
  stripEmojisDeep,
  type GameDefinition,
  type GenerateGameRequest,
  type GenerationRouteMeta,
  type HeroSpriteId,
  type RoutedGameMode,
  type StickerAbility,
  type StickerActArchetype,
  type StickerAmbient,
  type StickerBiome,
  type StickerEnemyBehavior,
  type StickerPlatformerBlueprint,
  type StickerTwist,
  type ThemeConfig,
} from "@kids-game/shared";
import type { SqliteDatabase } from "../db/client.js";
import {
  buildGameGeneratorSystemPrompt,
  buildShooterGeneratorSystemPrompt,
  pickSuggestedBlockRhythms,
  pickSuggestedShooterWaveRhythm,
  resolveTargetLevelCount,
} from "./genres/index.js";
import { routeGameMode } from "./genreRouter.js";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";
import {
  buildStickerPlatformer,
  STICKER_BIOME_PALETTES,
} from "./stickerPlatformerBuilder.js";
import { validateAndRepairStickerPlatformer } from "./stickerPlatformerValidator.js";
import { generateStickerSprites } from "./svgSpriteGenerator.js";
import { findAllMatchingTrends, findMatchingTrend } from "./trendsLoader.js";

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
  db?: SqliteDatabase;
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
  return routeGameMode(input, llmClient, options);
}

function isSimulatedFailureActive(
  llmClient: LlmClient,
  options?: GenerateGameOptions
): boolean {
  if (options?.simulateError && options.simulateError !== "false" && options.simulateError !== "0") {
    return true;
  }
  if (!llmClient.config.allowTestHeaders || !options?.headers) {
    return false;
  }
  for (const [k, v] of Object.entries(options.headers)) {
    if (k.toLowerCase() !== "x-simulate-llm-error") continue;
    const raw = Array.isArray(v) ? v[0] : v;
    if (raw && raw !== "false" && raw !== "0") return true;
  }
  return false;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 4242;
}

function inferBiomeFromIdea(idea: string, fallback: StickerBiome = "sky"): StickerBiome {
  const t = idea.toLowerCase();
  if (/космос|ракет|планет|лун|орбит|звезд|звёзд|нло/.test(t)) return "space";
  if (/конфет|слад|торт|пончик|пирож/.test(t)) return "candy";
  if (/лес|бамбук|сад|джунгл|поля/.test(t)) return "forest";
  if (/пустын|песок|кактус|пират|остров/.test(t)) return "desert";
  if (/снег|лед|лёд|зима|арктик/.test(t)) return "snow";
  if (/замок|башн|рыцар|подзем|темниц/.test(t)) return "castle";
  if (/море|океан|вода|акул|рыб|подвод/.test(t)) return "underwater";
  return fallback;
}

function inferAbilityFromIdea(idea: string, fallback: StickerAbility = "double_jump"): StickerAbility {
  const t = idea.toLowerCase();
  if (/стрел|лазер|бластер|молн|пуль|выстрел/.test(t)) return "shoot";
  if (/быстр|скорост|рывок|ниндзя|соник|мчит/.test(t)) return "dash";
  return fallback;
}

function inferSpriteId(heroName: string): HeroSpriteId {
  const t = heroName.toLowerCase();
  if (/акул/.test(t)) return "shark";
  if (/капибар/.test(t)) return "capybara";
  if (/кот|кош/.test(t)) return "cat";
  if (/робот|камера/.test(t)) return "robot";
  if (/единорог/.test(t)) return "unicorn";
  if (/лис/.test(t)) return "fox";
  if (/рыцар|блок|крафт/.test(t)) return "knight";
  if (/миш|медвед|фредди/.test(t)) return "panda";
  return "cat";
}

function inferTwistAndFlavor(idea: string): {
  twist: StickerTwist;
  enemyBehavior: StickerEnemyBehavior;
  meteors: boolean;
  heroScale?: number;
  palette?: {
    skyTop: string;
    skyBottom: string;
    groundTop: string;
    groundBody: string;
    platColor: string;
  };
} {
  const t = idea.toLowerCase();
  let twist: StickerTwist = "classic";
  if (/лав|вулкан|огон|огн|горяч|магм|жар/.test(t)) twist = "floor_is_lava";
  else if (/ноч|темн|фонар|призрак|хэллоу|жутк|пещер|тень|страшн/.test(t)) twist = "dark_lantern";
  else if (/погон|догон|убег|бег|удер|волн|монстр.*сзад/.test(t)) twist = "speed_chase";
  else if (/лун|невесом|космос|планет|парен|подвод|океан/.test(t)) twist = "low_gravity";
  else if (/лед|лёд|скольз|каток|зима|мороз|пингвин/.test(t)) twist = "ice_slip";
  else if (/батут|пружин|попрыг|батутн/.test(t)) twist = "trampoline_chaos";
  else if (/босс|драк|битв|арен/.test(t)) twist = "boss_rush";

  let enemyBehavior: StickerEnemyBehavior = "patrol";
  if (/стрел|лазер|пушк|турел|бластер/.test(t)) enemyBehavior = "shooter";
  else if (/лет|пчел|птиц|дракон|нло|привид|летуч/.test(t)) enemyBehavior = "fly";
  else if (/прыг|лягуш|зайц|слиз|слайм|кенгуру/.test(t)) enemyBehavior = "hop";

  const meteors = /метеор|звездопад|дождь из|падающ|бомб|град/.test(t);
  const heroScale = /гигант|огромн|больш|титан|великан/.test(t)
    ? 1.4
    : /микро|малюс|крошеч|мини/.test(t)
      ? 0.8
      : undefined;

  let palette: {
    skyTop: string;
    skyBottom: string;
    groundTop: string;
    groundBody: string;
    platColor: string;
  } | undefined;

  if (twist === "floor_is_lava") {
    palette = {
      skyTop: "#451A03",
      skyBottom: "#9A3412",
      groundTop: "#F97316",
      groundBody: "#7C2D12",
      platColor: "#FB923C",
    };
  } else if (/неон|кибер|город|робо|ноч|хакер/.test(t) || twist === "dark_lantern") {
    palette = {
      skyTop: "#0F172A",
      skyBottom: "#1E1B4B",
      groundTop: "#22D3EE",
      groundBody: "#1E293B",
      platColor: "#A855F7",
    };
  }

  return { twist, enemyBehavior, meteors, heroScale, palette };
}

function inferAmbientFromIdea(
  idea: string,
  biome: StickerBiome,
  twist: StickerTwist
): StickerAmbient {
  const t = idea.toLowerCase();
  if (twist === "floor_is_lava" || /лав|вулкан|огон|огн/.test(t)) return "volcano";
  if (/неон|кибер|хакер|робо|лазер/.test(t)) return "cyber";
  if (twist === "dark_lantern" || /ноч|темн|пещер|призрак|тень/.test(t)) return "night";
  if (biome === "space" || twist === "low_gravity") return "space";
  if (biome === "underwater" || /море|океан|акул|подвод/.test(t)) return "ocean";
  if (biome === "candy" || /конфет|слад|торт|пончик/.test(t)) return "candy";
  if (twist === "boss_rush") return "boss";
  return "adventure";
}

function buildStickerBlueprintPrompts(
  input: GenerateGameRequest,
  themeConfig?: ThemeConfig
): LlmMessage[] {
  const ideaText = [input.freeIdea, input.goal, input.customTheme, input.hero]
    .filter(Boolean)
    .join(". ");
  const trends = findAllMatchingTrends(ideaText);

  const systemPrompt = `Ты — геймдизайнер весёлых и ОЧЕНЬ РАЗНЫХ 2D-платформеров для детей 6–13 лет.
Верни строго JSON без markdown-обёрток по схеме StickerPlatformerBlueprint:
{
  "title": "короткое яркое название игры (до 60 симв.)",
  "summary": "одно живое описание по идее ребёнка (15-160 симв.)",
  "victoryLine": "поздравление при победе (до 100 симв.)",
  "heroName": "имя героя",
  "enemyName": "кто мешает герою",
  "itemName": "что собирает герой",
  "goalName": "финишная цель",
  "themeId": "custom",
  "ability": "double_jump" | "dash" | "shoot",
  "difficulty": "easy" | "normal" | "hard",
  "ambient": "adventure" | "space" | "volcano" | "night" | "ocean" | "candy" | "cyber" | "boss",
  "heroScale": 1.0,
  "acts": [
    {
      "title": "название акта",
      "introLine": "короткая фраза-завязка на русском",
      "storyBubble": "короткая крутая реплика героя (2-4 слова, СТРОГО до 28 симв.)",
      "archetype": "run" | "tower" | "obby" | "boss",
      "biome": "sky" | "forest" | "candy" | "space" | "desert" | "snow" | "castle" | "underwater",
      "twist": "classic" | "floor_is_lava" | "low_gravity" | "speed_chase" | "dark_lantern" | "ice_slip" | "trampoline_chaos" | "boss_rush",
      "enemyBehavior": "patrol" | "fly" | "hop" | "shooter",
      "meteors": false,
      "skyTop": "#HEX (подбери атмосферу точно под идею!)",
      "skyBottom": "#HEX",
      "groundTop": "#HEX",
      "groundBody": "#HEX",
      "platColor": "#HEX",
      "enemyCount": 2..5,
      "itemCount": 4..8,
      "hasBounce": true,
      "hasMoving": false,
      "hasCrumbling": false
    }
  ]
}
Правила:
- Весь текст только на русском языке, БЕЗ эмодзи.
- Обязательно выбери подходящий "ambient" для фоновой музыки под идею ("volcano" для лавы/битвы, "space" для космоса, "cyber" для неона/роботов, "night" для ночи/мистики, "ocean" для воды, "candy" для сладостей, "adventure" для обычных приключений).
- СДЕЛАЙ КАЖДУЮ ИГРУ УНИКАЛЬНОЙ! Используй twist, enemyBehavior, meteors и цвета (hex) под идею:
  * вулкан/лава -> twist "floor_is_lava" + оранжево-тёмные цвета;
  * ночь/пещера/страшилка/фонарь -> twist "dark_lantern" + глубокое ночное небо;
  * космос/луна/под водой -> twist "low_gravity";
  * побег/гонка/догонялки -> twist "speed_chase";
  * зима/лёд -> twist "ice_slip";
  * батуты/цирк/сладости -> twist "trampoline_chaos";
  * драка/босс -> twist "boss_rush" или boss в 3-м акте;
  * метеоры/дождь -> meteors: true;
  * гигантский/маленький герой -> heroScale (1.35 или 0.8);
  * стреляющие/летающие/прыгающие враги -> enemyBehavior "shooter" / "fly" / "hop".
- Реплики "storyBubble" делай уверенными, лаконичными и не детсадовскими: 2–4 слова, ДО 28 символов (примеры: "Лава поднимается!", "Время рывка", "Иду на прорыв", "Путь к цели открыт", "Босс на арене"). Никаких "Ой-ой", "Ух ты", "Держись!".
- Сохраняй узнаваемые имена героев из идеи ребёнка (например, "Тун-Тун Сахур", "Балерина Капучино", "Тралалеро").
- Если один персонаж спасает другого ("спасает Балерину Капучино"), поставь спасателя в heroName, а спасаемого — в goalName!`;

  const themePart = themeConfig
    ? `\nБазовая тема: ${themeConfig.title} (id=${themeConfig.id}).`
    : "";
  const trendPart =
    trends.length > 0
      ? `\nУзнаваемые персонажи из запроса:\n${trends
          .map((t, i) => `${i + 1}) ${t.displayName}: ${t.cartoonSafeBrief}`)
          .join("\n")}`
      : "";

  const userPrompt = `Создай 3-актовый мультяшный стикер-платформер по идее:
Герой: ${input.hero || "на твой выбор"}
Цель: ${input.goal || "добраться до финиша"}
Сложность: ${input.difficulty || "normal"}
Идея: ${input.freeIdea || input.customTheme || input.themeId || "весёлое приключение"}${themePart}${trendPart}`;

  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
}

export function buildOfflineStickerBlueprint(
  input: GenerateGameRequest,
  seed: number,
  themeConfig?: ThemeConfig
): StickerPlatformerBlueprint {
  const ideaText = [input.freeIdea, input.goal, input.customTheme, input.hero]
    .filter(Boolean)
    .join(" ")
    .trim();
  const trends = findAllMatchingTrends(ideaText);
  const trend = trends[0] ?? findMatchingTrend(ideaText);
  const rescueGoalTrend =
    trends.length >= 2 && /спас|освобод|найти|ищет|подруг|балерин|принцес/i.test(ideaText)
      ? trends[1]
      : undefined;

  const heroName = (
    input.hero?.trim() ||
    trend?.displayName ||
    "Смелый Герой"
  ).slice(0, 40);
  const flavor = inferTwistAndFlavor(ideaText);
  const biome = trend?.suggestedBiome ?? inferBiomeFromIdea(ideaText, flavor.twist === "ice_slip" ? "snow" : "sky");
  const ability = trend?.suggestedAbility ?? inferAbilityFromIdea(ideaText, "double_jump");
  const diff = input.difficulty ?? "normal";

  const secondBiomeMap: Record<StickerBiome, StickerBiome> = {
    sky: "underwater",
    forest: "desert",
    candy: "sky",
    space: "castle",
    desert: "forest",
    snow: "castle",
    castle: "snow",
    underwater: "sky",
  };
  const thirdArchetype: StickerActArchetype =
    flavor.twist === "floor_is_lava" ? "tower" : seed % 3 === 0 ? "tower" : "boss";

  const shortIdea = stripEmojis(ideaText || heroName).slice(0, 60);
  const title = stripEmojis(
    rescueGoalTrend && trend
      ? `${trend.displayName} и ${rescueGoalTrend.displayName}`
      : trend
        ? `${trend.displayName}: Приключение`
        : `${heroName} в пути`
  ).slice(0, 72);

  const storyBubble1 = rescueGoalTrend
    ? `Цель: ${rescueGoalTrend.displayName}`
    : "Погнали к цели!";
  const ambient = inferAmbientFromIdea(ideaText, biome, flavor.twist);

  return {
    title,
    summary: `Герой ${heroName} проходит 3 акта по твоей идее (${shortIdea}).`.slice(0, 200),
    victoryLine: rescueGoalTrend
      ? `Победа! ${heroName} спас ${rescueGoalTrend.displayName}!`.slice(0, 105)
      : `Победа! ${heroName} прошёл все 3 акта!`.slice(0, 105),
    heroName,
    enemyName: biome === "space" ? "Космо-Дрон" : biome === "underwater" ? "Краб-Дрон" : "Хитрый Слайм",
    itemName: biome === "space" ? "Энерго-Звезда" : biome === "candy" ? "Сладкий Пончик" : "Золотая Монета",
    goalName: rescueGoalTrend?.displayName ?? (biome === "space" ? "Ракета" : "Портал Победы"),
    themeId: themeConfig?.id ?? input.themeId ?? "custom",
    ability,
    difficulty: diff,
    ambient,
    ...(flavor.heroScale ? { heroScale: flavor.heroScale } : {}),
    acts: [
      {
        title: "Стартовый забег",
        introLine: `${heroName} выходит на старт`,
        storyBubble: storyBubble1.slice(0, 28),
        archetype: flavor.twist === "floor_is_lava" ? "tower" : "run",
        biome,
        twist: flavor.twist,
        enemyBehavior: flavor.enemyBehavior,
        meteors: flavor.meteors,
        ...(flavor.palette ?? {}),
        enemyCount: diff === "easy" ? 2 : 3,
        itemCount: 6,
        hasBounce: true,
        hasMoving: false,
        hasCrumbling: false,
      },
      {
        title: "Испытание мира",
        introLine: "Прыгай по платформам к цели",
        storyBubble: "Полный вперёд",
        archetype: seed % 2 === 0 ? "obby" : "tower",
        biome: secondBiomeMap[biome],
        twist: flavor.twist === "classic" ? "trampoline_chaos" : flavor.twist,
        enemyBehavior: flavor.enemyBehavior,
        meteors: flavor.meteors,
        enemyCount: diff === "easy" ? 2 : 3,
        itemCount: 6,
        hasBounce: true,
        hasMoving: true,
        hasCrumbling: true,
      },
      {
        title: thirdArchetype === "boss" ? "Финальная арена" : "Высокая башня",
        introLine:
          thirdArchetype === "boss"
            ? "Победи босса на арене"
            : "Доберёмся до вершины!",
        storyBubble: thirdArchetype === "boss" ? "Босс на арене" : "Финиш рядом",
        archetype: thirdArchetype,
        biome,
        twist: thirdArchetype === "boss" ? "boss_rush" : flavor.twist,
        enemyBehavior: flavor.enemyBehavior,
        meteors: flavor.meteors,
        ...(flavor.palette ?? {}),
        enemyCount: 3,
        itemCount: 5,
        hasBounce: true,
        hasMoving: true,
        hasCrumbling: false,
        ...(thirdArchetype === "boss"
          ? {
              bossName: "Мега-Босс",
              bossPattern: (["hop", "charge", "shoot"] as const)[seed % 3],
            }
          : {}),
      },
    ],
  };
}

/**
 * Generates a unified 3-act cartoon sticker 2D platformer.
 * Runs blueprint generation and 4-role SVG sprite generation in parallel,
 * validates/repairs jump reachability via BFS, and falls back deterministically if live LLM fails.
 */
export async function generateGame(
  input: GenerateGameRequest,
  llmClient: LlmClient,
  options?: GenerateGameOptions
): Promise<GameDefinition> {
  const routed = await routeGameMode(input, llmClient, options);
  const ideaText = [input.freeIdea, input.goal, input.customTheme, input.hero, input.themeId]
    .filter(Boolean)
    .join(" ");
  const seed = hashSeed(`${ideaText}:${Date.now()}:${Math.random()}`);
  const simulated = isSimulatedFailureActive(llmClient, options);

  const maxRetries = options?.maxRetries ?? llmClient.config.maxRetries;
  const prompts = buildStickerBlueprintPrompts(input, options?.themeConfig);

  const generateBlueprint = async (): Promise<{
    blueprint: StickerPlatformerBlueprint;
    status: "llm" | "archetype_fallback";
    retries: number;
  }> => {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const raw = await llmClient.chatJson<unknown>(prompts, {
          expectJson: true,
          disableReasoning: true,
          maxTokens: 2200,
          temperature: 0.7,
          simulateError: options?.simulateError,
          headers: options?.headers,
        });
        const cleaned = stripEmojisDeep(raw);
        const parsed = StickerPlatformerBlueprintSchema.safeParse(cleaned);
        if (parsed.success) {
          return { blueprint: parsed.data, status: "llm", retries: attempt };
        }
        lastErr = new Error(parsed.error.issues.map((i) => i.message).join("; "));
      } catch (err) {
        if (simulated && err instanceof LlmError) {
          throw err;
        }
        lastErr = err;
      }
    }

    if (simulated && lastErr instanceof LlmError) {
      throw lastErr;
    }

    return {
      blueprint: buildOfflineStickerBlueprint(input, seed, options?.themeConfig),
      status: "archetype_fallback",
      retries: maxRetries,
    };
  };

  const trend = findMatchingTrend(ideaText);

  const bpResult = await generateBlueprint();
  const bp = bpResult.blueprint;

  const sprites = await generateStickerSprites({
    idea: ideaText || bp.summary || "весёлый платформер",
    heroName: bp.heroName || input.hero?.trim() || trend?.displayName,
    enemyName: bp.enemyName,
    itemName: bp.itemName,
    goalName: bp.goalName,
    seed,
    llmClient,
    db: options?.db,
    simulateError: options?.simulateError,
    headers: options?.headers,
  });

  const built = buildStickerPlatformer(bp, sprites, seed);
  const { definition: repairedSticker, report } = validateAndRepairStickerPlatformer(built);
  const firstAct = repairedSticker.acts[0];
  const actPal = STICKER_BIOME_PALETTES[firstAct.biome] ?? STICKER_BIOME_PALETTES.sky;

  const themeId =
    options?.themeConfig?.id ??
    (input.themeId && input.themeId !== "custom" ? input.themeId : "custom");

  const fullDef: GameDefinition = GameDefinitionSchema.parse(
    stripEmojisDeep({
      mode: "platformer",
      subgenre: firstAct.archetype === "obby" ? "obby" : "classic",
      title: stripEmojis(bp.title).slice(0, 78) || `${bp.heroName}: Игра`,
      summary: stripEmojis(bp.summary).slice(0, 210),
      introLine: stripEmojis(firstAct.introLine).slice(0, 108),
      victoryLine: stripEmojis(repairedSticker.victoryLine).slice(0, 108),
      genre: "Платформер",
      themeId,
      accentColor: "#FF5A36",
      coverArt: input.coverArt ?? null,
      controlsHint:
        repairedSticker.ability === "shoot"
          ? "Стик — бег, A — прыжок, B — выстрел"
          : repairedSticker.ability === "dash"
            ? "Стик — бег, A — прыжок, B — рывок"
            : "Стик — бег, A — прыжок, B — двойной прыжок",
      difficulty: bp.difficulty,
      palette: {
        sky: actPal.skyTop,
        ground: actPal.groundTop,
        platform: actPal.platColor,
        accent: "#FF5A36",
        hazard: "#EF4444",
      },
      hero: {
        name: repairedSticker.heroName,
        sprite: inferSpriteId(repairedSticker.heroName),
        color: "#00A896",
        speed: 82,
        jumpForce: 160,
        gravity: 320,
        maxJumps: repairedSticker.ability === "double_jump" ? 2 : 1,
        dashEnabled: repairedSticker.ability === "dash",
        action: repairedSticker.ability === "shoot" ? "shoot" : "dash",
        hat: "none",
        accessory: "none",
      },
      stickerPlatformer: repairedSticker,
      generationMeta: {
        route: routed.meta,
        status:
          bpResult.status === "archetype_fallback"
            ? "archetype_fallback"
            : report.repairedActs.length > 0
              ? "repaired"
              : "llm",
        retries: bpResult.retries,
      },
    })
  );

  return fullDef;
}
