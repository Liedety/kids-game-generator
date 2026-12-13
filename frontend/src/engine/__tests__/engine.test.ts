import {
  BIOME_TYPES,
  ENEMY_SPRITES,
  HAZARD_STYLE_TYPES,
  HERO_ACCESSORY_TYPES,
  HERO_HAT_TYPES,
  HERO_SPRITES,
  ITEM_SPRITES,
  SAMPLE_GAMES,
  WEATHER_TYPES,
  type GameDefinition,
} from "@kids-game/shared";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlatformerStage } from "../PlatformerStage.tsx";
import { renderPixelGlow16Bit, renderSkyAndParallax16Bit } from "../pixelRenderer16Bit.ts";
import { deriveVisualPalette } from "../paletteShade.ts";
import {
  createParticlePool,
  emitDustBurst16Bit,
  emitGoalLockBurst16Bit,
  emitSlideTrail16Bit,
  emitSparkBurst16Bit,
  emitStarBurst16Bit,
  emitUndoTrail16Bit,
  MAX_PARTICLES,
  renderParticles16Bit,
  stepParticles16Bit,
} from "../pixelParticles16Bit.ts";
import { computeVictoryStars } from "../victoryScreen.ts";
import {
  BOSS_24_MATRICES,
  CLOSED_HELMET_SPRITES,
  ENEMY_MATRICES,
  HERO_HEAD_Y_OFFSET,
  HERO_MATRICES,
  isBlinkWindow,
  ITEM_MATRICES,
  shouldSpriteBlink,
} from "../pixelSprites.ts";
import {
  createPlatformerState,
  RENDER_SCALE,
  renderPlatformerFrame,
  stepPlatformer,
  VIEW_H,
  VIEW_W,
  type PlatformerInput,
} from "../platformerCore.ts";
import {
  createShooterState,
  renderShooterFrame,
  stepShooter,
  type ShooterInput,
} from "../shooterCore.ts";
import {
  computePuzzleStars,
  createPuzzleState,
  PUZZLE_BANNER_SEC,
  PUZZLE_IRIS_CLOSE_SEC,
  PUZZLE_IRIS_OPEN_SEC,
  PUZZLE_TRANSITION_DURATION,
  renderPuzzleFrame,
  stepPuzzle,
  type PuzzleInput,
} from "../puzzleCore.ts";

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

const IDLE_INPUT: PlatformerInput = {
  left: false,
  right: false,
  jumpPressed: false,
  jumpHeld: false,
  dashPressed: false,
};

describe("Modular 2D Pixel-Art Platformer Engine", () => {
  it("validates all 6 SAMPLE_GAMES initialize and step cleanly without emojis", () => {
    expect(SAMPLE_GAMES).toHaveLength(6);
    for (const game of SAMPLE_GAMES) {
      expect(EMOJI_REGEX.test(JSON.stringify(game))).toBe(false);
      if (game.mode === "shooter") {
        const st = createShooterState(game);
        for (let i = 0; i < 15; i += 1) {
          stepShooter(
            st,
            game,
            { left: false, right: false, fireHeld: false, firePressed: false, dashPressed: false },
            0.016
          );
        }
        expect(Number.isFinite(st.px)).toBe(true);
        continue;
      }
      if (game.mode === "puzzle") {
        const st = createPuzzleState(game);
        stepPuzzle(
          st,
          game,
          {
            upPressed: false,
            downPressed: false,
            leftPressed: false,
            rightPressed: false,
            hintPressed: false,
            undoPressed: false,
            resetPressed: false,
          },
          0.016
        );
        expect(Number.isFinite(st.px)).toBe(true);
        continue;
      }
      const state = createPlatformerState(game);
      for (let i = 0; i < 20; i += 1) {
        stepPlatformer(state, game, IDLE_INPUT, 0.016);
      }
      expect(Number.isFinite(state.px)).toBe(true);
      expect(Number.isFinite(state.py)).toBe(true);
    }
  });

  it("supports double jump, dash, bounce pad, conveyor, checkpoint respawn, teleport, enemy stomp, and win", () => {
    const testGame: GameDefinition = {
      ...structuredClone(SAMPLE_GAMES[0]),
      levels: undefined,
      subgenre: "obby",
      hero: {
        name: "Тест",
        sprite: "knight",
        color: "#E5B24C",
        speed: 80,
        jumpForce: 155,
        gravity: 320,
        maxJumps: 2,
        dashEnabled: true,
      },
      level: {
        width: 320,
        height: 140,
        spawn: { x: 20, y: 80 },
        goal: { x: 210, y: 82, sprite: "flag" },
        itemSprite: "coin",
        platforms: [
          { x: 0, y: 92, w: 120, h: 20, kind: "solid" },
          { x: 120, y: 92, w: 30, h: 8, kind: "bounce", bounceForce: 230 },
          { x: 150, y: 92, w: 40, h: 8, kind: "conveyor", conveyorSpeed: 40 },
          { x: 190, y: 92, w: 60, h: 20, kind: "solid" },
        ],
        enemies: [
          {
            x: 80,
            y: 84,
            sprite: "slime",
            behavior: "patrol",
            speed: 0,
            range: 20,
            stompable: true,
          },
        ],
        coins: [{ x: 40, y: 84 }],
        checkpoints: [{ x: 60, y: 84 }],
        teleports: [{ x: 102, y: 82, targetX: 162, targetY: 78 }],
      },
    };

    const st = createPlatformerState(testGame);

    // Land on ground
    for (let i = 0; i < 15; i += 1) {
      stepPlatformer(st, testGame, IDLE_INPUT, 0.016);
    }
    expect(st.grounded).toBe(true);

    // First jump + double jump
    const sfx1 = stepPlatformer(
      st,
      testGame,
      { ...IDLE_INPUT, jumpPressed: true, jumpHeld: true },
      0.016
    );
    expect(sfx1).toContain("jump");
    const sfx2 = stepPlatformer(
      st,
      testGame,
      { ...IDLE_INPUT, jumpPressed: true, jumpHeld: true },
      0.016
    );
    expect(sfx2).toContain("doubleJump");

    // Dash
    const sfxDash = stepPlatformer(
      st,
      testGame,
      { ...IDLE_INPUT, dashPressed: true },
      0.016
    );
    expect(sfxDash).toContain("dash");

    // Coin + Checkpoint walk
    const st2 = createPlatformerState(testGame);
    for (let i = 0; i < 55; i += 1) {
      stepPlatformer(st2, testGame, { ...IDLE_INPUT, right: true }, 0.016);
    }
    expect(st2.coinsCollected).toBe(1);
    expect(st2.checkpointsHit[0]).toBe(true);

    // Enemy stomp from above
    const stStomp = createPlatformerState(testGame);
    stStomp.px = 80;
    stStomp.py = 78;
    stStomp.vy = 60;
    const sfxStomp = stepPlatformer(stStomp, testGame, IDLE_INPUT, 0.04);
    expect(sfxStomp).toContain("stomp");
    expect(stStomp.enemies[0].alive).toBe(false);

    // Goal win
    st2.px = 209;
    st2.py = 82;
    const sfxWin = stepPlatformer(st2, testGame, IDLE_INPUT, 0.016);
    expect(sfxWin).toContain("win");
    expect(st2.won).toBe(true);
  });

  it("supports multi-level progression with levelClear transition preserving score and coins", () => {
    const lvl1 = {
      name: "Уровень 1",
      biome: "forest" as const,
      weather: "clouds" as const,
      width: 200,
      height: 120,
      spawn: { x: 16, y: 84 },
      goal: { x: 160, y: 84, sprite: "flag" as const },
      itemSprite: "coin" as const,
      platforms: [{ x: 0, y: 96, w: 200, h: 24, kind: "solid" as const }],
      enemies: [],
      coins: [{ x: 40, y: 88 }],
      checkpoints: [],
      teleports: [],
    };
    const lvl2 = {
      ...structuredClone(lvl1),
      name: "Уровень 2",
      biome: "snow" as const,
      weather: "snow" as const,
      coins: [],
    };
    const multiGame: GameDefinition = {
      ...structuredClone(SAMPLE_GAMES[0]),
      level: lvl1,
      levels: [lvl1, lvl2],
    };

    const st = createPlatformerState(multiGame);
    expect(st.levelIndex).toBe(0);
    expect(st.totalLevels).toBe(2);

    // Collect coin in level 1
    st.px = 38;
    st.py = 86;
    stepPlatformer(st, multiGame, IDLE_INPUT, 0.016);
    expect(st.coinsCollected).toBe(1);
    expect(st.score).toBe(10);

    // Reach level 1 goal -> levelClear transition (not final win yet)
    st.px = 160;
    st.py = 84;
    const sfxClear = stepPlatformer(st, multiGame, IDLE_INPUT, 0.016);
    expect(sfxClear).toContain("levelClear");
    expect(st.won).toBe(false);
    expect(st.levelTransitionT).toBeGreaterThan(0);

    // Step through transition timer -> loads level 2 with preserved score & coins
    for (let i = 0; i < 40; i += 1) {
      stepPlatformer(st, multiGame, IDLE_INPUT, 0.05);
    }
    expect(st.levelIndex).toBe(1);
    expect(st.score).toBe(60); // 10 coin + 50 levelClear
    expect(st.coinsCollected).toBe(1);

    // Reach level 2 goal -> final win
    st.px = 160;
    st.py = 84;
    const sfxWin = stepPlatformer(st, multiGame, IDLE_INPUT, 0.016);
    expect(sfxWin).toContain("win");
    expect(st.won).toBe(true);
    expect(st.score).toBe(110);
  });

  it("supports locked goal with keys, switch bridge activation, all 4 power-ups, shooting, and mini-boss", () => {
    const v2Level = {
      name: "Босс-арена",
      biome: "castle" as const,
      weather: "embers" as const,
      width: 360,
      height: 140,
      spawn: { x: 16, y: 92 },
      goal: { x: 320, y: 92, sprite: "trophy" as const },
      itemSprite: "gem" as const,
      platforms: [
        { x: 0, y: 104, w: 180, h: 24, kind: "solid" as const },
        { x: 240, y: 104, w: 120, h: 24, kind: "solid" as const },
      ],
      enemies: [
        {
          x: 130,
          y: 96,
          sprite: "golem" as const,
          behavior: "patrol" as const,
          speed: 0,
          range: 16,
          stompable: true,
        },
      ],
      coins: [{ x: 112, y: 96 }],
      checkpoints: [],
      teleports: [],
      keys: [{ x: 60, y: 96 }],
      switches: [
        { x: 42, y: 96, bridgeX: 182, bridgeY: 104, bridgeW: 56, color: "#E5B24C" },
      ],
      powerUps: [
        { x: 28, y: 96, kind: "shield" as const },
        { x: 74, y: 96, kind: "superJump" as const },
        { x: 88, y: 96, kind: "magnet" as const },
        { x: 100, y: 96, kind: "speed" as const },
      ],
      boss: {
        x: 270,
        y: 88,
        sprite: "dragon" as const,
        hp: 2,
        pattern: "patrol" as const,
        speed: 0,
        range: 20,
      },
    };

    const v2Game: GameDefinition = {
      ...structuredClone(SAMPLE_GAMES[1]),
      hero: {
        name: "Стрелок",
        sprite: "ninja",
        color: "#E5B24C",
        speed: 80,
        jumpForce: 150,
        gravity: 320,
        maxJumps: 2,
        dashEnabled: true,
        action: "shoot",
        projectileKind: "fireball",
      },
      level: v2Level,
      levels: [v2Level],
    };

    const st = createPlatformerState(v2Game);
    const initialPlatCount = st.platforms.length;

    // 1. Goal is locked when keys & boss remain
    st.px = 320;
    st.py = 92;
    stepPlatformer(st, v2Game, IDLE_INPUT, 0.016);
    expect(st.won).toBe(false);

    // 2. Activate switch -> spawns solid bridge platform
    st.px = 42;
    st.py = 96;
    const sfxSw = stepPlatformer(st, v2Game, IDLE_INPUT, 0.016);
    expect(sfxSw).toContain("switch");
    expect(st.switchesActivated[0]).toBe(true);
    expect(st.platforms.length).toBe(initialPlatCount + 1);

    // 3. Collect key
    st.px = 60;
    st.py = 96;
    const sfxKey = stepPlatformer(st, v2Game, IDLE_INPUT, 0.016);
    expect(sfxKey).toContain("key");
    expect(st.keysCollected).toBe(1);

    // 4. Collect all 4 power-ups (shield, superJump, magnet, speed)
    st.px = 28;
    st.py = 96;
    expect(stepPlatformer(st, v2Game, IDLE_INPUT, 0.016)).toContain("powerup");
    expect(st.shieldActive).toBe(true);

    st.px = 74;
    st.py = 96;
    stepPlatformer(st, v2Game, IDLE_INPUT, 0.016);
    expect(st.superJumpT).toBeGreaterThan(0);

    st.px = 88;
    st.py = 96;
    stepPlatformer(st, v2Game, IDLE_INPUT, 0.016);
    expect(st.magnetT).toBeGreaterThan(0);
    // Magnet pulls coin at x=112 closer to player at x=88
    const coinStartX = st.coinPositions[0].x;
    stepPlatformer(st, v2Game, IDLE_INPUT, 0.03);
    expect(st.coinPositions[0].x).toBeLessThan(coinStartX);

    st.px = 100;
    st.py = 96;
    stepPlatformer(st, v2Game, IDLE_INPUT, 0.016);
    expect(st.speedT).toBeGreaterThan(0);

    // Speed power-up boosts horizontal velocity above base hero.speed (80)
    stepPlatformer(st, v2Game, { ...IDLE_INPUT, right: true }, 0.016);
    expect(st.vx).toBeGreaterThan(80);

    // 5. Shield absorbs enemy hit without respawning
    st.px = 130;
    st.py = 96;
    st.vy = 0;
    const sfxShieldHit = stepPlatformer(st, v2Game, IDLE_INPUT, 0.016);
    expect(sfxShieldHit).toContain("hurt");
    expect(st.shieldActive).toBe(false);
    expect(st.px).toBeGreaterThan(100); // did not respawn back at x=16

    // 6. Shoot projectile on button B -> kills enemy at x=130
    st.px = 110;
    st.py = 96;
    st.dir = 1;
    const sfxShoot = stepPlatformer(st, v2Game, { ...IDLE_INPUT, dashPressed: true }, 0.016);
    expect(sfxShoot).toContain("shoot");
    expect(st.projectiles.length).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 15; i += 1) {
      stepPlatformer(st, v2Game, IDLE_INPUT, 0.02);
    }
    expect(st.enemies[0].alive).toBe(false);

    // 7. Damage & defeat mini-boss with projectiles (2 HP)
    st.px = 248;
    st.py = 96;
    st.dir = 1;
    st.shootCooldownT = 0;
    stepPlatformer(st, v2Game, { ...IDLE_INPUT, dashPressed: true }, 0.016);
    let sawBossHit = false;
    for (let i = 0; i < 12; i += 1) {
      const sfx = stepPlatformer(st, v2Game, IDLE_INPUT, 0.02);
      if (sfx.includes("bossHit")) sawBossHit = true;
    }
    expect(sawBossHit).toBe(true);
    expect(st.boss!.hp).toBe(1);
    expect(st.boss!.alive).toBe(true);

    // Second shot defeats boss
    st.shootCooldownT = 0;
    stepPlatformer(st, v2Game, { ...IDLE_INPUT, dashPressed: true }, 0.016);
    for (let i = 0; i < 12; i += 1) {
      stepPlatformer(st, v2Game, IDLE_INPUT, 0.02);
    }
    expect(st.boss!.alive).toBe(false);

    // 8. Goal is now unlocked -> win!
    st.px = 320;
    st.py = 92;
    const sfxWin = stepPlatformer(st, v2Game, IDLE_INPUT, 0.016);
    expect(sfxWin).toContain("win");
    expect(st.won).toBe(true);
  });

  it("renders all 8 biomes, 5 weather effects, boss HP bar, level transition, and win overlays with finite coordinates", () => {
    const drawCalls: Array<{ x: number; y: number; w: number; h: number }> = [];
    const textCalls: string[] = [];
    const mockCtx = {
      canvas: { width: 640, height: 480 },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      font: "",
      textAlign: "left",
      fillRect(x: number, y: number, w: number, h: number) {
        drawCalls.push({ x, y, w, h });
      },
      strokeRect(x: number, y: number, w: number, h: number) {
        drawCalls.push({ x, y, w, h });
      },
      fillText(text: string) {
        textCalls.push(text);
      },
    } as unknown as CanvasRenderingContext2D;

    // Render all sample games (platformers across all levels, shooters via shooter renderer)
    for (const game of SAMPLE_GAMES) {
      if (game.mode === "shooter") {
        const st = createShooterState(game);
        renderShooterFrame(mockCtx, st, game, 1200);
        continue;
      }
      if (game.mode === "puzzle") {
        const st = createPuzzleState(game);
        renderPuzzleFrame(mockCtx, st, game, 1200);
        continue;
      }
      for (let lvlIdx = 0; lvlIdx < (game.levels?.length ?? 1); lvlIdx += 1) {
        const st = createPlatformerState(game, lvlIdx);
        renderPlatformerFrame(mockCtx, st, game, 1200);
      }
    }

    // Explicitly cover every biome and weather enum value + overlays
    const base = structuredClone(SAMPLE_GAMES[0]);
    for (let i = 0; i < BIOME_TYPES.length; i += 1) {
      const clone = structuredClone(base);
      clone.levels![0].biome = BIOME_TYPES[i];
      clone.levels![0].weather = WEATHER_TYPES[i % WEATHER_TYPES.length];
      clone.level = clone.levels![0];
      const st = createPlatformerState(clone, 0);
      st.shieldActive = true;
      st.superJumpT = 5;
      st.magnetT = 5;
      st.speedT = 5;
      if (i === 0) st.levelTransitionT = 1.0;
      if (i === 1) st.won = true;
      renderPlatformerFrame(mockCtx, st, clone, 2400);
    }

    expect(drawCalls.length).toBeGreaterThan(500);
    expect(
      drawCalls.every(
        (c) =>
          Number.isFinite(c.x) &&
          Number.isFinite(c.y) &&
          Number.isFinite(c.w) &&
          Number.isFinite(c.h)
      )
    ).toBe(true);
    expect(textCalls.some((t) => t.includes("УРОВЕНЬ 2/3"))).toBe(true);
    expect(textCalls.some((t) => t.includes("ПОБЕДА!"))).toBe(true);
  });

  it("scales 160x120 pixel world cleanly and renders HUD, toast, and overlays in native high-res", () => {
    const scaleCalls: Array<[number, number]> = [];
    const drawCalls: Array<{ x: number; y: number; w: number; h: number }> = [];
    const textEntries: Array<{ text: string; font: string; x: number; y: number }> = [];
    let saveCount = 0;
    let restoreCount = 0;

    const hiResCtx = {
      canvas: { width: VIEW_W * RENDER_SCALE, height: VIEW_H * RENDER_SCALE },
      imageSmoothingEnabled: true,
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      save() {
        saveCount += 1;
      },
      restore() {
        restoreCount += 1;
      },
      scale(sx: number, sy: number) {
        scaleCalls.push([sx, sy]);
      },
      measureText(text: string) {
        return { width: text.length * 16 };
      },
      fillRect(x: number, y: number, w: number, h: number) {
        drawCalls.push({ x, y, w, h });
      },
      strokeRect(x: number, y: number, w: number, h: number) {
        drawCalls.push({ x, y, w, h });
      },
      fillText(text: string, x: number, y: number) {
        textEntries.push({ text, font: hiResCtx.font, x, y });
      },
    } as unknown as CanvasRenderingContext2D;

    const game = SAMPLE_GAMES[0];
    const stToast = createPlatformerState(game, 2);
    stToast.score = 390;
    stToast.totalKeys = 2;
    stToast.keysCollected = 1;
    stToast.shieldActive = true;
    stToast.toastText = "CHECKPOINT";
    stToast.toastT = 1.0;
    renderPlatformerFrame(hiResCtx, stToast, game, 1000);

    const stTransition = createPlatformerState(game, 0);
    stTransition.levelTransitionT = 1.0;
    renderPlatformerFrame(hiResCtx, stTransition, game, 1500);

    expect(saveCount).toBe(2);
    expect(restoreCount).toBe(2);
    expect(scaleCalls).toEqual([
      [RENDER_SCALE / 2, RENDER_SCALE / 2],
      [RENDER_SCALE / 2, RENDER_SCALE / 2],
    ]);
    expect(
      drawCalls.every(
        (c) =>
          Number.isFinite(c.x) &&
          Number.isFinite(c.y) &&
          Number.isFinite(c.w) &&
          Number.isFinite(c.h)
      )
    ).toBe(true);

    // Top-left HUD (y=12) and bottom-center Boss HP bar (y >= 400) must not overlap
    const hudBox = drawCalls.find((c) => c.x === 3 * RENDER_SCALE && c.y === 3 * RENDER_SCALE);
    const bossBarBox = drawCalls.find((c) => c.w === 72 * RENDER_SCALE && c.y >= 100 * RENDER_SCALE);
    expect(hudBox).toBeDefined();
    expect(bossBarBox).toBeDefined();
    expect(bossBarBox!.y).toBeGreaterThan(hudBox!.y + hudBox!.h);

    const hudEntry = textEntries.find((e) => e.text.includes("390"));
    const toastEntry = textEntries.find((e) => e.text === "CHECKPOINT");
    const levelEntry = textEntries.find((e) => e.text.includes("УРОВЕНЬ 2/3"));
    expect(hudEntry).toBeDefined();
    expect(toastEntry).toBeDefined();
    expect(levelEntry).toBeDefined();

    for (const entry of [hudEntry!, toastEntry!, levelEntry!]) {
      const match = entry.font.match(/(\d+)px/);
      expect(match).not.toBeNull();
      expect(Number(match![1])).toBeGreaterThanOrEqual(20);
      expect(Number.isFinite(entry.x) && Number.isFinite(entry.y)).toBe(true);
    }
  });

  it("stomping a multi-HP hopping mini-boss from above damages it without killing the player", () => {
    const base = structuredClone(SAMPLE_GAMES[0]);
    const lvl = base.levels![2];
    expect(lvl.boss).toBeDefined();
    lvl.boss = {
      ...lvl.boss!,
      pattern: "hop",
      hp: 4,
      speed: 10,
      range: 20,
    };

    const st = createPlatformerState(base, 2);
    expect(st.boss).toBeDefined();
    const boss = st.boss!;
    // Simulate boss jumping slightly upward while player falls onto its top half
    boss.hopCooldown = 0;
    st.px = boss.x + 4;
    st.py = boss.y - 10;
    st.vx = 0;
    st.vy = 110;
    st.grounded = false;

    const allSfx: string[] = [];
    for (let f = 0; f < 10; f += 1) {
      allSfx.push(...stepPlatformer(st, base, IDLE_INPUT, 1 / 60));
    }

    expect(boss.hp).toBe(3);
    expect(allSfx).toContain("bossHit");
    expect(allSfx).not.toContain("hurt");
    expect(Math.abs(st.px - boss.x)).toBeLessThan(16);
    expect(st.py).toBeLessThan(boss.y);
    expect(st.shakeT).toBeGreaterThan(0);
  });

  it("triggers squash-and-stretch and dust puffs on jump and landing", () => {
    const game = SAMPLE_GAMES[0];
    const st = createPlatformerState(game, 0);
    st.grounded = true;
    st.coyoteT = 0.1;

    stepPlatformer(
      st,
      game,
      { left: false, right: true, jumpPressed: true, jumpHeld: true, dashPressed: false },
      1 / 60
    );
    expect(st.squashX).toBeLessThan(1);
    expect(st.squashY).toBeGreaterThan(1);
    expect(st.dusts.length).toBeGreaterThan(0);

    // Simulate landing back onto the starting platform
    const startPlat = st.platforms[0];
    st.px = startPlat.x + 12;
    st.py = startPlat.y - 8;
    st.vy = 80;
    st.grounded = false;
    st.dusts = [];

    stepPlatformer(st, game, IDLE_INPUT, 1 / 60);
    expect(st.grounded).toBe(true);
    expect(st.squashX).toBeGreaterThan(1);
    expect(st.squashY).toBeLessThan(1);
    expect(st.dusts.length).toBeGreaterThan(0);
  });

  it("launches player full height from bounce pad even when jump is not held", () => {
    const base = structuredClone(SAMPLE_GAMES[0]);
    const level = {
      ...base.levels![0],
      platforms: [
        { x: 0, y: 114, w: 60, h: 16, kind: "solid" as const },
        { x: 64, y: 114, w: 28, h: 8, kind: "bounce" as const, bounceForce: 228 },
      ],
      enemies: [],
      coins: [],
      checkpoints: [],
      teleports: [],
    };
    const game: GameDefinition = {
      ...base,
      level,
      levels: [level],
    };

    const st = createPlatformerState(game, 0);
    st.px = 72;
    st.py = 104;
    st.vy = 60;
    st.grounded = false;

    let minPy = st.py;
    for (let f = 0; f < 30; f += 1) {
      stepPlatformer(st, game, IDLE_INPUT, 1 / 60);
      minPy = Math.min(minPy, st.py);
    }

    // Bounce pad is at y=114; peak must reach at least 40px above the pad (py <= 66)
    expect(114 - (minPy + 8)).toBeGreaterThanOrEqual(40);
  });

  it("renders modular visualStyle layers, all hazardStyle variants, and all ITEM_SPRITES matrices", () => {
    for (const item of ITEM_SPRITES) {
      expect(ITEM_MATRICES[item]).toHaveLength(8);
    }

    const mockCtx = {
      canvas: { width: VIEW_W * RENDER_SCALE, height: VIEW_H * RENDER_SCALE },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      font: "",
      textAlign: "left",
      fillRect() {},
      strokeRect() {},
      fillText() {},
    } as unknown as CanvasRenderingContext2D;

    const base = structuredClone(SAMPLE_GAMES[0]);
    for (const hazardStyle of HAZARD_STYLE_TYPES) {
      const clone = structuredClone(base);
      clone.levels![0].itemSprite = "book";
      clone.levels![0].weather = "rain";
      clone.levels![0].visualStyle = {
        backdrop: "indoor_wall",
        bgMotif: "chalkboard_windows",
        tileStyle: "wood_desk",
        propStyle: "books_chalk",
        hazardStyle,
      };
      clone.levels![0].platforms.push({
        x: 90,
        y: 120,
        w: 40,
        h: 12,
        kind: "hazard",
      });
      clone.level = clone.levels![0];
      const st = createPlatformerState(clone, 0);
      expect(() => renderPlatformerFrame(mockCtx, st, clone, 1500)).not.toThrow();
    }
  });

  it("uses 12x12 matrices for all heroes & enemies and renders rails, pixel glow, foreground, and ghost trails", () => {
    for (const heroId of HERO_SPRITES) {
      expect(HERO_MATRICES[heroId]).toHaveLength(12);
      for (const row of HERO_MATRICES[heroId]) {
        expect(row).toHaveLength(12);
      }
    }
    for (const enemyId of ENEMY_SPRITES) {
      expect(ENEMY_MATRICES[enemyId]).toHaveLength(12);
      for (const row of ENEMY_MATRICES[enemyId]) {
        expect(row).toHaveLength(12);
      }
    }

    const mockCtx = {
      canvas: { width: VIEW_W * RENDER_SCALE, height: VIEW_H * RENDER_SCALE },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      globalAlpha: 1,
      font: "",
      textAlign: "left",
      fillRect() {},
      strokeRect() {},
      fillText() {},
    } as unknown as CanvasRenderingContext2D;

    expect(() => renderPixelGlow16Bit(mockCtx, 40, 40, 12, "#FFE58F", 0.25)).not.toThrow();
    expect(mockCtx.globalAlpha).toBe(1);

    const base = structuredClone(SAMPLE_GAMES[0]);
    base.levels![0].platforms.push(
      {
        x: 60,
        y: 86,
        w: 30,
        h: 7,
        kind: "moving",
        moveAxis: "x",
        moveRange: 28,
        moveSpeed: 20,
      },
      {
        x: 100,
        y: 66,
        w: 28,
        h: 7,
        kind: "moving",
        moveAxis: "y",
        moveRange: 22,
        moveSpeed: 18,
      }
    );
    base.level = base.levels![0];

    const st = createPlatformerState(base, 0);
    // Trigger dash to populate afterimage ghost trails
    stepPlatformer(
      st,
      base,
      { left: false, right: true, jumpPressed: false, jumpHeld: false, dashPressed: true },
      1 / 60
    );
    for (let i = 0; i < 4; i += 1) {
      stepPlatformer(st, base, IDLE_INPUT, 0.035);
    }
    expect(st.trails.length).toBeGreaterThan(0);
    expect(() => renderPlatformerFrame(mockCtx, st, base, 2000)).not.toThrow();
    expect(mockCtx.globalAlpha).toBe(1);

    // Ensure occupiedPoints prevents prop-item overlap cleanly
    base.levels![0].coins.push({ x: base.levels![0].platforms[0].x + 6, y: base.levels![0].platforms[0].y - 10 });
    base.level = base.levels![0];
    const stWithOverlap = createPlatformerState(base, 0);
    expect(() => renderPlatformerFrame(mockCtx, stWithOverlap, base, 2100)).not.toThrow();
  });

  it("supports GBA iris-close, animated route map skip via jumpPressed, and iris-open + intro banner", () => {
    const game = SAMPLE_GAMES[0];
    const st = createPlatformerState(game, 0);
    st.levelTransitionT = 1.2;

    // Pressing jumpPressed during route map phase skips straight to next level
    stepPlatformer(
      st,
      game,
      { left: false, right: false, jumpPressed: true, jumpHeld: false, dashPressed: false },
      0.016
    );
    expect(st.levelIndex).toBe(1);
    expect(st.levelTransitionT).toBe(0);
    expect(st.levelRevealT).toBeGreaterThan(0);
    expect(st.levelBannerT).toBeGreaterThan(0);

    let saveCount = 0;
    let restoreCount = 0;
    const drawCalls: Array<{ x: number; y: number; w: number; h: number }> = [];
    const mockCtx = {
      canvas: { width: VIEW_W * RENDER_SCALE, height: VIEW_H * RENDER_SCALE },
      fillStyle: "#000000",
      strokeStyle: "#000000",
      lineWidth: 1,
      globalAlpha: 1,
      font: "10px monospace",
      textAlign: "left",
      textBaseline: "alphabetic",
      save() {
        saveCount += 1;
      },
      restore() {
        restoreCount += 1;
      },
      scale() {},
      fillRect(x: number, y: number, w: number, h: number) {
        drawCalls.push({ x, y, w, h });
      },
      strokeRect(x: number, y: number, w: number, h: number) {
        drawCalls.push({ x, y, w, h });
      },
      fillText() {},
      measureText(t: string) {
        return { width: t.length * 6 };
      },
    } as unknown as CanvasRenderingContext2D;

    // Phase 1: Iris close
    const stClose = createPlatformerState(game, 0);
    stClose.levelTransitionT = 1.65;
    renderPlatformerFrame(mockCtx, stClose, game, 1000);

    // Phase 2: Route map interlude
    const stMap = createPlatformerState(game, 0);
    stMap.levelTransitionT = 0.8;
    stMap.levelCoinsGotCount = 3;
    stMap.levelCoinsTotal = 7;
    renderPlatformerFrame(mockCtx, stMap, game, 1500);

    // Phase 3: Iris open + intro banner
    const stReveal = createPlatformerState(game, 1);
    stReveal.levelRevealT = 0.2;
    stReveal.levelBannerT = 1.0;
    renderPlatformerFrame(mockCtx, stReveal, game, 2000);

    expect(saveCount).toBe(3);
    expect(restoreCount).toBe(3);
    expect(
      drawCalls.every(
        (c) =>
          Number.isFinite(c.x) &&
          Number.isFinite(c.y) &&
          Number.isFinite(c.w) &&
          Number.isFinite(c.h)
      )
    ).toBe(true);
  });

  it("renders all expanded sprites, paper-doll hats/accessories, and customSpriteHalf cleanly", () => {
    for (const h of HERO_SPRITES) {
      expect(HERO_MATRICES[h]).toHaveLength(12);
      expect(typeof HERO_HEAD_Y_OFFSET[h]).toBe("number");
    }
    for (const e of ENEMY_SPRITES) {
      expect(ENEMY_MATRICES[e]).toHaveLength(12);
    }
    for (const itId of ITEM_SPRITES) {
      expect(ITEM_MATRICES[itId]).toHaveLength(8);
    }

    const drawCalls: Array<{ x: number; y: number; w: number; h: number }> = [];
    const mockCtx = {
      canvas: { width: VIEW_W * RENDER_SCALE, height: VIEW_H * RENDER_SCALE },
      fillStyle: "#000000",
      strokeStyle: "#000000",
      lineWidth: 1,
      globalAlpha: 1,
      font: "10px monospace",
      textAlign: "left",
      textBaseline: "alphabetic",
      save() {},
      restore() {},
      translate() {},
      scale() {},
      fillRect(x: number, y: number, w: number, h: number) {
        drawCalls.push({ x, y, w, h });
      },
      strokeRect(x: number, y: number, w: number, h: number) {
        drawCalls.push({ x, y, w, h });
      },
      fillText() {},
      measureText(t: string) {
        return { width: t.length * 6 };
      },
    } as unknown as CanvasRenderingContext2D;

    const customHalf = [
      "...222",
      "..1111",
      ".11134",
      ".11111",
      "..1122",
      "..1111",
      ".11111",
      ".11111",
      "..1111",
      "...11.",
      "...11.",
      "..111.",
    ];

    for (let i = 0; i < HERO_HAT_TYPES.length; i += 1) {
      const game = structuredClone(SAMPLE_GAMES[0]);
      game.hero.sprite = HERO_SPRITES[i % HERO_SPRITES.length];
      game.hero.hat = HERO_HAT_TYPES[i];
      game.hero.accessory = HERO_ACCESSORY_TYPES[i % HERO_ACCESSORY_TYPES.length];
      game.hero.accessoryColor = "#50B7F9";
      if (i === 0) {
        game.hero.customSpriteHalf = customHalf;
      }
      const st = createPlatformerState(game, 0);
      st.grounded = false;
      st.vy = -80;
      st.vx = 50;
      renderPlatformerFrame(mockCtx, st, game, 1200 + i * 100);
    }

    expect(drawCalls.length).toBeGreaterThan(400);
    expect(
      drawCalls.every(
        (c) =>
          Number.isFinite(c.x) &&
          Number.isFinite(c.y) &&
          Number.isFinite(c.w) &&
          Number.isFinite(c.h)
      )
    ).toBe(true);
  });

  it("activates mystery blocks, destroys breakable crates, and lifts hero inside windZones", () => {
    const game = structuredClone(SAMPLE_GAMES[0]);
    const lvl = structuredClone(game.levels![0]);
    lvl.platforms = [
      { x: 0, y: 114, w: 220, h: 16, kind: "solid" },
      { x: 30, y: 86, w: 12, h: 12, kind: "mystery", reward: "coin" },
      { x: 52, y: 86, w: 12, h: 12, kind: "mystery", reward: "powerUp" },
      { x: 76, y: 102, w: 12, h: 12, kind: "breakable" },
    ];
    lvl.windZones = [{ x: 120, y: 40, w: 34, h: 80, force: 260 }];
    game.level = lvl;
    game.levels = [lvl];

    const st = createPlatformerState(game, 0);

    // 1. Head-bonk coin mystery block
    st.px = 32;
    st.py = 99;
    st.vy = -80;
    const sfxCoin = stepPlatformer(st, game, IDLE_INPUT, 0.03);
    expect(st.platforms[1].used).toBe(true);
    expect(st.platforms[1].bumpAnim).toBeGreaterThan(0);
    expect(st.score).toBeGreaterThanOrEqual(10);
    expect(sfxCoin).toContain("coin");

    // 2. Head-bonk powerUp mystery block
    st.px = 54;
    st.py = 99;
    st.vy = -80;
    const sfxPu = stepPlatformer(st, game, IDLE_INPUT, 0.03);
    expect(st.platforms[2].used).toBe(true);
    expect(st.spawnedPowerUps.length).toBe(1);
    expect(sfxPu).toContain("powerup");

    // 3. Dash into breakable crate
    st.px = 68;
    st.py = 104;
    st.vy = 0;
    st.dashT = 0.1;
    st.vx = 140;
    stepPlatformer(st, game, { ...IDLE_INPUT, right: true }, 0.03);
    expect(st.platforms[3].broken).toBe(true);

    // 4. Updraft lift in windZone
    st.px = 132;
    st.py = 100;
    st.vy = 0;
    st.grounded = false;
    const startPy = st.py;
    for (let i = 0; i < 6; i += 1) {
      stepPlatformer(st, game, IDLE_INPUT, 0.03);
    }
    expect(st.vy).toBeLessThan(0);
    expect(st.py).toBeLessThan(startPy);
  });

  it("computes 1-3 victory stars and renders 16-bit victory screen without extra ctx.save calls", () => {
    expect(computeVictoryStars(80, 1, 10)).toBe(1);
    expect(computeVictoryStars(260, 2, 10)).toBe(2);
    expect(computeVictoryStars(120, 5, 10)).toBe(2);
    expect(computeVictoryStars(520, 2, 10)).toBe(3);
    expect(computeVictoryStars(140, 8, 10)).toBe(3);

    let saveCount = 0;
    let restoreCount = 0;
    const textCalls: string[] = [];
    const mockCtx = {
      canvas: { width: 640, height: 480 },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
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

    const game = structuredClone(SAMPLE_GAMES[0]);
    game.hero.hat = "crown";
    game.hero.accessory = "cape";
    game.hero.accessoryColor = "#EF4444";
    const st = createPlatformerState(game, 0);
    st.won = true;
    st.winElapsed = 1.1;
    st.score = 640;
    st.coinsCollected = 12;

    renderPlatformerFrame(mockCtx, st, game, 2500);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);
    expect(textCalls.some((t) => t.includes("ПОБЕДА"))).toBe(true);
    expect(textCalls.some((t) => t.includes("ОЧКИ: 640"))).toBe(true);
    expect(textCalls.some((t) => t.includes("Замок") || t.includes("Корона"))).toBe(true);
  });

  it("shows pre-level story intro card when enabled, pauses gameplay, dismisses on input, and keeps exact ctx.save count", () => {
    const game = structuredClone(SAMPLE_GAMES[0]);
    const st = createPlatformerState(game, 0, { showIntroCard: true });
    expect(st.introCardActive).toBe(true);
    const startX = st.px;
    const startElapsed = st.elapsed;

    // Idle step keeps card active and gameplay paused
    stepPlatformer(st, game, IDLE_INPUT, 0.05);
    expect(st.introCardActive).toBe(true);
    expect(st.introCardElapsed).toBeCloseTo(0.05, 5);
    expect(st.px).toBe(startX);
    expect(st.elapsed).toBe(startElapsed);

    // Render intro card frame and assert save/restore discipline
    let saveCount = 0;
    let restoreCount = 0;
    const textCalls: string[] = [];
    const mockCtx = {
      canvas: { width: 640, height: 480 },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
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

    renderPlatformerFrame(mockCtx, st, game, 1200);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);
    expect(textCalls.some((t) => t.includes("СТАРТ"))).toBe(true);
    expect(textCalls.some((t) => t.includes("Рыцарь") || t.includes("короной"))).toBe(true);

    // Dismiss on jumpPressed
    stepPlatformer(st, game, { ...IDLE_INPUT, jumpPressed: true }, 0.016);
    expect(st.introCardActive).toBe(false);
    expect(st.elapsed).toBeGreaterThan(startElapsed);
  });

  it("runs Radiant-lite shooter core (move, autofire, dash, drops, soft retry, boss win) with exact ctx.save count", () => {
    const shooterGame = structuredClone(SAMPLE_GAMES.find((g) => g.mode === "shooter")!);
    const idle: ShooterInput = {
      left: false,
      right: false,
      fireHeld: false,
      firePressed: false,
      dashPressed: false,
    };

    const st = createShooterState(shooterGame, { showIntroCard: true });
    expect(st.introCardActive).toBe(true);
    expect(st.hp).toBe(3);
    expect(st.enemies.length).toBeGreaterThanOrEqual(8);
    expect(st.enemies.some((e) => e.maxHp >= 2)).toBe(true);
    expect(st.enemies.some((e) => e.leaderDrop && e.maxHp >= 2)).toBe(true);

    // Dismiss intro with right move and shoot
    const startX = st.px;
    const sfx = stepShooter(st, shooterGame, { ...idle, right: true, firePressed: true }, 0.05);
    expect(st.introCardActive).toBe(false);
    expect(st.muzzleFlashT).toBeGreaterThan(0);
    stepShooter(st, shooterGame, { ...idle, right: true, fireHeld: true }, 0.05);
    expect(st.px).toBeGreaterThan(startX);
    expect(st.bullets.some((b) => b.fromPlayer)).toBe(true);
    expect(sfx).toContain("shoot");

    // Multi-HP armored enemy survives first hit with hitFlashT & recoil
    const toughEnemy = st.enemies.find((e) => e.maxHp >= 2)!;
    const hpBefore = toughEnemy.hp;
    st.bullets.push({
      x: toughEnemy.x + 4,
      y: toughEnemy.y + 4,
      vx: 0,
      vy: -20,
      fromPlayer: true,
      life: 1,
    });
    const hitSfx = stepShooter(st, shooterGame, idle, 0.016);
    expect(hitSfx).toContain("bossHit");
    expect(toughEnemy.alive).toBe(true);
    expect(toughEnemy.hp).toBe(hpBefore - 1);
    expect(toughEnemy.hitFlashT).toBeGreaterThan(0);

    // Dash triggers invulnerability window & cooldown
    const sfxDash = stepShooter(st, shooterGame, { ...idle, dashPressed: true }, 0.016);
    expect(sfxDash).toContain("dash");
    expect(st.dashT).toBeGreaterThan(0);
    expect(st.dashCooldownT).toBeGreaterThan(0);

    // Power-up drops apply spread, freeze, heart
    st.hp = 2;
    st.drops.push(
      { x: st.px, y: st.py, vy: 0, kind: "spread", got: false },
      { x: st.px, y: st.py, vy: 0, kind: "freeze", got: false },
      { x: st.px, y: st.py, vy: 0, kind: "heart", got: false }
    );
    stepShooter(st, shooterGame, idle, 0.016);
    expect(st.spreadT).toBeGreaterThan(0);
    expect(st.freezeT).toBeGreaterThan(0);
    expect(st.hp).toBe(3);

    // Defeat all waves -> boss spawns -> defeat boss -> win
    st.waveIndex = shooterGame.shooter!.waves.length - 1;
    st.enemies.forEach((e) => {
      e.alive = false;
    });
    stepShooter(st, shooterGame, idle, 0.016);
    expect(st.waveDelayT).toBeGreaterThan(0);
    expect(st.inBoss).toBe(false);
    for (let i = 0; i < 26; i += 1) stepShooter(st, shooterGame, idle, 0.05);
    expect(st.inBoss).toBe(true);
    expect(st.boss).not.toBeNull();

    st.boss!.hp = 1;
    st.bullets.push({
      x: st.boss!.x + 12,
      y: st.boss!.y + 10,
      vx: 0,
      vy: -20,
      fromPlayer: true,
      life: 1,
    });
    const winSfx = stepShooter(st, shooterGame, idle, 0.016);
    expect(winSfx).toContain("win");
    expect(st.won).toBe(true);

    // Render frame keeps exact save/restore = 1
    let saveCount = 0;
    let restoreCount = 0;
    const mockCtx = {
      canvas: { width: 640, height: 480 },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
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
      fillText() {},
    } as unknown as CanvasRenderingContext2D;

    renderShooterFrame(mockCtx, st, shooterGame, 2000);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);
  });

  it("spawns diamond/pincer/wall formations and fires all 4 boss attack patterns", () => {
    const base = structuredClone(SAMPLE_GAMES.find((g) => g.mode === "shooter")!);
    const idle = {
      left: false,
      right: false,
      fireHeld: false,
      firePressed: false,
      dashPressed: false,
    };

    // Verify diamond, pincer, and wall wave spawning
    for (const pattern of ["diamond", "pincer", "wall"] as const) {
      const g = structuredClone(base);
      g.shooter!.waves[0] = { ...g.shooter!.waves[0], pattern };
      const s = createShooterState(g, { showIntroCard: false });
      expect(s.enemies.length).toBeGreaterThanOrEqual(8);
      expect(s.enemies.every((e) => e.pattern === pattern)).toBe(true);
      if (pattern === "pincer") {
        // Center corridor stays open between left flank and right flank
        expect(s.enemies.some((e) => e.baseX < 55)).toBe(true);
        expect(s.enemies.some((e) => e.baseX > 95)).toBe(true);
        expect(s.enemies.some((e) => e.baseX >= 60 && e.baseX <= 92)).toBe(false);
      }
      if (pattern === "wall") {
        expect(s.enemies).toHaveLength(12);
      }
    }

    // Verify all 4 boss attack patterns emit expected bullet counts
    const expectedCounts = { spread: 3, aimed: 2, rain: 4, burst: 3 } as const;
    for (const attackPattern of ["spread", "aimed", "rain", "burst"] as const) {
      const g = structuredClone(base);
      g.shooter!.boss.attackPattern = attackPattern;
      const s = createShooterState(g, { showIntroCard: false });
      s.waveIndex = g.shooter!.waves.length - 1;
      s.enemies.forEach((e) => {
        e.alive = false;
      });
      stepShooter(s, g, idle, 0.016);
      for (let i = 0; i < 26; i += 1) stepShooter(s, g, idle, 0.05);
      expect(s.boss?.attackPattern).toBe(attackPattern);
      s.boss!.fireTimer = 0;
      stepShooter(s, g, idle, 0.016);
      const enemyBullets = s.bullets.filter((b) => !b.fromPlayer);
      expect(enemyBullets).toHaveLength(expectedCounts[attackPattern]);
    }
  });

  it("plays 16-bit death effects for enemies and bosses in both platformer and shooter with exact save/restore = 1", () => {
    let saveCount = 0;
    let restoreCount = 0;
    const mockCtx = {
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
      fillText() {},
      measureText(t: string) {
        return { width: t.length * 6 };
      },
    } as unknown as CanvasRenderingContext2D;

    // 1. Platformer stomp & boss death effect
    const platGame = structuredClone(SAMPLE_GAMES[0]);
    const platLevel = platGame.levels![0];
    const pSt = createPlatformerState(platGame, 0, { showIntroCard: false });
    if (pSt.enemies.length > 0) {
      const targetEn = pSt.enemies[0];
      platLevel.enemies[targetEn.index].stompable = true;
      pSt.px = targetEn.x;
      pSt.py = targetEn.y - 6;
      pSt.vy = 40;
      stepPlatformer(
        pSt,
        platGame,
        { left: false, right: false, jumpPressed: false, jumpHeld: false, dashPressed: false },
        0.016
      );
      expect(pSt.deathEffects.some((fx) => fx.kind === "enemy_stomp")).toBe(true);
    }

    // Trigger boss death effect via projectile
    platLevel.boss = {
      x: 40,
      y: 80,
      sprite: "dragon",
      hp: 1,
      pattern: "patrol",
      speed: 20,
      range: 20,
    };
    const bossSt = createPlatformerState(platGame, 0, { showIntroCard: false });
    bossSt.boss = {
      x: 40,
      y: 80,
      baseX: 40,
      baseY: 80,
      vy: 0,
      dir: 1,
      hp: 1,
      maxHp: 1,
      phase: 0,
      hopCooldown: 1,
      hitFlashT: 0,
      alive: true,
    };
    bossSt.projectiles.push({
      x: 44,
      y: 84,
      vx: 20,
      vy: 0,
      kind: "star",
      life: 1,
    });
    stepPlatformer(
      bossSt,
      platGame,
      { left: false, right: false, jumpPressed: false, jumpHeld: false, dashPressed: false },
      0.016
    );
    expect(bossSt.boss?.alive).toBe(false);
    expect(bossSt.deathEffects.some((fx) => fx.kind === "boss")).toBe(true);

    saveCount = 0;
    restoreCount = 0;
    renderPlatformerFrame(mockCtx, bossSt, platGame, 2000);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);

    // Advance past boss death duration -> cleaned up
    for (let i = 0; i < 30; i += 1) {
      stepPlatformer(
        bossSt,
        platGame,
        { left: false, right: false, jumpPressed: false, jumpHeld: false, dashPressed: false },
        0.05
      );
    }
    expect(bossSt.deathEffects).toHaveLength(0);

    // 2. Shooter enemy blast & boss cascading explosion during won state
    const shGame = structuredClone(SAMPLE_GAMES.find((g) => g.mode === "shooter")!);
    const shSt = createShooterState(shGame, { showIntroCard: false });
    const idle = {
      left: false,
      right: false,
      fireHeld: false,
      firePressed: false,
      dashPressed: false,
    };
    const firstEn = shSt.enemies[0];
    firstEn.hp = 1;
    shSt.bullets.push({
      x: firstEn.x + 5,
      y: firstEn.y + 5,
      vx: 0,
      vy: -20,
      fromPlayer: true,
      life: 1,
    });
    stepShooter(shSt, shGame, idle, 0.016);
    expect(shSt.deathEffects.some((fx) => fx.kind === "enemy_blast")).toBe(true);

    shSt.waveIndex = shGame.shooter!.waves.length - 1;
    shSt.enemies.forEach((e) => {
      e.alive = false;
    });
    stepShooter(shSt, shGame, idle, 0.016);
    for (let i = 0; i < 26; i += 1) stepShooter(shSt, shGame, idle, 0.05);
    shSt.boss!.hp = 1;
    shSt.bullets.push({
      x: shSt.boss!.x + 12,
      y: shSt.boss!.y + 10,
      vx: 0,
      vy: -20,
      fromPlayer: true,
      life: 1,
    });
    stepShooter(shSt, shGame, idle, 0.016);
    expect(shSt.won).toBe(true);
    expect(shSt.deathEffects.some((fx) => fx.kind === "boss")).toBe(true);

    // Render mid-explosion (before victory screen appears at winElapsed >= 1.0)
    saveCount = 0;
    restoreCount = 0;
    renderShooterFrame(mockCtx, shSt, shGame, 2500);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);

    // Step through explosion while won === true -> clears cleanly and renders victory card
    for (let i = 0; i < 30; i += 1) {
      stepShooter(shSt, shGame, idle, 0.05);
    }
    expect(shSt.deathEffects).toHaveLength(0);
    expect(shSt.winElapsed).toBeGreaterThanOrEqual(1.0);

    saveCount = 0;
    restoreCount = 0;
    renderShooterFrame(mockCtx, shSt, shGame, 3500);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);
  });

  it("plays gentle game-over animation before retrying wave in shooter with exact save/restore = 1", () => {
    const shGame = structuredClone(SAMPLE_GAMES.find((g) => g.mode === "shooter")!);
    const st = createShooterState(shGame, { showIntroCard: false });
    const idle = {
      left: false,
      right: false,
      fireHeld: false,
      firePressed: false,
      dashPressed: false,
    };

    // Hit hero at 1 HP -> triggers gameOver animation instead of instant reset
    st.hp = 1;
    st.invulnT = 0;
    st.bullets.push({
      x: st.px + 5,
      y: st.py + 5,
      vx: 0,
      vy: 0,
      fromPlayer: false,
      life: 1,
    });
    stepShooter(st, shGame, idle, 0.016);
    expect(st.hp).toBe(0);
    expect(st.gameOverT).toBeGreaterThan(0);

    let saveCount = 0;
    let restoreCount = 0;
    const mockCtx = {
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
      fillText() {},
      measureText(t: string) {
        return { width: t.length * 6 };
      },
    } as unknown as CanvasRenderingContext2D;

    // Render hero burst phase and overlay card phase
    renderShooterFrame(mockCtx, st, shGame, 1000);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);

    for (let i = 0; i < 8; i += 1) {
      stepShooter(st, shGame, idle, 0.05);
    }
    expect(st.gameOverElapsed).toBeGreaterThanOrEqual(0.22);
    saveCount = 0;
    restoreCount = 0;
    renderShooterFrame(mockCtx, st, shGame, 1400);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);

    // Let timer expire -> wave retries with full HP and invulnerability
    for (let i = 0; i < 30; i += 1) {
      stepShooter(st, shGame, idle, 0.05);
    }
    expect(st.gameOverT).toBe(0);
    expect(st.hp).toBe(st.maxHp);
    expect(st.invulnT).toBeGreaterThan(0);
  });

  it("shared 16-bit particle system enforces cap, steps, and renders with zero save/restore", () => {
    const pool = createParticlePool();
    for (let i = 0; i < 15; i += 1) {
      emitSparkBurst16Bit(pool, 20, 20, "#FFE066", "#FFFFFF", 6);
    }
    expect(pool.length).toBeLessThanOrEqual(MAX_PARTICLES);

    emitDustBurst16Bit(pool, 10, 10, "#E4DCC8", 3, 1);
    emitStarBurst16Bit(pool, 12, 12, "#FFE066", 3);
    emitSlideTrail16Bit(pool, 14, 14, "#C8ECFF");
    emitGoalLockBurst16Bit(pool, 16, 16, "#FFE066", "#7BF1A8");
    emitUndoTrail16Bit(pool, 18, 18, 1, 0);
    expect(pool.length).toBeLessThanOrEqual(MAX_PARTICLES);

    let saveCount = 0;
    let restoreCount = 0;
    let rectsDrawn = 0;
    const mockCtx = {
      globalAlpha: 1,
      fillStyle: "",
      save() { saveCount += 1; },
      restore() { restoreCount += 1; },
      fillRect() { rectsDrawn += 1; },
    } as unknown as CanvasRenderingContext2D;

    renderParticles16Bit(mockCtx, pool, 0, 0, 2);
    expect(saveCount).toBe(0);
    expect(restoreCount).toBe(0);
    expect(rectsDrawn).toBeGreaterThan(0);
    expect(mockCtx.globalAlpha).toBe(1);

    stepParticles16Bit(pool, 2.0);
    expect(pool.length).toBe(0);
  });

  it("shouldSpriteBlink skips closed helmets and blinks periodically for open faces", () => {
    for (const helmet of CLOSED_HELMET_SPRITES) {
      expect(shouldSpriteBlink(3390, helmet)).toBe(false);
    }
    expect(isBlinkWindow(3390)).toBe(true);
    expect(isBlinkWindow(1000)).toBe(false);
    expect(shouldSpriteBlink(3390, "cat")).toBe(true);
    expect(shouldSpriteBlink(1000, "cat")).toBe(false);
  });

  it("platformerCore applies 40ms hitstop on stomp, buffers jump, bounces coin HUD, and keeps save/restore=1", () => {
    const testGame: GameDefinition = {
      ...structuredClone(SAMPLE_GAMES[0]),
      levels: undefined,
      level: {
        width: 240,
        height: 120,
        spawn: { x: 40, y: 60 },
        goal: { x: 200, y: 82, sprite: "flag" },
        itemSprite: "coin",
        platforms: [{ x: 0, y: 92, w: 240, h: 20, kind: "solid" }],
        enemies: [
          { x: 40, y: 84, sprite: "slime", behavior: "patrol", speed: 0, range: 10, stompable: true },
        ],
        coins: [{ x: 44, y: 64 }],
        checkpoints: [],
        teleports: [],
      },
    };
    const st = createPlatformerState(testGame);
    // Drop onto enemy to stomp
    st.px = 40;
    st.py = 76;
    st.vy = 80;
    st.grounded = false;
    stepPlatformer(st, testGame, IDLE_INPUT, 0.016);
    expect(st.hitstopT).toBeCloseTo(0.04, 2);
    expect(st.particles.length).toBeGreaterThan(0);

    // Pressing jump during hitstop buffers it instead of dropping it
    const pyFrozen = st.py;
    stepPlatformer(st, testGame, { ...IDLE_INPUT, jumpPressed: true }, 0.016);
    expect(st.py).toBe(pyFrozen);
    expect(st.bufferedJump).toBe(true);

    // Collect coin triggers 150ms HUD bounce timer
    st.hitstopT = 0;
    st.bufferedJump = false;
    st.px = 42;
    st.py = 62;
    stepPlatformer(st, testGame, IDLE_INPUT, 0.016);
    expect(st.coinBounceT).toBeGreaterThan(0);

    let saveCount = 0;
    let restoreCount = 0;
    const mockCtx = {
      canvas: { width: 640, height: 480 },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      globalAlpha: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      save() { saveCount += 1; },
      restore() { restoreCount += 1; },
      scale() {},
      translate() {},
      fillRect() {},
      strokeRect() {},
      fillText() {},
      measureText(t: string) { return { width: t.length * 6 }; },
    } as unknown as CanvasRenderingContext2D;

    // Standard grounded frame with active particles, coinBounceT & eye blink keeps exact save/restore = 1
    st.deathEffects = [];
    st.grounded = true;
    st.squashX = 1;
    st.squashY = 1;
    st.vy = 0;
    renderPlatformerFrame(mockCtx, st, testGame, 3390);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);
  });

  it("shooterCore skips hitstop on normal enemies, applies 40ms/70ms hitstop on boss, and tracks bossGhostHp", () => {
    const shGame = SAMPLE_GAMES.find((g) => g.mode === "shooter")!;
    const st = createShooterState(shGame);
    const idle: ShooterInput = {
      left: false,
      right: false,
      fireHeld: false,
      firePressed: false,
      dashPressed: false,
    };

    // Hit normal enemy -> NO hitstop
    const targetEnemy = st.enemies.find((e) => e.alive)!;
    st.bullets.push({
      x: targetEnemy.x + 4,
      y: targetEnemy.y + 4,
      vx: 0,
      vy: -10,
      fromPlayer: true,
      life: 1,
      trail: [{ x: targetEnemy.x + 4, y: targetEnemy.y + 10 }],
    });
    stepShooter(st, shGame, idle, 0.016);
    expect(st.hitstopT).toBe(0);

    // Activate boss with 2 HP
    st.enemies.forEach((e) => { e.alive = false; });
    st.inBoss = true;
    st.boss = {
      name: "Босс",
      sprite: "ufo",
      x: 60,
      y: 22,
      dir: 1,
      hp: 2,
      maxHp: 10,
      speed: 0,
      fireRate: 0.5,
      fireTimer: 5,
      attackPattern: "spread",
      hitFlashT: 0,
      alive: true,
    };
    st.bossGhostHp = 2;

    // Non-lethal hit -> 40ms hitstop & bossGhostHp trails above hp
    st.bullets.push({ x: 70, y: 30, vx: 0, vy: 0, fromPlayer: true, life: 1, trail: [] });
    stepShooter(st, shGame, idle, 0.016);
    expect(st.boss.hp).toBe(1);
    expect(st.hitstopT).toBeCloseTo(0.04, 2);
    expect(st.bossGhostHp).toBeGreaterThan(st.boss.hp);

    // Wait out hitstop & deal lethal hit -> 70ms hitstop
    st.hitstopT = 0;
    st.bullets.push({ x: 70, y: 30, vx: 0, vy: 0, fromPlayer: true, life: 1, trail: [] });
    stepShooter(st, shGame, idle, 0.016);
    expect(st.boss.alive).toBe(false);
    expect(st.hitstopT).toBeCloseTo(0.07, 2);

    let saveCount = 0;
    let restoreCount = 0;
    const mockCtx = {
      canvas: { width: 640, height: 480 },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      globalAlpha: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      save() { saveCount += 1; },
      restore() { restoreCount += 1; },
      scale() {},
      translate() {},
      fillRect() {},
      strokeRect() {},
      fillText() {},
      measureText(t: string) { return { width: t.length * 6 }; },
    } as unknown as CanvasRenderingContext2D;

    renderShooterFrame(mockCtx, st, shGame, 3390);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);
  });

  it("parallax lab_monitors never pops out while still partially visible on screen", () => {
    const vs = {
      backdrop: "indoor_wall" as const,
      bgMotif: "lab_monitors" as const,
      tileStyle: "metal" as const,
      propStyle: "monitors" as const,
      hazardStyle: "electric" as const,
    };
    const vp = deriveVisualPalette(
      {
        sky: "#5B95B0",
        ground: "#243447",
        platform: "#3F5F73",
        accent: "#4ADE80",
        hazard: "#EF4444",
      },
      "space",
      "#4ADE80",
      vs
    );

    const getMonitorXs = (cx: number): number[] => {
      const xs: number[] = [];
      const mockCtx = {
        fillStyle: "",
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          if (y === 56 && w === 48 && h === 36) {
            xs.push(x);
          }
        },
      } as unknown as CanvasRenderingContext2D;
      renderSkyAndParallax16Bit(mockCtx, vs, vp, cx, 0, 1000);
      return xs.sort((a, b) => a - b);
    };

    let prev = getMonitorXs(0);
    expect(prev.length).toBe(5);
    for (let cx = 4; cx <= 600; cx += 4) {
      const cur = getMonitorXs(cx);
      expect(cur.length).toBe(5);
      // Every visible monitor from previous frame must still be present or have exited completely (x + 48 <= 0)
      for (const px of prev) {
        if (px + 48 > 0 && px < 320) {
          const stillNear = cur.some((nx) => Math.abs(nx - px) <= 4);
          expect(stillNear).toBe(true);
        }
      }
      prev = cur;
    }
  });

  it("puzzleCore handles movement, crate push, ice slide, key/door, cracked floor, Undo, BFS hint, win stars & save/restore=1", () => {
    const puzzleGame = SAMPLE_GAMES.find((g) => g.mode === "puzzle")!;
    const caveGame = SAMPLE_GAMES.filter((g) => g.mode === "puzzle")[1];
    const idle: PuzzleInput = {
      upPressed: false,
      downPressed: false,
      leftPressed: false,
      rightPressed: false,
      hintPressed: false,
      undoPressed: false,
      resetPressed: false,
    };

    // 1. Hint button (A) computes BFS direction and increments hintsUsed
    const st = createPuzzleState(puzzleGame);
    stepPuzzle(st, puzzleGame, { ...idle, hintPressed: true }, 0.016);
    expect(st.hintsUsed).toBe(1);
    expect(st.hintDir).not.toBeNull();

    // 2. Render frame keeps exact save/restore = 1
    let saveCount = 0;
    let restoreCount = 0;
    const mockCtx = {
      canvas: { width: 640, height: 480 },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      globalAlpha: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      save() { saveCount += 1; },
      restore() { restoreCount += 1; },
      scale() {},
      translate() {},
      fillRect() {},
      strokeRect() {},
      fillText() {},
      measureText(t: string) { return { width: t.length * 6 }; },
    } as unknown as CanvasRenderingContext2D;
    renderPuzzleFrame(mockCtx, st, puzzleGame, 1000);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);

    // 3. Move & Undo rewind (80ms anim + undo particles)
    const startX = st.px;
    const startY = st.py;
    stepPuzzle(st, puzzleGame, { ...idle, rightPressed: true }, 0.016);
    expect(st.moves).toBe(1);
    expect(st.history.length).toBe(1);
    stepPuzzle(st, puzzleGame, { ...idle, undoPressed: true }, 0.016);
    expect(st.px).toBe(startX);
    expect(st.py).toBe(startY);
    expect(st.moves).toBe(0);
    expect(st.animIsUndo).toBe(true);
    expect(st.particles.length).toBeGreaterThan(0);

    // 4. Ice slide & crate push on a dedicated ice puzzle room
    const iceTestGame = structuredClone(caveGame);
    iceTestGame.puzzle!.rooms[0] = {
      name: "Ледяной тест",
      biome: "snow",
      weather: "snow",
      crateStyle: "crystal",
      width: 10,
      height: 7,
      grid: [
        "##########",
        "#........#",
        "#..IIIT..#",
        "#........#",
        "#..IIIT..#",
        "#........#",
        "##########",
      ],
      spawn: { x: 1, y: 2 },
      crates: [
        { x: 2, y: 2 },
        { x: 2, y: 4 },
      ],
      parMoves: 10,
    };
    const caveSt = createPuzzleState(iceTestGame);
    stepPuzzle(caveSt, iceTestGame, { ...idle, rightPressed: true }, 0.016);
    expect(caveSt.crates[0].x).toBe(6); // slid across III directly onto target T

    // 5. Key pickup & cracked floor collapse
    const keyTestGame = structuredClone(caveGame);
    keyTestGame.puzzle!.rooms[1] = {
      name: "Ключевой тест",
      biome: "castle",
      weather: "none",
      crateStyle: "crystal",
      width: 10,
      height: 7,
      grid: [
        "##########",
        "#...K....#",
        "#..#D#T..#",
        "#........#",
        "#....T...#",
        "#........#",
        "##########",
      ],
      spawn: { x: 2, y: 2 },
      crates: [
        { x: 4, y: 3 },
        { x: 6, y: 4 },
      ],
      parMoves: 10,
    };
    const keySt = createPuzzleState(keyTestGame, 1);
    keyTestGame.puzzle!.rooms[1].spawn = { x: 2, y: 1 };
    keySt.px = 2;
    keySt.py = 1;
    stepPuzzle(keySt, keyTestGame, { ...idle, rightPressed: true }, 0.016);
    for (let i = 0; i < 3; i += 1) {
      stepPuzzle(keySt, keyTestGame, idle, 0.05);
    }
    stepPuzzle(keySt, keyTestGame, { ...idle, rightPressed: true }, 0.016);
    expect(keySt.keysCollected.length).toBe(1);

    const crackTestGame = structuredClone(caveGame);
    crackTestGame.puzzle!.rooms[2] = {
      name: "Трещина тест",
      biome: "lava",
      weather: "embers",
      crateStyle: "crystal",
      width: 10,
      height: 7,
      grid: [
        "##########",
        "#...T.T..#",
        "#........#",
        "#..C..C..#",
        "#..#..#..#",
        "#........#",
        "##########",
      ],
      spawn: { x: 2, y: 3 },
      crates: [
        { x: 4, y: 2 },
        { x: 6, y: 2 },
      ],
      parMoves: 10,
    };
    const crackSt = createPuzzleState(crackTestGame, 2);
    stepPuzzle(crackSt, crackTestGame, { ...idle, rightPressed: true }, 0.016); // onto C (3,3)
    for (let i = 0; i < 3; i += 1) {
      stepPuzzle(crackSt, crackTestGame, idle, 0.05);
    }
    stepPuzzle(crackSt, crackTestGame, { ...idle, upPressed: true }, 0.016);   // off C -> collapsed
    expect(crackSt.broken).toContain("3,3");

    // 6. Victory stars calculation
    expect(computePuzzleStars(10, 10, 0)).toBe(3);
    expect(computePuzzleStars(16, 10, 2)).toBe(2);
    expect(computePuzzleStars(30, 10, 5)).toBe(1);
  });

  it("PlatformerStage renders cleanly for platformer, shooter, and puzzle games without crashing", () => {
    for (const game of SAMPLE_GAMES) {
      const html = renderToStaticMarkup(createElement(PlatformerStage, { game }));
      expect(html).toContain("<canvas");
    }
  });

  it("animates disappearing platforms with crumble particles & ghost outline and keeps swoop boss clear of solid platforms", () => {
    // 1. Disappearing platform telegraph -> crumble -> ghost outline -> respawn
    const disGame = structuredClone(SAMPLE_GAMES[0]);
    disGame.levels = [
      {
        ...disGame.levels![0],
        width: 320,
        height: 144,
        spawn: { x: 20, y: 100 },
        goal: { x: 280, y: 100, sprite: "flag" },
        enemies: [],
        platforms: [
          { x: 0, y: 112, w: 64, h: 16, kind: "disappearing" },
          { x: 240, y: 112, w: 80, h: 16, kind: "solid" },
        ],
      },
    ];
    disGame.level = disGame.levels[0];

    const st = createPlatformerState(disGame, 0);
    // Land on disappearing platform
    for (let i = 0; i < 15; i += 1) {
      stepPlatformer(st, disGame, IDLE_INPUT, 0.016);
    }
    expect(st.platforms[0].disappearPhase).toBe("shaking");

    // Step through 0.65s shake -> gone + crumble dust particles
    for (let i = 0; i < 45; i += 1) {
      stepPlatformer(st, disGame, IDLE_INPUT, 0.016);
    }
    expect(st.platforms[0].disappearPhase).toBe("gone");
    expect(st.particles.length).toBeGreaterThan(0);

    // Render while gone -> ghost outline drawn with exact save/restore = 1
    st.grounded = true;
    st.vy = 0;
    st.squashX = 1;
    st.squashY = 1;
    let saveCount = 0;
    let restoreCount = 0;
    let fillRectCount = 0;
    const mockCtx = {
      canvas: { width: 640, height: 480 },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      save() { saveCount += 1; },
      restore() { restoreCount += 1; },
      scale() {},
      translate() {},
      fillRect() { fillRectCount += 1; },
      strokeRect() {},
      fillText() {},
    } as unknown as CanvasRenderingContext2D;
    renderPlatformerFrame(mockCtx, st, disGame, 1000);
    expect(saveCount).toBe(1);
    expect(restoreCount).toBe(1);
    expect(fillRectCount).toBeGreaterThan(0);

    // 2. Swoop boss on sample-platformer-lava-bastion Level 3 never overlaps solid platforms
    const lavaGame = SAMPLE_GAMES.find((g) => g.mode === "platformer" && g.levels?.[2]?.boss?.pattern === "swoop")!;
    expect(lavaGame).toBeDefined();
    const bossSt = createPlatformerState(lavaGame, 2);
    bossSt.introCardActive = false;
    for (let i = 0; i < 300; i += 1) {
      stepPlatformer(bossSt, lavaGame, IDLE_INPUT, 0.016);
      const b = bossSt.boss!;
      for (const p of bossSt.platforms) {
        if (p.def.kind === "hazard" || p.disappearPhase === "gone" || p.broken) continue;
        const overlaps =
          b.x < p.x + p.w &&
          b.x + 16 > p.x &&
          b.y < p.y + p.h &&
          b.y + 16 > p.y;
        expect(overlaps).toBe(false);
      }
    }
  });

  it("buffers at most 1 puzzle direction mid-animation without snapping or jitter", () => {
    const basePuzzle = SAMPLE_GAMES.find((g) => g.mode === "puzzle")!;
    const openGame = structuredClone(basePuzzle);
    openGame.puzzle!.rooms[0] = {
      name: "Буфер",
      biome: "castle",
      weather: "none",
      crateStyle: "book",
      width: 10,
      height: 7,
      grid: [
        "##########",
        "#........#",
        "#....T...#",
        "#........#",
        "#........#",
        "#........#",
        "##########",
      ],
      spawn: { x: 2, y: 3 },
      crates: [{ x: 6, y: 3 }],
      parMoves: 5,
    };
    const st = createPuzzleState(openGame, 0);
    const idle = {
      upPressed: false,
      downPressed: false,
      leftPressed: false,
      rightPressed: false,
      hintPressed: false,
      undoPressed: false,
      resetPressed: false,
    };

    stepPuzzle(st, openGame, { ...idle, rightPressed: true }, 0.016);
    expect(st.px).toBe(3);
    expect(st.moves).toBe(1);
    expect(st.animT).toBeGreaterThan(0.05);

    // Spam 3 direction presses mid-glide: position must stay 3 and only last dir is queued
    stepPuzzle(st, openGame, { ...idle, rightPressed: true }, 0.016);
    stepPuzzle(st, openGame, { ...idle, downPressed: true }, 0.016);
    stepPuzzle(st, openGame, { ...idle, rightPressed: true }, 0.016);
    expect(st.px).toBe(3);
    expect(st.moves).toBe(1);
    expect(st.queuedDir).toBe("right");

    // Advance until active glide finishes; queued step fires cleanly once
    for (let i = 0; i < 4; i += 1) {
      stepPuzzle(st, openGame, idle, 0.04);
    }
    expect(st.px).toBe(4);
    expect(st.moves).toBe(2);
    expect(st.queuedDir).toBeNull();
  });

  it("supports goalCoinsRequired lock in platformerCore and twin/heavy weapon styles in shooterCore", () => {
    const platBase = structuredClone(SAMPLE_GAMES[0]);
    const lvl = platBase.levels![0];
    lvl.goalCoinsRequired = 2;
    const platSt = createPlatformerState(platBase, 0);
    platSt.introCardActive = false;
    platSt.levelCoinsGotCount = 1;
    platSt.px = lvl.goal.x;
    platSt.py = lvl.goal.y;
    stepPlatformer(platSt, platBase, IDLE_INPUT, 0.016);
    expect(platSt.levelTransitionT).toBe(0);
    expect(platSt.toastText).toContain("СОБЕРИ ЕЩЁ 1");

    const shooterBase = SAMPLE_GAMES.find((g) => g.mode === "shooter")!;
    const twinShooter = structuredClone(shooterBase);
    twinShooter.shooter!.weaponStyle = "twin";
    const twinSt = createShooterState(twinShooter);
    twinSt.introCardActive = false;
    stepShooter(
      twinSt,
      twinShooter,
      { left: false, right: false, fireHeld: false, firePressed: true, dashPressed: false },
      0.016
    );
    const playerBullets = twinSt.bullets.filter((b) => b.fromPlayer);
    expect(playerBullets.length).toBe(2);

    const heavyShooter = structuredClone(shooterBase);
    heavyShooter.shooter!.weaponStyle = "heavy";
    const heavySt = createShooterState(heavyShooter);
    heavySt.introCardActive = false;
    stepShooter(
      heavySt,
      heavyShooter,
      { left: false, right: false, fireHeld: false, firePressed: true, dashPressed: false },
      0.016
    );
    const heavyBullets = heavySt.bullets.filter((b) => b.fromPlayer);
    expect(heavyBullets.length).toBe(1);
    expect(heavyBullets[0].damage).toBe(2);
  });

  it("validates 29 hero 12x12 matrices, 26 enemy 12x12 matrices, and 8 native 24x24 boss matrices without breaking canvas save/restore", () => {
    const heroKeys = Object.keys(HERO_MATRICES);
    expect(heroKeys.length).toBe(29);
    for (const key of heroKeys) {
      const m = HERO_MATRICES[key as keyof typeof HERO_MATRICES];
      expect(m).toHaveLength(12);
      for (const row of m) {
        expect(row).toHaveLength(12);
        expect(row).toMatch(/^[.#AEW]+$/);
      }
    }

    const enemyKeys = Object.keys(ENEMY_MATRICES);
    expect(enemyKeys.length).toBe(26);
    for (const key of enemyKeys) {
      const m = ENEMY_MATRICES[key as keyof typeof ENEMY_MATRICES];
      expect(m).toHaveLength(12);
      for (const row of m) {
        expect(row).toHaveLength(12);
        expect(row).toMatch(/^[.#AEW]+$/);
      }
    }

    const bossKeys = Object.keys(BOSS_24_MATRICES);
    expect(bossKeys.length).toBe(8);
    for (const key of bossKeys) {
      const m = BOSS_24_MATRICES[key as keyof typeof BOSS_24_MATRICES]!;
      expect(m).toHaveLength(24);
      for (const row of m) {
        expect(row).toHaveLength(24);
        expect(row).toMatch(/^[.#AEW]+$/);
      }
    }

    // Verify platformer & shooter 24x24 boss rendering maintains saveCount === 1 && restoreCount === 1
    const platBossGame = SAMPLE_GAMES.find((g) => g.mode === "platformer" && g.levels?.[2]?.boss)!;
    const platBossSt = createPlatformerState(platBossGame, 2);
    platBossSt.introCardActive = false;
    platBossSt.grounded = true;
    platBossSt.vy = 0;
    platBossSt.squashX = 1;
    platBossSt.squashY = 1;

    const shooterBossGame = SAMPLE_GAMES.find((g) => g.mode === "shooter")!;
    const shooterBossSt = createShooterState(shooterBossGame);
    shooterBossSt.introCardActive = false;
    shooterBossSt.boss = {
      name: "Матка",
      sprite: "ufo",
      x: 68,
      y: 22,
      dir: 1,
      hp: 10,
      maxHp: 10,
      speed: 25,
      fireRate: 1,
      fireTimer: 1,
      attackPattern: "spread",
      hitFlashT: 0,
      alive: true,
    };

    for (const run of [
      (ctx: CanvasRenderingContext2D) => renderPlatformerFrame(ctx, platBossSt, platBossGame, 500),
      (ctx: CanvasRenderingContext2D) => renderShooterFrame(ctx, shooterBossSt, shooterBossGame, 500),
    ]) {
      let saveCount = 0;
      let restoreCount = 0;
      const mockCtx = {
        canvas: { width: 640, height: 480 },
        fillStyle: "#000000",
        strokeStyle: "#000000",
        lineWidth: 1,
        globalAlpha: 1,
        font: "10px monospace",
        textAlign: "left",
        textBaseline: "alphabetic",
        fillRect: () => {},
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
      run(mockCtx);
      expect(saveCount).toBe(1);
      expect(restoreCount).toBe(1);
    }
  });

  it("ignores legacy level.boss on subgenre=runner so runners play straight to goal", () => {
    const platBase = structuredClone(SAMPLE_GAMES.find((g) => g.mode === "platformer" && g.levels?.[2]?.boss)!);
    platBase.subgenre = "runner";
    platBase.levels![2].keys = undefined;
    platBase.levels![2].goalCoinsRequired = undefined;
    const runnerSt = createPlatformerState(platBase, 2);
    expect(runnerSt.boss).toBeNull();
    expect(runnerSt.bossGhostHp).toBe(0);

    // Reaching goal immediately wins without requiring boss defeat
    runnerSt.introCardActive = false;
    runnerSt.px = platBase.levels![2].goal.x;
    runnerSt.py = platBase.levels![2].goal.y;
    stepPlatformer(runnerSt, platBase, IDLE_INPUT, 1 / 60);
    expect(runnerSt.won).toBe(true);
  });

  it("renders high-contrast dark-outlined projectiles with white cores across platformer and shooter without breaking save/restore = 1", () => {
    const platGame = structuredClone(SAMPLE_GAMES.find((g) => g.mode === "platformer")!);
    const shooterBase = structuredClone(SAMPLE_GAMES.find((g) => g.mode === "shooter")!);

    for (const kind of ["star", "laser", "fireball", "snowball"] as const) {
      const platSt = createPlatformerState(platGame, 0);
      platSt.introCardActive = false;
      platSt.grounded = true;
      platSt.vy = 0;
      platSt.squashX = 1;
      platSt.squashY = 1;
      platSt.projectiles = [
        {
          x: platSt.px + 12,
          y: platSt.py + 2,
          vx: 140,
          vy: 0,
          life: 0.8,
          kind,
          trail: [
            { x: platSt.px + 4, y: platSt.py + 2 },
            { x: platSt.px + 8, y: platSt.py + 2 },
          ],
        },
      ];

      let saveCount = 0;
      let restoreCount = 0;
      const fills: string[] = [];
      const mockCtx = {
        canvas: { width: 640, height: 480 },
        fillStyle: "#000000",
        strokeStyle: "#000000",
        lineWidth: 1,
        globalAlpha: 1,
        font: "10px monospace",
        textAlign: "left",
        textBaseline: "alphabetic",
        fillRect: () => {
          fills.push(String(mockCtx.fillStyle).toUpperCase());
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

      renderPlatformerFrame(mockCtx, platSt, platGame, 1000);
      expect(saveCount).toBe(1);
      expect(restoreCount).toBe(1);
      expect(fills).toContain("#090D16");
      expect(fills).toContain("#FFFFFF");

      const shGame = structuredClone(shooterBase);
      shGame.shooter!.projectileKind = kind;
      const shSt = createShooterState(shGame, { showIntroCard: false });
      shSt.bullets = [
        {
          x: 80,
          y: 60,
          vx: 0,
          vy: -160,
          fromPlayer: true,
          heavy: true,
          life: 1,
          trail: [
            { x: 80, y: 68 },
            { x: 80, y: 64 },
          ],
        },
        {
          x: 80,
          y: 32,
          vx: 10,
          vy: 70,
          fromPlayer: false,
          life: 1,
        },
      ];

      saveCount = 0;
      restoreCount = 0;
      fills.length = 0;
      renderShooterFrame(mockCtx, shSt, shGame, 1000);
      expect(saveCount).toBe(1);
      expect(restoreCount).toBe(1);
      expect(fills).toContain("#090D16");
      expect(fills).toContain("#FFFFFF");
    }
  });

  it("renders puzzle rooms with theme-specific walls/floors, zero #000000 fills, and exact save/restore = 1", () => {
    const puzzleBase = structuredClone(SAMPLE_GAMES.find((g) => g.mode === "puzzle")!);
    const variants: Array<{
      biome: "castle" | "space" | "forest";
      tileStyle: "wood_desk" | "metal" | "grass";
      bgMotif: "bookshelves" | "lab_monitors" | "trees";
    }> = [
      { biome: "castle", tileStyle: "wood_desk", bgMotif: "bookshelves" },
      { biome: "space", tileStyle: "metal", bgMotif: "lab_monitors" },
      { biome: "forest", tileStyle: "grass", bgMotif: "trees" },
    ];

    const paletteSets: Set<string>[] = [];
    for (const v of variants) {
      const g = structuredClone(puzzleBase);
      g.puzzle!.rooms[0].biome = v.biome;
      g.puzzle!.rooms[0].visualStyle = {
        backdrop: "indoor_wall",
        bgMotif: v.bgMotif,
        tileStyle: v.tileStyle,
        propStyle: "books_chalk",
        hazardStyle: "spikes",
      };
      const st = createPuzzleState(g, 0, { showIntroCard: false });

      let saveCount = 0;
      let restoreCount = 0;
      const fills = new Set<string>();
      const ctx = {
        canvas: { width: 640, height: 480 },
        fillStyle: "#FFFFFF",
        strokeStyle: "#FFFFFF",
        lineWidth: 1,
        globalAlpha: 1,
        font: "10px monospace",
        textAlign: "left",
        textBaseline: "alphabetic",
        save: () => { saveCount += 1; },
        restore: () => { restoreCount += 1; },
        scale: () => {},
        translate: () => {},
        fillRect: () => {
          fills.add(String(ctx.fillStyle).toUpperCase());
        },
        strokeRect: () => {},
        fillText: () => {},
        measureText: (t: string) => ({ width: t.length * 6 }),
      } as unknown as CanvasRenderingContext2D;

      renderPuzzleFrame(ctx, st, g, 1000);
      expect(saveCount).toBe(1);
      expect(restoreCount).toBe(1);
      expect(fills.has("#000000")).toBe(false);
      paletteSets.push(fills);
    }

    expect(paletteSets[0]).not.toEqual(paletteSets[1]);
    expect(paletteSets[1]).not.toEqual(paletteSets[2]);
  });

  it("increments levelCoinsGotCount when hitting a mystery coin block in platformerCore", () => {
    const platBase = structuredClone(SAMPLE_GAMES[0]);
    const baseLvl = platBase.levels![0];
    const game = {
      ...platBase,
      levels: [
        {
          ...baseLvl,
          spawn: { x: 40, y: 112 },
          platforms: [
            { x: 0, y: 124, w: 300, h: 16, kind: "solid" as const },
            { x: 36, y: 94, w: 16, h: 14, kind: "mystery" as const, reward: "coin" as const },
          ],
          coins: [],
          enemies: [],
          checkpoints: [],
          teleports: [],
          goalCoinsRequired: 1,
        },
      ],
    };
    const st = createPlatformerState(game, 0);
    st.px = 38;
    st.py = 110;
    st.vy = -120;
    const idlePlat: PlatformerInput = {
      left: false,
      right: false,
      jumpHeld: false,
      jumpPressed: false,
      dashPressed: false,
    };
    for (let i = 0; i < 6; i += 1) {
      stepPlatformer(st, game, idlePlat, 0.016);
    }
    expect(st.coinsCollected).toBe(1);
    expect(st.levelCoinsGotCount).toBe(1);
  });

  it("plays smooth pixel iris transition between puzzle rooms and preserves save/restore = 1", () => {
    const basePuzzle = structuredClone(SAMPLE_GAMES.find((g) => g.mode === "puzzle")!);
    const twoRoomPuzzle = {
      ...basePuzzle,
      puzzle: {
        rooms: [
          {
            name: "Первая комната",
            biome: "castle" as const,
            weather: "none" as const,
            crateStyle: "book" as const,
            width: 10,
            height: 7,
            grid: [
              "##########",
              "#........#",
              "#...T....#",
              "#........#",
              "#........#",
              "#........#",
              "##########",
            ],
            spawn: { x: 2, y: 2 },
            crates: [{ x: 3, y: 2 }],
            parMoves: 5,
          },
          {
            name: "Вторая комната",
            biome: "snow" as const,
            weather: "snow" as const,
            crateStyle: "crystal" as const,
            width: 10,
            height: 7,
            grid: [
              "##########",
              "#........#",
              "#.....T..#",
              "#........#",
              "#........#",
              "#........#",
              "##########",
            ],
            spawn: { x: 1, y: 2 },
            crates: [{ x: 2, y: 2 }],
            parMoves: 5,
          },
        ],
      },
    };

    const st = createPuzzleState(twoRoomPuzzle, 0, { showIntroCard: false });
    const idle: PuzzleInput = {
      upPressed: false,
      downPressed: false,
      leftPressed: false,
      rightPressed: false,
      hintPressed: false,
      undoPressed: false,
      resetPressed: false,
    };

    // Push crate onto T -> starts transition timer
    const sfx = stepPuzzle(st, twoRoomPuzzle, { ...idle, rightPressed: true }, 0.016);
    expect(sfx).toContain("levelClear");
    expect(st.levelTransitionT).toBeCloseTo(PUZZLE_TRANSITION_DURATION, 4);
    expect(st.roomIndex).toBe(0);

    const makeCountingCtx = () => {
      let saveCount = 0;
      let restoreCount = 0;
      let irisRectCount = 0;
      let bannerDrawn = false;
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
          if (String(ctx.fillStyle).toUpperCase() === "#0B1218") {
            irisRectCount += 1;
          }
        },
        strokeRect: () => {},
        fillText: (text: string) => {
          if (text.includes("КОМНАТА 2/2")) bannerDrawn = true;
        },
        measureText: (t: string) => ({ width: t.length * 6 }),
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
      return {
        ctx,
        stats: () => ({ saveCount, restoreCount, irisRectCount, bannerDrawn }),
      };
    };

    // Celebrate phase (no iris rects yet)
    const c1 = makeCountingCtx();
    renderPuzzleFrame(c1.ctx, st, twoRoomPuzzle, 1000);
    expect(c1.stats().saveCount).toBe(1);
    expect(c1.stats().restoreCount).toBe(1);
    expect(c1.stats().irisRectCount).toBe(0);

    // Advance into iris close phase
    for (let i = 0; i < 9; i += 1) {
      stepPuzzle(st, twoRoomPuzzle, idle, 0.05);
    }
    expect(st.levelTransitionT).toBeGreaterThan(0);
    expect(st.levelTransitionT).toBeLessThanOrEqual(PUZZLE_IRIS_CLOSE_SEC);
    const c2 = makeCountingCtx();
    renderPuzzleFrame(c2.ctx, st, twoRoomPuzzle, 1400);
    expect(c2.stats().saveCount).toBe(1);
    expect(c2.stats().restoreCount).toBe(1);
    expect(c2.stats().irisRectCount).toBeGreaterThan(20);

    // Finish closing -> switches to room 2 with iris open + banner
    for (let i = 0; i < 10; i += 1) {
      stepPuzzle(st, twoRoomPuzzle, idle, 0.05);
    }
    expect(st.roomIndex).toBe(1);
    expect(st.levelTransitionT).toBe(0);
    expect(st.levelRevealT).toBeGreaterThan(0);
    expect(st.levelRevealT).toBeLessThanOrEqual(PUZZLE_IRIS_OPEN_SEC);
    expect(st.levelBannerT).toBeGreaterThan(0);
    expect(st.levelBannerT).toBeLessThanOrEqual(PUZZLE_BANNER_SEC);

    // Advance halfway through open phase so both iris open & room banner render
    for (let i = 0; i < 4; i += 1) {
      stepPuzzle(st, twoRoomPuzzle, idle, 0.05);
    }
    const c3 = makeCountingCtx();
    renderPuzzleFrame(c3.ctx, st, twoRoomPuzzle, 1900);
    expect(c3.stats().saveCount).toBe(1);
    expect(c3.stats().restoreCount).toBe(1);
    expect(c3.stats().bannerDrawn).toBe(true);
  });
});
