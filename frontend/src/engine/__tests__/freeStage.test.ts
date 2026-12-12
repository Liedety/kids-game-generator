import { describe, expect, it } from "vitest";
import {
  FREE_TILE_SIZE,
  GameDefinitionSchema,
  type GameDefinition,
} from "@kids-game/shared";
import {
  createFreeGameState,
  renderFreeFrame,
  resolveFreeControlsLabel,
  stepFreeGame,
  type FreeGameInput,
} from "../freeStage.ts";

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
});
