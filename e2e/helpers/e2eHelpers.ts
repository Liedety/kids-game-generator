import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import {
  STICKER_ENEMY_SVGS,
  STICKER_GOAL_SVGS,
  STICKER_HERO_SVGS,
  STICKER_ITEM_SVGS,
  StickerGameDefSchema,
  buildProceduralStickerSvg,
  type StickerAbility,
  type StickerActDef,
  type StickerBiome,
  type StickerBossPattern,
  type StickerGameDef,
  type StickerPlatform,
  type StickerPlatformerBlueprint,
  type StickerSprites,
} from "@kids-game/shared";
import {
  STICKER_BIOME_PALETTES,
  buildStickerPlatformer,
} from "../../backend/src/services/stickerPlatformerBuilder.ts";
import {
  LlmError,
  type LlmChatOptions,
  type LlmClient,
  type LlmMessage,
} from "../../backend/src/services/llmClient.ts";
import { createDbClient, type SqliteDatabase } from "../../backend/src/db/client.ts";
import {
  advanceNextAct,
  createStickerWorld,
  stepStickerWorld,
  type StickerInputState,
  type StickerWorldState,
} from "../../frontend/src/engine/stickerEngine/physics.ts";
import { renderStickerWorld } from "../../frontend/src/engine/stickerEngine/vectorRenderer.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../..");
export const APP_SQLITE_PATH = path.resolve(REPO_ROOT, "data/app.sqlite");

export const SYSTEM_AUTHOR_ID = "system-author-kids-studio";

export const EXPECTED_STARTER_SPECS: ReadonlyArray<{
  id: string;
  title: string;
  themeId: string;
  heroName: string;
  enemyLabel: string;
  itemLabel: string;
  goalLabel: string;
  ability: StickerAbility;
  difficulty: "easy" | "normal" | "hard";
  archetypes: readonly ["run" | "obby" | "tower" | "boss", "run" | "obby" | "tower" | "boss", "run" | "obby" | "tower" | "boss"];
  biomes: readonly [StickerBiome, StickerBiome, StickerBiome];
  bossName?: string;
  bossPattern?: StickerBossPattern;
}> = [
  {
    id: "sample-sticker-shark-sneakers",
    title: "Супер-Акула в кроссовках",
    themeId: "space",
    heroName: "Акула в кроссовках",
    enemyLabel: "Краб-дрон",
    itemLabel: "Золотая звезда",
    goalLabel: "Небесный портал",
    ability: "double_jump",
    difficulty: "normal",
    archetypes: ["run", "obby", "boss"],
    biomes: ["sky", "underwater", "sky"],
    bossName: "Мега-Краб",
    bossPattern: "hop",
  },
  {
    id: "sample-sticker-capybara-ninja",
    title: "Капибара-Ниндзя и Мандарины",
    themeId: "magic-forest",
    heroName: "Капибара-Ниндзя",
    enemyLabel: "Оса-бот",
    itemLabel: "Мандарин",
    goalLabel: "Ворота храма",
    ability: "dash",
    difficulty: "normal",
    archetypes: ["run", "tower", "boss"],
    biomes: ["forest", "desert", "forest"],
    bossName: "Королева Ос",
    bossPattern: "swoop",
  },
  {
    id: "sample-sticker-block-crafter",
    title: "Блок-Крафтер: Алмазная Башня",
    themeId: "pirates",
    heroName: "Блочный Крафтер",
    enemyLabel: "Блок-Слайм",
    itemLabel: "Алмаз",
    goalLabel: "Сундук",
    ability: "double_jump",
    difficulty: "normal",
    archetypes: ["tower", "obby", "boss"],
    biomes: ["castle", "snow", "castle"],
    bossName: "Король Слаймов",
    bossPattern: "shoot",
  },
  {
    id: "sample-sticker-space-cat",
    title: "Космо-Кот: Орбита",
    themeId: "space",
    heroName: "Кибер-Кот",
    enemyLabel: "Летающая тарелка",
    itemLabel: "Батарейка",
    goalLabel: "Ракета",
    ability: "shoot",
    difficulty: "normal",
    archetypes: ["run", "obby", "boss"],
    biomes: ["space", "space", "space"],
    bossName: "Командир НЛО",
    bossPattern: "laser",
  },
  {
    id: "sample-sticker-candy-unicorn",
    title: "Единорог и Страна Пончиков",
    themeId: "magic-forest",
    heroName: "Конфетный Единорог",
    enemyLabel: "Сладкий призрак",
    itemLabel: "Пончик",
    goalLabel: "Золотой кубок",
    ability: "double_jump",
    difficulty: "easy",
    archetypes: ["obby", "run", "tower"],
    biomes: ["candy", "candy", "candy"],
  },
  {
    id: "sample-sticker-pirate-fox",
    title: "Лис-Пират: Золотой Флаг",
    themeId: "pirates",
    heroName: "Лис-Пират",
    enemyLabel: "Каменный голем",
    itemLabel: "Дублон",
    goalLabel: "Флаг победы",
    ability: "dash",
    difficulty: "normal",
    archetypes: ["run", "tower", "boss"],
    biomes: ["desert", "desert", "castle"],
    bossName: "Главный Голем",
    bossPattern: "charge",
  },
];

export const PRESERVED_DOCS = [
  "docs/backend-code-review.md",
  "docs/code-review-main-5a00c61.md",
  "docs/code-review-main-6b034d8.md",
  "docs/code-review-main-7cfc745.md",
  "docs/pre-demo-checklist.md",
  "docs/spec-arcade-shelf.md",
] as const;

export const IDLE_INPUT: StickerInputState = {
  moveX: 0,
  moveY: 0,
  diveHeld: false,
  jumpHeld: false,
  jumpPressed: false,
  abilityPressed: false,
};

export function makeMinimalSprites(): StickerSprites {
  return {
    heroSvg: STICKER_HERO_SVGS.shark_sneakers,
    enemySvg: STICKER_ENEMY_SVGS.crab_drone,
    itemSvg: STICKER_ITEM_SVGS.gold_star,
    goalSvg: STICKER_GOAL_SVGS.portal,
    bossSvg: buildProceduralStickerSvg("boss", "Мега-Краб"),
    heroLabel: "Герой",
    enemyLabel: "Враг",
    itemLabel: "Звезда",
    goalLabel: "Портал",
    visualBrief: "Голубой герой в кроссовках на белой подошве",
  };
}

export function makeSyntheticAct(
  overrides: Partial<StickerActDef> & { index?: 0 | 1 | 2; biome?: StickerBiome } = {}
): StickerActDef {
  const biome = overrides.biome ?? "sky";
  const pal = STICKER_BIOME_PALETTES[biome];
  return {
    index: overrides.index ?? 0,
    title: overrides.title ?? "Тестовый акт",
    introLine: overrides.introLine ?? "Вперёд к финишу!",
    archetype: overrides.archetype ?? "run",
    biome,
    skyTop: overrides.skyTop ?? pal.skyTop,
    skyBottom: overrides.skyBottom ?? pal.skyBottom,
    groundTop: overrides.groundTop ?? pal.groundTop,
    groundBody: overrides.groundBody ?? pal.groundBody,
    platColor: overrides.platColor ?? pal.platColor,
    worldWidth: overrides.worldWidth ?? 1600,
    worldHeight: overrides.worldHeight ?? 480,
    spawn: overrides.spawn ?? { x: 80, y: 360 },
    goal: overrides.goal ?? { x: 1460, y: 356 },
    platforms: overrides.platforms ?? [
      { id: "g1", x: 0, y: 420, w: 720, h: 60, kind: "solid" },
      { id: "p1", x: 780, y: 360, w: 180, h: 22, kind: "solid" },
      { id: "g2", x: 1020, y: 420, w: 580, h: 60, kind: "solid" },
    ],
    hazards: overrides.hazards ?? [],
    enemies: overrides.enemies ?? [],
    items: overrides.items ?? [{ id: "i1", x: 240, y: 380 }],
    checkpoints: overrides.checkpoints ?? [],
    ...(overrides.updrafts ? { updrafts: overrides.updrafts } : {}),
    ...(overrides.keys ? { keys: overrides.keys } : {}),
    ...(overrides.switches ? { switches: overrides.switches } : {}),
    ...(overrides.chests ? { chests: overrides.chests } : {}),
    ...(overrides.traps ? { traps: overrides.traps } : {}),
    ...(overrides.boss ? { boss: overrides.boss } : {}),
    ...(overrides.twist ? { twist: overrides.twist } : {}),
    ...(overrides.storyBubble ? { storyBubble: overrides.storyBubble } : {}),
    ...(overrides.meteors !== undefined ? { meteors: overrides.meteors } : {}),
  };
}

export function makeSyntheticGame(overrides: Partial<StickerGameDef> = {}): StickerGameDef {
  const act0 = overrides.acts?.[0] ?? makeSyntheticAct({ index: 0 });
  const act1 = overrides.acts?.[1] ?? makeSyntheticAct({ index: 1 });
  const act2 = overrides.acts?.[2] ?? makeSyntheticAct({ index: 2 });
  return StickerGameDefSchema.parse({
    version: 2,
    heroName: overrides.heroName ?? "Тестовый Герой",
    ability: overrides.ability ?? "dash",
    speed: overrides.speed ?? 260,
    jumpPower: overrides.jumpPower ?? 545,
    gravity: overrides.gravity ?? 1320,
    ...(overrides.heroScale !== undefined ? { heroScale: overrides.heroScale } : {}),
    ...(overrides.levelSeed !== undefined ? { levelSeed: overrides.levelSeed } : {}),
    ...(overrides.twist ? { twist: overrides.twist } : {}),
    ...(overrides.ambient ? { ambient: overrides.ambient } : {}),
    lives: overrides.lives ?? 3,
    victoryLine: overrides.victoryLine ?? "Ура, победа!",
    sprites: overrides.sprites ?? makeMinimalSprites(),
    acts: [act0, act1, act2],
  });
}

export function makeMinimalBlueprint(
  overrides: Partial<StickerPlatformerBlueprint> = {}
): StickerPlatformerBlueprint {
  const acts = overrides.acts ?? [
    {
      title: "Радужная тропа",
      introLine: "Беги вперёд и прыгай по платформам!",
      archetype: "run",
      biome: "sky",
      twist: "classic",
      enemyCount: 3,
      itemCount: 8,
      hasBounce: true,
      hasMoving: false,
      hasCrumbling: false,
      hasBreakables: true,
      hasSwitches: true,
      hasChests: true,
      hasTraps: false,
    },
    {
      title: "Небесное обби",
      introLine: "Отталкивайся от стен и круши ящики!",
      archetype: "obby",
      biome: "forest",
      twist: "classic",
      enemyCount: 3,
      itemCount: 8,
      hasBounce: true,
      hasMoving: true,
      hasCrumbling: true,
      hasBreakables: true,
      hasSwitches: true,
      hasChests: true,
      hasTraps: true,
    },
    {
      title: "Башня героя",
      introLine: "Поднимись на самую вершину!",
      archetype: "tower",
      biome: "castle",
      twist: "classic",
      enemyCount: 3,
      itemCount: 8,
      hasBounce: true,
      hasMoving: true,
      hasCrumbling: false,
      hasBreakables: true,
      hasSwitches: true,
      hasChests: true,
      hasTraps: true,
    },
  ];
  return {
    title: overrides.title ?? "Приключение Тест-Героя",
    summary: overrides.summary ?? "Весёлое платформер-приключение по трём актам.",
    victoryLine: overrides.victoryLine ?? "Победа! Все звёзды собраны!",
    heroName: overrides.heroName ?? "Синий Кот",
    enemyName: overrides.enemyName ?? "Хитрый Краб",
    itemName: overrides.itemName ?? "Звезда",
    goalName: overrides.goalName ?? "Портал",
    themeId: overrides.themeId ?? "custom",
    ability: overrides.ability ?? "double_jump",
    difficulty: overrides.difficulty ?? "normal",
    ...(overrides.ambient ? { ambient: overrides.ambient } : {}),
    ...(overrides.heroScale !== undefined ? { heroScale: overrides.heroScale } : {}),
    ...(overrides.speed !== undefined ? { speed: overrides.speed } : {}),
    ...(overrides.jumpPower !== undefined ? { jumpPower: overrides.jumpPower } : {}),
    ...(overrides.gravity !== undefined ? { gravity: overrides.gravity } : {}),
    acts,
  };
}

export function makeMockLlmClient(
  chatJsonImpl?: <T = unknown>(
    messages: LlmMessage[],
    options?: LlmChatOptions
  ) => Promise<T>
): LlmClient {
  return {
    config: {
      baseUrl: "http://localhost:11434/v1",
      apiKey: "",
      model: "test-offline-model",
      timeoutMs: 5000,
      maxRetries: 0,
      allowTestHeaders: false,
    },
    chatJson:
      chatJsonImpl ??
      (async () => {
        throw new LlmError("LLM_NETWORK_ERROR", "Offline mock LLM", true);
      }),
  } as unknown as LlmClient;
}

export interface RecordedCanvasCall {
  op: string;
  args: unknown[];
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  globalAlpha: number;
  beforeWorldTranslate: boolean;
}

export interface CanvasSpy {
  ctx: CanvasRenderingContext2D;
  calls: RecordedCanvasCall[];
  texts: string[];
  filterAccessed: boolean;
  worldTranslateSeen: boolean;
  nonFiniteArgs: Array<{ op: string; args: unknown[] }>;
  getBackgroundCalls: () => RecordedCanvasCall[];
  getBackgroundDecorCalls: () => RecordedCanvasCall[];
  reset: () => void;
}

export function createCanvasSpy(options?: {
  throwOnFilter?: boolean;
  expectedWorldTranslateX?: number;
}): CanvasSpy {
  const throwOnFilter = options?.throwOnFilter ?? true;
  const calls: RecordedCanvasCall[] = [];
  const texts: string[] = [];
  const nonFiniteArgs: Array<{ op: string; args: unknown[] }> = [];
  let filterAccessed = false;
  let worldTranslateSeen = false;
  let skyRectSeen = false;

  const state = {
    fillStyle: "#000000" as unknown,
    strokeStyle: "#000000" as unknown,
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    lineDashOffset: 0,
    globalAlpha: 1,
    font: "10px sans-serif",
    textAlign: "start",
  };
  const stack: Array<typeof state> = [];

  const mockGrad = { addColorStop: () => {} };

  const record = (op: string, args: unknown[]) => {
    for (const a of args) {
      if (typeof a === "number" && !Number.isFinite(a)) {
        nonFiniteArgs.push({ op, args: [...args] });
      }
    }
    if (op === "translate" && args.length >= 2) {
      const tx = Number(args[0]);
      if (
        options?.expectedWorldTranslateX !== undefined
          ? Math.abs(tx - options.expectedWorldTranslateX) < 0.75
          : skyRectSeen && !worldTranslateSeen && Math.abs(tx) > 0.5
      ) {
        worldTranslateSeen = true;
      }
    }
    if (op === "fillRect" && !skyRectSeen && args.length === 4 && args[0] === 0 && args[1] === 0) {
      skyRectSeen = true;
    }
    calls.push({
      op,
      args: [...args],
      fillStyle: state.fillStyle,
      strokeStyle: state.strokeStyle,
      lineWidth: state.lineWidth,
      globalAlpha: state.globalAlpha,
      beforeWorldTranslate: !worldTranslateSeen,
    });
  };

  const base: Record<string, unknown> = {
    measureText: (txt: string) => ({ width: txt.length * 7 }),
    createLinearGradient: (...args: unknown[]) => {
      record("createLinearGradient", args);
      return mockGrad;
    },
    createRadialGradient: (...args: unknown[]) => {
      record("createRadialGradient", args);
      return mockGrad;
    },
    save: () => {
      stack.push({ ...state });
      record("save", []);
    },
    restore: () => {
      const prev = stack.pop();
      if (prev) Object.assign(state, prev);
      record("restore", []);
    },
    fillText: (txt: string, ...rest: unknown[]) => {
      texts.push(String(txt));
      record("fillText", [txt, ...rest]);
    },
    strokeText: (txt: string, ...rest: unknown[]) => {
      texts.push(String(txt));
      record("strokeText", [txt, ...rest]);
    },
  };

  for (const method of [
    "scale",
    "translate",
    "rotate",
    "beginPath",
    "closePath",
    "moveTo",
    "lineTo",
    "quadraticCurveTo",
    "bezierCurveTo",
    "arc",
    "ellipse",
    "rect",
    "fill",
    "stroke",
    "fillRect",
    "strokeRect",
    "clearRect",
    "drawImage",
    "setLineDash",
    "clip",
  ]) {
    base[method] = (...args: unknown[]) => {
      record(method, args);
    };
  }

  const ctx = new Proxy(base, {
    get(target, prop) {
      if (prop === "filter") {
        filterAccessed = true;
        if (throwOnFilter) {
          throw new Error("ctx.filter must not be accessed");
        }
        return "none";
      }
      if (prop in state) {
        return (state as Record<PropertyKey, unknown>)[prop];
      }
      if (prop in target) {
        return target[prop as string];
      }
      return (...args: unknown[]) => {
        record(String(prop), args);
      };
    },
    set(target, prop, value) {
      if (prop === "filter") {
        filterAccessed = true;
        if (throwOnFilter) {
          throw new Error("ctx.filter must not be set");
        }
        return true;
      }
      if (prop in state) {
        (state as Record<PropertyKey, unknown>)[prop] = value;
        return true;
      }
      target[prop as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    calls,
    texts,
    get filterAccessed() {
      return filterAccessed;
    },
    get worldTranslateSeen() {
      return worldTranslateSeen;
    },
    nonFiniteArgs,
    getBackgroundCalls: () => calls.filter((c) => c.beforeWorldTranslate),
    getBackgroundDecorCalls: () => {
      const bg = calls.filter((c) => c.beforeWorldTranslate);
      // Skip initial scale + sky fillRect
      const skyIdx = bg.findIndex((c) => c.op === "fillRect" && c.args[0] === 0 && c.args[1] === 0);
      const afterSky = skyIdx >= 0 ? bg.slice(skyIdx + 1) : bg;
      // Skip drawCloudsAndHills (outer save..restore block ending after 2nd hill fill)
      const hillsStart = afterSky.findIndex((c) => c.op === "save");
      if (hillsStart < 0) return [];
      let depth = 0;
      let hillsEnd = -1;
      for (let i = hillsStart; i < afterSky.length; i += 1) {
        if (afterSky[i]!.op === "save") depth += 1;
        else if (afterSky[i]!.op === "restore") {
          depth -= 1;
          if (depth === 0) {
            hillsEnd = i;
            break;
          }
        }
      }
      if (hillsEnd < 0) return [];
      const postHills = afterSky.slice(hillsEnd + 1);
      // drawBiomeDecor wraps its drawing in a balanced save..restore block;
      // the trailing ctx.save() before ctx.translate has no matching restore before worldTranslate.
      const decorStart = postHills.findIndex((c) => c.op === "save");
      if (decorStart < 0) {
        return postHills.filter((c) => c.op !== "save" && c.op !== "restore");
      }
      let dDepth = 0;
      let decorEnd = -1;
      for (let i = decorStart; i < postHills.length; i += 1) {
        if (postHills[i]!.op === "save") dDepth += 1;
        else if (postHills[i]!.op === "restore") {
          dDepth -= 1;
          if (dDepth === 0) {
            decorEnd = i;
            break;
          }
        }
      }
      if (decorEnd >= 0) {
        return postHills.slice(decorStart + 1, decorEnd);
      }
      return postHills.filter((c) => c.op !== "save" && c.op !== "restore");
    },
    reset: () => {
      calls.length = 0;
      texts.length = 0;
      nonFiniteArgs.length = 0;
      filterAccessed = false;
      worldTranslateSeen = false;
      skyRectSeen = false;
      stack.length = 0;
      state.fillStyle = "#000000";
      state.strokeStyle = "#000000";
      state.lineWidth = 1;
      state.globalAlpha = 1;
    },
  };
}

export function isBossVerticalPillar(plat: StickerPlatform): boolean {
  return plat.kind === "solid" && plat.h >= 60 && plat.w <= 130;
}

export function findBossVerticalPillars(act: StickerActDef): StickerPlatform[] {
  return act.platforms.filter(isBossVerticalPillar);
}

/**
 * Detects clusters of >= 3 non-ground solid platforms (h < 40) stacked in a vertical column
 * with >= 65% X overlap and tight vertical spacing (<= 95px), matching the R2 stacked-column bug.
 */
export function findVerticalColumnStacks(
  platforms: readonly StickerPlatform[]
): StickerPlatform[][] {
  const candidates = platforms.filter((p) => p.kind === "solid" && p.h < 40);
  const visited = new Set<string>();
  const stacks: StickerPlatform[][] = [];

  const isTightlyStacked = (a: StickerPlatform, b: StickerPlatform): boolean => {
    const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const minW = Math.min(a.w, b.w);
    if (overlapX < minW * 0.65) return false;
    const gapY = Math.abs(a.y - b.y);
    return gapY <= 95;
  };

  for (const seed of candidates) {
    if (visited.has(seed.id)) continue;
    const cluster: StickerPlatform[] = [seed];
    visited.add(seed.id);
    const queue: StickerPlatform[] = [seed];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const other of candidates) {
        if (visited.has(other.id)) continue;
        if (isTightlyStacked(curr, other)) {
          visited.add(other.id);
          cluster.push(other);
          queue.push(other);
        }
      }
    }
    if (cluster.length >= 3) {
      cluster.sort((a, b) => a.y - b.y);
      stacks.push(cluster);
    }
  }
  return stacks;
}

export function hasMandatoryParkour(act: StickerActDef): boolean {
  const hasTallWall = act.platforms.some((p) => p.kind === "solid" && p.h >= 60 && p.w <= 130);
  const hasBreakable = act.platforms.some((p) => p.kind === "breakable");
  const hasBounce = act.platforms.some((p) => p.kind === "bounce");
  const hasBoost = act.platforms.some((p) => p.kind === "boost");
  const hasUpdraft = (act.updrafts?.length ?? 0) > 0;
  const hasSwitchBridge =
    (act.switches?.length ?? 0) > 0 && act.platforms.some((p) => p.kind === "bridge");
  return hasTallWall || hasBreakable || hasBounce || hasBoost || hasUpdraft || hasSwitchBridge;
}

export function canReachGoalByFlatWalking(
  act: StickerActDef,
  game: StickerGameDef,
  maxFrames = 600
): boolean {
  const testGame: StickerGameDef = {
    ...game,
    acts: [act, act, act],
  };
  const world = createStickerWorld(testGame);
  for (let i = 0; i < maxFrames; i += 1) {
    stepStickerWorld(
      world,
      {
        moveX: 1,
        moveY: 0,
        diveHeld: false,
        jumpHeld: false,
        jumpPressed: false,
        abilityPressed: false,
      },
      0.016
    );
    if (world.status === "act_clear" || world.status === "victory") {
      return true;
    }
    if (world.status === "gameover") {
      return false;
    }
  }
  return false;
}

export function findSeedsCoveringModulo5(
  biome: StickerBiome,
  actIndex: 0 | 1 | 2
): Record<0 | 1 | 2 | 3 | 4, number> {
  const bias = biome.charCodeAt(0) + biome.length;
  const result: Partial<Record<0 | 1 | 2 | 3 | 4, number>> = {};
  for (let s = 1; s < 50; s += 1) {
    const v = (Math.abs(s + bias + actIndex) % 5) as 0 | 1 | 2 | 3 | 4;
    if (result[v] === undefined) {
      result[v] = s;
    }
    if (Object.keys(result).length === 5) break;
  }
  return result as Record<0 | 1 | 2 | 3 | 4, number>;
}

export function findTowerSeedsCoveringModulo5(
  biome: StickerBiome,
  actIndex: 0 | 1 | 2
): Record<0 | 1 | 2 | 3 | 4, number> {
  const bias = biome.charCodeAt(0);
  const result: Partial<Record<0 | 1 | 2 | 3 | 4, number>> = {};
  for (let s = 1; s < 50; s += 1) {
    const v = (Math.abs(s + actIndex + bias) % 5) as 0 | 1 | 2 | 3 | 4;
    if (result[v] === undefined) {
      result[v] = s;
    }
    if (Object.keys(result).length === 5) break;
  }
  return result as Record<0 | 1 | 2 | 3 | 4, number>;
}

export function openAppSqliteReadOnly(): Database.Database {
  return new Database(APP_SQLITE_PATH, { readonly: true, fileMustExist: true });
}

export async function withAppSqliteCopy<T>(
  fn: (copyDb: SqliteDatabase, tempPath: string) => Promise<T> | T
): Promise<T> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kids-game-e2e-"));
  const tempSqlite = path.join(tempDir, "app-copy.sqlite");
  const roDb = openAppSqliteReadOnly();
  let copyDb: SqliteDatabase | null = null;
  try {
    await roDb.backup(tempSqlite);
    roDb.close();
    copyDb = createDbClient(tempSqlite);
    return await fn(copyDb, tempSqlite);
  } finally {
    try {
      copyDb?.close();
    } catch {
      // ignore close errors during cleanup
    }
    try {
      if (roDb.open) roDb.close();
    } catch {
      // ignore
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export function parseRgbaAlpha(style: unknown): number | null {
  if (typeof style !== "string") return null;
  const m = style.match(/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9.]+)\s*\)/i);
  if (!m) return null;
  return Number(m[1]);
}

export function collectFilesRecursive(
  dir: string,
  extPattern: RegExp,
  excludeDirs: Set<string> = new Set(["node_modules", "dist", "build", ".git", "coverage"])
): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (excludeDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFilesRecursive(full, extPattern, excludeDirs));
    } else if (extPattern.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

export const BACKDROP_FILTER_DECL_REGEX = /(?:-webkit-)?backdrop-filter\s*:/i;

export function assertWorldHasNoNaN(world: StickerWorldState): void {
  const nums = [
    world.player.x,
    world.player.y,
    world.player.vx,
    world.player.vy,
    world.cameraX,
    world.cameraY,
    world.lavaY,
    world.chaseX,
  ];
  for (const n of nums) {
    if (!Number.isFinite(n)) {
      throw new Error(`Non-finite world coordinate/velocity detected: ${n}`);
    }
  }
  if (world.boss) {
    for (const n of [world.boss.x, world.boss.y, world.boss.vx, world.boss.vy, world.boss.hp]) {
      if (!Number.isFinite(n)) {
        throw new Error(`Non-finite boss value detected: ${n}`);
      }
    }
  }
}

/**
 * Steps a StickerWorldState through its boss fight strictly via StickerInputState
 * until boss is defeated (act_clear / victory) or maxFrames expires.
 * Never mutates world.player.x/y, world.boss.hp, or world.status directly.
 */
export function runBossFightBot(
  world: StickerWorldState,
  maxFrames = 3200,
  dt = 0.016
): { cleared: boolean; frames: number; observedPhase2: boolean } {
  let observedPhase2 = false;
  let prevAbility = false;

  for (let frame = 0; frame < maxFrames; frame += 1) {
    if (world.status === "act_clear" || world.status === "victory") {
      return { cleared: true, frames: frame, observedPhase2 };
    }
    if (world.status === "gameover") {
      return { cleared: false, frames: frame, observedPhase2 };
    }
    if (!world.boss) {
      return { cleared: false, frames: frame, observedPhase2 };
    }
    if (world.boss.phase === 2) {
      observedPhase2 = true;
    }

    const p = world.player;
    const b = world.boss;
    const pCx = p.x + p.w / 2;
    const bCx = b.x + b.w / 2;
    const dx = bCx - pCx;

    const bouncePad = world.platforms.find((pl) => pl.kind === "bounce");
    const wantBounce =
      b.y < 300 && bouncePad && Math.abs(pCx - (bouncePad.curX + bouncePad.w / 2)) < 260;

    let targetX = bCx;
    if (!b.alive) {
      targetX = world.act.goal.x + 12;
    } else if (wantBounce && bouncePad && p.y + p.h > b.y + 10) {
      targetX = bouncePad.curX + bouncePad.w / 2;
    }

    // Avoid standing directly on active hazard column or moving shockwave
    const pCy = p.y + p.h / 2;
    const activeDanger = world.bossHazards.find(
      (h) =>
        h.warnTimer <= 0.3 &&
        pCx >= h.x - 24 &&
        pCx <= h.x + h.w + 24 &&
        p.y + p.h >= h.y - 24
    );
    const incomingProj = world.projectiles.find(
      (pr) =>
        !pr.fromPlayer &&
        Math.abs(pr.y - pCy) < 46 &&
        Math.abs(pr.x - pCx) < 120 &&
        ((pr.vx >= 0 && pr.x <= pCx + 12) || (pr.vx < 0 && pr.x >= pCx - 12))
    );
    const bossInvuln = b.invulnTimer > 0 || b.shieldFlash > 0;
    const aboveBoss = p.y + p.h <= b.y + 18;
    const alignedOverBoss = Math.abs(dx) < b.w * 0.85;
    const diveHeld = Boolean(b.alive && !bossInvuln && aboveBoss && alignedOverBoss && !p.onGround);

    let moveX = targetX > pCx + 8 ? 1 : targetX < pCx - 8 ? -1 : 0;
    if (activeDanger) {
      moveX = pCx < activeDanger.x + activeDanger.w / 2 ? -1 : 1;
    } else if (bossInvuln && Math.abs(dx) < 140) {
      moveX = pCx < bCx ? -1 : 1;
    } else if (diveHeld && Math.abs(dx) < b.w * 0.4) {
      moveX = 0;
    } else if (b.alive && b.stunTimer <= 0 && Math.abs(dx) < 68 && p.y + p.h > b.y + 8) {
      moveX = pCx < bCx ? -1 : 1;
    }

    const standingPlat = p.onGround && p.standingPlatformId
      ? world.platforms.find((pl) => pl.id === p.standingPlatformId)
      : undefined;
    const nearEdge = Boolean(
      standingPlat &&
        ((moveX > 0 && p.x + p.w >= standingPlat.curX + standingPlat.w - 22) ||
          (moveX < 0 && p.x <= standingPlat.curX + 22))
    );
    const wantGroundJump =
      b.alive &&
      p.onGround &&
      ((!bossInvuln && Math.abs(dx) < 240) ||
        Boolean(activeDanger) ||
        Boolean(incomingProj) ||
        nearEdge ||
        p.wallSlideDir !== 0);
    const wantAirJump =
      b.alive &&
      !p.onGround &&
      p.vy > 15 &&
      p.airJumpsUsed === 0 &&
      ((b.pattern !== "hop" && p.y + p.h > b.y - 6 && Math.abs(dx) < 88) ||
        ((p.y > b.y - 45 || Boolean(activeDanger) || Boolean(incomingProj)) && frame % 6 === 0));

    const jumpPressed = wantGroundJump || wantAirJump;
    const jumpHeld = (jumpPressed || (!p.onGround && p.vy < 0)) && !diveHeld;

    const shouldShootOrDash =
      b.alive &&
      p.abilityCooldown <= 0 &&
      ((world.game.ability === "shoot" && Math.abs(p.y - b.y) < 90) ||
        (b.stunTimer > 0 && Math.abs(dx) < 200 && p.onGround) ||
        ((Boolean(activeDanger) || Boolean(incomingProj)) && world.game.ability === "dash"));
    const abilityPressed = shouldShootOrDash && !prevAbility;

    prevAbility = shouldShootOrDash;

    stepStickerWorld(
      world,
      {
        moveX,
        moveY: diveHeld ? 1 : 0,
        diveHeld,
        jumpHeld,
        jumpPressed,
        abilityPressed,
      },
      dt
    );
    assertWorldHasNoNaN(world);
  }

  return {
    cleared: world.status === "act_clear" || world.status === "victory",
    frames: maxFrames,
    observedPhase2,
  };
}

/**
 * Navigates non-boss acts (run, obby, tower) strictly via StickerInputState
 * using platform reachability waypoints, keys, switches, bounce pads, and wall-jumps.
 * Never mutates world coordinates or status directly.
 */
export function runActTraversalBot(
  world: StickerWorldState,
  maxFrames = 2400,
  dt = 0.016
): { cleared: boolean; frames: number; usedParkourAction: boolean; debug?: string } {
  let usedParkourAction = false;
  let prevAbility = false;
  let stuckFrames = 0;
  let lastX = world.player.x;
  let lastY = world.player.y;
  let lastGroundedIdx = -1;
  let chimneyLastWall: -1 | 0 | 1 = 0;
  let bouncedOffPadId: string | null = null;

  const isPlatActive = (p: (typeof world.platforms)[number]): boolean => {
    if (p.kind === "bridge" && !p.bridgeOpen) return false;
    if (p.kind === "breakable" && p.broken) return false;
    return true;
  };

  const findHostIdxForPad = (padIdx: number): number => {
    const pad = world.platforms[padIdx];
    if (!pad || (pad.kind !== "bounce" && pad.kind !== "boost")) return padIdx;
    const hostIdx = world.platforms.findIndex(
      (h, idx) =>
        idx !== padIdx &&
        isPlatActive(h) &&
        h.kind !== "bounce" &&
        h.kind !== "boost" &&
        h.kind !== "qblock" &&
        pad.curX + pad.w >= h.curX - 16 &&
        pad.curX <= h.curX + h.w + 16 &&
        Math.abs(pad.curY + pad.h - h.curY) <= 24
    );
    return hostIdx >= 0 ? hostIdx : padIdx;
  };

  const isPlatBlockedAbove = (p: (typeof world.platforms)[number]): boolean =>
    p.kind === "solid" &&
    world.platforms.some(
      (o) =>
        o.id !== p.id &&
        o.kind === "solid" &&
        o.curX <= p.curX + 12 &&
        o.curX + o.w >= p.curX + p.w - 12 &&
        o.curY + o.h <= p.curY + 4 &&
        p.curY - (o.curY + o.h) < 38
    );

  const isOverlayPad = (idx: number): boolean => findHostIdxForPad(idx) !== idx;

  const platSpanX = (p: (typeof world.platforms)[number]): { left: number; right: number } => {
    if (p.kind === "moving" && p.moveAxis === "x") {
      const r = p.moveRange ?? 60;
      return { left: p.baseX - r, right: p.baseX + p.w + r };
    }
    return { left: p.curX, right: p.curX + p.w };
  };

  const platSpanY = (p: (typeof world.platforms)[number]): { minY: number; maxY: number } => {
    if (p.kind === "moving" && p.moveAxis === "y") {
      const r = p.moveRange ?? 48;
      return { minY: p.baseY - r, maxY: p.baseY + r };
    }
    return { minY: p.curY, maxY: p.curY };
  };

  const horizGapBounds = (
    ax: { left: number; right: number },
    bx: { left: number; right: number }
  ): number => {
    if (bx.right < ax.left) return ax.left - bx.right;
    if (bx.left > ax.right) return bx.left - ax.right;
    return 0;
  };

  const findPlatformUnder = (x: number, bottomY: number): number => {
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < world.platforms.length; i += 1) {
      const p = world.platforms[i]!;
      if (!isPlatActive(p) || p.kind === "qblock" || isOverlayPad(i)) continue;
      if (x + 28 >= p.curX && x - 28 <= p.curX + p.w && p.curY >= bottomY - 36) {
        const dy = Math.abs(p.curY - bottomY);
        if (dy <= 145 && dy < bestDist) {
          bestDist = dy;
          best = i;
        }
      }
    }
    if (best !== -1) return best;
    for (let i = 0; i < world.platforms.length; i += 1) {
      const p = world.platforms[i]!;
      if (!isPlatActive(p) || p.kind === "qblock" || isOverlayPad(i)) continue;
      const dyPenalty = p.curY < bottomY - 36 ? 260 : 0;
      const dist = Math.hypot(p.curX + p.w / 2 - x, p.curY - bottomY) + dyPenalty;
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    return best;
  };

  const findUpdraftBetween = (
    a: (typeof world.platforms)[number],
    b: (typeof world.platforms)[number]
  ) => {
    const ax = platSpanX(a);
    const bx = platSpanX(b);
    const ay = platSpanY(a);
    const by = platSpanY(b);
    const movingRight = bx.left > ax.right;
    const movingLeft = bx.right < ax.left;
    return world.updrafts.find((up) => {
      if (movingRight && (up.x + up.w < ax.right - 24 || up.x > bx.left + 24)) return false;
      if (movingLeft && (up.x > ax.left + 24 || up.x + up.w < bx.right - 24)) return false;
      const gapToUp =
        up.x + up.w < ax.left
          ? ax.left - (up.x + up.w)
          : up.x > ax.right
            ? up.x - ax.right
            : 0;
      const upToTarget =
        bx.right < up.x
          ? up.x - bx.right
          : bx.left > up.x + up.w
            ? bx.left - (up.x + up.w)
            : 0;
      return (
        gapToUp <= 135 &&
        upToTarget <= 145 &&
        ay.minY <= up.y + up.h + 65 &&
        by.maxY >= up.y - 90
      );
    });
  };

  const getBounceOn = (a: (typeof world.platforms)[number]) => {
    if (a.kind === "bounce") return a;
    return world.platforms.find(
      (bp) =>
        bp.id !== a.id &&
        bp.kind === "bounce" &&
        !bp.broken &&
        bp.curX + bp.w >= a.curX - 16 &&
        bp.curX <= a.curX + a.w + 16 &&
        Math.abs(bp.curY + bp.h - a.curY) <= 24
    );
  };

  const getBoostOn = (a: (typeof world.platforms)[number]) => {
    if (a.kind === "boost") return a;
    return world.platforms.find(
      (bp) =>
        bp.id !== a.id &&
        bp.kind === "boost" &&
        !bp.broken &&
        bp.curX + bp.w >= a.curX - 16 &&
        bp.curX <= a.curX + a.w + 16 &&
        Math.abs(bp.curY + bp.h - a.curY) <= 24
    );
  };

  const nextPathSteps = (startIdx: number, goalIdx: number): [number, number] => {
    if (startIdx < 0 || goalIdx < 0 || startIdx === goalIdx) return [goalIdx, -1];
    const n = world.platforms.length;
    const dist = new Float64Array(n).fill(Infinity);
    const parent = new Int32Array(n).fill(-1);
    const used = new Uint8Array(n);
    dist[startIdx] = 0;

    const g =
      (world.act.twist ?? world.game.twist) === "low_gravity"
        ? Math.max(840, world.game.gravity * 0.72)
        : world.game.gravity;
    const jumpApex = (world.game.jumpPower * world.game.jumpPower) / (2 * g);
    const djScale = world.game.ability === "double_jump" ? 0.96 : 0.9;
    const djApex = ((world.game.jumpPower * djScale) ** 2) / (2 * g);
    const singleMaxRise = jumpApex * 1.08;
    const doubleMaxRise = (jumpApex + djApex) * 0.9;
    const isChaos = (world.act.twist ?? world.game.twist) === "trampoline_chaos";
    const bounceMaxRise = isChaos ? 275 : 230;

    for (let iter = 0; iter < n; iter += 1) {
      let u = -1;
      let bestD = Infinity;
      for (let i = 0; i < n; i += 1) {
        if (!used[i] && dist[i]! < bestD) {
          bestD = dist[i]!;
          u = i;
        }
      }
      if (u === -1 || u === goalIdx) break;
      used[u] = 1;
      const a = world.platforms[u]!;
      const ax = platSpanX(a);
      const ay = platSpanY(a);
      const hasBounceA = Boolean(getBounceOn(a));
      const hasBoostA = Boolean(getBoostOn(a));
      const canDashJump = world.game.ability !== "shoot" && a.w >= 90;
      const isWallA = a.kind === "solid" && a.h >= 60 && a.w <= 130;

      for (let v = 0; v < n; v += 1) {
        if (used[v] || v === u) continue;
        const b = world.platforms[v]!;
        if (!isPlatActive(b) || isOverlayPad(v)) continue;
        if (b.kind === "qblock" && v !== goalIdx) continue;
        if (v !== goalIdx && isPlatBlockedAbove(b)) continue;

        const bx = platSpanX(b);
        const by = platSpanY(b);
        const gap = horizGapBounds(ax, bx);
        const rise = ay.minY - by.maxY;

        // Tall wall or lintel gate blocking direct jump between a and b horizontally
        const blockedByTallWall = world.platforms.some((w) => {
          if (w.id === a.id || w.id === b.id || w.kind !== "solid") return false;
          if (w.h < 60 && !w.id.includes("-gate") && !w.id.includes("-tgate")) return false;
          const betweenLR = ax.right <= w.curX + 4 && bx.left >= w.curX + w.w - 4;
          const betweenRL = bx.right <= w.curX + 4 && ax.left >= w.curX + w.w - 4;
          if (!betweenLR && !betweenRL) return false;
          const topGap = Math.max(ay.minY, by.maxY) - w.curY;
          return (
            w.curY < Math.min(ay.minY, by.maxY) - 85 ||
            (w.curY <= Math.min(ay.minY, by.maxY) + 8 &&
              w.curY + w.h >= Math.max(ay.minY, by.maxY) - 10 &&
              topGap > 95)
          );
        });
        if (blockedByTallWall) continue;

        let edgeCost = Infinity;
        const up = findUpdraftBetween(a, b);
        if (up) {
          edgeCost = Math.min(edgeCost, 1.4);
        }
        if (hasBounceA && rise <= bounceMaxRise && gap <= (hasBoostA ? 420 : 300)) {
          edgeCost = Math.min(edgeCost, gap > 180 && !hasBoostA ? 3.2 : rise > 135 ? 1.5 : 2.2);
        }
        if (hasBoostA && rise <= doubleMaxRise && gap <= 420) {
          edgeCost = Math.min(edgeCost, rise > singleMaxRise ? 3.5 : gap > 240 ? 3.5 : 1.2);
        }
        if (canDashJump && rise <= doubleMaxRise && gap <= 330) {
          edgeCost = Math.min(edgeCost, gap > 220 ? 3.5 : 1.8);
        }
        if (rise <= singleMaxRise && gap <= 145) {
          edgeCost = Math.min(edgeCost, 0.5);
        } else if (rise <= singleMaxRise && gap <= 215) {
          edgeCost = Math.min(edgeCost, gap > 195 ? 2.6 : 1.0);
        } else if (rise <= doubleMaxRise && gap <= 270) {
          edgeCost = Math.min(edgeCost, gap > 205 ? 3.2 : 2.2);
        }

        const isWallB = b.kind === "solid" && b.h >= 60 && b.w <= 130;
        if (isWallB) {
          const riseToGrab = ay.minY - (b.curY + b.h - 14);
          if (riseToGrab <= doubleMaxRise && gap <= 155) {
            edgeCost = Math.min(edgeCost, 2.0);
          }
        }
        if (isWallA) {
          if (
            isWallB &&
            gap <= 190 &&
            Math.min(a.curY + a.h, b.curY + b.h) - Math.max(a.curY, b.curY) >= 18
          ) {
            edgeCost = Math.min(edgeCost, 1.8);
          }
          if (rise <= 215 && gap <= 260) {
            edgeCost = Math.min(edgeCost, 1.6);
          }
        }

        if (b.kind === "breakable") {
          edgeCost += 0.6;
          const hugsTallWall = world.platforms.some(
            (w) =>
              w.kind === "solid" &&
              w.h >= 60 &&
              w.curY < b.curY &&
              (Math.abs(w.curX - (b.curX + b.w)) < 22 || Math.abs(b.curX - (w.curX + w.w)) < 22)
          );
          if (hugsTallWall) edgeCost += 0.5;
        }
        if (b.kind === "crumbling") edgeCost += 0.3;

        if (edgeCost < Infinity && bestD + edgeCost < dist[v]!) {
          dist[v] = bestD + edgeCost;
          parent[v] = u;
        }
      }
    }

    if (parent[goalIdx] === -1) return [-1, -1];
    const chain: number[] = [];
    let cur = goalIdx;
    while (cur !== -1 && cur !== startIdx) {
      chain.push(cur);
      cur = parent[cur]!;
    }
    chain.reverse();
    return [chain[0] ?? -1, chain[1] ?? -1];
  };

  let anchorX = world.player.x;
  let anchorStuckFrames = 0;
  let lastDebug = "";
  for (let frame = 0; frame < maxFrames; frame += 1) {
    if (world.status === "act_clear" || world.status === "victory") {
      return { cleared: true, frames: frame, usedParkourAction };
    }
    if (world.status === "gameover") {
      return { cleared: false, frames: frame, usedParkourAction, debug: lastDebug };
    }

    const p = world.player;
    const act = world.act;
    const pCx = p.x + p.w / 2;
    const pCy = p.y + p.h / 2;

    if (p.wallSlideDir !== 0) {
      chimneyLastWall = p.wallSlideDir;
    }

    if (Math.hypot(p.x - lastX, p.y - lastY) < 0.8) {
      stuckFrames += 1;
    } else {
      stuckFrames = 0;
      lastX = p.x;
      lastY = p.y;
    }
    if (Math.abs(p.x - anchorX) < 14) {
      anchorStuckFrames += 1;
    } else {
      anchorStuckFrames = 0;
      anchorX = p.x;
    }

    if (p.onGround && p.standingPlatformId) {
      const rawIdx = world.platforms.findIndex((pl) => pl.id === p.standingPlatformId);
      const idx = rawIdx >= 0 ? findHostIdxForPad(rawIdx) : -1;
      if (idx >= 0) lastGroundedIdx = idx;
    }

    const hasClosedBridge = world.platforms.some((pl) => pl.kind === "bridge" && !pl.bridgeOpen);
    const nextSwitch = hasClosedBridge ? world.switches.find((s) => !s.pressed) : undefined;
    const nextKey = world.keys.find((k) => !k.collected);

    const goalTarget = nextSwitch
      ? { x: nextSwitch.x, y: nextSwitch.y }
      : nextKey
        ? { x: nextKey.x, y: nextKey.y + 18 }
        : { x: act.goal.x + 12, y: act.goal.y + 24 };

    let targetX = goalTarget.x;
    let targetY = goalTarget.y;

    const findBestPlatformBelowAir = (): number => {
      let best = -1;
      let bestDy = Infinity;
      const maxAirDy = p.bounceLaunch ? 420 : 140;
      for (let i = 0; i < world.platforms.length; i += 1) {
        const pl = world.platforms[i]!;
        if (!isPlatActive(pl) || pl.kind === "qblock" || isOverlayPad(i) || isPlatBlockedAbove(pl)) continue;
        const landTol = p.vy < 0 ? 4 : 24;
        if (pCx >= pl.curX - 16 && pCx <= pl.curX + pl.w + 16 && pl.curY >= p.y + p.h - landTol) {
          const dy = pl.curY - (p.y + p.h);
          if (dy <= maxAirDy && dy < bestDy) {
            bestDy = dy;
            best = i;
          }
        }
      }
      return best;
    };

    const findWallSlideIdx = (): number => {
      if (p.wallSlideDir === 0) return -1;
      const probeX = p.wallSlideDir > 0 ? p.x + p.w + 4 : p.x - 4;
      return world.platforms.findIndex(
        (pl) =>
          pl.kind === "solid" &&
          pl.h >= 60 &&
          probeX >= pl.curX &&
          probeX <= pl.curX + pl.w &&
          p.y + p.h > pl.curY &&
          p.y < pl.curY + pl.h
      );
    };

    const wallSlideIdx = !p.onGround ? findWallSlideIdx() : -1;
    const airBelowIdx = !p.onGround ? findBestPlatformBelowAir() : -1;
    const standingRawIdx =
      p.onGround && p.standingPlatformId
        ? world.platforms.findIndex((pl) => pl.id === p.standingPlatformId)
        : -1;
    const standingHostIdx = standingRawIdx >= 0 ? findHostIdxForPad(standingRawIdx) : -1;
    const lastPlat =
      lastGroundedIdx >= 0 && isPlatActive(world.platforms[lastGroundedIdx]!)
        ? world.platforms[lastGroundedIdx]
        : undefined;
    const stillNearLastPlat = Boolean(
      lastPlat &&
        pCx >= lastPlat.curX - 30 &&
        pCx <= lastPlat.curX + lastPlat.w + 30 &&
        Math.abs(p.y + p.h - lastPlat.curY) <= 135
    );
    const curIdx =
      standingHostIdx >= 0
        ? standingHostIdx
        : wallSlideIdx >= 0
          ? wallSlideIdx
          : airBelowIdx >= 0
            ? airBelowIdx
            : stillNearLastPlat
              ? lastGroundedIdx
              : findPlatformUnder(pCx, p.y + p.h);
    const destIdx = findPlatformUnder(goalTarget.x, goalTarget.y + 24);
    const curPlat = curIdx >= 0 ? world.platforms[curIdx] : undefined;
    if (p.onGround) {
      bouncedOffPadId = null;
    } else if (p.bounceLaunch && curPlat) {
      const bp = getBounceOn(curPlat);
      if (bp) bouncedOffPadId = bp.id;
    }
    let nextPlat: typeof curPlat = undefined;
    let afterNextPlat: typeof curPlat = undefined;
    let nextIdx = -1;

    let droppingDown = false;
    let chimneyTargetWallX: number | null = null;
    let wantBounceSuperDive = false;
    let wantCrateDive = false;
    let wantWaitForMoving = false;
    let bounceBlockedByEnemy = false;
    let wantUpdraftRide = false;
    let crateDropTarget: typeof curPlat = undefined;
    let liveGapToNext = 0;
    let activeBrokenHole: typeof curPlat = undefined;
    let activeBouncePad: typeof curPlat = undefined;
    let activeChimneyLeftW: typeof curPlat = undefined;
    let activeChimneyRightW: typeof curPlat = undefined;
    let activeChimneyTopExitY = 0;

    if (curIdx >= 0 && destIdx >= 0 && curIdx !== destIdx) {
      const [foundNextIdx, afterIdx] = nextPathSteps(curIdx, destIdx);
      nextIdx = foundNextIdx;
      if (nextIdx >= 0 && nextIdx !== curIdx) {
        nextPlat = world.platforms[nextIdx]!;
        afterNextPlat = afterIdx >= 0 ? world.platforms[afterIdx] : undefined;
        liveGapToNext = curPlat
          ? horizGapBounds(
              { left: curPlat.curX, right: curPlat.curX + curPlat.w },
              { left: nextPlat.curX, right: nextPlat.curX + nextPlat.w }
            )
          : 0;

        const findChimneySibling = (wallPlat: NonNullable<typeof curPlat>) =>
          wallPlat.w <= 52
            ? world.platforms.find(
                (w) =>
                  w.id !== wallPlat.id &&
                  w.kind === "solid" &&
                  w.h >= 60 &&
                  w.w <= 52 &&
                  Math.abs(w.curY - wallPlat.curY) <= 48 &&
                  Math.min(w.curY + w.h, wallPlat.curY + wallPlat.h) -
                    Math.max(w.curY, wallPlat.curY) >=
                    18 &&
                  Math.abs(
                    w.curX < wallPlat.curX
                      ? wallPlat.curX - (w.curX + w.w)
                      : w.curX - (wallPlat.curX + wallPlat.w)
                  ) <= 190
              )
            : undefined;

        const isTallWall = nextPlat.kind === "solid" && nextPlat.h >= 60 && nextPlat.w <= 72;
        const isCurTallWall = Boolean(
          curPlat && curPlat.kind === "solid" && curPlat.h >= 60 && curPlat.w <= 72
        );
        const curChimneySibling = isCurTallWall && curPlat ? findChimneySibling(curPlat) : undefined;
        const chimneyTopWallY =
          curChimneySibling && curPlat
            ? Math.min(curChimneySibling.curY, curPlat.curY)
            : Infinity;
        const stayInCurChimney = Boolean(
          curChimneySibling &&
            curPlat &&
            nextPlat.curY < curPlat.curY + 24 &&
            p.y + p.h > chimneyTopWallY + 14
        );
        const refCurY = curPlat?.curY ?? p.y + p.h;
        const needWallClimb =
          (isTallWall && nextPlat.curY < refCurY - 120) || stayInCurChimney;

        const enemyOverBounce = (b: typeof curPlat) =>
          b
            ? world.enemies.some(
                (en) =>
                  en.alive &&
                  en.fly &&
                  Math.abs(en.x + en.w / 2 - (b.curX + b.w / 2)) < 58 &&
                  en.y < b.curY &&
                  b.curY - en.y < 245
              )
            : false;
        const curOverlayBounce = curPlat ? getBounceOn(curPlat) : undefined;
        const needBounceForNext =
          nextPlat.curY < (curPlat?.curY ?? Infinity) - 125 || liveGapToNext > 190;
        const rawBounceOnCur =
          curPlat &&
          !p.bounceLaunch &&
          (p.onGround ||
            (p.vy >= 0 && p.y + p.h >= curPlat.curY - 28 && p.y + p.h <= curPlat.curY + 12)) &&
          needBounceForNext
            ? curOverlayBounce
            : undefined;
        bounceBlockedByEnemy = Boolean(
          rawBounceOnCur &&
            enemyOverBounce(rawBounceOnCur) &&
            nextPlat.curY < curPlat!.curY - 135 &&
            anchorStuckFrames < 35
        );
        const bounceOnCur =
          rawBounceOnCur &&
          !(enemyOverBounce(rawBounceOnCur) && nextPlat.curY >= curPlat!.curY - 140) &&
          !bounceBlockedByEnemy
            ? rawBounceOnCur
            : undefined;
        if (bounceOnCur) activeBouncePad = bounceOnCur;
        const boostOnCur = curPlat ? getBoostOn(curPlat) : undefined;
        const updraftStep = curPlat ? findUpdraftBetween(curPlat, nextPlat) : undefined;

        // Check if curPlat or nextPlat is a breakable crate leading down to a deep lower deck (> 80px drop, e.g. dive_crate_drop)
        const refCrateBaseY = curPlat?.curY ?? p.y + p.h;
        const isDeepDrop = nextPlat.curY > refCrateBaseY + 80;
        const brokenHoleAboveLowerNext = isDeepDrop
          ? world.platforms.find(
              (cr) =>
                cr.kind === "breakable" &&
                cr.broken &&
                Math.abs(cr.curX + cr.w / 2 - pCx) <= 220 &&
                cr.curX + cr.w > nextPlat!.curX - 20 &&
                cr.curX < nextPlat!.curX + nextPlat!.w + 20 &&
                cr.curY + cr.h + 12 >= p.y + p.h &&
                cr.curY < nextPlat!.curY - 80
            )
          : undefined;
        const crateAboveLowerNext =
          !brokenHoleAboveLowerNext && isDeepDrop
            ? world.platforms.find(
                (cr) =>
                  cr.kind === "breakable" &&
                  !cr.broken &&
                  Math.abs(cr.curX + cr.w / 2 - pCx) <= 220 &&
                  cr.curX + cr.w > nextPlat!.curX - 20 &&
                  cr.curX < nextPlat!.curX + nextPlat!.w + 20 &&
                  cr.curY + cr.h + 12 >= p.y + p.h &&
                  cr.curY < nextPlat!.curY - 80
              )
            : undefined;
        const rawCrateDropTarget =
          !brokenHoleAboveLowerNext && curPlat?.kind === "breakable" && nextPlat.curY > curPlat.curY + 80
            ? curPlat
            : !brokenHoleAboveLowerNext &&
                nextPlat.kind === "breakable" &&
                afterNextPlat &&
                afterNextPlat.curY > nextPlat.curY + 80
              ? nextPlat
              : crateAboveLowerNext;
        if (rawCrateDropTarget) {
          const touchesTallWall = (cr: typeof curPlat) =>
            Boolean(
              cr &&
                world.platforms.some(
                  (w) =>
                    w.kind === "solid" &&
                    w.h >= 60 &&
                    w.curY < cr.curY &&
                    (Math.abs(w.curX - (cr.curX + cr.w)) < 22 ||
                      Math.abs(cr.curX - (w.curX + w.w)) < 22)
                )
            );
          if (touchesTallWall(rawCrateDropTarget)) {
            const saferSibling = world.platforms.find(
              (cr) =>
                cr.id !== rawCrateDropTarget.id &&
                cr.kind === "breakable" &&
                !cr.broken &&
                Math.abs(cr.curY - rawCrateDropTarget.curY) <= 8 &&
                Math.abs(cr.curX - rawCrateDropTarget.curX) <= 56 &&
                !touchesTallWall(cr)
            );
            crateDropTarget = saferSibling ?? rawCrateDropTarget;
          } else {
            crateDropTarget = rawCrateDropTarget;
          }
        }

        if (bounceOnCur) {
          targetX = bounceOnCur.curX + bounceOnCur.w / 2;
          if (nextPlat.curY < curPlat!.curY - 155) {
            wantBounceSuperDive = true;
            targetY = p.onGround ? curPlat!.curY : nextPlat.curY;
          } else {
            // Walk cleanly onto bounce pad rather than jumping over it prematurely
            targetY = p.onGround ? curPlat!.curY : nextPlat.curY;
          }
        } else if (bounceBlockedByEnemy && curOverlayBounce && curPlat) {
          // Wait safely away from the bounce pad while a flying enemy hovers directly above it
          const padCx = curOverlayBounce.curX + curOverlayBounce.w / 2;
          const leftWaitX = Math.max(curPlat.curX + 18, curOverlayBounce.curX - 28);
          const rightWaitX = Math.min(
            curPlat.curX + curPlat.w - 18,
            curOverlayBounce.curX + curOverlayBounce.w + 28
          );
          targetX = pCx <= padCx ? leftWaitX : rightWaitX;
          targetY = curPlat.curY;
          wantWaitForMoving = true;
        } else if (brokenHoleAboveLowerNext) {
          activeBrokenHole = brokenHoleAboveLowerNext;
          const holeLeftBlock = world.platforms.some(
            (o) =>
              o.id !== brokenHoleAboveLowerNext.id &&
              isPlatActive(o) &&
              o.curX + o.w <= brokenHoleAboveLowerNext.curX + 2 &&
              brokenHoleAboveLowerNext.curX - (o.curX + o.w) <= 14 &&
              Math.abs(o.curY - brokenHoleAboveLowerNext.curY) <= 14
          );
          const holeRightBlock = world.platforms.some(
            (o) =>
              o.id !== brokenHoleAboveLowerNext.id &&
              isPlatActive(o) &&
              o.curX >= brokenHoleAboveLowerNext.curX + brokenHoleAboveLowerNext.w - 2 &&
              o.curX - (brokenHoleAboveLowerNext.curX + brokenHoleAboveLowerNext.w) <= 14 &&
              Math.abs(o.curY - brokenHoleAboveLowerNext.curY) <= 14
          );
          const holeNudge =
            holeLeftBlock && !holeRightBlock ? 3 : holeRightBlock && !holeLeftBlock ? -3 : 0;
          targetX =
            brokenHoleAboveLowerNext.curX + brokenHoleAboveLowerNext.w / 2 + holeNudge;
          targetY = nextPlat.curY;
          if (p.y + p.h <= brokenHoleAboveLowerNext.curY + brokenHoleAboveLowerNext.h + 8) {
            droppingDown = true;
          }
        } else if (crateDropTarget) {
          targetX = crateDropTarget.curX + crateDropTarget.w / 2;
          targetY = crateDropTarget.curY;
          if (
            !p.onGround &&
            Math.abs(pCx - targetX) <= crateDropTarget.w * 0.85 &&
            p.y + p.h <= crateDropTarget.curY + crateDropTarget.h
          ) {
            wantCrateDive = true;
          }
        } else if (updraftStep && p.y + p.h > nextPlat.curY + 12) {
          wantUpdraftRide = true;
          const enemyOnNext = world.enemies.some(
            (en) =>
              en.alive &&
              !en.fly &&
              en.x + en.w >= nextPlat!.curX - 10 &&
              en.x <= nextPlat!.curX + nextPlat!.w + 10 &&
              Math.abs(en.y + en.h - nextPlat!.curY) < 24
          );
          const clearRiseY = enemyOnNext ? nextPlat.curY - 84 : nextPlat.curY + 6;
          const insideUpdraft =
            pCx >= updraftStep.x + 6 &&
            pCx <= updraftStep.x + updraftStep.w - 6 &&
            p.y + p.h >= updraftStep.y &&
            p.y <= updraftStep.y + updraftStep.h;
          if (insideUpdraft && p.y + p.h > clearRiseY) {
            targetX = updraftStep.x + updraftStep.w / 2;
            targetY = clearRiseY;
          } else if (p.y + p.h <= clearRiseY + 6) {
            targetX = nextPlat.curX + nextPlat.w / 2;
            targetY = nextPlat.curY;
          } else {
            targetX = updraftStep.x + updraftStep.w / 2;
            targetY = updraftStep.y + updraftStep.h * 0.4;
          }
        } else if (needWallClimb) {
          const wallPlat = stayInCurChimney ? curPlat! : nextPlat;
          const sibling = stayInCurChimney ? curChimneySibling : findChimneySibling(wallPlat);
          const exitPlat = stayInCurChimney ? nextPlat : afterNextPlat;
          if (sibling) {
            const leftW = wallPlat.curX < sibling.curX ? wallPlat : sibling;
            const rightW = wallPlat.curX < sibling.curX ? sibling : wallPlat;
            activeChimneyLeftW = leftW;
            activeChimneyRightW = rightW;
            const shaftCx = (leftW.curX + leftW.w + rightW.curX) / 2;
            const wallsTopY = Math.min(leftW.curY, rightW.curY);
            const topExitY = exitPlat ? Math.min(exitPlat.curY, wallsTopY) : wallsTopY;
            activeChimneyTopExitY = wallsTopY;
            const outsideShaft =
              pCx < leftW.curX + leftW.w - 4 || pCx > rightW.curX + 4;
            const bottomMouthY = Math.max(leftW.curY + leftW.h, rightW.curY + rightW.h);

            if (p.y + p.h <= wallsTopY + 12 && exitPlat) {
              targetX = exitPlat.curX + exitPlat.w / 2;
              targetY = exitPlat.curY;
            } else if (
              outsideShaft &&
              p.y + p.h > Math.min(leftW.curY, rightW.curY) + 18 &&
              (p.onGround ||
                p.y + p.h >= bottomMouthY - 12 ||
                pCx < leftW.curX + leftW.w - 4 ||
                pCx > rightW.curX + 4)
            ) {
              targetX = shaftCx;
              targetY = topExitY;
            } else if (!p.onGround && p.y < bottomMouthY) {
              const targetLeft =
                chimneyLastWall === 1 || (chimneyLastWall === 0 && pCx >= shaftCx);
              chimneyTargetWallX = targetLeft ? leftW.curX + leftW.w - 4 : rightW.curX + 4;
              targetX = chimneyTargetWallX;
              targetY = topExitY;
            } else {
              targetX = shaftCx;
              targetY = topExitY;
            }
          } else {
            if (p.y + p.h <= wallPlat.curY + 18) {
              targetX = (exitPlat ?? wallPlat).curX + (exitPlat ?? wallPlat).w / 2;
              targetY = (exitPlat ?? wallPlat).curY;
            } else {
              targetX =
                pCx <= wallPlat.curX + wallPlat.w / 2
                  ? wallPlat.curX + 4
                  : wallPlat.curX + wallPlat.w - 4;
              targetY = wallPlat.curY;
            }
          }
        } else if (
          nextPlat.curY > refCurY + 24 &&
          (curPlat
            ? pCx >= curPlat.curX - 24 &&
              pCx <= curPlat.curX + curPlat.w + 24 &&
              Math.min(curPlat.curX + curPlat.w, nextPlat.curX + nextPlat.w) -
                Math.max(curPlat.curX, nextPlat.curX) >=
                20
            : nextPlat.curX - 24 <= pCx && nextPlat.curX + nextPlat.w + 24 >= pCx)
        ) {
          droppingDown = true;
          const isSideWall = (w: (typeof world.platforms)[number]) =>
            (w.kind === "solid" && w.h >= 44) ||
            w.kind === "qblock" ||
            (w.kind === "breakable" && !w.broken);
          const rightBlocked = curPlat
            ? world.platforms.some(
                (w) =>
                  isSideWall(w) &&
                  w.curX >= curPlat.curX + curPlat.w - 24 &&
                  w.curX <= curPlat.curX + curPlat.w + 64 &&
                  w.curY <= curPlat.curY &&
                  w.curY + w.h >= curPlat.curY - 120
              )
            : false;
          const leftBlocked = curPlat
            ? world.platforms.some(
                (w) =>
                  isSideWall(w) &&
                  w.curX + w.w <= curPlat.curX + 24 &&
                  w.curX + w.w >= curPlat.curX - 64 &&
                  w.curY <= curPlat.curY &&
                  w.curY + w.h >= curPlat.curY - 120
              )
            : false;
          const updraftRight = curPlat
            ? world.updrafts.some(
                (u) =>
                  u.x >= curPlat.curX + curPlat.w - 40 &&
                  u.x <= curPlat.curX + curPlat.w + 280 &&
                  u.y <= curPlat.curY + 60 &&
                  u.y + u.h >= curPlat.curY - 120
              )
            : false;
          const updraftLeft = curPlat
            ? world.updrafts.some(
                (u) =>
                  u.x + u.w <= curPlat.curX + 40 &&
                  u.x + u.w >= curPlat.curX - 280 &&
                  u.y <= curPlat.curY + 60 &&
                  u.y + u.h >= curPlat.curY - 120
              )
            : false;
          const clearedCurEdge = Boolean(
            !p.onGround &&
              curPlat &&
              (p.x >= curPlat.curX + curPlat.w - 2 || p.x + p.w <= curPlat.curX + 2)
          );
          if (clearedCurEdge) {
            if (curPlat && p.y + p.h <= curPlat.curY + 8) {
              targetX =
                p.x >= curPlat.curX + curPlat.w - 2
                  ? Math.min(
                      nextPlat.curX + nextPlat.w - 24,
                      Math.max(nextPlat.curX + nextPlat.w / 2, curPlat.curX + curPlat.w + 16)
                    )
                  : Math.max(
                      nextPlat.curX + 24,
                      Math.min(nextPlat.curX + nextPlat.w / 2, curPlat.curX - 16)
                    );
            } else {
              targetX = nextPlat.curX + nextPlat.w / 2;
            }
          } else {
            const nextMid = nextPlat.curX + nextPlat.w / 2;
            const dropRightDist = curPlat
              ? Math.max(0, nextPlat.curX - (curPlat.curX + curPlat.w + 18)) +
                Math.max(0, curPlat.curX + curPlat.w + 18 - (nextPlat.curX + nextPlat.w))
              : Infinity;
            const dropLeftDist = curPlat
              ? Math.max(0, curPlat.curX - 18 - (nextPlat.curX + nextPlat.w)) +
                Math.max(0, nextPlat.curX - (curPlat.curX - 18))
              : Infinity;
            const goRight =
              curPlat?.kind === "breakable" &&
              nextPlat.curY <= curPlat.curY + curPlat.h + 12
                ? (afterNextPlat ? afterNextPlat.curX + afterNextPlat.w / 2 : goalTarget.x) >= pCx
                : rightBlocked || updraftRight
                  ? false
                  : leftBlocked || updraftLeft
                    ? true
                    : curPlat && Math.abs(dropRightDist - dropLeftDist) > 20
                      ? dropRightDist < dropLeftDist
                      : curPlat
                        ? nextMid >= curPlat.curX + curPlat.w / 2
                        : goalTarget.x >= pCx;
            targetX = goRight
              ? curPlat
                ? curPlat.curX + curPlat.w + 26
                : pCx + 80
              : curPlat
                ? curPlat.curX - 26
                : pCx - 80;
          }
          targetY = nextPlat.curY;
        } else {
          // Standard platform-to-platform: hit boost pad first if curPlat has one along the way
          if (
            p.onGround &&
            boostOnCur &&
            p.speedBoostTime <= 0.2 &&
            liveGapToNext > 155 &&
            Math.abs(pCx - (boostOnCur.curX + boostOnCur.w / 2)) < 140
          ) {
            targetX = boostOnCur.curX + boostOnCur.w / 2;
            targetY = curPlat!.curY;
          } else {
            const bounceOnNext = getBounceOn(nextPlat);
            if (bounceOnNext && bounceOnNext.id !== nextPlat.id) {
              // Land safely beside an overlay bounce pad on nextPlat so we don't bounce-loop unintentionally
              const leftSafeW = bounceOnNext.curX - nextPlat.curX;
              const rightSafeW = nextPlat.curX + nextPlat.w - (bounceOnNext.curX + bounceOnNext.w);
              if (pCx <= nextPlat.curX + nextPlat.w * 0.5 && leftSafeW >= 28) {
                targetX = nextPlat.curX + Math.max(24, Math.min(36, leftSafeW * 0.6));
              } else if (rightSafeW >= 28) {
                targetX =
                  bounceOnNext.curX + bounceOnNext.w + Math.max(24, Math.min(36, rightSafeW * 0.6));
              } else if (leftSafeW >= 28) {
                targetX = nextPlat.curX + Math.max(24, leftSafeW * 0.5);
              } else {
                targetX = nextPlat.curX + nextPlat.w / 2;
              }
            } else {
              const enOnNext = world.enemies.find(
                (en) =>
                  en.alive &&
                  !en.fly &&
                  en.x + en.w >= nextPlat!.curX &&
                  en.x <= nextPlat!.curX + nextPlat!.w &&
                  Math.abs(en.y + en.h - nextPlat!.curY) < 20
              );
              const pendOnNext = world.traps.find(
                (tr) =>
                  tr.kind === "pendulum" &&
                  tr.x >= nextPlat!.curX - 10 &&
                  tr.x <= nextPlat!.curX + nextPlat!.w + 10
              );
              const nextOverhangsCur = Boolean(
                curPlat &&
                  nextPlat.kind === "solid" &&
                  nextPlat.h >= 44 &&
                  nextPlat.curY < curPlat.curY - 24 &&
                  p.y + p.h > nextPlat.curY + 12 &&
                  nextPlat.curX < curPlat.curX + curPlat.w - 8 &&
                  nextPlat.curX + nextPlat.w > curPlat.curX + 8
              );
              const clearRightOnCur =
                nextOverhangsCur &&
                curPlat &&
                curPlat.curX + curPlat.w - (nextPlat.curX + nextPlat.w) >= 24;
              const clearLeftOnCur =
                nextOverhangsCur && curPlat && nextPlat.curX - curPlat.curX >= 24;
              if (enOnNext && !p.onGround && p.y + p.h <= enOnNext.y + 6) {
                targetX = enOnNext.x + enOnNext.w / 2;
              } else if (clearRightOnCur && pCx <= nextPlat.curX + nextPlat.w + 14) {
                targetX = Math.min(curPlat!.curX + curPlat!.w - 18, nextPlat.curX + nextPlat.w + 28);
              } else if (clearLeftOnCur && pCx >= nextPlat.curX - 14) {
                targetX = Math.max(curPlat!.curX + 18, nextPlat.curX - 28);
              } else if (pendOnNext && nextPlat.w >= 130) {
                targetX =
                  pCx <= pendOnNext.x
                    ? nextPlat.curX + 28
                    : nextPlat.curX + nextPlat.w - 28;
              } else if (enOnNext && nextPlat.w >= 120) {
                const enCx = enOnNext.x + enOnNext.w / 2;
                targetX =
                  enCx < nextPlat.curX + nextPlat.w / 2
                    ? nextPlat.curX + nextPlat.w - 28
                    : nextPlat.curX + 28;
              } else if (nextPlat.curX > pCx + 40) {
                targetX = Math.min(nextPlat.curX + nextPlat.w * 0.5, nextPlat.curX + 48);
              } else if (nextPlat.curX + nextPlat.w < pCx - 40) {
                targetX = Math.max(nextPlat.curX + nextPlat.w * 0.5, nextPlat.curX + nextPlat.w - 48);
              } else {
                targetX = nextPlat.curX + nextPlat.w / 2;
              }
            }
            targetY = nextPlat.curY;
          }

          // Wait for horizontal moving ferry if live horizontal gap is temporarily too wide,
          // or for vertical elevator to rise within comfortable single-jump reach of nextPlat
          const nextIsHorizMoving = nextPlat.kind === "moving" && nextPlat.moveAxis !== "y";
          const curIsHorizMoving = curPlat?.kind === "moving" && curPlat.moveAxis !== "y";
          const curIsVertMoving = curPlat?.kind === "moving" && curPlat.moveAxis === "y";
          if (
            p.onGround &&
            curPlat &&
            curIsVertMoving &&
            curPlat.curY - nextPlat.curY > 105 &&
            anchorStuckFrames < 95
          ) {
            wantWaitForMoving = true;
          } else if (
            p.onGround &&
            curPlat &&
            (nextIsHorizMoving || curIsHorizMoving) &&
            liveGapToNext > 210 &&
            anchorStuckFrames < 95
          ) {
            const nearDepartureEdge =
              (targetX > pCx && p.x + p.w >= curPlat.curX + curPlat.w - 34) ||
              (targetX < pCx && p.x <= curPlat.curX + 34);
            if (nearDepartureEdge || curIsHorizMoving) {
              wantWaitForMoving = true;
            }
          }
        }
      }
    }

    // Do not steer back into a thick wall/ledge (h >= 44) or qblock we just stepped off until below its bottom edge
    if (!p.onGround && !droppingDown && lastGroundedIdx >= 0) {
      const lp = world.platforms[lastGroundedIdx];
      if (
        lp &&
        (lp.h >= 44 || lp.kind === "qblock") &&
        targetY > lp.curY + 12 &&
        p.y < lp.curY + lp.h + 6
      ) {
        if (pCx >= lp.curX + lp.w - 4 && targetX < lp.curX + lp.w) {
          targetX = lp.curX + lp.w + 24;
        } else if (pCx <= lp.curX + 4 && targetX > lp.curX) {
          targetX = lp.curX - 24;
        }
      }
    }

    // If airborne directly beneath a thick solid nextPlat (h >= 44) while trying to jump up onto it, steer cleanly out around its nearest corner
    if (
      !p.onGround &&
      !droppingDown &&
      chimneyTargetWallX === null &&
      !activeChimneyLeftW &&
      nextPlat &&
      nextPlat.kind === "solid" &&
      nextPlat.h >= 44 &&
      !(nextPlat.h >= 60 && nextPlat.w <= 72) &&
      p.x + p.w > nextPlat.curX + 4 &&
      p.x < nextPlat.curX + nextPlat.w - 4 &&
      p.y >= nextPlat.curY + nextPlat.h - 4 &&
      p.y - (nextPlat.curY + nextPlat.h) < 90
    ) {
      targetX =
        pCx >= nextPlat.curX + nextPlat.w * 0.45
          ? nextPlat.curX + nextPlat.w + 20
          : nextPlat.curX - 20;
    }

    const deadzone = activeBrokenHole || crateDropTarget ? 1.5 : 6;
    let rawMoveX =
      chimneyTargetWallX !== null
        ? chimneyTargetWallX > pCx
          ? 1
          : -1
        : targetX > pCx + deadzone
          ? 1
          : targetX < pCx - deadzone
            ? -1
            : 0;

    if (
      (wantWaitForMoving && p.onGround && !bounceBlockedByEnemy) ||
      (p.onGround && nextPlat?.kind === "crumbling" && nextPlat.crumbleState === "fallen") ||
      (wantCrateDive && Math.abs(pCx - targetX) <= 10)
    ) {
      rawMoveX = 0;
    } else if (
      wantBounceSuperDive &&
      activeBouncePad &&
      Math.abs(pCx - (activeBouncePad.curX + activeBouncePad.w / 2)) <= 16 &&
      !p.bounceLaunch &&
      (!p.onGround || Math.abs(pCx - targetX) <= 16)
    ) {
      rawMoveX = p.onGround && Math.abs(p.vx) > 65 ? (p.vx > 0 ? -1 : 1) : 0;
    } else if (
      activeBrokenHole &&
      !p.onGround &&
      p.y + p.h <= activeBrokenHole.curY + activeBrokenHole.h + 12 &&
      Math.abs(pCx - targetX) <= 16 &&
      Math.abs(p.vx) > 15
    ) {
      rawMoveX = p.vx > 0 ? -1 : 1;
    }

    if (
      wallSlideIdx >= 0 &&
      p.wallSlideDir !== 0 &&
      curPlat &&
      nextPlat &&
      nextPlat.curY > curPlat.curY + 20 &&
      (targetX - pCx) * p.wallSlideDir < 0
    ) {
      rawMoveX = -p.wallSlideDir;
    }

    // Soft-land cleanly when airborne over nextPlat, or when descending downward (vy > 80) onto a required bounce/boost pad
    if (
      !p.onGround &&
      !droppingDown &&
      !activeBrokenHole &&
      !wantUpdraftRide &&
      !wantBounceSuperDive &&
      !wantCrateDive &&
      chimneyTargetWallX === null &&
      curPlat &&
      nextPlat &&
      !bouncedOffPadId &&
      p.vy > 80 &&
      p.y + p.h < curPlat.curY - 28 &&
      p.y + p.h > nextPlat.curY + 18 &&
      ((activeBouncePad &&
        pCx >= activeBouncePad.curX + 4 &&
        pCx <= activeBouncePad.curX + activeBouncePad.w - 4) ||
        (() => {
          const boostPad = getBoostOn(curPlat);
          return Boolean(
            boostPad &&
              liveGapToNext > 155 &&
              pCx >= boostPad.curX + 4 &&
              pCx <= boostPad.curX + boostPad.w - 4
          );
        })()) &&
      !(curPlat.kind === "moving" && curPlat.moveAxis !== "y")
    ) {
      rawMoveX = 0;
    } else if (
      !p.onGround &&
      !droppingDown &&
      !activeBrokenHole &&
      !wantUpdraftRide &&
      !wantBounceSuperDive &&
      !wantCrateDive &&
      chimneyTargetWallX === null &&
      nextPlat &&
      !(nextPlat.kind === "moving" && nextPlat.moveAxis !== "y") &&
      p.y + p.h <= nextPlat.curY + 10
    ) {
      const bounceOnNext = getBounceOn(nextPlat);
      const overOverlayBouncePad =
        bounceOnNext &&
        bounceOnNext.id !== nextPlat.id &&
        pCx >= bounceOnNext.curX - 10 &&
        pCx <= bounceOnNext.curX + bounceOnNext.w + 10;
      if (pCx >= nextPlat.curX + 20 && pCx <= nextPlat.curX + nextPlat.w - 20) {
        if (nextPlat.kind === "bounce" || !overOverlayBouncePad) {
          if (
            (p.vx > 260 && pCx > nextPlat.curX + nextPlat.w * 0.58) ||
            (p.vx < -260 && pCx < nextPlat.curX + nextPlat.w * 0.42)
          ) {
            rawMoveX = p.vx > 0 ? -1 : 1;
          } else {
            rawMoveX = 0;
          }
        }
      } else if (
        pCx >= nextPlat.curX + 8 &&
        pCx <= nextPlat.curX + nextPlat.w - 8 &&
        ((rawMoveX < 0 && p.vx > 0 && pCx < nextPlat.curX + 36) ||
          (rawMoveX > 0 && p.vx < 0 && pCx > nextPlat.curX + nextPlat.w - 36))
      ) {
        rawMoveX = 0;
      }
    }

    const standingPlat = world.platforms.find((pl) => pl.id === p.standingPlatformId);
    const safeToPauseOnGround = Boolean(
      p.onGround &&
        standingPlat &&
        p.x > standingPlat.curX + 4 &&
        p.x + p.w < standingPlat.curX + standingPlat.w - 4 &&
        activeTwistNotKilling(world)
    );

    function activeTwistNotKilling(w: StickerWorldState): boolean {
      const tw = w.act.twist ?? w.game.twist ?? "classic";
      return tw !== "floor_is_lava" && tw !== "speed_chase";
    }

    // Enemy, projectile, and trap awareness
    const dirSign = rawMoveX !== 0 ? rawMoveX : p.facing;
    const incomingProj = world.projectiles.some(
      (pr) =>
        !pr.fromPlayer &&
        Math.abs(pr.y - pCy) < 40 &&
        ((pr.vx > 0 && pr.x < pCx && pCx - pr.x < 120) ||
          (pr.vx < 0 && pr.x > pCx && pr.x - pCx < 120))
    );

    const groundEnemyAhead = world.enemies.find((en) => {
      if (!en.alive || en.fly) return false;
      const enCx = en.x + en.w / 2;
      const dx = (enCx - pCx) * dirSign;
      return dx >= -16 && dx <= 110 && Math.abs(en.y + en.h - (p.y + p.h)) < 58;
    });

    const shootTargetEnemy =
      world.game.ability === "shoot" && p.abilityCooldown <= 0
        ? world.enemies.find((en) => {
            if (!en.alive) return false;
            const enCx = en.x + en.w / 2;
            const dx = (enCx - pCx) * dirSign;
            return dx > 12 && dx <= 310 && Math.abs(en.y + en.h / 2 - pCy) < 42;
          })
        : undefined;

    const flyingEnemyAbove = world.enemies.find((en) => {
      if (!en.alive || !en.fly) return false;
      const enCx = en.x + en.w / 2;
      return (
        Math.abs(enCx - pCx) < 42 &&
        en.y + en.h <= p.y + 8 &&
        p.y - (en.y + en.h) < 52
      );
    });

    const hasHorizOverlapNext = Boolean(
      standingPlat &&
        nextPlat &&
        Math.min(standingPlat.curX + standingPlat.w, nextPlat.curX + nextPlat.w) -
          Math.max(standingPlat.curX, nextPlat.curX) >=
          16
    );

    const flyingEnemyInArc =
      anchorStuckFrames % 65 < 42 &&
      world.enemies.some((en) => {
        if (!en.alive || !en.fly) return false;
        const enCx = en.x + en.w / 2;
        const dx = (enCx - pCx) * dirSign;
        if (dx > -6 && dx < 115 && en.y + en.h >= p.y - 58 && en.y <= p.y + p.h) {
          return true;
        }
        if (
          p.onGround &&
          nextPlat &&
          !hasHorizOverlapNext &&
          dx > 40 &&
          dx < 210 &&
          en.y + en.h >= Math.min(p.y, nextPlat.curY) - 115 &&
          en.y <= Math.max(p.y + p.h, nextPlat.curY) + 8
        ) {
          const landingEdgeX = dirSign > 0 ? nextPlat.curX : nextPlat.curX + nextPlat.w;
          if (
            (dirSign > 0 && en.x < landingEdgeX + 86) ||
            (dirSign < 0 && en.x + en.w > landingEdgeX - 86)
          ) {
            return true;
          }
        }
        return false;
      });

    const hoppingEnemyAirborneAhead = Boolean(
      groundEnemyAhead &&
        groundEnemyAhead.behavior === "hop" &&
        groundEnemyAhead.y < groundEnemyAhead.baseY - 10
    );

    const activePendulumAhead = world.traps.some(
      (tr) =>
        tr.kind === "pendulum" &&
        Math.abs(tr.x - pCx) >= 58 &&
        Math.abs(tr.ballX - pCx) < 62 &&
        (tr.ballX - pCx) * dirSign >= -10 &&
        Math.abs(tr.ballY - pCy) < 48
    );

    const activePendulumOverhead = world.traps.find((tr) => {
      if (tr.kind !== "pendulum") return false;
      if (Math.abs(tr.ballX - pCx) < 92 && tr.ballY <= p.y + 18 && p.y - tr.ballY < 120) {
        return true;
      }
      if (
        p.onGround &&
        anchorStuckFrames <= 60 &&
        tr.y < p.y &&
        p.y - (tr.y + tr.length) < 75 &&
        Math.abs(tr.x - pCx) < 125
      ) {
        if (targetX < tr.x && pCx <= tr.x && tr.ballX < tr.x + 10) return true;
        if (targetX > tr.x && pCx >= tr.x && tr.ballX > tr.x - 10) return true;
      }
      return false;
    });

    const pendulumOnCurPlat =
      p.onGround && standingPlat
        ? world.traps.find(
            (tr) =>
              tr.kind === "pendulum" &&
              tr.x >= standingPlat.curX - 20 &&
              tr.x <= standingPlat.curX + standingPlat.w + 20 &&
              tr.y < p.y &&
              p.y - (tr.y + tr.length) < 60 &&
              Math.abs(tr.x - pCx) < 62
          )
        : undefined;

    const wallBlockingBelow = world.platforms.find(
      (w) =>
        w.kind === "solid" &&
        w.h >= 44 &&
        p.y + p.h > w.curY + 4 &&
        p.y < w.curY + w.h - 4 &&
        targetY > w.curY + w.h - 24 &&
        ((targetX < w.curX && p.x >= w.curX + w.w - 6) ||
          (targetX > w.curX + w.w && p.x + p.w <= w.curX + 6))
    );

    const activeSpikesAhead = world.traps.find(
      (tr) =>
        tr.kind === "timed_spikes" &&
        tr.state !== "idle" &&
        Math.abs(tr.y - (p.y + p.h)) < 36 &&
        (tr.x + (tr.w ?? 52) / 2 - pCx) * dirSign > -14 &&
        (tr.x + (tr.w ?? 52) / 2 - pCx) * dirSign < 76
    );

    // Dodge horizontally around a flying enemy overlapping or swooping down near us
    const flyerRisingAvoid = !p.onGround
      ? world.enemies.find((en) => {
          if (!en.alive || !en.fly) return false;
          const enCx = en.x + en.w / 2;
          const vertLimit = p.vy < -220 ? 175 : 115;
          return (
            Math.abs(enCx - pCx) < 64 &&
            en.y <= p.y + p.h &&
            p.y - (en.y + en.h) < vertLimit
          );
        })
      : standingPlat
        ? world.enemies.find((en) => {
            if (!en.alive || !en.fly) return false;
            const enCx = en.x + en.w / 2;
            return (
              Math.abs(enCx - pCx) < 76 &&
              en.y + en.h >= p.y - 10 &&
              en.y <= p.y + p.h
            );
          })
        : undefined;
    if (flyerRisingAvoid) {
      const enCx = flyerRisingAvoid.x + flyerRisingAvoid.w / 2;
      const avoidDir = pCx >= enCx ? 1 : -1;
      const targetSign = targetX > pCx + 6 ? 1 : targetX < pCx - 6 ? -1 : 0;
      const safeInAir =
        !p.onGround && (airBelowIdx >= 0 || avoidDir === targetSign || targetSign === 0);
      if (
        safeInAir ||
        (p.onGround &&
          standingPlat &&
          ((avoidDir > 0 && p.x + p.w < standingPlat.curX + standingPlat.w - 14) ||
            (avoidDir < 0 && p.x > standingPlat.curX + 14)))
      ) {
        rawMoveX = avoidDir;
      } else if (safeToPauseOnGround) {
        rawMoveX = 0;
      }
    }

    // If a wall blocks horizontal path to a lower target, step slightly away from the wall to drop cleanly past its bottom
    if (wallBlockingBelow) {
      const wallMid = wallBlockingBelow.curX + wallBlockingBelow.w / 2;
      const clearLeft = wallBlockingBelow.curX - p.w - 10;
      const clearRight = wallBlockingBelow.curX + wallBlockingBelow.w + 10;
      if (pCx >= wallMid && p.x < clearRight) {
        rawMoveX = 1;
      } else if (pCx < wallMid && p.x > clearLeft) {
        rawMoveX = -1;
      } else {
        rawMoveX = 0;
      }
    }

    // If a pendulum swings over standing position, retreat to a safe end rather than freezing inside its swing zone
    if (pendulumOnCurPlat && standingPlat) {
      const leftSafeX = standingPlat.curX + 12;
      const rightSafeX = standingPlat.curX + standingPlat.w - 12;
      let goSafeX = pCx <= pendulumOnCurPlat.x ? leftSafeX : rightSafeX;
      const ballBlockingRetreat =
        Math.abs(pendulumOnCurPlat.ballX - pCx) < 42 &&
        (pendulumOnCurPlat.ballX - pCx) * (goSafeX - pCx) > 0;
      if (ballBlockingRetreat && Math.abs(pendulumOnCurPlat.x - pCx) < 52) {
        goSafeX = goSafeX === leftSafeX ? rightSafeX : leftSafeX;
      }
      rawMoveX =
        ballBlockingRetreat && Math.abs(pendulumOnCurPlat.x - pCx) >= 52
          ? 0
          : Math.abs(goSafeX - pCx) <= 6
            ? 0
            : goSafeX > pCx
              ? 1
              : -1;
    } else if (
      safeToPauseOnGround &&
      !flyerRisingAvoid &&
      (hoppingEnemyAirborneAhead ||
        flyingEnemyInArc ||
        activePendulumAhead ||
        (activeSpikesAhead && activeSpikesAhead.state === "active" && Math.abs(activeSpikesAhead.x + 26 - pCx) < 50))
    ) {
      rawMoveX = 0;
    }

    const moveX =
      !droppingDown &&
      !wantWaitForMoving &&
      !crateDropTarget &&
      !wallBlockingBelow &&
      p.onGround &&
      standingPlat &&
      p.x > standingPlat.curX + 44 &&
      p.x + p.w < standingPlat.curX + standingPlat.w - 44 &&
      anchorStuckFrames > 60 &&
      anchorStuckFrames % 60 >= 48
        ? -rawMoveX
        : rawMoveX;

    const edgePad = p.speedBoostTime > 0 ? 44 : 24;
    const nearEdge =
      !droppingDown &&
      !wantWaitForMoving &&
      Boolean(standingPlat) &&
      ((moveX > 0 && p.x + p.w >= standingPlat!.curX + standingPlat!.w - edgePad) ||
        (moveX < 0 && p.x <= standingPlat!.curX + edgePad));

    const hazardAhead = world.act.hazards.some(
      (h) =>
        Math.abs(h.y - (p.y + p.h)) < 40 &&
        ((moveX >= 0 && h.x >= p.x && h.x <= p.x + p.w + 64) ||
          (moveX <= 0 && h.x + h.w <= p.x + p.w && h.x + h.w >= p.x - 64))
    );

    const underSolidWall = world.platforms.some((w) => {
      if (w.kind !== "solid" || w.h < 44) return false;
      if (
        p.x + p.w > w.curX + 2 &&
        p.x < w.curX + w.w - 2 &&
        p.y >= w.curY + w.h - 4 &&
        p.y - (w.curY + w.h) < 125
      ) {
        return true;
      }
      if (
        p.onGround &&
        standingPlat &&
        w.curY < p.y &&
        w.curY + w.h > p.y - 105 &&
        w.curY + w.h <= p.y + 8 &&
        standingPlat.curX < w.curX + w.w &&
        standingPlat.curX + standingPlat.w > w.curX
      ) {
        if (targetX > pCx && w.curX >= p.x + p.w - 4 && w.curX - (p.x + p.w) < 95) {
          return true;
        }
        if (targetX < pCx && w.curX + w.w <= p.x + 4 && p.x - (w.curX + w.w) < 95) {
          return true;
        }
      }
      return false;
    });

    const enemyJumpNeeded = Boolean(
      groundEnemyAhead &&
        !hoppingEnemyAirborneAhead &&
        !underSolidWall &&
        (groundEnemyAhead.x + groundEnemyAhead.w / 2 - pCx) * dirSign > -8 &&
        Math.abs(groundEnemyAhead.x + groundEnemyAhead.w / 2 - pCx) < 88
    );

    const crateAhead = world.platforms.some(
      (pl) =>
        pl.kind === "breakable" &&
        !pl.broken &&
        p.y + p.h > pl.curY + 4 &&
        p.y < pl.curY + pl.h - 4 &&
        (pl.curX + pl.w / 2 - pCx) * dirSign > -10 &&
        (pl.curX + pl.w / 2 - pCx) * dirSign < 145
    );

    const readyToJumpUp =
      !underSolidWall &&
      !wantWaitForMoving &&
      !activeBrokenHole &&
      targetY < p.y + p.h - 24 &&
      (nextPlat
        ? hasHorizOverlapNext
          ? Math.abs(pCx - targetX) <= 68
          : nearEdge || Math.abs(pCx - targetX) <= 80
        : Math.abs(targetX - pCx) <= 130);

    const readyForBounceDiveJump = Boolean(
      wantBounceSuperDive &&
        p.onGround &&
        Math.abs(pCx - targetX) <= 16
    );

    const readyForCrateDiveJump = Boolean(
      crateDropTarget &&
        p.onGround &&
        Math.abs(pCx - (crateDropTarget.curX + crateDropTarget.w / 2)) <= 56
    );

    const crateJumpNeeded = Boolean(
      crateAhead &&
        !crateDropTarget &&
        !activeBrokenHole &&
        (p.abilityCooldown > 0 || world.game.ability === "shoot")
    );

    const avoidUnwantedBounceJump = Boolean(
      p.onGround &&
        !activeBouncePad &&
        curPlat &&
        nextPlat &&
        !world.platforms.some(
          (w) =>
            w.id !== curPlat!.id &&
            w.kind === "solid" &&
            w.h >= 44 &&
            w.curY < curPlat!.curY - 24 &&
            w.curY >= curPlat!.curY - 140 &&
            ((dirSign > 0 && w.curX >= pCx - 10 && w.curX <= pCx + 150) ||
              (dirSign < 0 && w.curX + w.w <= pCx + 10 && w.curX + w.w >= pCx - 150))
        ) &&
        (() => {
          const pad = getBounceOn(curPlat);
          if (!pad || pad.id === curPlat.id) return false;
          const padCx = pad.curX + pad.w / 2;
          return (
            (padCx - pCx) * dirSign > 0 &&
            (padCx - pCx) * dirSign < pad.w / 2 + 34 &&
            Math.abs(p.y + p.h - curPlat.curY) <= 8
          );
        })()
    );

    const wantGroundJump =
      p.onGround &&
      !activePendulumOverhead &&
      ((!droppingDown &&
        nearEdge &&
        !flyingEnemyAbove &&
        !(flyingEnemyInArc && safeToPauseOnGround)) ||
        (!flyingEnemyAbove &&
          !activeBrokenHole &&
          (hazardAhead ||
            Boolean(activeSpikesAhead && activeSpikesAhead.state === "warn") ||
            enemyJumpNeeded ||
            crateJumpNeeded ||
            avoidUnwantedBounceJump ||
            incomingProj ||
            readyToJumpUp ||
            readyForBounceDiveJump ||
            readyForCrateDiveJump ||
            (!droppingDown && !wantWaitForMoving && (stuckFrames > 10 || anchorStuckFrames > 25) && frame % 8 === 0))));

    const overSafeLanding = Boolean(
      !p.onGround &&
        (lastGroundedIdx === -1 ||
          (airBelowIdx >= 0 &&
            world.platforms[airBelowIdx]!.curY - (p.y + p.h) <= 75 &&
            pCx >= world.platforms[airBelowIdx]!.curX + 6 &&
            pCx <= world.platforms[airBelowIdx]!.curX + world.platforms[airBelowIdx]!.w - 6 &&
            ((airBelowIdx === nextIdx && p.y + p.h <= targetY + 14) || airBelowIdx === curIdx)))
    );

    const overNextPlatHoriz = Boolean(
      nextPlat && pCx >= nextPlat.curX + 8 && pCx <= nextPlat.curX + nextPlat.w - 8
    );
    const descending =
      (overNextPlatHoriz || airBelowIdx >= 0) &&
      targetY > p.y + p.h + 36 &&
      p.y + p.h < world.act.worldHeight - 160;
    const fallingDanger = !p.onGround && !overSafeLanding && airBelowIdx === -1 && p.vy > 40;
    const nextHasEntryCrate = Boolean(
      nextPlat &&
        world.platforms.some(
          (pl) =>
            pl.kind === "breakable" &&
            !pl.broken &&
            pl.curX >= nextPlat!.curX - 8 &&
            pl.curX <= nextPlat!.curX + 64 &&
            pl.curY >= nextPlat!.curY - 84 &&
            pl.curY <= nextPlat!.curY + 8
        )
    );
    const airEnemyBlockingJump = world.enemies.some(
      (en) =>
        en.alive &&
        !en.fly &&
        Math.abs(en.x + en.w / 2 - pCx) < 62 &&
        p.y + p.h > en.y + 4 &&
        p.y < en.y + en.h + 6
    );
    const wantAirJump =
      !droppingDown &&
      !activeBrokenHole &&
      !descending &&
      !overSafeLanding &&
      !wantBounceSuperDive &&
      !wantCrateDive &&
      !p.onGround &&
      !flyingEnemyAbove &&
      p.airJumpsUsed === 0 &&
      (airEnemyBlockingJump ||
        (nextHasEntryCrate &&
          nextPlat &&
          p.x + p.w >= nextPlat.curX - 135 &&
          p.x < nextPlat.curX + 40 &&
          p.y + p.h > nextPlat.curY - 84 &&
          (p.abilityCooldown > 0 || world.game.ability === "shoot")) ||
        (crateAhead && (p.abilityCooldown > 0 || world.game.ability === "shoot")) ||
        (fallingDanger && (p.y + p.h > targetY - 12 || Math.abs(targetX - pCx) > 40)) ||
        (p.vy > 55 &&
          (targetY < p.y + p.h - 14 || Math.abs(targetX - pCx) > 75 || incomingProj) &&
          frame % 5 === 0));
    const chimneyOuterWallKickAway = Boolean(
      activeChimneyLeftW &&
        activeChimneyRightW &&
        p.y + p.h > activeChimneyTopExitY + 14 &&
        ((pCx < activeChimneyLeftW.curX + activeChimneyLeftW.w - 4 && p.wallSlideDir === 1) ||
          (pCx > activeChimneyRightW.curX + 4 && p.wallSlideDir === -1))
    );
    const wantWallJump =
      !descending &&
      !crateDropTarget &&
      !activeBrokenHole &&
      !wallBlockingBelow &&
      !chimneyOuterWallKickAway &&
      !(wallSlideIdx >= 0 &&
        curPlat &&
        nextPlat &&
        nextPlat.curY > curPlat.curY + 20 &&
        (targetX - pCx) * p.wallSlideDir < 0) &&
      p.wallSlideDir !== 0 &&
      frame % 3 === 0;

    const jumpPressed = wantGroundJump || wantAirJump || wantWallJump;
    const jumpHeld = jumpPressed || (!p.onGround && p.vy < 0);

    const bounceTargetUnderUs =
      !p.bounceLaunch &&
      (wantBounceSuperDive || targetY < p.y + p.h - 160) &&
      world.platforms.some(
        (bp) =>
          bp.kind === "bounce" &&
          bp.id !== bouncedOffPadId &&
          pCx >= bp.curX - 12 &&
          pCx <= bp.curX + bp.w + 12 &&
          p.y + p.h <= bp.curY + 4 &&
          bp.curY - (p.y + p.h) <= 155
      );
    const enemyStompUnderUs =
      !p.onGround &&
      world.enemies.some(
        (en) =>
          en.alive &&
          !en.fly &&
          Math.abs(en.x + en.w / 2 - pCx) < 26 &&
          p.y + p.h <= en.y + 8 &&
          p.y + p.h >= en.y - 95
      );
    const diveHeld = Boolean(
      !wantUpdraftRide &&
        !p.onGround &&
        ((p.vy > -180 && bounceTargetUnderUs) ||
          (p.vy > -180 && wantCrateDive) ||
          (p.vy > -180 &&
            activeBrokenHole &&
            p.y + p.h <= activeBrokenHole.curY + activeBrokenHole.h + 12 &&
            Math.abs(pCx - targetX) <= 12) ||
          (p.vy > 40 && enemyStompUnderUs))
    );

    const safeToDashEnemy = Boolean(
      groundEnemyAhead &&
        world.game.ability === "dash" &&
        p.onGround &&
        dirSign !== 0 &&
        p.facing === dirSign &&
        groundEnemyAhead.behavior !== "hop" &&
        Math.abs(groundEnemyAhead.x + groundEnemyAhead.w / 2 - pCx) < 92 &&
        standingPlat &&
        (dirSign > 0
          ? standingPlat.curX + standingPlat.w - (p.x + p.w) >= 135
          : p.x - standingPlat.curX >= 135)
    );
    const safeAirEnemyDash = Boolean(
      airEnemyBlockingJump &&
        world.game.ability === "dash" &&
        !p.onGround &&
        airBelowIdx >= 0 &&
        moveX !== 0 &&
        p.facing === moveX
    );
    const wantAirDashToTarget =
      world.act.archetype !== "tower" &&
      !droppingDown &&
      !activeBrokenHole &&
      !crateDropTarget &&
      !overSafeLanding &&
      !nextHasEntryCrate &&
      !p.onGround &&
      !flyingEnemyInArc &&
      moveX !== 0 &&
      p.facing === moveX &&
      world.game.ability === "dash" &&
      p.vy >= -20 &&
      p.y + p.h <= targetY - 4 &&
      liveGapToNext > 195 &&
      airBelowIdx === -1;
    const safeToStuckAbility = Boolean(
      p.onGround &&
        standingPlat &&
        stuckFrames > 24 &&
        frame % 15 === 0 &&
        (moveX === 0 || p.facing === moveX) &&
        (world.game.ability === "shoot" || standingPlat.w >= 260)
    );
    const safeCrateAbility = Boolean(
      crateAhead &&
        !crateDropTarget &&
        !activeBrokenHole &&
        (p.onGround || (nextPlat && p.y + p.h <= nextPlat.curY + 16))
    );
    const wantAbility =
      !activeBrokenHole &&
      !crateDropTarget &&
      p.abilityCooldown <= 0 &&
      (safeCrateAbility ||
        (!droppingDown &&
          (Boolean(shootTargetEnemy) ||
            safeToDashEnemy ||
            safeAirEnemyDash ||
            wantAirDashToTarget ||
            safeToStuckAbility)));
    const abilityPressed = wantAbility && !prevAbility;

    if (jumpPressed || abilityPressed || p.wallSlideDir !== 0 || diveHeld) {
      usedParkourAction = true;
    }

    prevAbility = wantAbility;
    lastDebug = `cur=${curPlat?.id ?? "none"}(${curIdx}) dest=${destIdx} next=${nextPlat?.id ?? "none"} tx=${Math.round(targetX)} mx=${moveX} vx=${Math.round(p.vx)} vy=${Math.round(p.vy)} onG=${p.onGround} bL=${p.bounceLaunch} dive=${diveHeld}`;

    stepStickerWorld(
      world,
      {
        moveX: p.wallSlideDir !== 0 && p.wallJumpLockTimer > 0 ? -p.wallSlideDir : moveX,
        moveY: diveHeld ? 1 : 0,
        diveHeld,
        jumpHeld,
        jumpPressed,
        abilityPressed,
      },
      dt
    );
    assertWorldHasNoNaN(world);
  }

  return {
    cleared: world.status === "act_clear" || world.status === "victory",
    frames: maxFrames,
    usedParkourAction,
    debug: lastDebug,
  };
}

export function advanceThroughTransition(world: StickerWorldState, dt = 0.016): void {
  if (world.status === "act_clear") {
    for (let i = 0; i < 140; i += 1) {
      stepStickerWorld(world, IDLE_INPUT, dt);
      if (world.status !== "act_clear") return;
    }
    Object.assign(world, advanceNextAct(world));
  }
}

export function countPlatformsByKind(
  act: StickerActDef,
  kind: StickerPlatform["kind"]
): number {
  return act.platforms.filter((p) => p.kind === kind).length;
}

export function buildActFromBlueprint(
  actBp: StickerPlatformerBlueprint["acts"][number],
  options?: {
    ability?: StickerAbility;
    difficulty?: "easy" | "normal" | "hard";
    seed?: number;
    actIndex?: 0 | 1 | 2;
    speed?: number;
    jumpPower?: number;
    gravity?: number;
  }
): { game: StickerGameDef; act: StickerActDef } {
  const actIndex = options?.actIndex ?? (actBp.archetype === "boss" ? 2 : 1);
  const fillerRun = {
    title: "Стартовая тропа",
    introLine: "Вперёд!",
    archetype: "run" as const,
    biome: actBp.biome,
    enemyCount: 2,
    itemCount: 6,
    hasBounce: true,
    hasMoving: false,
    hasCrumbling: false,
  };
  const acts: StickerPlatformerBlueprint["acts"] = [
    actIndex === 0 ? actBp : fillerRun,
    actIndex === 1 ? actBp : fillerRun,
    actIndex === 2 ? actBp : fillerRun,
  ];
  const bp = makeMinimalBlueprint({
    ability: options?.ability ?? "double_jump",
    difficulty: options?.difficulty ?? "normal",
    ...(options?.speed !== undefined ? { speed: options.speed } : {}),
    ...(options?.jumpPower !== undefined ? { jumpPower: options.jumpPower } : {}),
    ...(options?.gravity !== undefined ? { gravity: options.gravity } : {}),
    acts,
  });
  const game = buildStickerPlatformer(bp, makeMinimalSprites(), options?.seed ?? 12345);
  return { game, act: game.acts[actIndex]! };
}

export function renderBiomeWithSpy(
  biome: StickerBiome,
  opts?: {
    cssW?: number;
    cssH?: number;
    cameraX?: number;
    cameraY?: number;
    time?: number;
    twist?: StickerActDef["twist"];
  }
): CanvasSpy {
  const act = makeSyntheticAct({
    biome,
    ...(opts?.twist ? { twist: opts.twist } : {}),
  });
  const game = makeSyntheticGame({ acts: [act, act, act] });
  const world = createStickerWorld(game);
  world.cameraX = opts?.cameraX ?? 24;
  world.cameraY = opts?.cameraY ?? 0;
  world.time = opts?.time ?? 1.2;
  const cssW = opts?.cssW ?? 800;
  const cssH = opts?.cssH ?? 450;
  const viewRatio = 800 / 450;
  const screenRatio = cssW / Math.max(1, cssH);
  const scale = screenRatio >= viewRatio ? cssH / 450 : cssW / 800;
  const viewW = cssW / scale;
  const offsetX = (viewW - 800) * 0.5;
  const spy = createCanvasSpy({
    throwOnFilter: true,
    expectedWorldTranslateX: offsetX - world.cameraX,
  });
  renderStickerWorld(spy.ctx, world, cssW, cssH);
  return spy;
}

export function signatureOfBackgroundDecor(
  spy: CanvasSpy,
  excludeColors: ReadonlySet<string> = new Set()
): string {
  const decor = spy.getBackgroundDecorCalls();
  const counts: Record<string, number> = {};
  const colors = new Set<string>();
  for (const c of decor) {
    counts[c.op] = (counts[c.op] ?? 0) + 1;
    if (
      (c.op === "fill" || c.op === "fillRect" || c.op === "fillText") &&
      typeof c.fillStyle === "string" &&
      !excludeColors.has(c.fillStyle)
    ) {
      colors.add(c.fillStyle);
    }
    if (
      (c.op === "stroke" || c.op === "strokeRect" || c.op === "strokeText") &&
      typeof c.strokeStyle === "string" &&
      !excludeColors.has(c.strokeStyle)
    ) {
      colors.add(c.strokeStyle);
    }
  }
  const sortedCounts = Object.fromEntries(
    Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))
  );
  return JSON.stringify({ counts: sortedCounts, colors: [...colors].sort() });
}
