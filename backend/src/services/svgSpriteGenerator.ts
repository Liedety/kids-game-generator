import {
  buildBossStickerRecipe,
  buildProceduralStickerSvg,
  composeStickerFromRecipe,
  inferStickerRecipeFromText,
  sanitizeStickerSvg,
  STICKER_HERO_SVGS,
  StickerRecipeSchema,
  type StickerBlueprintRecipes,
  type StickerRecipe,
  type StickerSprites,
} from "@kids-game/shared";
import type { SqliteDatabase } from "../db/client.js";
import type { LlmClient, LlmMessage } from "./llmClient.js";
import {
  findAllMatchingTrends,
  findMatchingTrend,
  type TrendCharacterEntry,
} from "./trendsLoader.js";

export type StickerSpriteRole = "hero" | "enemy" | "item" | "goal" | "boss";

export interface GenerateStickerSpritesInput {
  idea: string;
  heroName?: string;
  enemyName?: string;
  itemName?: string;
  goalName?: string;
  bossName?: string;
  seed?: number;
  llmClient?: LlmClient;
  db?: SqliteDatabase;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
  forceRedrawRoles?: StickerSpriteRole[];
  prebuiltRecipes?: StickerBlueprintRecipes;
}

interface LlmSpriteBatchPayload {
  visualBrief?: string;
  heroRecipe?: unknown;
  enemyRecipe?: unknown;
  itemRecipe?: unknown;
  goalRecipe?: unknown;
  bossRecipe?: unknown;
  heroSvg?: string;
  enemySvg?: string;
  itemSvg?: string;
  goalSvg?: string;
  bossSvg?: string;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeCacheKey(role: StickerSpriteRole, label: string): string {
  const norm = label
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return `v2:${role}:${norm || "default"}`;
}

function readCachedSvg(
  db: SqliteDatabase | undefined,
  role: StickerSpriteRole,
  label: string
): { svg: string; visualBrief?: string } | null {
  if (!db) return null;
  try {
    const key = makeCacheKey(role, label);
    const row = db
      .prepare<[string], { svg_markup: string; visual_brief: string | null }>(
        "SELECT svg_markup, visual_brief FROM svg_sprites_cache WHERE cache_key = ?"
      )
      .get(key);
    if (!row) return null;
    const checked = sanitizeStickerSvg(row.svg_markup);
    if (!checked.ok) return null;
    return {
      svg: checked.svg,
      visualBrief: row.visual_brief ?? undefined,
    };
  } catch {
    return null;
  }
}

function writeCachedSvg(
  db: SqliteDatabase | undefined,
  role: StickerSpriteRole,
  label: string,
  svg: string,
  visualBrief?: string
): void {
  if (!db) return;
  try {
    const key = makeCacheKey(role, label);
    db.prepare<[string, string, string, string | null, string]>(
      `INSERT OR REPLACE INTO svg_sprites_cache
       (cache_key, role, svg_markup, visual_brief, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(key, role, svg, visualBrief ?? null, new Date().toISOString());
  } catch {
    // Non-blocking cache error
  }
}

function buildHybridRecipePrompt(params: {
  idea: string;
  heroLabel: string;
  enemyLabel: string;
  itemLabel: string;
  goalLabel: string;
  bossLabel: string;
  heroTrend: TrendCharacterEntry | null;
  enemyTrend: TrendCharacterEntry | null;
  goalTrend: TrendCharacterEntry | null;
  neededRoles: StickerSpriteRole[];
}): LlmMessage[] {
  const notes: string[] = [];
  if (params.heroTrend) notes.push(`Герой «${params.heroTrend.displayName}»: ${params.heroTrend.cartoonSafeBrief}`);
  if (params.enemyTrend) notes.push(`Враг «${params.enemyTrend.displayName}»: ${params.enemyTrend.cartoonSafeBrief}`);
  if (params.goalTrend) notes.push(`Цель «${params.goalTrend.displayName}»: ${params.goalTrend.cartoonSafeBrief}`);
  const trendNote = notes.length > 0 ? `\nСправка по персонажам:\n${notes.join("\n")}` : "";

  const systemPrompt = `Ты — художник конструктора мультяшных стикер-персонажей для доброй детской игры (6–13 лет).
Вместо сырого SVG (viewBox="0 0 64 64") верни компактный JSON-рецепт для сборки стикеров из готовых деталей конструктора:
Допустимые значения полей каждого рецепта (heroRecipe, enemyRecipe, itemRecipe, goalRecipe, bossRecipe):
- body: "log" | "cup" | "cube" | "round" | "cat" | "shark" | "ghost" | "slime" | "robot" | "dino" | "star" | "crystal" | "donut" | "rocket" | "cloud" | "car" | "dog" | "fox" | "penguin" | "astronaut" | "wizard" | "knight_body" | "jellyfish" | "bee" | "ufo" | "chest" | "pizza"
- eyes: "big" | "happy" | "cool_visor" | "angry" | "lashes" | "pixel"
- hat: "none" | "crown" | "cap" | "ninja_band" | "helmet" | "foam_heart" | "bunny_ears" | "pirate_hat" | "antenna" | "wizard_hat" | "horns" | "halo" | "headphones"
- outfit: "none" | "tutu" | "cape" | "tie" | "armor" | "sneakers" | "wings" | "jetpack" | "scarf"
- prop: "none" | "bat" | "sword" | "wand" | "blaster" | "shield" | "flag" | "trident" | "staff" | "hammer"
- primaryColor, secondaryColor, accentColor: HEX цвета вида "#RRGGBB"

Верни строго чистый JSON без markdown-обёрток:
{
  "visualBrief": "короткое описание внешности главного героя на русском",
  "heroRecipe": { "body": "...", "eyes": "...", "hat": "...", "outfit": "...", "prop": "...", "primaryColor": "#...", "secondaryColor": "#...", "accentColor": "#..." },
  "enemyRecipe": { ... },
  "itemRecipe": { ... },
  "goalRecipe": { ... },
  "bossRecipe": { ... }
}`;

  const userPrompt = `Идея ребёнка: ${params.idea}
Нужно собрать стикер-рецепты для ролей: ${params.neededRoles.join(", ")}.
- Герой (heroRecipe): ${params.heroLabel}
- Враг (enemyRecipe): ${params.enemyLabel}
- Предмет для сбора (itemRecipe): ${params.itemLabel}
- Цель/кого спасаем (goalRecipe): ${params.goalLabel}
- Босс (bossRecipe): ${params.bossLabel}${trendNote}`;

  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
}

function resolveFallbackSvg(
  role: StickerSpriteRole,
  label: string,
  trend: TrendCharacterEntry | null,
  seed: number,
  extraEnemyLabel = ""
): string {
  if (role !== "boss" && trend?.exactPresetId && STICKER_HERO_SVGS[trend.exactPresetId]) {
    return STICKER_HERO_SVGS[trend.exactPresetId];
  }
  if (role === "boss") {
    const bossRecipe = buildBossStickerRecipe(extraEnemyLabel, label, label, seed);
    return composeStickerFromRecipe(bossRecipe, seed);
  }
  if (role === "item" && !/пончик|алмаз|звезд|монет|батаре|пицц|сундук/i.test(label)) {
    return buildProceduralStickerSvg("item", seed);
  }
  const recipe = inferStickerRecipeFromText(`${label} ${trend?.cartoonSafeBrief ?? ""}`, role, seed);
  return composeStickerFromRecipe(recipe, seed);
}

/**
 * Hybrid cartoon sticker SVG generator:
 * 1) Matches curated hand-crafted trend presets independently for hero, enemy, and goal.
 * 2) Uses v2 SQLite cache and single-turn prebuilt recipes when supplied by blueprint generation.
 * 3) Asks LLM for modular Sticker-Lego JSON recipes and renders clean thick-outlined SVG (including bossSvg).
 * 4) Falls back deterministically via 27-shape keyword recipe inference on LLM error or unsafe SVG.
 */
export async function generateStickerSprites(
  input: GenerateStickerSpritesInput
): Promise<StickerSprites> {
  const ideaTrends = findAllMatchingTrends(input.idea);
  const heroExplicitTrend = input.heroName ? findMatchingTrend(input.heroName) : null;
  const goalExplicitTrend = input.goalName ? findMatchingTrend(input.goalName) : null;
  const enemyExplicitTrend = input.enemyName ? findMatchingTrend(input.enemyName) : null;

  const heroTrend = heroExplicitTrend ?? ideaTrends[0] ?? null;
  const isRescuePrompt = /спас|освобод|найти|ищет|встрет|помоч|принцес|балерин|друг/i.test(
    input.idea
  );
  const goalTrend =
    goalExplicitTrend ??
    (isRescuePrompt ? ideaTrends.find((t) => t.id !== heroTrend?.id) ?? null : null);
  const enemyTrend =
    enemyExplicitTrend &&
    enemyExplicitTrend.id !== heroTrend?.id &&
    enemyExplicitTrend.id !== goalTrend?.id
      ? enemyExplicitTrend
      : null;

  const heroLabel = (input.heroName?.trim() || heroTrend?.displayName || "Смелый Герой").slice(0, 40);
  const enemyLabel = (input.enemyName?.trim() || enemyTrend?.displayName || "Хитрый Слайм").slice(0, 40);
  const itemLabel = (input.itemName?.trim() || "Золотая Звезда").slice(0, 40);
  const goalLabel = (input.goalName?.trim() || goalTrend?.displayName || "Портал Победы").slice(0, 40);
  const bossLabel = (input.bossName?.trim() || `Босс ${enemyLabel}`).slice(0, 40);
  const seed = input.seed ?? hashSeed(`${input.idea}:${heroLabel}:${enemyLabel}:${goalLabel}:${bossLabel}`);

  const forceSet = new Set<StickerSpriteRole>(input.forceRedrawRoles ?? []);
  const pickExactPreset = (
    role: StickerSpriteRole,
    trend: TrendCharacterEntry | null
  ): { svg: string; visualBrief?: string } | null => {
    if (forceSet.has(role)) return null;
    if (trend?.exactPresetId && STICKER_HERO_SVGS[trend.exactPresetId]) {
      return {
        svg: STICKER_HERO_SVGS[trend.exactPresetId],
        visualBrief: trend.cartoonSafeBrief.slice(0, 220),
      };
    }
    return null;
  };

  const tryComposePrebuilt = (
    role: StickerSpriteRole,
    rawRecipe: unknown,
    offset: number
  ): { svg: string; visualBrief?: string } | null => {
    if (!rawRecipe || typeof rawRecipe !== "object") return null;
    const parsed = StickerRecipeSchema.safeParse(rawRecipe);
    if (!parsed.success) return null;
    const composed = composeStickerFromRecipe(parsed.data as StickerRecipe, seed + offset);
    const checked = sanitizeStickerSvg(composed);
    if (!checked.ok) return null;
    return {
      svg: checked.svg,
      visualBrief: role === "hero" ? input.prebuiltRecipes?.visualBrief : undefined,
    };
  };

  const cachedHero =
    pickExactPreset("hero", heroTrend) ??
    (forceSet.has("hero") ? null : readCachedSvg(input.db, "hero", heroLabel)) ??
    tryComposePrebuilt("hero", input.prebuiltRecipes?.heroRecipe, 0);
  const cachedEnemy =
    pickExactPreset("enemy", enemyTrend) ??
    (forceSet.has("enemy") ? null : readCachedSvg(input.db, "enemy", enemyLabel)) ??
    tryComposePrebuilt("enemy", input.prebuiltRecipes?.enemyRecipe, 1);
  const cachedItem =
    (forceSet.has("item") ? null : readCachedSvg(input.db, "item", itemLabel)) ??
    tryComposePrebuilt("item", input.prebuiltRecipes?.itemRecipe, 2);
  const cachedGoal =
    pickExactPreset("goal", goalTrend) ??
    (forceSet.has("goal") ? null : readCachedSvg(input.db, "goal", goalLabel)) ??
    tryComposePrebuilt("goal", input.prebuiltRecipes?.goalRecipe, 3);
  const cachedBoss =
    (forceSet.has("boss") ? null : readCachedSvg(input.db, "boss", bossLabel)) ??
    tryComposePrebuilt("boss", input.prebuiltRecipes?.bossRecipe, 4);

  const neededRoles: StickerSpriteRole[] = [];
  if (!cachedHero) neededRoles.push("hero");
  if (!cachedEnemy) neededRoles.push("enemy");
  if (!cachedItem) neededRoles.push("item");
  if (!cachedGoal) neededRoles.push("goal");
  // Never trigger an extra LLM round-trip solely for boss when all 4 core roles are cached/preset
  if (!cachedBoss && (neededRoles.length > 0 || forceSet.has("boss"))) {
    neededRoles.push("boss");
  }

  let llmPayload: LlmSpriteBatchPayload | null = null;
  if (neededRoles.length > 0 && input.llmClient && !input.simulateError) {
    try {
      const messages = buildHybridRecipePrompt({
        idea: input.idea,
        heroLabel,
        enemyLabel,
        itemLabel,
        goalLabel,
        bossLabel,
        heroTrend,
        enemyTrend,
        goalTrend,
        neededRoles,
      });
      llmPayload = await input.llmClient.chatJson<LlmSpriteBatchPayload>(messages, {
        expectJson: true,
        disableReasoning: true,
        maxTokens: 1750,
        temperature: 0.45,
        simulateError: input.simulateError,
        headers: input.headers,
      });
    } catch {
      llmPayload = null;
    }
  }

  const pickSvg = (
    role: StickerSpriteRole,
    label: string,
    trend: TrendCharacterEntry | null,
    cached: { svg: string; visualBrief?: string } | null,
    rawRecipe: unknown,
    rawSvgFromLlm: string | undefined,
    offset: number
  ): string => {
    if (cached) return cached.svg;

    // 1. Modular Sticker-Lego recipe from LLM (primary clean generator)
    if (rawRecipe && typeof rawRecipe === "object") {
      const parsedRecipe = StickerRecipeSchema.safeParse(rawRecipe);
      if (parsedRecipe.success) {
        const composed = composeStickerFromRecipe(parsedRecipe.data as StickerRecipe, seed + offset);
        const checked = sanitizeStickerSvg(composed);
        if (checked.ok) {
          if (!forceSet.has(role)) {
            writeCachedSvg(
              input.db,
              role,
              label,
              checked.svg,
              role === "hero" ? llmPayload?.visualBrief ?? trend?.cartoonSafeBrief : undefined
            );
          }
          return checked.svg;
        }
      }
    }

    // 2. Legacy raw SVG fallback (sanitized & cached)
    if (rawSvgFromLlm) {
      const sanitized = sanitizeStickerSvg(rawSvgFromLlm);
      if (sanitized.ok) {
        if (!forceSet.has(role)) {
          writeCachedSvg(
            input.db,
            role,
            label,
            sanitized.svg,
            role === "hero" ? llmPayload?.visualBrief ?? trend?.cartoonSafeBrief : undefined
          );
        }
        return sanitized.svg;
      }
    }

    // 3. Deterministic Sticker-Lego inference fallback
    const fallbackText = forceSet.has(role)
      ? `${input.idea} ${label}`
      : `${label} ${trend?.cartoonSafeBrief ?? ""}`;
    const fallbackSvg = resolveFallbackSvg(
      role,
      fallbackText,
      forceSet.has(role) ? null : trend,
      seed + offset,
      enemyLabel
    );
    if (role === "boss" && !forceSet.has("boss")) {
      writeCachedSvg(input.db, role, label, fallbackSvg);
    }
    return fallbackSvg;
  };

  const heroSvg = pickSvg("hero", heroLabel, heroTrend, cachedHero, llmPayload?.heroRecipe, llmPayload?.heroSvg, 0);
  const enemySvg = pickSvg("enemy", enemyLabel, enemyTrend, cachedEnemy, llmPayload?.enemyRecipe, llmPayload?.enemySvg, 1);
  const itemSvg = pickSvg("item", itemLabel, null, cachedItem, llmPayload?.itemRecipe, llmPayload?.itemSvg, 2);
  const goalSvg = pickSvg("goal", goalLabel, goalTrend, cachedGoal, llmPayload?.goalRecipe, llmPayload?.goalSvg, 3);
  const bossSvg = pickSvg("boss", bossLabel, null, cachedBoss, llmPayload?.bossRecipe, llmPayload?.bossSvg, 4);

  const visualBrief =
    cachedHero?.visualBrief ??
    (typeof llmPayload?.visualBrief === "string" && llmPayload.visualBrief.trim().length >= 2
      ? llmPayload.visualBrief.trim().slice(0, 220)
      : heroTrend?.cartoonSafeBrief.slice(0, 220));

  return {
    heroSvg,
    enemySvg,
    itemSvg,
    goalSvg,
    bossSvg,
    heroLabel,
    enemyLabel,
    itemLabel,
    goalLabel,
    ...(visualBrief ? { visualBrief } : {}),
  };
}
