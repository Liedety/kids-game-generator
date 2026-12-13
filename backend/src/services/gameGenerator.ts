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
  type StickerBiome,
  type StickerPlatformerBlueprint,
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

function buildStickerBlueprintPrompts(
  input: GenerateGameRequest,
  themeConfig?: ThemeConfig
): LlmMessage[] {
  const ideaText = [input.freeIdea, input.goal, input.customTheme, input.hero]
    .filter(Boolean)
    .join(". ");
  const trends = findAllMatchingTrends(ideaText);

  const systemPrompt = `Ты — геймдизайнер весёлых 2D-платформеров для детей 6–13 лет.
Верни строго JSON без markdown-обёрток по схеме StickerPlatformerBlueprint:
{
  "title": "короткое яркое название игры (до 60 симв.)",
  "summary": "одно понятное описание игры (15-160 симв.)",
  "victoryLine": "поздравление при победе (до 100 симв.)",
  "heroName": "имя героя",
  "enemyName": "кто мешает герою",
  "itemName": "что собирает герой",
  "goalName": "финишная цель",
  "themeId": "custom",
  "ability": "double_jump" | "dash" | "shoot",
  "difficulty": "easy" | "normal" | "hard",
  "acts": [
    {
      "title": "название акта 1",
      "introLine": "короткая фраза-завязка на русском",
      "archetype": "run" | "tower" | "obby" | "boss",
      "biome": "sky" | "forest" | "candy" | "space" | "desert" | "snow" | "castle" | "underwater",
      "enemyCount": 2..5,
      "itemCount": 4..8,
      "hasBounce": true,
      "hasMoving": false,
      "hasCrumbling": false
    },
    ... ровно 3 акта (разные архетипы, в 3-м акте можно boss с bossName и bossPattern: "hop" | "charge" | "shoot")
  ]
}
Правила:
- Весь текст только на русском языке, БЕЗ эмодзи.
- Сохраняй узнаваемые имена героев из идеи ребёнка (например, "Тун-Тун Сахур", "Балерина Капучино", "Тралалеро"), не заменяй их на безликие названия.
- Если в идее один персонаж спасает или ищет другого ("спасает Балерину Капучино"), поставь спасателя в heroName, а спасаемого — в goalName!
- Даже популярные интернет-тренды или хоррор-герои подаются в добром весёлом мультяшном ключе без жести.
- Если в идее просят лёгкую или сложную игру — обязательно отрази это в difficulty и enemyCount.`;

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
  const biome = trend?.suggestedBiome ?? inferBiomeFromIdea(ideaText, "sky");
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
  const thirdArchetype: StickerActArchetype = seed % 3 === 0 ? "tower" : "boss";

  const shortIdea = stripEmojis(ideaText || heroName).slice(0, 60);
  const title = stripEmojis(
    rescueGoalTrend && trend
      ? `${trend.displayName} и ${rescueGoalTrend.displayName}`
      : trend
        ? `${trend.displayName}: Приключение`
        : `${heroName} в пути`
  ).slice(0, 72);

  return {
    title,
    summary: `Герой ${heroName} проходит 3 акта в ярком мире (${shortIdea}).`.slice(0, 200),
    victoryLine: rescueGoalTrend
      ? `Ура! ${heroName} спас героя ${rescueGoalTrend.displayName}!`.slice(0, 105)
      : `Поздравляем! ${heroName} успешно завершил все 3 акта!`.slice(0, 105),
    heroName,
    enemyName: biome === "space" ? "Космо-Дрон" : biome === "underwater" ? "Краб-Дрон" : "Хитрый Слайм",
    itemName: biome === "space" ? "Энерго-Звезда" : biome === "candy" ? "Сладкий Пончик" : "Золотая Монета",
    goalName: rescueGoalTrend?.displayName ?? (biome === "space" ? "Ракета" : "Портал Победы"),
    themeId: themeConfig?.id ?? input.themeId ?? "custom",
    ability,
    difficulty: diff,
    acts: [
      {
        title: "Стартовая тропа",
        introLine: `${heroName} отправляется в первый акт приключения!`,
        archetype: "run",
        biome,
        enemyCount: diff === "easy" ? 2 : 3,
        itemCount: 6,
        hasBounce: true,
        hasMoving: false,
        hasCrumbling: false,
      },
      {
        title: "Небесные платформы",
        introLine: "Перепрыгивай подвижные и хрупкие островки!",
        archetype: seed % 2 === 0 ? "obby" : "tower",
        biome: secondBiomeMap[biome],
        enemyCount: diff === "easy" ? 2 : 3,
        itemCount: 6,
        hasBounce: true,
        hasMoving: true,
        hasCrumbling: true,
      },
      {
        title: thirdArchetype === "boss" ? "Решающая битва" : "Высокая башня",
        introLine:
          thirdArchetype === "boss"
            ? "Одолей главного босса и открой финишный портал!"
            : "Заберись на вершину башни к главной награде!",
        archetype: thirdArchetype,
        biome,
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
      genre: "Стикер-платформер",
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
