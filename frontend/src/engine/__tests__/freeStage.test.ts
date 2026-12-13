import { describe, expect, it } from "vitest";
import {
  FREE_TILE_SIZE,
  GameDefinitionSchema,
  hasEmoji,
  type GameDefinition,
} from "@kids-game/shared";
import {
  computeFreeEntityDrawLayout,
  createFreeGameState,
  renderFreeFrame,
  renderTopDownTiles,
  resolveFreeControlsLabel,
  stepFreeGame,
  type FreeGameInput,
} from "../freeStage.ts";
import { pickGameOverCopy } from "../gameOverScreen.ts";
import { deriveVisualPalette } from "../paletteShade.ts";
import {
  renderTopDownFloor16Bit,
  renderTopDownWall16Bit,
  resolveTopDownWallTheme,
  type TopDownWallTheme,
} from "../topDownTiles16Bit.ts";
import { ITEM_MATRICES } from "../pixelSprites.ts";

const IDLE_INPUT: FreeGameInput = {
  dx: 0,
  dy: 0,
  actionA: false,
  actionB: false,
};

const VALID_CUSTOM_HALF = [
  "..1111",
  ".11221",
  "113341",
  "111111",
  ".12211",
  ".1111.",
  "..111.",
  ".11111",
  "112211",
  "11111.",
  ".11.1.",
  ".22.2.",
];

function makeGrid(width: number, height: number): string[] {
  const rows: string[] = [];
  for (let y = 0; y < height; y += 1) {
    if (y === 0 || y === height - 1) {
      rows.push("#".repeat(width));
    } else {
      rows.push(`#${".".repeat(width - 2)}#`);
    }
  }
  return rows;
}

function makeFreeGameFixture(heroAction: "pulse" | "shoot" = "pulse"): GameDefinition {
  const tilesS = makeGrid(16, 12);
  tilesS[2] = `${tilesS[2].slice(0, 2)}S${tilesS[2].slice(3)}`;
  tilesS[9] = `${tilesS[9].slice(0, 13)}E${tilesS[9].slice(14)}`;

  const tilesM = makeGrid(22, 16);
  tilesM[3] = `${tilesM[3].slice(0, 3)}S${tilesM[3].slice(4)}`;

  const tilesL = makeGrid(28, 20);
  tilesL[3] = `${tilesL[3].slice(0, 3)}S${tilesL[3].slice(4)}`;
  tilesL[10] = `${tilesL[10].slice(0, 10)}~~~~${tilesL[10].slice(14)}`;
  tilesL[10] = `${tilesL[10].slice(0, 11)}==${tilesL[10].slice(13)}`;
  tilesL[17] = `${tilesL[17].slice(0, 24)}E${tilesL[17].slice(25)}`;

  return GameDefinitionSchema.parse({
    mode: "free",
    subgenre: "classic",
    title: "Тайный Лабиринт",
    summary: "Собери звёздные кристаллы и открой портал.",
    introLine: "Вперёд в лабиринт за кристаллами!",
    victoryLine: "Все три этапа пройдены!",
    genre: "Приключение",
    themeId: "space",
    accentColor: "#FFE066",
    coverArt: null,
    controlsHint: "Крестовина — шаг, A — действие, B — рывок",
    difficulty: "normal",
    palette: {
      sky: "#131D2B",
      ground: "#2B4635",
      platform: "#4E7A5B",
      hazard: "#EF4444",
      hero: "#F4B942",
      accent: "#FFE066",
    },
    hero: {
      name: "Звёздочка",
      sprite: "cat",
      color: "#F4B942",
      speed: 74,
      jumpForce: 150,
      gravity: 320,
      maxJumps: 2,
      dashEnabled: true,
      hat: "crown",
      accessory: "cape",
      accessoryColor: "#EF4444",
    },
    free: {
      heroAction,
      customSprites: [{ name: "Кристаллик", half: VALID_CUSTOM_HALF }],
      stages: [
        {
          name: "Этап 1",
          biome: "space",
          weather: "stars",
          layout: "maze",
          width: 16,
          height: 12,
          tiles: tilesS,
          spawn: { x: 2, y: 2 },
          exit: { x: 13, y: 9, locked: true },
          instances: [
            {
              id: "gem_0",
              entityId: "gem",
              name: "Кристалл",
              x: 3,
              y: 2,
              role: "item",
              behavior: "collectible",
              sprite: "custom:0",
              speed: 0.2,
              hp: 1,
            },
            {
              id: "gem_1",
              entityId: "gem",
              name: "Кристалл",
              x: 5,
              y: 2,
              role: "item",
              behavior: "collectible",
              sprite: "gem",
              speed: 0.2,
              hp: 1,
            },
            {
              id: "slime_0",
              entityId: "slime_guard",
              name: "Слизень",
              x: 10,
              y: 8,
              role: "enemy",
              behavior: "patrol",
              sprite: "slime",
              speed: 0.4,
              hp: 2,
            },
            {
              id: "trap_0",
              entityId: "lava_vent",
              name: "Искра",
              x: 8,
              y: 5,
              role: "hazard",
              behavior: "timed_hazard",
              sprite: "fire_imp",
              speed: 0.2,
              hp: 1,
            },
          ],
          win: { type: "collect_n", target: "gem", n: 2 },
          lose: [{ type: "hp_zero" }],
          triggers: [{ when: "collected_all", then: "open_exit", entityId: "gem" }],
          difficulty: 0.8,
          seed: 101,
        },
        {
          name: "Этап 2",
          biome: "castle",
          weather: "none",
          layout: "arena",
          width: 22,
          height: 16,
          tiles: tilesM,
          spawn: { x: 3, y: 3 },
          instances: [
            {
              id: "bot_0",
              entityId: "bot",
              name: "Страж",
              x: 6,
              y: 3,
              role: "enemy",
              behavior: "turret",
              sprite: "turret",
              speed: 0.35,
              hp: 1,
            },
          ],
          win: { type: "defeat_n", target: "bot", n: 1 },
          lose: [{ type: "timer_out", seconds: 40 }],
          triggers: [],
          difficulty: 1.0,
          seed: 202,
        },
        {
          name: "Этап 3",
          biome: "forest",
          weather: "clouds",
          layout: "islands",
          width: 28,
          height: 20,
          tiles: tilesL,
          spawn: { x: 3, y: 3 },
          exit: { x: 24, y: 17, locked: false },
          instances: [
            {
              id: "chaser_0",
              entityId: "shadow",
              name: "Тень",
              x: 18,
              y: 14,
              role: "enemy",
              behavior: "chase",
              sprite: "ghost",
              speed: 0.5,
              hp: 2,
            },
          ],
          win: { type: "reach_exit" },
          lose: [{ type: "caught" }],
          triggers: [{ when: "timer", then: "enemies_flee", value: 3 }],
          difficulty: 1.1,
          seed: 303,
        },
      ],
    },
  });
}

function createMockCanvasCtx() {
  let saveCount = 0;
  let restoreCount = 0;
  const textCalls: string[] = [];
  const ctx = {
    canvas: { width: 640, height: 480 },
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    globalAlpha: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    save() {
      saveCount += 1;
    },
    restore() {
      restoreCount += 1;
    },
    scale() {},
    translate() {},
    fillRect() {},
    strokeRect() {},
    fillText(t: string) {
      textCalls.push(t);
    },
  } as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    getCounts: () => ({ saveCount, restoreCount }),
    resetCounts: () => {
      saveCount = 0;
      restoreCount = 0;
      textCalls.length = 0;
    },
    textCalls,
  };
}

describe("freeStage 16-bit engine", () => {
  it("resolves Russian control labels for pulse and shoot actions", () => {
    const pulseDef = makeFreeGameFixture("pulse");
    const shootDef = makeFreeGameFixture("shoot");
    expect(resolveFreeControlsLabel(pulseDef)).toEqual({
      aLabel: "ИМПУЛЬС",
      bLabel: "РЫВОК",
    });
    expect(resolveFreeControlsLabel(shootDef)).toEqual({
      aLabel: "ОГОНЬ",
      bLabel: "РЫВОК",
    });
  });

  it("pauses on story intro card and dismisses on player input", () => {
    const def = makeFreeGameFixture("pulse");
    const st = createFreeGameState(def, 0, { showIntroCard: true });
    expect(st.introCardActive).toBe(true);
    expect(st.stageIndex).toBe(0);
    expect(st.totalStages).toBe(3);

    const startX = st.stageState.hero.x;
    const idleSfx = stepFreeGame(st, def, IDLE_INPUT, 0.05);
    expect(idleSfx).toEqual([]);
    expect(st.introCardActive).toBe(true);
    expect(st.stageState.hero.x).toBe(startX);
    expect(st.stageState.elapsed).toBe(0);

    stepFreeGame(st, def, { ...IDLE_INPUT, dx: 1 }, 0.02);
    expect(st.introCardActive).toBe(false);
  });

  it("handles movement, dash (B), pulse/shoot (A), collectibles, damage, and camera updates", () => {
    const pulseDef = makeFreeGameFixture("pulse");
    const st = createFreeGameState(pulseDef, 0, { showIntroCard: false });

    const dashSfx = stepFreeGame(st, pulseDef, { ...IDLE_INPUT, dx: 1, actionB: true }, 0.02);
    expect(dashSfx).toContain("dash");
    expect(st.particles.length).toBeGreaterThan(0);

    const pulseSfx = stepFreeGame(st, pulseDef, { ...IDLE_INPUT, actionA: true }, 0.02);
    expect(pulseSfx).toContain("switch");
    expect(st.stageState.hero.pulseTimer).toBeGreaterThan(0);

    // Collect nearby gem_0 at tile (3, 2)
    let sawCoin = false;
    for (let i = 0; i < 20; i += 1) {
      const sfx = stepFreeGame(st, pulseDef, { ...IDLE_INPUT, dx: 1 }, 0.02);
      if (sfx.includes("coin")) sawCoin = true;
    }
    expect(sawCoin).toBe(true);
    expect(st.score).toBeGreaterThanOrEqual(25);
    expect(st.totalCollected).toBeGreaterThanOrEqual(1);
    expect(st.hudBounceT).toBeGreaterThan(0);

    // Shoot action on stage 1
    const shootDef = makeFreeGameFixture("shoot");
    const stShoot = createFreeGameState(shootDef, 1, { showIntroCard: false });
    const shootSfx = stepFreeGame(stShoot, shootDef, { ...IDLE_INPUT, dx: 1, actionA: true }, 0.02);
    expect(shootSfx).toContain("shoot");
    expect(stShoot.stageState.projectiles.some((p) => p.fromHero)).toBe(true);
    expect(stShoot.muzzleT).toBeGreaterThan(0);
  });

  it("progresses across stages via transition, handles stage loss + reset, and reaches final victory", () => {
    const def = makeFreeGameFixture("shoot");
    const st = createFreeGameState(def, 0, { showIntroCard: false });

    // Collect both gems on stage 0 to win stage 0
    for (let i = 0; i < 90; i += 1) {
      const sfx = stepFreeGame(st, def, { ...IDLE_INPUT, dx: 1 }, 0.02);
      if (sfx.includes("levelClear")) break;
    }
    expect(st.levelTransitionT).toBeGreaterThan(0);

    // Step through transition to load stage 1
    for (let i = 0; i < 120; i += 1) {
      stepFreeGame(st, def, IDLE_INPUT, 0.02);
      if (st.stageIndex === 1 && st.levelTransitionT <= 0) break;
    }
    expect(st.stageIndex).toBe(1);

    // Force timer_out loss on stage 1 and restart current stage
    st.stageState.status = "lost";
    st.stageState.loseReason = "timer_out";
    // Trigger loss detection by stepping when timer_out occurs naturally
    const stLoss = createFreeGameState(def, 1, { showIntroCard: false });
    stLoss.stageState.elapsed = 41;
    const lossSfx = stepFreeGame(stLoss, def, IDLE_INPUT, 0.02);
    expect(lossSfx).toContain("hurt");
    expect(stLoss.stageLost).toBe(true);
    expect(stLoss.loseText).toContain("ВРЕМЯ");

    const resetSfx = stepFreeGame(stLoss, def, { ...IDLE_INPUT, resetPressed: true }, 0.02);
    expect(resetSfx).toContain("switch");
    expect(stLoss.stageLost).toBe(false);
    expect(stLoss.stageIndex).toBe(1);

    // Stage 2 reach_exit -> final victory
    const stFinal = createFreeGameState(def, 2, { showIntroCard: false });
    stFinal.stageState.hero.x = 24 * FREE_TILE_SIZE + 3;
    stFinal.stageState.hero.y = 17 * FREE_TILE_SIZE + 3;
    const winSfx = stepFreeGame(stFinal, def, IDLE_INPUT, 0.02);
    expect(winSfx).toContain("win");
    expect(stFinal.won).toBe(true);
  });

  it("maintains exact saveCount === 1 && restoreCount === 1 across all render states on 640x480", () => {
    const def = makeFreeGameFixture("pulse");
    const mock = createMockCanvasCtx();

    // (a) Intro card
    const st = createFreeGameState(def, 0, { showIntroCard: true });
    renderFreeFrame(mock.ctx, st, def, 1000);
    expect(mock.getCounts()).toEqual({ saveCount: 1, restoreCount: 1 });
    expect(mock.textCalls.some((t) => t.includes("СТАРТ"))).toBe(true);

    // (b) Active gameplay with custom sprite, timed_hazard phases, pulse ring, dash ghosts, damaged enemy, projectiles, toast
    mock.resetCounts();
    st.introCardActive = false;
    st.stageState.hero.pulseTimer = 0.25;
    st.stageState.hero.dashTimer = 0.12;
    st.dashGhosts.push({ x: st.stageState.hero.x - 4, y: st.stageState.hero.y, flipX: false, ttl: 0.1 });
    st.toastText = "ВЫХОД ОТКРЫТ!";
    st.toastT = 1.5;
    st.stageState.projectiles.push({
      id: 99,
      fromHero: true,
      x: 50,
      y: 50,
      vx: 100,
      vy: 0,
      ttl: 1,
    });
    const patrol = st.stageState.entities.find((e) => e.id === "slime_0");
    if (patrol) patrol.hp = 1;
    const hazard = st.stageState.entities.find((e) => e.id === "trap_0");
    if (hazard) hazard.hazardPhase = "active";

    renderFreeFrame(mock.ctx, st, def, 2000);
    expect(mock.getCounts()).toEqual({ saveCount: 1, restoreCount: 1 });
    expect(mock.textCalls.some((t) => t.includes("ЭТАП 1/3"))).toBe(true);

    // (c) Transition
    mock.resetCounts();
    st.levelTransitionT = 1.1;
    renderFreeFrame(mock.ctx, st, def, 2500);
    expect(mock.getCounts()).toEqual({ saveCount: 1, restoreCount: 1 });

    // (d) Stage lost overlay
    mock.resetCounts();
    st.levelTransitionT = 0;
    st.stageLost = true;
    st.loseText = "ТЕБЯ ПОЙМАЛИ!";
    renderFreeFrame(mock.ctx, st, def, 3000);
    expect(mock.getCounts()).toEqual({ saveCount: 1, restoreCount: 1 });
    expect(mock.textCalls.some((t) => t.includes("ТЕБЯ ПОЙМАЛИ!"))).toBe(true);

    // (e) Victory screen
    mock.resetCounts();
    st.stageLost = false;
    st.won = true;
    st.winElapsed = 1.0;
    renderFreeFrame(mock.ctx, st, def, 3500);
    expect(mock.getCounts()).toEqual({ saveCount: 1, restoreCount: 1 });
    expect(mock.textCalls.some((t) => t.includes("ПОБЕДА"))).toBe(true);
  });

  it("centers 8x8 collectibles, clamps against adjacent water edges, and avoids pitch-black floor tiles", () => {
    const def = makeFreeGameFixture("pulse");
    const st = createFreeGameState(def, 0, { showIntroCard: false });
    const stage = st.stageState.stage;

    // 8x8 crystal at tile (5, 5): hitbox (5*16+3, 5*16+3, 10, 10), center at 5*16+8 = 88
    const crystalLayout = computeFreeEntityDrawLayout(
      stage,
      5 * FREE_TILE_SIZE + 3,
      5 * FREE_TILE_SIZE + 3,
      10,
      10,
      ITEM_MATRICES.crystal,
      0,
      24,
      0
    );
    expect(crystalLayout.visualCenterX).toBe(5 * FREE_TILE_SIZE + 8);
    expect(Math.abs(crystalLayout.visualCenterY - (24 + 5 * FREE_TILE_SIZE + 8))).toBeLessThanOrEqual(1);
    expect(crystalLayout.shadowX).toBeLessThan(crystalLayout.visualCenterX);

    // Adjacent water tile on the right at (6, 5): hero flush on right side of tile (5,5) must not overhang into water
    const waterStage = {
      ...stage,
      tiles: stage.tiles.map((row, ry) =>
        ry === 5 ? `${row.slice(0, 6)}~${row.slice(7)}` : row
      ),
    };
    const clampedHero = computeFreeEntityDrawLayout(
      waterStage,
      5 * FREE_TILE_SIZE + 6,
      5 * FREE_TILE_SIZE + 3,
      10,
      10,
      ITEM_MATRICES.crystal,
      0,
      24,
      0
    );
    expect(clampedHero.spriteX + 5).toBeLessThanOrEqual(6 * FREE_TILE_SIZE - 1);

    // Biome tile rendering never emits pure #000000 checkerboard floor
    for (const biome of ["space", "forest", "lava", "snow", "underwater"] as const) {
      const fills: string[] = [];
      const tileCtx = {
        fillStyle: "",
        fillRect: () => {
          fills.push(String(tileCtx.fillStyle).toUpperCase());
        },
      } as unknown as CanvasRenderingContext2D;
      const vp = deriveVisualPalette(def.palette, biome, def.hero.color);
      const biomeStageState = {
        ...st.stageState,
        stage: { ...waterStage, biome },
      };
      renderTopDownTiles(tileCtx, biomeStageState, vp, 0, 24, 1000);
      expect(fills.length).toBeGreaterThan(20);
      expect(fills.includes("#000000")).toBe(false);
    }
  });

  it("picks varied zero-emoji Game Over copy and tracks stageAttempts across retry & next stage", () => {
    const c1 = pickGameOverCopy("hp_zero", "Лисёнок", 101, 1);
    const c2 = pickGameOverCopy("hp_zero", "Лисёнок", 101, 2);
    const t1 = pickGameOverCopy("timer_out", "Лисёнок", 101, 1);
    const k1 = pickGameOverCopy("caught", "Лисёнок", 101, 1);

    expect(c1.headline).not.toContain("КОНЧИЛИСЬ СЕРДЦА");
    expect(c2.headline).not.toContain("КОНЧИЛИСЬ СЕРДЦА");
    expect(c1.headline).not.toBe(c2.headline);
    expect(t1.headline).toContain("ВРЕМЯ");
    expect(k1.subtitle).toContain("Лисёнок");
    expect(hasEmoji(JSON.stringify([c1, c2, t1, k1]))).toBe(false);

    const def = makeFreeGameFixture("shoot");
    const st = createFreeGameState(def, 0, { showIntroCard: false });
    expect(st.stageAttempts).toBe(1);
    stepFreeGame(st, def, { ...IDLE_INPUT, resetPressed: true }, 0.02);
    expect(st.stageAttempts).toBe(2);

    // Advancing to stage 1 resets stageAttempts to 1
    for (let i = 0; i < 90; i += 1) {
      const sfx = stepFreeGame(st, def, { ...IDLE_INPUT, dx: 1 }, 0.02);
      if (sfx.includes("levelClear")) break;
    }
    for (let i = 0; i < 120; i += 1) {
      stepFreeGame(st, def, IDLE_INPUT, 0.02);
      if (st.stageIndex === 1 && st.levelTransitionT <= 0) break;
    }
    expect(st.stageIndex).toBe(1);
    expect(st.stageAttempts).toBe(1);
  });

  it("renders high-contrast hero and enemy projectiles in freeStage with dark outline, white core, and save/restore = 1", () => {
    const def = makeFreeGameFixture("shoot");
    const st = createFreeGameState(def, 1, { showIntroCard: false });
    st.stageState.projectiles = [
      { id: 1, fromHero: true, x: 48, y: 48, vx: 120, vy: 0, ttl: 1 },
      { id: 2, fromHero: false, x: 72, y: 56, vx: -90, vy: 20, ttl: 1 },
    ];

    let saveCount = 0;
    let restoreCount = 0;
    const fills: string[] = [];
    const ctx = {
      canvas: { width: 640, height: 480 },
      fillStyle: "#000000",
      strokeStyle: "#000000",
      lineWidth: 1,
      globalAlpha: 1,
      font: "10px monospace",
      textAlign: "left",
      textBaseline: "alphabetic",
      fillRect: () => {
        fills.push(String(ctx.fillStyle).toUpperCase());
      },
      strokeRect: () => {},
      fillText: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      arc: () => {},
      fill: () => {},
      save: () => { saveCount += 1; },
      restore: () => { restoreCount += 1; },
      scale: () => {},
      translate: () => {},
      clearRect: () => {},
    } as unknown as CanvasRenderingContext2D;

    renderFreeFrame(ctx, st, def, 1000);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);
    expect(fills).toContain("#090D16");
    expect(fills).toContain("#FFFFFF");
    expect(fills.some((c) => c === "#FF2E63" || c === "#FF9F1C")).toBe(true);
  });

  it("renders 11 distinct topDownTiles16Bit wall/floor themes across puzzle and free without #000000", () => {
    const def = makeFreeGameFixture("pulse");
    const cases: Array<{
      biome: "forest" | "underwater" | "sky" | "castle" | "desert" | "snow" | "lava" | "space";
      tileStyle: "grass" | "stone" | "brick" | "wood_desk" | "metal" | "ice" | "sand" | "dark_rock" | "candy";
      expected: TopDownWallTheme;
    }> = [
      { biome: "forest", tileStyle: "grass", expected: "forest_hedge" },
      { biome: "underwater", tileStyle: "grass", expected: "coral_reef" },
      { biome: "sky", tileStyle: "grass", expected: "sky_marble" },
      { biome: "castle", tileStyle: "stone", expected: "castle_stone" },
      { biome: "castle", tileStyle: "brick", expected: "brick_wall" },
      { biome: "castle", tileStyle: "wood_desk", expected: "wood_shelf" },
      { biome: "space", tileStyle: "metal", expected: "metal_hull" },
      { biome: "snow", tileStyle: "ice", expected: "ice_crystal" },
      { biome: "desert", tileStyle: "sand", expected: "desert_sandstone" },
      { biome: "lava", tileStyle: "dark_rock", expected: "volcanic_rock" },
      { biome: "forest", tileStyle: "candy", expected: "candy_wafer" },
    ];

    const seenThemes = new Set<TopDownWallTheme>();
    const themePalettes = new Map<TopDownWallTheme, Set<string>>();

    for (const c of cases) {
      const style = {
        backdrop: "sky_day" as const,
        bgMotif: c.tileStyle === "wood_desk" ? ("bookshelves" as const) : ("trees" as const),
        tileStyle: c.tileStyle,
        propStyle: "flowers" as const,
        hazardStyle: "thorns" as const,
      };
      const theme = resolveTopDownWallTheme(c.biome, style);
      expect(theme).toBe(c.expected);
      seenThemes.add(theme);

      const vp = deriveVisualPalette(def.palette, c.biome, def.hero.color, style);
      const fills = new Set<string>();
      const ctx = {
        fillStyle: "",
        fillRect: () => {
          fills.add(String(ctx.fillStyle).toUpperCase());
        },
      } as unknown as CanvasRenderingContext2D;

      for (const mode of ["puzzle", "free"] as const) {
        renderTopDownWall16Bit(ctx, {
          sx: 0,
          sy: 0,
          tileSize: mode === "puzzle" ? 24 : 16,
          tx: 2,
          ty: 3,
          theme,
          style,
          vp,
          mode,
          neighbors: { up: false, down: false, left: true, right: true },
          nowMs: 1000,
        });
        renderTopDownFloor16Bit(ctx, {
          sx: 0,
          sy: 24,
          tileSize: mode === "puzzle" ? 24 : 16,
          tx: 2,
          ty: 4,
          theme,
          vp,
          mode,
          wallAbove: true,
        });
      }

      expect(fills.has("#000000")).toBe(false);
      themePalettes.set(theme, fills);
    }

    expect(seenThemes.size).toBe(11);
    expect(themePalettes.get("forest_hedge")).not.toEqual(themePalettes.get("metal_hull"));
    expect(themePalettes.get("wood_shelf")).not.toEqual(themePalettes.get("ice_crystal"));
    expect(themePalettes.get("volcanic_rock")).not.toEqual(themePalettes.get("candy_wafer"));
  });

  it("V2: renders slash, crates, plates, boost/ice, pickups, deliver_n carry, 24x24 boss, weather, and dark lantern with saveCount === 1", () => {
    const def = makeFreeGameFixture("shoot");
    def.free!.heroAction = "slash";
    expect(resolveFreeControlsLabel(def)).toEqual({ aLabel: "УДАР", bLabel: "РЫВОК" });

    const s0 = def.free!.stages[0];
    s0.tiles[2] = "#.SI+PB........#";
    s0.base = { x: 6, y: 2 };
    s0.lighting = "dark";
    s0.weather = "rain";
    s0.win = { type: "defeat_boss" };
    s0.crates = [{ id: "c0", x: 3, y: 4, drop: "shield" }];
    s0.plates = [{ id: "p0", x: 5, y: 2, effect: "spawn_bonus" }];
    s0.pickups = [{ id: "pk0", x: 7, y: 4, kind: "magnet" }];
    s0.boss = {
      name: "Лесной Голем",
      sprite: "golem",
      x: 11,
      y: 6,
      hp: 5,
      pattern: "charge",
      speed: 0.45,
    };

    const sim = createFreeGameState(def, 0);
    sim.stageState.hero.shieldActive = true;
    sim.stageState.hero.magnetTimer = 4;
    sim.stageState.hero.carryingSprite = "star";
    sim.stageState.hero.slashTimer = 0.12;

    let saveCount = 0;
    let restoreCount = 0;
    const scaleCalls: Array<[number, number]> = [];
    const drawnTexts: string[] = [];
    const ctx = {
      canvas: { width: 640, height: 480 },
      fillStyle: "#000000",
      strokeStyle: "#000000",
      globalAlpha: 1,
      lineWidth: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      save: () => {
        saveCount += 1;
      },
      restore: () => {
        restoreCount += 1;
      },
      scale: (sx: number, sy: number) => {
        scaleCalls.push([sx, sy]);
      },
      fillRect: () => {},
      strokeRect: () => {},
      fillText: (txt: string) => {
        drawnTexts.push(txt);
      },
    } as unknown as CanvasRenderingContext2D;

    stepFreeGame(sim, def, { dx: 1, dy: 0, actionA: true, actionB: false }, 1 / 60);
    renderFreeFrame(ctx, sim, def, 1200);

    expect(sim.camX).toBe(0);
    expect(scaleCalls).toEqual([[2.5, 2.5]]);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);
    expect(drawnTexts.some((t) => t.includes("Лесной Голем"))).toBe(true);
    expect(drawnTexts.some((t) => t.includes("БОСС 5/5"))).toBe(true);
  });
});
