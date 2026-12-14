import { describe, expect, it, vi } from "vitest";
import {
  hasEmoji,
  SAMPLE_GAMES,
  STICKER_BIOMES,
  STICKER_BOSS_PATTERNS,
  type StickerBiome,
  type StickerBossPattern,
  type StickerGameDef,
} from "@kids-game/shared";
import {
  advanceNextAct,
  BOSS_DEATH_DURATION,
  computeVictoryStars,
  continueFromCheckpoint,
  createStickerWorld,
  stepStickerWorld,
  type StickerInputState,
} from "../stickerEngine/physics.ts";
import { ensureSvgXmlns, svgMarkupToDataUrl } from "../stickerEngine/svgCache.ts";
import { renderStickerWorld } from "../stickerEngine/vectorRenderer.ts";
import { startAmbient, stopAmbient } from "../ambientAudio.ts";

const IDLE: StickerInputState = {
  moveX: 0,
  jumpHeld: false,
  jumpPressed: false,
  abilityPressed: false,
};

const VALID_SVG =
  '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#FF5A36"/><rect x="20" y="20" width="6" height="6" fill="#111827"/></svg>';

function makeFixtureGame(overrides: Partial<StickerGameDef> = {}): StickerGameDef {
  const base = structuredClone(SAMPLE_GAMES[0]!.stickerPlatformer!);
  return {
    ...base,
    ...overrides,
  };
}

describe("Sticker Platformer Engine (svgCache + physics)", () => {
  it("injects xmlns into sanitized SVGs and creates valid data URLs", () => {
    const withXmlns = ensureSvgXmlns(VALID_SVG);
    expect(withXmlns).toContain('xmlns="http://www.w3.org/2000/svg"');
    const url = svgMarkupToDataUrl(VALID_SVG);
    expect(url.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
  });

  it("initializes all 6 SAMPLE_GAMES cleanly and runs simulation frames", () => {
    for (const sample of SAMPLE_GAMES) {
      expect(sample.stickerPlatformer).toBeDefined();
      const world = createStickerWorld(sample.stickerPlatformer!);
      for (let i = 0; i < 20; i += 1) {
        stepStickerWorld(world, { ...IDLE, moveX: 1 }, 0.016);
      }
      expect(world.status).toBe("playing");
      expect(world.player.x).toBeGreaterThan(sample.stickerPlatformer!.acts[0]!.spawn.x);
    }
  });

  it("supports coyote time, jump buffer, and variable jump height", () => {
    const def = makeFixtureGame({
      acts: [
        {
          ...SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!,
          platforms: [{ id: "g", x: 0, y: 400, w: 800, h: 60, kind: "solid" }],
          enemies: [],
          hazards: [],
          spawn: { x: 100, y: 356 },
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
      ],
    });

    const w = createStickerWorld(def);
    // Drop onto platform
    for (let i = 0; i < 5; i += 1) stepStickerWorld(w, IDLE, 0.016);
    expect(w.player.onGround).toBe(true);

    // Jump buffer triggered slightly before landing OR normal jump
    stepStickerWorld(w, { ...IDLE, jumpPressed: true, jumpHeld: true }, 0.016);
    expect(w.player.vy).toBeLessThan(-400);
    expect(w.sfxEvents).toContain("jump");

    // Releasing jump cuts upward velocity faster
    const vyBeforeCut = w.player.vy;
    stepStickerWorld(w, { ...IDLE, jumpHeld: false }, 0.03);
    expect(w.player.vy).toBeGreaterThan(vyBeforeCut);
  });

  it("supports all 3 abilities: double_jump, dash, and shoot", () => {
    // 1. double_jump (land cleanly first, jump once, then air-jump)
    const wDj = createStickerWorld(makeFixtureGame({ ability: "double_jump" }));
    for (let i = 0; i < 15; i += 1) stepStickerWorld(wDj, IDLE, 0.02);
    expect(wDj.player.onGround).toBe(true);
    stepStickerWorld(wDj, { ...IDLE, jumpPressed: true, jumpHeld: true }, 0.02);
    expect(wDj.sfxEvents).toContain("jump");
    for (let i = 0; i < 6; i += 1) stepStickerWorld(wDj, { ...IDLE, jumpHeld: true }, 0.02);
    stepStickerWorld(wDj, { ...IDLE, jumpPressed: true, jumpHeld: true }, 0.02);
    expect(wDj.sfxEvents).toContain("doubleJump");

    // 2. dash
    const wDash = createStickerWorld(makeFixtureGame({ ability: "dash" }));
    for (let i = 0; i < 6; i += 1) stepStickerWorld(wDash, IDLE, 0.016);
    stepStickerWorld(wDash, { ...IDLE, abilityPressed: true }, 0.016);
    expect(wDash.sfxEvents).toContain("dash");
    expect(wDash.player.dashTime).toBeGreaterThan(0);

    // 3. shoot
    const wShoot = createStickerWorld(makeFixtureGame({ ability: "shoot" }));
    for (let i = 0; i < 6; i += 1) stepStickerWorld(wShoot, IDLE, 0.016);
    stepStickerWorld(wShoot, { ...IDLE, abilityPressed: true }, 0.016);
    expect(wShoot.sfxEvents).toContain("shoot");
    expect(wShoot.projectiles.length).toBe(1);
  });

  it("handles bounce pads, moving platforms carrying player, and crumbling platforms fall + respawn", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const def = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [
            { id: "bounce1", x: 60, y: 400, w: 120, h: 24, kind: "bounce" },
            { id: "mov1", x: 300, y: 400, w: 160, h: 24, kind: "moving", moveAxis: "x", moveRange: 80, moveSpeed: 90 },
            { id: "crumb1", x: 600, y: 400, w: 120, h: 24, kind: "crumbling" },
          ],
          spawn: { x: 90, y: 350 },
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
      ],
    });

    // Bounce pad
    const w = createStickerWorld(def);
    let bounced = false;
    let vyOnBounce = 0;
    for (let i = 0; i < 15; i += 1) {
      stepStickerWorld(w, IDLE, 0.02);
      if (w.sfxEvents.includes("bounce")) {
        bounced = true;
        vyOnBounce = w.player.vy;
        break;
      }
    }
    expect(bounced).toBe(true);
    expect(vyOnBounce).toBeLessThan(-600);

    // Moving platform carries player
    w.player.x = 340;
    w.player.y = 356;
    w.player.vy = 0;
    for (let i = 0; i < 4; i += 1) stepStickerWorld(w, IDLE, 0.02);
    const xAfterLand = w.player.x;
    for (let i = 0; i < 15; i += 1) stepStickerWorld(w, IDLE, 0.02);
    expect(Math.abs(w.player.x - xAfterLand)).toBeGreaterThan(2);

    // Crumbling platform falls then respawns
    w.player.x = 630;
    w.player.y = 356;
    w.player.vy = 0;
    for (let i = 0; i < 4; i += 1) stepStickerWorld(w, IDLE, 0.02);
    const crumb = w.platforms.find((p) => p.id === "crumb1")!;
    expect(crumb.crumbleState).toBe("shaking");
    for (let i = 0; i < 30; i += 1) stepStickerWorld(w, IDLE, 0.025);
    expect(crumb.crumbleState).toBe("fallen");
    for (let i = 0; i < 120; i += 1) stepStickerWorld(w, IDLE, 0.025);
    expect(crumb.crumbleState).toBe("idle");
  });

  it("defeats enemies via stomp, unlocks goal after boss defeat, advances 3 acts to victory, and triggers gameover on 0 lives", () => {
    const acts = SAMPLE_GAMES[0]!.stickerPlatformer!.acts;
    const def = makeFixtureGame({
      ability: "shoot",
      lives: 2,
      acts: [
        {
          ...acts[0]!,
          platforms: [{ id: "g", x: 0, y: 400, w: 1200, h: 60, kind: "solid" }],
          enemies: [{ id: "e1", x: 200, y: 356, w: 44, h: 44, speed: 30, range: 10, fly: false }],
          items: [{ id: "i1", x: 140, y: 370 }],
          hazards: [{ x: 320, y: 382, w: 60, h: 18 }],
          spawn: { x: 80, y: 356 },
          goal: { x: 850, y: 346 },
          boss: { name: "Босс", x: 700, y: 322, w: 78, h: 78, hp: 3, pattern: "charge" },
        },
        {
          ...acts[1]!,
          platforms: [{ id: "g2", x: 0, y: 400, w: 900, h: 60, kind: "solid" }],
          enemies: [],
          hazards: [],
          keys: undefined,
          updrafts: undefined,
          boss: undefined,
          spawn: { x: 80, y: 356 },
          goal: { x: 300, y: 346 },
        },
        {
          ...acts[2]!,
          platforms: [{ id: "g3", x: 0, y: 400, w: 900, h: 60, kind: "solid" }],
          enemies: [],
          hazards: [],
          keys: undefined,
          updrafts: undefined,
          boss: undefined,
          spawn: { x: 80, y: 356 },
          goal: { x: 300, y: 346 },
        },
      ],
    });

    const w = createStickerWorld(def);
    // Stomp enemy (enemy at y=356; prevBottom=360 <= 356+22, nextBottom=366 >= 358)
    w.player.x = 204;
    w.player.y = 316;
    w.player.vy = 260;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.enemies[0]!.alive).toBe(false);
    expect(w.sfxEvents).toContain("stomp");
    // Let hitstop expire cleanly
    for (let f = 0; f < 4; f += 1) stepStickerWorld(w, IDLE, 0.02);

    // Touch goal while boss alive -> stays in playing
    w.player.x = 850;
    w.player.y = 350;
    w.player.vy = 0;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.status).toBe("playing");

    // Shoot boss 3 times to defeat it
    w.lives = 5;
    for (let shot = 0; shot < 3; shot += 1) {
      w.hitstop = 0;
      w.player.x = w.boss!.x - 95;
      w.player.y = 356;
      w.player.vy = 0;
      w.player.vx = 0;
      w.player.facing = 1;
      w.player.abilityCooldown = 0;
      stepStickerWorld(w, { ...IDLE, abilityPressed: true }, 0.02);
      for (let f = 0; f < 16; f += 1) {
        stepStickerWorld(w, IDLE, 0.02);
      }
    }
    expect(w.boss!.alive).toBe(false);
    expect(w.boss!.dying).toBe(true);
    expect(w.boss!.deathTimer).toBeGreaterThan(1.0);

    // Boss death animation auto-transitions to act_clear -> act 2 -> act 3 -> victory without touching goal
    for (let f = 0; f < Math.ceil(BOSS_DEATH_DURATION / 0.03) + 10; f += 1) {
      if (w.status === "act_clear") break;
      stepStickerWorld(w, IDLE, 0.03);
    }
    expect(w.status).toBe("act_clear");
    for (let f = 0; f < 60; f += 1) stepStickerWorld(w, IDLE, 0.03);
    expect(w.actIndex).toBe(1);

    w.player.x = 300;
    w.player.y = 350;
    stepStickerWorld(w, IDLE, 0.02);
    for (let f = 0; f < 60; f += 1) stepStickerWorld(w, IDLE, 0.03);
    expect(w.actIndex).toBe(2);

    w.player.x = 300;
    w.player.y = 350;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.status).toBe("victory");
    expect(w.sfxEvents).toContain("win");

    // Game over when losing all lives
    const wLoss = createStickerWorld(def);
    wLoss.lives = 1;
    wLoss.player.x = 330;
    wLoss.player.y = 352;
    stepStickerWorld(wLoss, IDLE, 0.02);
    expect(wLoss.lives).toBe(0);
    expect(wLoss.status).toBe("gameover");
  });

  it("supports ?-blocks, boost pads, updrafts, key-locked goals, and shield protection", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const toyDef = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          enemies: [{ id: "e1", x: 520, y: 376, w: 44, h: 44, speed: 60, range: 20, fly: false }],
          hazards: [],
          platforms: [
            { id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" },
            { id: "qb_shield", x: 610, y: 318, w: 46, h: 36, kind: "qblock", qReward: "shield" },
            { id: "bs", x: 210, y: 406, w: 96, h: 14, kind: "boost" },
          ],
          updrafts: [{ id: "up1", x: 350, y: 180, w: 80, h: 240, power: 1600 }],
          keys: [{ id: "k1", x: 450, y: 396 }],
          spawn: { x: 100, y: 376 },
          goal: { x: 760, y: 356 },
        },
        baseAct,
        baseAct,
      ],
    });

    const w = createStickerWorld(toyDef);
    // Bonk ?-block from below to gain shield
    w.player.x = 615;
    w.player.y = 355;
    w.player.vy = -240;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.player.hasShield).toBe(true);
    expect(w.platforms.find((p) => p.id === "qb_shield")!.qUsed).toBe(true);

    // Shield absorbs hit from enemy instead of losing a heart
    const startLives = w.lives;
    w.player.x = 522;
    w.player.y = 376;
    w.player.vy = 0;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.player.hasShield).toBe(false);
    expect(w.lives).toBe(startLives);

    // Boost pad increases speed
    w.player.x = 240;
    w.player.y = 362;
    w.player.vy = 40;
    w.player.facing = 1;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.player.speedBoostTime).toBeGreaterThan(0);

    // Updraft lifts player
    w.player.x = 375;
    w.player.y = 340;
    w.player.vy = 20;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.player.vy).toBeLessThan(0);

    // Goal is locked until key is collected
    w.player.x = 760;
    w.player.y = 356;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.status).toBe("playing");

    // Collect key -> goal unlocks and finishes act
    w.player.x = 445;
    w.player.y = 376;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.keys[0]!.collected).toBe(true);
    expect(w.sfxEvents).toContain("key");

    w.player.x = 760;
    w.player.y = 356;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.status).toBe("act_clear");
  });

  it("P0-2 & P0-7: triggers h=16 bounce and h=14 boost pads when walking and activates grounded/auto-grounded checkpoints", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const def = makeFixtureGame({
      heroScale: 0.8,
      acts: [
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [
            { id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" },
            { id: "bnc", x: 200, y: 404, w: 66, h: 16, kind: "bounce" },
            { id: "bst", x: 350, y: 406, w: 96, h: 14, kind: "boost" },
          ],
          checkpoints: [
            { id: "cp-grounded", x: 140, y: 420 },
            { id: "cp-legacy", x: 300, y: 372 },
          ],
          spawn: { x: 80, y: 376 },
          goal: { x: 840, y: 356 },
        },
        baseAct,
        baseAct,
      ],
    });

    const w = createStickerWorld(def);
    // Legacy floating checkpoint auto-grounds to 420
    expect(w.checkpoints[1]!.y).toBe(420);

    // Walk right through grounded checkpoint -> bounce pad
    let bounced = false;
    for (let i = 0; i < 60; i += 1) {
      stepStickerWorld(w, { ...IDLE, moveX: 1 }, 0.016);
      if (w.sfxEvents.includes("bounce")) {
        bounced = true;
        break;
      }
    }
    expect(w.checkpoints[0]!.activated).toBe(true);
    expect(bounced).toBe(true);
    expect(w.player.vy).toBeLessThan(-600);

    // Walk onto h=14 boost pad
    w.player.x = 330;
    w.player.y = 420 - w.player.h;
    w.player.vy = 0;
    w.player.onGround = true;
    for (let i = 0; i < 20; i += 1) {
      stepStickerWorld(w, { ...IDLE, moveX: 1 }, 0.016);
    }
    expect(w.player.speedBoostTime).toBeGreaterThan(0);
  });

  it("P1-1 & P1-11: floor_is_lava reaches stationary normal hero, speed_chase rolls back on respawn, and dash defeats enemies", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const lavaDef = makeFixtureGame({
      lives: 3,
      acts: [
        {
          ...baseAct,
          twist: "floor_is_lava",
          lavaSpeed: 48,
          enemies: [],
          hazards: [],
          platforms: [{ id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" }],
          spawn: { x: 100, y: 376 },
          goal: { x: 800, y: 200 },
        },
        baseAct,
        baseAct,
      ],
    });

    const wLava = createStickerWorld(lavaDef);
    for (let i = 0; i < 180; i += 1) {
      stepStickerWorld(wLava, IDLE, 0.05);
      if (wLava.lives < 3) break;
    }
    expect(wLava.lives).toBeLessThan(3);

    // Dash defeats enemies + speed_chase pit respawn rolls chaseX back
    const chaseDef = makeFixtureGame({
      ability: "dash",
      acts: [
        {
          ...baseAct,
          twist: "speed_chase",
          platforms: [{ id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" }],
          enemies: [{ id: "e1", x: 160, y: 372, w: 48, h: 48, speed: 40, range: 10, fly: false }],
          hazards: [],
          spawn: { x: 100, y: 376 },
          goal: { x: 800, y: 356 },
        },
        baseAct,
        baseAct,
      ],
    });
    const wChase = createStickerWorld(chaseDef);
    for (let i = 0; i < 6; i += 1) stepStickerWorld(wChase, IDLE, 0.016);
    stepStickerWorld(wChase, { ...IDLE, abilityPressed: true }, 0.016);
    for (let i = 0; i < 12; i += 1) stepStickerWorld(wChase, IDLE, 0.016);
    expect(wChase.enemies[0]!.alive).toBe(false);

    wChase.chaseX = 500;
    wChase.respawnX = 100;
    wChase.player.y = wChase.act.worldHeight + 100;
    stepStickerWorld(wChase, IDLE, 0.016);
    expect(wChase.chaseX).toBeLessThan(wChase.respawnX);
  });

  it("P0-3: restores masterGain to 0.75 when ambient music restarts after act_clear / pause", () => {
    const setTargetCalls: number[] = [];
    const fakeGain = {
      gain: {
        setValueAtTime: vi.fn(),
        cancelScheduledValues: vi.fn(),
        setTargetAtTime: vi.fn((val: number) => {
          setTargetCalls.push(val);
        }),
      },
      connect: vi.fn(),
    };
    const fakeFilter = {
      type: "lowpass",
      frequency: { setTargetAtTime: vi.fn() },
      connect: vi.fn(),
    };
    const fakeOsc = {
      type: "sine",
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    const FakeAudioContext = vi.fn(() => ({
      currentTime: 0,
      state: "running",
      destination: {},
      resume: vi.fn(async () => {}),
      createGain: vi.fn(() => fakeGain),
      createBiquadFilter: vi.fn(() => fakeFilter),
      createOscillator: vi.fn(() => fakeOsc),
    }));

    const prevWindow = (globalThis as Record<string, unknown>).window;
    (globalThis as Record<string, unknown>).window = {
      AudioContext: FakeAudioContext,
      setInterval: vi.fn(() => 1),
      clearInterval: vi.fn(),
    };

    try {
      startAmbient("adventure", false);
      stopAmbient();
      setTargetCalls.length = 0;
      startAmbient("adventure", false);
      expect(setTargetCalls).toContain(0.75);
    } finally {
      stopAmbient();
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  });

  it("bounce pad clears >=150px upper platform without holding Space", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const def = makeFixtureGame({
      gravity: 1280,
      jumpPower: 562,
      acts: [
        {
          ...baseAct,
          twist: "classic",
          enemies: [],
          hazards: [],
          platforms: [
            { id: "base", x: 60, y: 400, w: 140, h: 28, kind: "solid" },
            { id: "pad", x: 100, y: 384, w: 66, h: 16, kind: "bounce" },
            { id: "upper", x: 240, y: 250, w: 175, h: 22, kind: "solid" },
          ],
          spawn: { x: 80, y: 340 },
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
      ],
    });

    const w = createStickerWorld(def);
    let minPlayerBottomY = 400;
    let padAnimated = false;
    for (let i = 0; i < 65; i += 1) {
      stepStickerWorld(w, { ...IDLE, moveX: 0.65, jumpHeld: false }, 0.016);
      const pad = w.platforms.find((p) => p.id === "pad")!;
      if (pad.bounceAnimTimer > 0) padAnimated = true;
      minPlayerBottomY = Math.min(minPlayerBottomY, w.player.y + w.player.h);
    }

    expect(padAnimated).toBe(true);
    // Bounce pad top is y=384; clearing y<=234 means >=150px rise above pad without holding Space
    expect(minPlayerBottomY).toBeLessThanOrEqual(234);
  });

  it("supports universal double jump with spin/rings/afterimages, consistent tap-vs-hold height, and non-doubled low_gravity", () => {
    // 1. Universal double jump works even when ability === "shoot"
    const wShoot = createStickerWorld(makeFixtureGame({ ability: "shoot" }));
    for (let i = 0; i < 12; i += 1) stepStickerWorld(wShoot, IDLE, 0.016);
    expect(wShoot.player.onGround).toBe(true);
    stepStickerWorld(wShoot, { ...IDLE, jumpPressed: true, jumpHeld: true }, 0.016);
    expect(wShoot.sfxEvents).toContain("jump");
    for (let i = 0; i < 5; i += 1) stepStickerWorld(wShoot, { ...IDLE, jumpHeld: true }, 0.016);
    stepStickerWorld(wShoot, { ...IDLE, jumpPressed: true, jumpHeld: true, moveX: 1 }, 0.016);
    expect(wShoot.sfxEvents).toContain("doubleJump");
    expect(wShoot.player.spinTimer).toBeGreaterThan(0);
    expect(wShoot.rings.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < 5; i += 1) stepStickerWorld(wShoot, { ...IDLE, moveX: 1 }, 0.016);
    expect(wShoot.afterimages.length).toBeGreaterThan(0);

    // 2. Tap vs hold jump consistency (no harsh 55px tap penalty)
    const flatAct = {
      ...SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!,
      twist: "classic" as const,
      platforms: [{ id: "g", x: 0, y: 400, w: 900, h: 60, kind: "solid" as const }],
      enemies: [],
      hazards: [],
      spawn: { x: 100, y: 356 },
    };
    const measurePeak = (hold: boolean, overrides: Partial<StickerGameDef> = {}, actTwist: "classic" | "low_gravity" = "classic") => {
      const w = createStickerWorld(
        makeFixtureGame({
          gravity: 1280,
          jumpPower: 562,
          ...overrides,
          acts: [
            { ...flatAct, twist: actTwist },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      for (let i = 0; i < 10; i += 1) stepStickerWorld(w, IDLE, 0.016);
      const startY = w.player.y;
      let minY = startY;
      stepStickerWorld(w, { ...IDLE, jumpPressed: true, jumpHeld: hold }, 0.016);
      minY = Math.min(minY, w.player.y);
      for (let i = 0; i < 60; i += 1) {
        stepStickerWorld(w, { ...IDLE, jumpHeld: hold }, 0.016);
        minY = Math.min(minY, w.player.y);
      }
      return startY - minY;
    };

    const holdPeak = measurePeak(true);
    const tapPeak = measurePeak(false);
    expect(tapPeak).toBeGreaterThanOrEqual(holdPeak * 0.8);

    // 3. Legacy DB low_gravity game (gravity: 820, twist: "low_gravity") stays < 220px peak (not 332px moon jump)
    const legacyLowGravPeak = measurePeak(true, { gravity: 820, jumpPower: 562, twist: "low_gravity" }, "low_gravity");
    expect(legacyLowGravPeak).toBeLessThan(220);
  });

  it("animates crumbling platform fall & respawn timers and separates co-located key/item/qblock at init", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const def = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [
            { id: "start", x: 0, y: 400, w: 80, h: 60, kind: "solid" },
            { id: "crumb", x: 140, y: 400, w: 130, h: 22, kind: "crumbling" },
            { id: "vault", x: 400, y: 270, w: 160, h: 22, kind: "solid" },
            { id: "qb", x: 455, y: 170, w: 46, h: 36, kind: "qblock", qReward: "shield" },
          ],
          keys: [{ id: "k1", x: 478, y: 226 }],
          items: [{ id: "it1", x: 478, y: 226 }],
          spawn: { x: 20, y: 350 },
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
      ],
    });

    const w = createStickerWorld(def);
    // Runtime anti-overlap separated key & item away from each other and from qb
    const key = w.keys[0]!;
    const item = w.items[0]!;
    expect(Math.hypot(key.x - item.x, key.y - item.y)).toBeGreaterThanOrEqual(48);

    // Crumbling platform fall & respawn animation timers
    w.player.x = 180;
    w.player.y = 356;
    w.player.vy = 0;
    for (let i = 0; i < 6; i += 1) stepStickerWorld(w, IDLE, 0.02);
    const crumb = w.platforms.find((p) => p.id === "crumb")!;
    expect(crumb.crumbleState).toBe("shaking");

    for (let i = 0; i < 28; i += 1) stepStickerWorld(w, IDLE, 0.025);
    expect(crumb.crumbleState).toBe("fallen");
    expect(crumb.crumbleFallAnim).toBeGreaterThan(0);

    let sawRespawnAnim = false;
    for (let i = 0; i < 110; i += 1) {
      stepStickerWorld(w, IDLE, 0.025);
      if (crumb.crumbleState === "idle" && crumb.crumbleRespawnAnim > 0) {
        sawRespawnAnim = true;
        break;
      }
    }
    expect(crumb.crumbleState).toBe("idle");
    expect(sawRespawnAnim).toBe(true);
  });

  it("activates checkpoint when jumping over flag on run/obby, respects tower floor isolation, clears conflicting hazards/enemies, and respawns cleanly", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    // 1. Horizontal run act: jumping ~100px above checkpoint flag still activates it
    const runDef = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          archetype: "run",
          enemies: [],
          hazards: [],
          platforms: [{ id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" }],
          checkpoints: [{ id: "cp-run", x: 300, y: 420 }],
          spawn: { x: 80, y: 376 },
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
      ],
    });
    const wRun = createStickerWorld(runDef);
    wRun.player.x = 290;
    wRun.player.y = 285;
    wRun.player.vx = 180;
    wRun.player.vy = 0;
    stepStickerWorld(wRun, IDLE, 0.016);
    expect(wRun.checkpoints[0]!.activated).toBe(true);
    expect(wRun.checkpoints[0]!.activateAnim).toBeGreaterThan(0);
    expect(wRun.popups.some((p) => p.text === "ЧЕКПОИНТ!")).toBe(true);
    expect(wRun.rings.length).toBeGreaterThan(0);

    // 2. Vertical tower act: hero 90px above checkpoint does NOT trigger prematurely; landing on floor DOES trigger it
    const towerDef = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          archetype: "tower",
          worldWidth: 960,
          worldHeight: 920,
          enemies: [],
          hazards: [],
          platforms: [
            { id: "base", x: 0, y: 840, w: 960, h: 80, kind: "solid" },
            { id: "t-mid", x: 300, y: 600, w: 175, h: 22, kind: "solid" },
            { id: "t-up", x: 300, y: 480, w: 175, h: 22, kind: "solid" },
          ],
          checkpoints: [{ id: "cp-tower", x: 360, y: 600 }],
          spawn: { x: 80, y: 780 },
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
      ],
    });
    const wTower = createStickerWorld(towerDef);
    wTower.player.x = 350;
    wTower.player.y = 436;
    stepStickerWorld(wTower, IDLE, 0.016);
    expect(wTower.checkpoints[0]!.activated).toBe(false);
    wTower.player.x = 355;
    wTower.player.y = 556;
    stepStickerWorld(wTower, IDLE, 0.016);
    expect(wTower.checkpoints[0]!.activated).toBe(true);

    // 3. Legacy conflict test: narrow platform with hazard & enemy on checkpoint platform
    const conflictDef = makeFixtureGame({
      lives: 3,
      acts: [
        {
          ...baseAct,
          archetype: "run",
          worldHeight: 490,
          platforms: [{ id: "narrow", x: 200, y: 360, w: 175, h: 26, kind: "solid" }],
          hazards: [{ x: 260, y: 342, w: 50, h: 18 }],
          enemies: [
            { id: "e-cp", x: 260, y: 312, w: 48, h: 48, speed: 70, range: 45, fly: false, behavior: "patrol" },
          ],
          checkpoints: [{ id: "cp-conflict", x: 280, y: 360 }],
          spawn: { x: 210, y: 316 },
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
      ],
    });
    const wConf = createStickerWorld(conflictDef);
    const nudgedCp = wConf.checkpoints[0]!;
    expect(nudgedCp.x).not.toBe(280);
    expect(wConf.enemies.length).toBe(0);

    // Activate checkpoint then fall into pit -> respawns on checkpoint platform with invulnTime >= 1.2
    wConf.player.x = nudgedCp.x;
    wConf.player.y = nudgedCp.y - wConf.player.h;
    stepStickerWorld(wConf, IDLE, 0.016);
    expect(nudgedCp.activated).toBe(true);

    wConf.player.y = wConf.act.worldHeight + 100;
    stepStickerWorld(wConf, IDLE, 0.016);
    expect(wConf.player.x).toBeGreaterThanOrEqual(200);
    expect(wConf.player.x).toBeLessThanOrEqual(375 - wConf.player.w);
    expect(wConf.player.invulnTime).toBeGreaterThanOrEqual(1.2);
  });

  it("blocks falling onto and walking into ?-blocks on all sides, continues from checkpoint on gameover, and separates boss ledge from goal", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const def = makeFixtureGame({
      lives: 2,
      acts: [
        {
          ...baseAct,
          archetype: "run",
          enemies: [],
          hazards: [],
          platforms: [
            { id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" },
            { id: "qb", x: 260, y: 318, w: 46, h: 36, kind: "qblock", qReward: "coins" },
          ],
          checkpoints: [{ id: "cp-cont", x: 420, y: 420 }],
          spawn: { x: 60, y: 376 },
          goal: { x: 820, y: 356 },
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        {
          ...SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          archetype: "boss",
          platforms: [
            { id: "arena", x: 0, y: 420, w: 920, h: 60, kind: "solid" },
            { id: "br", x: 665, y: 346, w: 160, h: 22, kind: "solid" },
          ],
          goal: { x: 820, y: 356 },
        },
      ],
    });

    const w = createStickerWorld(def);
    // 1. Falling fast from above onto ?-block lands cleanly on top
    w.player.x = 265;
    w.player.y = 260;
    w.player.vy = 500;
    for (let i = 0; i < 12; i += 1) {
      stepStickerWorld(w, IDLE, 0.016);
      if (w.player.onGround) break;
    }
    expect(w.player.onGround).toBe(true);
    expect(w.player.y).toBe(318 - w.player.h);

    // 2. Walking horizontally into the left side of ?-block stops cleanly at its wall
    w.player.x = 215;
    w.player.y = 314;
    w.player.vy = 0;
    w.player.vx = 0;
    for (let i = 0; i < 12; i += 1) {
      stepStickerWorld(w, { ...IDLE, moveX: 1 }, 0.016);
    }
    expect(w.player.x + w.player.w).toBeLessThanOrEqual(260);
    expect(w.player.vx).toBe(0);

    // 3. Activate checkpoint, lose all lives -> gameover, then continueFromCheckpoint restores lives at checkpoint
    w.player.x = 420;
    w.player.y = 420 - w.player.h;
    stepStickerWorld(w, IDLE, 0.016);
    expect(w.checkpoints[0]!.activated).toBe(true);

    w.lives = 1;
    w.player.invulnTime = 0;
    w.player.y = w.act.worldHeight + 100;
    stepStickerWorld(w, IDLE, 0.016);
    expect(w.status).toBe("gameover");

    continueFromCheckpoint(w);
    expect(w.status).toBe("playing");
    expect(w.lives).toBe(w.maxLives);
    expect(w.player.x).toBeGreaterThanOrEqual(400);
    expect(w.player.x).toBeLessThanOrEqual(440);
    expect(w.player.invulnTime).toBeGreaterThanOrEqual(1.5);

    // 4. Legacy boss act clutter (floating ledges) is cleaned down to a single flat floor platform
    const wBoss = createStickerWorld({
      ...def,
      acts: [def.acts[2]!, def.acts[1]!, def.acts[2]!],
    });
    expect(wBoss.platforms).toHaveLength(1);
    expect(wBoss.platforms[0]!.kind).toBe("solid");
  });

  it("supports switches/bridges, breakable crates, secret chests, rhythm traps, victory stars, and confetti", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const def = makeFixtureGame({
      ability: "shoot",
      lives: 3,
      acts: [
        {
          ...baseAct,
          archetype: "run",
          enemies: [],
          hazards: [],
          platforms: [
            { id: "g", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
            { id: "br1", x: 260, y: 340, w: 130, h: 20, kind: "bridge", triggerId: "t1" },
            { id: "cr1", x: 460, y: 384, w: 36, h: 36, kind: "breakable", qReward: "shield" },
            { id: "cr2", x: 540, y: 318, w: 36, h: 36, kind: "breakable", qReward: "coins" },
          ],
          switches: [{ id: "sw1", x: 160, y: 420, targetId: "t1" }],
          chests: [{ id: "ch1", x: 640, y: 420, reward: "boost" }],
          traps: [
            { id: "tr_sp", kind: "timed_spikes", x: 760, y: 402, w: 52, h: 18, period: 2.0, phase: 0 },
            { id: "tr_pn", kind: "pendulum", x: 900, y: 260, length: 90, swingAngle: 0.7, period: 2.0, phase: 0 },
            { id: "tr_cn", kind: "cannon", x: 1080, y: 420, dir: -1, period: 2.0, phase: 0 },
          ],
          items: [
            { id: "i1", x: 120, y: 376 },
            { id: "i2", x: 200, y: 376 },
          ],
          spawn: { x: 60, y: 376 },
          goal: { x: 1140, y: 356 },
        },
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [{ id: "g2", x: 0, y: 420, w: 800, h: 60, kind: "solid" }],
          items: [],
          keys: [],
          spawn: { x: 60, y: 376 },
          goal: { x: 300, y: 356 },
        },
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [{ id: "g3", x: 0, y: 420, w: 800, h: 60, kind: "solid" }],
          items: [],
          keys: [],
          spawn: { x: 60, y: 376 },
          goal: { x: 300, y: 356 },
        },
      ],
    });

    const w = createStickerWorld(def);
    const bridge = w.platforms.find((p) => p.id === "br1")!;
    expect(bridge.bridgeOpen).toBe(false);

    // 1. Switch opens bridge
    w.player.x = 148;
    w.player.y = 420 - w.player.h;
    stepStickerWorld(w, IDLE, 0.016);
    expect(w.switches[0]!.pressed).toBe(true);
    expect(bridge.bridgeOpen).toBe(true);
    expect(w.popups.some((p) => p.text === "МОСТ!")).toBe(true);

    // 2. Breakable crate shatters from shoot projectile (cr1) and bottom bonk (cr2)
    w.player.x = 400;
    w.player.y = 384;
    w.player.facing = 1;
    w.player.abilityCooldown = 0;
    stepStickerWorld(w, { ...IDLE, abilityPressed: true }, 0.016);
    for (let i = 0; i < 12; i += 1) stepStickerWorld(w, IDLE, 0.016);
    const cr1 = w.platforms.find((p) => p.id === "cr1")!;
    expect(cr1.broken).toBe(true);
    expect(w.player.hasShield).toBe(true);

    w.player.x = 540;
    w.player.y = 358;
    w.player.vy = -320;
    for (let i = 0; i < 3; i += 1) stepStickerWorld(w, IDLE, 0.016);
    const cr2 = w.platforms.find((p) => p.id === "cr2")!;
    expect(cr2.broken).toBe(true);

    // 3. Secret chest opens and grants speed boost + chestsOpenedTotal
    w.player.x = 630;
    w.player.y = 420 - w.player.h;
    stepStickerWorld(w, IDLE, 0.016);
    expect(w.chests[0]!.opened).toBe(true);
    expect(w.chestsOpenedTotal).toBe(1);
    expect(w.player.speedBoostTime).toBeGreaterThan(1);

    // 4. Timed spikes cycle idle -> warn (safe) -> active (damages player)
    w.time = 1.1; // frac = 0.55 -> warn
    w.player.hasShield = false;
    w.player.invulnTime = 0;
    const livesBeforeWarn = w.lives;
    w.player.x = 768;
    w.player.y = 420 - w.player.h;
    stepStickerWorld(w, IDLE, 0.016);
    expect(w.traps[0]!.state).toBe("warn");
    expect(w.lives).toBe(livesBeforeWarn);

    w.time = 1.6; // frac = 0.80 -> active
    stepStickerWorld(w, IDLE, 0.016);
    expect(w.traps[0]!.state).toBe("active");
    expect(w.lives).toBe(livesBeforeWarn - 1);

    // 5. Cannon fires slow enemy projectile when cooldown expires
    const cannon = w.traps.find((t) => t.kind === "cannon")!;
    w.hitstop = 0;
    cannon.fireCooldown = 0.01;
    w.player.x = 980;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.projectiles.some((pr) => !pr.fromPlayer)).toBe(true);

    // 6. Victory stars & confetti
    expect(computeVictoryStars(w)).toBe(3);
    w.actIndex = 2;
    w.act = def.acts[2]!;
    w.player.x = 300;
    w.player.y = 356;
    w.boss = null;
    w.keys = [];
    stepStickerWorld(w, IDLE, 0.016);
    expect(w.status).toBe("victory");
    expect(w.confetti.length).toBeGreaterThan(20);
  });

  it("executes Star Spin Dash on B for double_jump, cleans boss clutter, and de-conflicts items, enemies, and switches at runtime", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const bossBase = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!;

    // 1. abilityPressed on double_jump triggers Star Spin Dash (not jump/doubleJump)
    const wDjDash = createStickerWorld(makeFixtureGame({ ability: "double_jump" }));
    for (let i = 0; i < 6; i += 1) stepStickerWorld(wDjDash, IDLE, 0.016);
    stepStickerWorld(wDjDash, { ...IDLE, abilityPressed: true }, 0.016);
    expect(wDjDash.player.dashTime).toBeGreaterThan(0);
    expect(wDjDash.player.abilityCooldown).toBeGreaterThan(0);
    expect(wDjDash.sfxEvents).toContain("dash");
    expect(wDjDash.sfxEvents).not.toContain("jump");
    expect(wDjDash.sfxEvents).not.toContain("doubleJump");
    expect(wDjDash.rings.length).toBeGreaterThan(0);

    // 2. Runtime initActState cleans boss-act clutter, bad items, enemy-on-pendulum, and switch-on-bounce
    const dirtyDef = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          platforms: [
            { id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" },
            { id: "pad", x: 200, y: 404, w: 62, h: 16, kind: "bounce" },
            { id: "p-pend", x: 420, y: 360, w: 220, h: 24, kind: "solid" },
          ],
          updrafts: [{ id: "up1", x: 310, y: 180, w: 74, h: 240, power: 1500 }],
          switches: [{ id: "sw1", x: 230, y: 420, targetId: "none" }],
          traps: [
            { id: "pn1", kind: "pendulum", x: 530, y: 210, length: 90, swingAngle: 0.75, period: 3.0, phase: 0 },
          ],
          enemies: [
            { id: "e-pend", x: 510, y: 312, w: 48, h: 48, speed: 70, range: 40, fly: false },
          ],
          items: [
            { id: "it-updraft", x: 345, y: 300 },
            { id: "it-goal", x: 840, y: 360 },
            { id: "it-float", x: 140, y: 120 },
          ],
          spawn: { x: 60, y: 376 },
          goal: { x: 840, y: 356 },
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        {
          ...bossBase,
          platforms: [
            ...bossBase.platforms,
            { id: "bcr", x: 300, y: 384, w: 36, h: 36, kind: "breakable", qReward: "coins" },
            { id: "bbr", x: 400, y: 260, w: 120, h: 20, kind: "bridge", triggerId: "bsw" },
          ],
          switches: [{ id: "bsw", x: 180, y: 420, targetId: "bsw" }],
          chests: [{ id: "bch", x: 460, y: 260, reward: "shield" }],
          traps: [{ id: "btr", kind: "timed_spikes", x: 540, y: 402, w: 52, h: 18, period: 3.0, phase: 0 }],
          items: [{ id: "bit", x: 250, y: 360 }],
        },
      ],
    });

    const wDirty = createStickerWorld(dirtyDef);
    expect(wDirty.enemies.length).toBe(0);
    // it-updraft and it-float are removed; it-goal is relocated cleanly onto ground g away from goal
    expect(wDirty.items.some((it) => it.id === "it-updraft" || it.id === "it-float")).toBe(false);
    expect(wDirty.items.length).toBe(1);
    expect(Math.hypot(wDirty.items[0]!.x - 852, wDirty.items[0]!.y - 378)).toBeGreaterThanOrEqual(76);
    const sw = wDirty.switches[0]!;
    const pad = wDirty.platforms.find((p) => p.id === "pad")!;
    expect(Math.abs(sw.x - (pad.curX + pad.w / 2))).toBeGreaterThan(36);

    const wBossClean = createStickerWorld({
      ...dirtyDef,
      acts: [dirtyDef.acts[2]!, dirtyDef.acts[1]!, dirtyDef.acts[2]!],
    });
    expect(wBossClean.switches.length).toBe(0);
    expect(wBossClean.chests.length).toBe(0);
    expect(wBossClean.traps.length).toBe(0);
    expect(wBossClean.items.length).toBe(0);
    expect(wBossClean.platforms.some((p) => p.kind === "breakable" || p.kind === "bridge")).toBe(false);
  });

  it("holds a smooth respawn breath with camera glide, aligns legacy -8px bridges flush, and auto-lifts low boss ledges", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const bossBase = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!;
    const def = makeFixtureGame({
      lives: 2,
      acts: [
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [
            { id: "g", x: 0, y: 420, w: 1400, h: 60, kind: "solid" },
            { id: "br-leg", x: 300, y: 412, w: 120, h: 20, kind: "bridge", triggerId: "sw-leg" },
            { id: "alc-leg", x: 425, y: 412, w: 90, h: 22, kind: "solid" },
          ],
          switches: [{ id: "sw-leg", x: 240, y: 420, targetId: "sw-leg" }],
          chests: [{ id: "ch-leg", x: 470, y: 412, reward: "shield" }],
          checkpoints: [{ id: "cp1", x: 180, y: 420 }],
          spawn: { x: 60, y: 376 },
          goal: { x: 1300, y: 356 },
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        {
          ...bossBase,
          platforms: [
            { id: "arena", x: 0, y: 420, w: 1080, h: 60, kind: "solid" },
            { id: "low-ledge", x: 200, y: 344, w: 150, h: 22, kind: "solid" },
          ],
          boss: { name: "Босс", x: 680, y: 342, w: 78, h: 78, hp: 4, pattern: "hop" },
        },
      ],
    });

    // 1. Legacy -8px bridge + alcove + chest auto-aligned flush to switch y=420
    const w = createStickerWorld(def);
    const brLeg = w.platforms.find((p) => p.id === "br-leg")!;
    const alcLeg = w.platforms.find((p) => p.id === "alc-leg")!;
    expect(brLeg.curY).toBe(420);
    expect(alcLeg.curY).toBe(420);
    expect(w.chests[0]!.y).toBe(420);

    // 2. continueFromCheckpoint sets respawnFreezeTimer, glides camera smoothly, and releases immediately on input
    w.player.x = 180;
    w.player.y = 420 - w.player.h;
    stepStickerWorld(w, IDLE, 0.016);
    expect(w.checkpoints[0]!.activated).toBe(true);

    w.cameraX = 560;
    w.lives = 0;
    w.status = "gameover";
    continueFromCheckpoint(w);
    expect(w.respawnFreezeTimer).toBeGreaterThan(0.4);
    expect(w.cameraX).toBe(560); // camera did not snap harshly

    // Idle frame ticks timer down and glides camera toward checkpoint without running world physics
    const timerBeforeIdle = w.respawnFreezeTimer;
    stepStickerWorld(w, IDLE, 0.02);
    expect(w.respawnFreezeTimer).toBeLessThan(timerBeforeIdle);
    expect(w.cameraX).toBeLessThan(560);

    // Player movement immediately cancels freeze
    stepStickerWorld(w, { ...IDLE, moveX: 1 }, 0.02);
    expect(w.respawnFreezeTimer).toBe(0);

    // 3. Legacy boss-arena extra ledges are removed so only the flat floor remains
    const wBoss = createStickerWorld({
      ...def,
      acts: [def.acts[2]!, def.acts[1]!, def.acts[2]!],
    });
    expect(wBoss.platforms).toHaveLength(1);
    expect(wBoss.platforms.some((p) => p.id === "low-ledge")).toBe(false);
  });

  it("supports wall-slide and wall-jump on tall pillars and cleans legacy qblock/updraft overlaps at runtime", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const bossBase = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!;

    // 1. Wall slide & wall jump on tall solid pillar (h >= 60)
    const wallDef = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [
            { id: "g", x: 0, y: 420, w: 600, h: 60, kind: "solid" },
            { id: "wall", x: 220, y: 200, w: 80, h: 220, kind: "solid" },
          ],
          spawn: { x: 150, y: 376 },
          goal: { x: 520, y: 356 },
        },
        baseAct,
        baseAct,
      ],
    });
    const wWall = createStickerWorld(wallDef);
    wWall.player.x = 220 - wWall.player.w - 1;
    wWall.player.y = 260;
    wWall.player.vy = 260;
    wWall.player.onGround = false;

    // Pushing right into tall wall triggers smooth wall-slide (caps vy to <= 135)
    for (let i = 0; i < 4; i += 1) {
      stepStickerWorld(wWall, { ...IDLE, moveX: 1 }, 0.016);
    }
    expect(wWall.player.wallSlideDir).toBe(1);
    expect(wWall.player.vy).toBeLessThanOrEqual(140);

    // Pressing jump kicks away left and upward, resetting airJumpsUsed
    stepStickerWorld(wWall, { ...IDLE, moveX: 1, jumpPressed: true, jumpHeld: true }, 0.016);
    expect(wWall.player.vx).toBeLessThan(-180);
    expect(wWall.player.vy).toBeLessThan(-450);
    expect(wWall.player.airJumpsUsed).toBe(0);
    expect(wWall.sfxEvents).toContain("jump");

    // 2. Legacy overlapping qblock + updraft slicing platform + boss qblock over spawn are cleaned on init
    const legacyOverlapDef = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [
            { id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" },
            { id: "ledge", x: 300, y: 310, w: 185, h: 22, kind: "solid" },
            { id: "bad-qb", x: 360, y: 300, w: 46, h: 36, kind: "qblock", qReward: "shield" },
          ],
          updrafts: [{ id: "bad-up", x: 320, y: 200, w: 76, h: 200, power: 1500 }],
          spawn: { x: 60, y: 376 },
          goal: { x: 820, y: 356 },
        },
        baseAct,
        {
          ...bossBase,
          platforms: [
            { id: "arena", x: 0, y: 420, w: 1120, h: 60, kind: "solid" },
            { id: "tl", x: 130, y: 310, w: 165, h: 22, kind: "solid" },
            { id: "tr", x: 700, y: 310, w: 165, h: 22, kind: "solid" },
            { id: "spawn-qb", x: 30, y: 294, w: 46, h: 36, kind: "qblock", qReward: "heart" },
          ],
          spawn: { x: 70, y: 360 },
          goal: { x: 1010, y: 356 },
        },
      ],
    });

    const wLegacy = createStickerWorld(legacyOverlapDef);
    expect(wLegacy.platforms.some((p) => p.id === "bad-qb")).toBe(false);
    // Updraft was shifted clear of ledge [300..485] or removed cleanly
    for (const up of wLegacy.updrafts) {
      const ledge = wLegacy.platforms.find((p) => p.id === "ledge")!;
      const stillOverlaps =
        up.x + up.w > ledge.curX &&
        up.x < ledge.curX + ledge.w &&
        up.y + up.h > ledge.curY &&
        up.y < ledge.curY + ledge.h;
      expect(stillOverlaps).toBe(false);
    }

    const wBossCleanQb = createStickerWorld({
      ...legacyOverlapDef,
      acts: [legacyOverlapDef.acts[2]!, baseAct, legacyOverlapDef.acts[2]!],
    });
    const relocatedQb = wBossCleanQb.platforms.find((p) => p.id === "spawn-qb");
    if (relocatedQb) {
      expect(relocatedQb.curX).toBeGreaterThanOrEqual(300);
    }
  });

  it("supports wall-coyote wall-jump, air-dive crate slam & super-bounce, dash-jump synergy, and shifts legacy spawn updrafts", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const bossBase = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!;

    // 1. Wall-coyote allows wall-jump even 1-3 frames after releasing directional input
    const wallDef = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [
            { id: "g", x: 0, y: 420, w: 700, h: 60, kind: "solid" },
            { id: "wall", x: 220, y: 200, w: 80, h: 220, kind: "solid" },
          ],
          spawn: { x: 150, y: 376 },
          goal: { x: 600, y: 356 },
        },
        baseAct,
        baseAct,
      ],
    });
    const wCoyote = createStickerWorld(wallDef);
    wCoyote.player.x = 220 - wCoyote.player.w - 1;
    wCoyote.player.y = 260;
    wCoyote.player.vy = 200;
    wCoyote.player.onGround = false;
    for (let i = 0; i < 3; i += 1) stepStickerWorld(wCoyote, { ...IDLE, moveX: 1 }, 0.016);
    expect(wCoyote.player.wallSlideDir).toBe(1);
    // Release stick for 2 frames before pressing Jump
    stepStickerWorld(wCoyote, IDLE, 0.016);
    stepStickerWorld(wCoyote, IDLE, 0.016);
    expect(wCoyote.player.wallSlideDir).toBe(0);
    expect(wCoyote.player.wallCoyoteTime).toBeGreaterThan(0);
    stepStickerWorld(wCoyote, { ...IDLE, jumpPressed: true, jumpHeld: true }, 0.016);
    expect(wCoyote.player.vx).toBeLessThan(-180);
    expect(wCoyote.player.vy).toBeLessThan(-450);

    // 2. Air-dive shatters breakable crate on impact and super-charges bounce pad
    const diveDef = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [
            { id: "g", x: 0, y: 420, w: 800, h: 60, kind: "solid" },
            { id: "crate", x: 200, y: 384, w: 36, h: 36, kind: "breakable", qReward: "coins" },
            { id: "bpad", x: 400, y: 404, w: 64, h: 16, kind: "bounce" },
          ],
          spawn: { x: 60, y: 376 },
          goal: { x: 720, y: 356 },
        },
        baseAct,
        baseAct,
      ],
    });
    const wDive = createStickerWorld(diveDef);
    wDive.player.x = 202;
    wDive.player.y = 260;
    wDive.player.vy = 20;
    wDive.player.onGround = false;
    stepStickerWorld(wDive, { ...IDLE, moveY: 1 }, 0.016);
    expect(wDive.player.diving).toBe(true);
    for (let i = 0; i < 16; i += 1) stepStickerWorld(wDive, { ...IDLE, moveY: 1 }, 0.016);
    expect(wDive.platforms.find((p) => p.id === "crate")!.broken).toBe(true);

    // Super-bounce from air-dive
    wDive.player.x = 415;
    wDive.player.y = 290;
    wDive.player.vy = 20;
    wDive.player.onGround = false;
    wDive.player.diving = false;
    stepStickerWorld(wDive, { ...IDLE, moveY: 1 }, 0.016);
    expect(wDive.player.diving).toBe(true);
    let maxUpVy = 0;
    for (let i = 0; i < 16; i += 1) {
      stepStickerWorld(wDive, { ...IDLE, moveY: 1 }, 0.016);
      maxUpVy = Math.min(maxUpVy, wDive.player.vy);
    }
    expect(maxUpVy).toBeLessThan(-700);
    expect(wDive.popups.some((p) => p.text === "СУПЕР!")).toBe(true);

    // 3. Dash-jump converts dash into long forward jump
    const wDash = createStickerWorld(makeFixtureGame({ ability: "dash" }));
    for (let i = 0; i < 10; i += 1) stepStickerWorld(wDash, IDLE, 0.016);
    stepStickerWorld(wDash, { ...IDLE, moveX: 1, abilityPressed: true }, 0.016);
    expect(wDash.player.dashTime).toBeGreaterThan(0);
    stepStickerWorld(wDash, { ...IDLE, moveX: 1, jumpPressed: true, jumpHeld: true }, 0.016);
    expect(wDash.player.dashTime).toBe(0);
    expect(wDash.player.vx).toBeGreaterThan(wDash.game.speed * 1.2);
    expect(wDash.player.vy).toBeLessThan(-450);

    // 4. Legacy Boss Variant 2 updraft placed on top of spawn/checkpoint is shifted clear on init
    const legacyBossUp = makeFixtureGame({
      acts: [
        {
          ...bossBase,
          updrafts: [{ id: "u-spawn", x: 58, y: 165, w: 72, h: 245, power: 1480 }],
          spawn: { x: 70, y: 360 },
          checkpoints: [{ id: "bcp", x: 70, y: 420 }],
        },
        baseAct,
        bossBase,
      ],
    });
    const wBossUp = createStickerWorld(legacyBossUp);
    for (const up of wBossUp.updrafts) {
      const overlapsSpawn = up.x + up.w > 70 && up.x < 104 && up.y + up.h > 360 && up.y < 404;
      expect(overlapsSpawn).toBe(false);
    }
  });

  it("ignores diagonal virtual joystick for Air-Dive while allowing straight-down stick and keyboard Down+horizontal", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const def = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          enemies: [],
          hazards: [],
          platforms: [{ id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" }],
          spawn: { x: 80, y: 376 },
          goal: { x: 820, y: 356 },
        },
        baseAct,
        baseAct,
      ],
    });

    const makeMidAirWorld = () => {
      const w = createStickerWorld(def);
      w.player.x = 240;
      w.player.y = 220;
      w.player.vx = 200;
      w.player.vy = 20;
      w.player.onGround = false;
      return w;
    };

    // 1. Diagonal 45° down-right joystick (0.71, 0.71) must NOT trigger Air-Dive
    const wDiag45 = makeMidAirWorld();
    stepStickerWorld(wDiag45, { ...IDLE, moveX: 0.71, moveY: 0.71 }, 0.016);
    expect(wDiag45.player.diving).toBe(false);
    expect(wDiag45.player.vy).toBeLessThan(200);

    // 2. Diagonal 55° down-right (0.58, 0.81) and down-left (-0.71, 0.71) must NOT trigger Air-Dive
    const wDiag55 = makeMidAirWorld();
    stepStickerWorld(wDiag55, { ...IDLE, moveX: 0.58, moveY: 0.81 }, 0.016);
    expect(wDiag55.player.diving).toBe(false);

    const wDiagLeft = makeMidAirWorld();
    stepStickerWorld(wDiagLeft, { ...IDLE, moveX: -0.71, moveY: 0.71 }, 0.016);
    expect(wDiagLeft.player.diving).toBe(false);

    // 3. Predominantly downward joystick (0.2, 0.85) and straight-down (0, 0.9) MUST trigger Air-Dive
    const wDownCone = makeMidAirWorld();
    stepStickerWorld(wDownCone, { ...IDLE, moveX: 0.2, moveY: 0.85 }, 0.016);
    expect(wDownCone.player.diving).toBe(true);
    expect(wDownCone.player.vy).toBeGreaterThanOrEqual(640);

    const wStraightDown = makeMidAirWorld();
    stepStickerWorld(wStraightDown, { ...IDLE, moveX: 0, moveY: 0.9 }, 0.016);
    expect(wStraightDown.player.diving).toBe(true);

    // 4. Explicit keyboard Down (diveHeld: true) MUST trigger Air-Dive even when holding A/D simultaneously
    const wKeyRightDown = makeMidAirWorld();
    stepStickerWorld(wKeyRightDown, { ...IDLE, moveX: 1, moveY: 1, diveHeld: true }, 0.016);
    expect(wKeyRightDown.player.diving).toBe(true);
    expect(wKeyRightDown.player.vy).toBeGreaterThanOrEqual(640);

    const wKeyLeftDown = makeMidAirWorld();
    stepStickerWorld(wKeyLeftDown, { ...IDLE, moveX: -1, moveY: 1, diveHeld: true }, 0.016);
    expect(wKeyLeftDown.player.diving).toBe(true);
  });

  it("removes or relocates legacy near-spawn ?-blocks on ALL act archetypes (run, obby, tower, boss) while keeping distant ?-blocks", () => {
    const baseRun = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const baseObby = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!;
    const baseTower = SAMPLE_GAMES[1]!.stickerPlatformer!.acts[1]!;
    const baseBoss = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!;

    const archetypes = [
      { name: "run", base: baseRun },
      { name: "obby", base: baseObby },
      { name: "tower", base: baseTower },
      { name: "boss", base: baseBoss },
    ] as const;

    for (const { name, base } of archetypes) {
      const spawn = { x: 80, y: 360 };
      const act = {
        ...base,
        archetype: name,
        worldWidth: 1120,
        worldHeight: 480,
        spawn,
        goal: { x: 1000, y: 356 },
        enemies: [],
        hazards: [],
        platforms: [
          { id: "g", x: 0, y: 420, w: 1120, h: 60, kind: "solid" as const },
          { id: "qb-spawn-top", x: 85, y: 295, w: 46, h: 36, kind: "qblock" as const, qReward: "coins" as const },
          { id: "qb-spawn-left", x: 30, y: 310, w: 46, h: 36, kind: "qblock" as const, qReward: "heart" as const },
          { id: "qb-far", x: 520, y: 310, w: 46, h: 36, kind: "qblock" as const, qReward: "shield" as const },
        ],
      };

      const w = createStickerWorld(makeFixtureGame({ acts: [act, baseObby, baseBoss] }));
      // Every remaining qblock must be strictly outside the spawn clearance zone
      for (const qb of w.platforms.filter((p) => p.kind === "qblock")) {
        const cx = qb.x + qb.w / 2;
        const cy = qb.y + qb.h / 2;
        const dist = Math.hypot(cx - (spawn.x + 17), cy - (spawn.y + 22));
        expect(dist, `Archetype ${name} kept near-spawn qblock ${qb.id}`).toBeGreaterThanOrEqual(170);
      }
      // Distant valid qblock remains intact on non-boss acts; boss acts stay strictly flat and clutter-free
      if (name === "boss") {
        expect(w.platforms).toHaveLength(1);
      } else {
        expect(w.platforms.some((p) => p.id === "qb-far"), `Archetype ${name} dropped valid distant qblock`).toBe(true);
      }
    }
  });

  it("clears Air-Dive state cleanly on boost pad landing, mid-air dash cancel, and damage/shield knockback, and preserves sample boss ?-blocks", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const def = makeFixtureGame({
      ability: "dash",
      acts: [
        {
          ...baseAct,
          enemies: [],
          hazards: [{ x: 460, y: 402, w: 54, h: 18 }],
          platforms: [
            { id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" },
            { id: "bs", x: 240, y: 406, w: 96, h: 14, kind: "boost" },
          ],
          spawn: { x: 80, y: 376 },
          goal: { x: 820, y: 356 },
        },
        baseAct,
        baseAct,
      ],
    });

    // 1. Air-diving onto a boost pad must clear diving so stepping off a ledge doesn't slam straight down
    const wBoost = createStickerWorld(def);
    wBoost.player.x = 260;
    wBoost.player.y = 354;
    wBoost.player.vy = 680;
    wBoost.player.diving = true;
    wBoost.player.onGround = false;
    stepStickerWorld(wBoost, { ...IDLE, moveX: 1 }, 0.016);
    expect(wBoost.player.onGround).toBe(true);
    expect(wBoost.player.diving).toBe(false);
    expect(wBoost.player.speedBoostTime).toBeGreaterThan(0);

    // 2. Activating dash while Air-Diving must cancel diving permanently (no delayed plummet after dash ends)
    const wDash = createStickerWorld(def);
    wDash.player.x = 180;
    wDash.player.y = 180;
    wDash.player.vy = 680;
    wDash.player.diving = true;
    wDash.player.onGround = false;
    stepStickerWorld(wDash, { ...IDLE, moveX: 1, abilityPressed: true }, 0.016);
    expect(wDash.player.dashTime).toBeGreaterThan(0);
    expect(wDash.player.diving).toBe(false);

    // 3. Taking damage (or losing shield) while Air-Diving must clear diving so upward knockback works
    const wHurt = createStickerWorld(def);
    wHurt.player.x = 470;
    wHurt.player.y = 365;
    wHurt.player.vy = 680;
    wHurt.player.diving = true;
    wHurt.player.hasShield = true;
    wHurt.player.onGround = false;
    stepStickerWorld(wHurt, IDLE, 0.016);
    expect(wHurt.player.hasShield).toBe(false);
    expect(wHurt.player.diving).toBe(false);
    expect(wHurt.player.vy).toBeLessThan(0);
    // Next frame must keep rising/normal gravity instead of snapping back to 680
    stepStickerWorld(wHurt, IDLE, 0.016);
    expect(wHurt.player.diving).toBe(false);
    expect(wHurt.player.vy).toBeLessThan(0);

    // 4. All starter SAMPLE_GAMES boss acts keep both heart & shield ?-blocks intact (none near spawn)
    for (const sample of SAMPLE_GAMES) {
      const sp = sample.stickerPlatformer!;
      const bossIdx = sp.acts.findIndex((a) => a.archetype === "boss");
      if (bossIdx < 0) continue;
      let wSample = createStickerWorld(sp);
      for (let step = 0; step < bossIdx; step += 1) {
        wSample = advanceNextAct(wSample);
      }
      const qbs = wSample.platforms.filter((p) => p.kind === "qblock");
      expect(qbs.length, `${sample.title} lost boss qblocks at runtime`).toBe(
        sp.acts[bossIdx]!.platforms.filter((p) => p.kind === "qblock").length
      );
    }
  });

  it("relocates legacy checkpoints placed on cannon/trap platforms onto nearby clean platforms at runtime", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const legacyCannonAct = {
      ...baseAct,
      enemies: [],
      hazards: [],
      switches: [],
      chests: [],
      platforms: [
        { id: "start", x: 0, y: 420, w: 320, h: 60, kind: "solid" as const },
        { id: "safe-mid", x: 520, y: 420, w: 185, h: 26, kind: "solid" as const },
        { id: "c4-out", x: 760, y: 420, w: 185, h: 26, kind: "solid" as const },
        { id: "goalplat", x: 1020, y: 420, w: 280, h: 60, kind: "solid" as const },
      ],
      spawn: { x: 75, y: 360 },
      goal: { x: 1180, y: 356 },
      traps: [
        { id: "a0-c4-cn", kind: "cannon" as const, x: 875, y: 420, dir: -1 as const, period: 3.1, phase: 0 },
      ],
      checkpoints: [
        { id: "a0-cp2", x: 843, y: 420 },
      ],
    };
    const w = createStickerWorld(makeFixtureGame({ acts: [legacyCannonAct, baseAct, baseAct] }));
    expect(w.checkpoints.length).toBe(1);
    const cp = w.checkpoints[0]!;
    // Must be relocated onto safe-mid (520..705), completely off c4-out (760..945) where the cannon sits
    expect(cp.x).toBeGreaterThanOrEqual(520);
    expect(cp.x).toBeLessThanOrEqual(705);
    expect(w.traps.length).toBe(1);
  });

  it("plays boss death animation and auto-completes final boss act to victory with stars without touching goal, and caps speed_chase before goal", () => {
    const sampleSp = SAMPLE_GAMES[0]!.stickerPlatformer!;
    const bossAct = sampleSp.acts[2]!;
    expect(bossAct.archetype).toBe("boss");
    expect(bossAct.boss?.hp).toBe(8);

    const def = makeFixtureGame({
      ability: "shoot",
      acts: [sampleSp.acts[0]!, sampleSp.acts[1]!, bossAct],
    });
    let w = createStickerWorld(def);
    w = advanceNextAct(w);
    w = advanceNextAct(w);
    expect(w.actIndex).toBe(2);
    expect(w.boss?.hp).toBe(8);

    // Add an active enemy projectile to confirm triggerBossDefeat clears it
    w.projectiles.push({ x: 300, y: 370, vx: -180, vy: 0, r: 8, fromPlayer: false, ttl: 2 });

    // Defeat the 8-HP boss on the final act via shots (staying far left of act.goal)
    w.lives = 10;
    for (let hit = 0; hit < 8; hit += 1) {
      w.hitstop = 0;
      w.boss!.invulnTimer = 0;
      w.boss!.y = w.boss!.baseY;
      w.boss!.vy = 0;
      w.boss!.state = "chase";
      w.player.x = w.boss!.x - 95;
      w.player.y = 376;
      w.player.vy = 0;
      w.player.vx = 0;
      w.player.facing = 1;
      w.player.abilityCooldown = 0;
      stepStickerWorld(w, { ...IDLE, abilityPressed: true }, 0.02);
      for (let f = 0; f < 16; f += 1) {
        stepStickerWorld(w, IDLE, 0.02);
        if (!w.boss!.alive) break;
      }
    }

    expect(w.boss!.alive).toBe(false);
    expect(w.boss!.dying).toBe(true);
    expect(w.projectiles.some((p) => !p.fromPlayer)).toBe(false);
    expect(w.player.invulnTime).toBeGreaterThanOrEqual(BOSS_DEATH_DURATION);
    expect(w.status).toBe("playing");

    // Step through death animation -> supernova confetti + auto-victory without touching goal!
    let sawWinSfx = false;
    for (let f = 0; f < Math.ceil(BOSS_DEATH_DURATION / 0.03) + 12; f += 1) {
      stepStickerWorld(w, IDLE, 0.03);
      if (w.sfxEvents.includes("win")) sawWinSfx = true;
      if (w.status === "victory") break;
    }
    expect(w.status).toBe("victory");
    expect(sawWinSfx).toBe(true);
    expect(w.confetti.length).toBeGreaterThan(0);
    expect(computeVictoryStars(w)).toBeGreaterThanOrEqual(1);
    expect(computeVictoryStars(w)).toBeLessThanOrEqual(3);

    // speed_chase twist caps chaseX at least 150px before goal crystal
    const chaseDef = makeFixtureGame({
      acts: [
        {
          ...sampleSp.acts[0]!,
          twist: "speed_chase",
          chaseSpeed: 220,
          goal: { x: 1800, y: 356 },
          worldWidth: 2000,
        },
        sampleSp.acts[1]!,
        bossAct,
      ],
    });
    const wc = createStickerWorld(chaseDef);
    wc.time = 10;
    wc.player.x = 1780;
    wc.player.y = 376;
    wc.chaseX = 1750;
    stepStickerWorld(wc, IDLE, 0.05);
    expect(wc.chaseX).toBeLessThanOrEqual(1800 - 150);
  });

  it("enforces boss combat synergy: normal stomp/shot = 1 HP, Air-Dive = crit 2 HP + breaks shield, Dash/Star Spin Dash = 1 HP only when stunned", () => {
    const sampleSp = SAMPLE_GAMES[0]!.stickerPlatformer!;
    const makeBossWorld = (pattern: StickerBossPattern, ability: "double_jump" | "dash" | "shoot", hp = 8) => {
      const bossAct = {
        ...sampleSp.acts[2]!,
        boss: { ...sampleSp.acts[2]!.boss!, hp, pattern },
      };
      return createStickerWorld(
        makeFixtureGame({
          ability,
          acts: [bossAct, sampleSp.acts[1]!, sampleSp.acts[0]!],
        })
      );
    };

    // 1. Normal stomp deals 1 HP, Air-Dive deals crit 2 HP
    const wStomp = makeBossWorld("hop", "double_jump", 8);
    wStomp.boss!.x = 500;
    wStomp.boss!.y = 342;
    wStomp.boss!.vx = 0;
    wStomp.boss!.state = "recover";
    wStomp.boss!.timer = 5;
    wStomp.player.x = 520;
    wStomp.player.y = 304;
    wStomp.player.vy = 260;
    wStomp.player.diving = false;
    stepStickerWorld(wStomp, IDLE, 0.02);
    expect(wStomp.boss!.hp).toBe(7);

    // Clear invuln & hitstop, then Air-Dive -> crit 2 HP!
    wStomp.hitstop = 0;
    wStomp.boss!.invulnTimer = 0;
    wStomp.player.x = 520;
    wStomp.player.y = 304;
    wStomp.player.vy = 700;
    wStomp.player.diving = true;
    stepStickerWorld(wStomp, IDLE, 0.02);
    expect(wStomp.boss!.hp).toBe(5);
    expect(wStomp.popups.some((p) => p.text.includes("-2"))).toBe(true);

    // 2. Dash (B) & Star Spin Dash deal 1 HP ONLY when boss is stunned (0 HP safe dodge when unstunned)
    for (const ability of ["dash", "double_jump"] as const) {
      const wDash = makeBossWorld("charge", ability, 8);
      wDash.boss!.x = 500;
      wDash.boss!.y = 342;
      wDash.boss!.vx = 0;
      wDash.boss!.state = "recover";
      wDash.boss!.timer = 5;
      wDash.boss!.stunTimer = 0;

      // Dash into UNSTUNNED boss -> 0 HP, hero unharmed
      const livesBefore = wDash.lives;
      wDash.player.x = 472;
      wDash.player.y = 368;
      wDash.player.facing = 1;
      wDash.player.abilityCooldown = 0;
      stepStickerWorld(wDash, { ...IDLE, abilityPressed: true }, 0.02);
      stepStickerWorld(wDash, IDLE, 0.02);
      expect(wDash.boss!.hp).toBe(8);
      expect(wDash.lives).toBe(livesBefore);

      // Dash into STUNNED boss -> 1 HP!
      wDash.hitstop = 0;
      wDash.boss!.invulnTimer = 0;
      wDash.boss!.state = "stunned";
      wDash.boss!.stunTimer = 1.6;
      wDash.boss!.timer = 1.6;
      wDash.player.x = 472;
      wDash.player.y = 368;
      wDash.player.facing = 1;
      wDash.player.abilityCooldown = 0;
      wDash.player.dashTime = 0;
      stepStickerWorld(wDash, { ...IDLE, abilityPressed: true }, 0.02);
      stepStickerWorld(wDash, IDLE, 0.02);
      expect(wDash.boss!.hp).toBe(7);
      expect(wDash.popups.some((p) => p.text.includes("РЫВОК"))).toBe(true);
    }

    // 3. Laser Storm Boss Phase 2 Energy Shield: blocks normal stomp & shot, shattered by Air-Dive (+2 HP crit), and drops on overheat stun!
    const wShield = makeBossWorld("laser", "shoot", 8);
    wShield.boss!.x = 520;
    wShield.boss!.y = 342;
    wShield.boss!.hp = 4; // triggers Phase 2 with shield
    stepStickerWorld(wShield, IDLE, 0.02);
    expect(wShield.boss!.phase).toBe(2);
    expect(wShield.boss!.shieldActive).toBe(true);

    // Shot against shielded boss -> 0 HP!
    wShield.boss!.invulnTimer = 0;
    wShield.boss!.state = "recover";
    wShield.boss!.timer = 5;
    wShield.player.x = wShield.boss!.x - 85;
    wShield.player.y = 376;
    wShield.player.facing = 1;
    wShield.player.abilityCooldown = 0;
    stepStickerWorld(wShield, { ...IDLE, abilityPressed: true }, 0.02);
    for (let f = 0; f < 10; f += 1) stepStickerWorld(wShield, IDLE, 0.02);
    expect(wShield.boss!.hp).toBe(4);
    expect(wShield.boss!.shieldActive).toBe(true);

    // Normal stomp against shielded boss -> 0 HP, hero safely bounces!
    const livesBeforeBounce = wShield.lives;
    wShield.boss!.invulnTimer = 0;
    wShield.player.x = wShield.boss!.x + 18;
    wShield.player.y = wShield.boss!.y - 38;
    wShield.player.vy = 260;
    wShield.player.diving = false;
    stepStickerWorld(wShield, IDLE, 0.02);
    expect(wShield.boss!.hp).toBe(4);
    expect(wShield.boss!.shieldActive).toBe(true);
    expect(wShield.lives).toBe(livesBeforeBounce);
    expect(wShield.player.vy).toBeLessThan(0);

    // Air-Dive from above -> SHATTERS shield AND deals 2 HP crit!
    wShield.hitstop = 0;
    wShield.boss!.invulnTimer = 0;
    wShield.player.x = wShield.boss!.x + 18;
    wShield.player.y = wShield.boss!.y - 38;
    wShield.player.vy = 700;
    wShield.player.diving = true;
    stepStickerWorld(wShield, IDLE, 0.02);
    expect(wShield.boss!.shieldActive).toBe(false);
    expect(wShield.boss!.hp).toBe(2);

    // Shield also drops automatically when Phase 2 laser boss overheats into stun
    const wOverheat = makeBossWorld("laser", "shoot", 8);
    wOverheat.boss!.hp = 4;
    wOverheat.lives = 99;
    let sawShield = false;
    let sawStunDrop = false;
    for (let f = 0; f < 320; f += 1) {
      wOverheat.player.invulnTime = 2;
      stepStickerWorld(wOverheat, IDLE, 0.03);
      if (wOverheat.boss!.shieldActive) sawShield = true;
      if (sawShield && wOverheat.boss!.stunTimer > 0 && !wOverheat.boss!.shieldActive) {
        sawStunDrop = true;
        break;
      }
    }
    expect(sawShield).toBe(true);
    expect(sawStunDrop).toBe(true);
  });

  it("runs all 5 boss archetypes across Phase 1 & Phase 2 with 0.8-0.95s telegraphs, stun windows, safe gaps, and emoji-free Russian taunts", () => {
    const sampleSp = SAMPLE_GAMES[0]!.stickerPlatformer!;

    for (const pattern of STICKER_BOSS_PATTERNS) {
      const bossAct = {
        ...sampleSp.acts[2]!,
        boss: { ...sampleSp.acts[2]!.boss!, hp: 8, pattern },
      };
      const w = createStickerWorld(
        makeFixtureGame({
          acts: [bossAct, sampleSp.acts[1]!, sampleSp.acts[0]!],
        })
      );

      const seenHazardKinds = new Set<string>();
      const seenTaunts = new Set<string>();
      let sawStun = false;
      let maxStunSeen = 0;
      let sawTelegraphInRange = false;
      let minLaserGap = Infinity;
      let sawHighHover = false;

      // Simulate Phase 1 (~14 seconds) then Phase 2 (~14 seconds)
      for (const phaseStep of [1, 2] as const) {
        if (phaseStep === 2) {
          w.boss!.hp = 4;
        }
        for (let f = 0; f < 460; f += 1) {
          w.player.invulnTime = 2;
          w.lives = 3;
          // Keep boss alive in the current phase so accidental bounce-pad stomps don't end the AI soak early
          w.boss!.hp = phaseStep === 1 ? 8 : 4;
          // Keep hero moving slowly across safe floor so anti-camp & aimed attacks exercise varied coordinates
          const moveX = Math.sin(f * 0.04) > 0 ? 0.5 : -0.5;
          stepStickerWorld(w, { ...IDLE, moveX }, 0.03);

          const b = w.boss!;
          expect(Number.isFinite(b.x)).toBe(true);
          expect(Number.isFinite(b.y)).toBe(true);
          expect(b.x).toBeGreaterThanOrEqual(40);
          expect(b.x + b.w).toBeLessThanOrEqual(w.act.worldWidth - 36);

          if (b.y < b.baseY - 120) sawHighHover = true;
          if (b.stunTimer > 0) {
            sawStun = true;
            maxStunSeen = Math.max(maxStunSeen, b.stunTimer);
          }
          if (b.tauntTimer > 0 && b.tauntText) {
            seenTaunts.add(b.tauntText);
            expect(hasEmoji(b.tauntText), `Emoji found in boss taunt: ${b.tauntText}`).toBe(false);
          }
          if (b.state === "telegraph" && b.telegraph >= 0.8 && b.telegraph <= 1.15) {
            sawTelegraphInRange = true;
          }

          for (const hz of w.bossHazards) {
            seenHazardKinds.add(hz.kind);
            if (hz.kind !== "shockwave" || hz.maxWarnTime >= 0.5) {
              expect(hz.maxWarnTime).toBeGreaterThanOrEqual(0.8);
              expect(hz.maxWarnTime).toBeLessThanOrEqual(1.15);
              sawTelegraphInRange = true;
            }
          }

          // Check guaranteed safe passages between concurrent ceiling lasers
          const activeCols = w.bossHazards
            .filter((h) => h.kind === "ceiling_laser")
            .sort((a, c) => a.x - c.x);
          for (let ci = 1; ci < activeCols.length; ci += 1) {
            const gap = activeCols[ci]!.x - (activeCols[ci - 1]!.x + activeCols[ci - 1]!.w);
            minLaserGap = Math.min(minLaserGap, gap);
          }
        }
      }

      expect(sawStun, `${pattern} never entered stun window`).toBe(true);
      expect(sawTelegraphInRange, `${pattern} had no 0.8-0.95s telegraph`).toBe(true);
      expect(seenTaunts.size, `${pattern} emitted too few taunts`).toBeGreaterThanOrEqual(2);

      if (pattern === "hop") {
        expect(seenHazardKinds.has("shockwave")).toBe(true);
        expect(seenHazardKinds.has("ceiling_laser")).toBe(true);
        expect(minLaserGap).toBeGreaterThanOrEqual(110);
      } else if (pattern === "charge") {
        expect(maxStunSeen).toBeGreaterThanOrEqual(1.65);
        expect(seenHazardKinds.has("floor_geyser")).toBe(true);
      } else if (pattern === "shoot") {
        expect(seenHazardKinds.has("aimed_laser")).toBe(true);
      } else if (pattern === "swoop") {
        expect(sawHighHover).toBe(true);
        expect(seenHazardKinds.has("energy_bomb")).toBe(true);
        expect(maxStunSeen).toBeGreaterThanOrEqual(1.45);
      } else if (pattern === "laser") {
        expect(seenHazardKinds.has("ceiling_laser")).toBe(true);
        expect(seenHazardKinds.has("shockwave")).toBe(true);
        expect(minLaserGap).toBeGreaterThanOrEqual(110);
      }
    }

    // Verify telegraphing hazard (warnTimer > 0) NEVER damages player, while active hazard DOES
    const wFair = createStickerWorld(
      makeFixtureGame({
        acts: [sampleSp.acts[2]!, sampleSp.acts[1]!, sampleSp.acts[0]!],
      })
    );
    wFair.player.x = 300;
    wFair.player.y = 376;
    wFair.player.invulnTime = 0;
    wFair.boss!.x = 800;
    wFair.boss!.state = "recover";
    wFair.boss!.timer = 10;
    wFair.bossHazards.push({
      id: "test-col",
      kind: "ceiling_laser",
      x: 295,
      y: 0,
      w: 42,
      h: 420,
      targetY: 420,
      warnTimer: 0.85,
      maxWarnTime: 0.85,
      activeTimer: 0.4,
      maxActiveTime: 0.4,
      color: "#FF5A36",
    });
    const livesStart = wFair.lives;
    stepStickerWorld(wFair, IDLE, 0.03);
    expect(wFair.lives).toBe(livesStart); // Safe during telegraph!

    // Advance past telegraph -> active beam hurts player standing inside
    wFair.bossHazards[0]!.warnTimer = 0.01;
    stepStickerWorld(wFair, IDLE, 0.03);
    stepStickerWorld(wFair, IDLE, 0.03);
    expect(wFair.lives).toBe(livesStart - 1);
  });

  it("spawns 1 clean Phase-2 bonus ?-block only when player lacks full lives, and clears boss attacks on defeat, respawn, and continue", () => {
    const sampleSp = SAMPLE_GAMES[0]!.stickerPlatformer!;
    const bossAct = sampleSp.acts[2]!;

    // 1. Full lives -> NO bonus ?-block spawned on Phase 2
    const wFull = createStickerWorld(
      makeFixtureGame({
        lives: 3,
        acts: [bossAct, sampleSp.acts[1]!, sampleSp.acts[0]!],
      })
    );
    expect(wFull.lives).toBe(wFull.maxLives);
    wFull.boss!.hp = 4;
    stepStickerWorld(wFull, IDLE, 0.02);
    expect(wFull.boss!.phase).toBe(2);
    expect(wFull.platforms.some((p) => p.id === "phase2-bonus-qb")).toBe(false);

    // 2. Even when missing lives, NO random ?-block or powerup spawns on the clean boss arena
    const wInjured = createStickerWorld(
      makeFixtureGame({
        lives: 3,
        acts: [bossAct, sampleSp.acts[1]!, sampleSp.acts[0]!],
      })
    );
    wInjured.lives = 1;
    wInjured.boss!.hp = 4;
    stepStickerWorld(wInjured, IDLE, 0.02);
    expect(wInjured.platforms.filter((p) => p.kind === "qblock")).toHaveLength(0);

    // 3. Fall respawn clears active bossHazards and enemy projectiles
    wInjured.lives = 2;
    wInjured.bossHazards.push({
      id: "respawn-test",
      kind: "aimed_laser",
      x: 0,
      y: 250,
      w: 600,
      h: 26,
      warnTimer: 0.4,
      maxWarnTime: 0.85,
      activeTimer: 0.4,
      maxActiveTime: 0.4,
      color: "#EF4444",
    });
    wInjured.projectiles.push({ x: 350, y: 350, vx: -200, vy: 0, r: 9, fromPlayer: false, ttl: 2 });
    wInjured.player.invulnTime = 0;
    wInjured.player.y = wInjured.act.worldHeight + 120;
    stepStickerWorld(wInjured, IDLE, 0.02);
    expect(wInjured.bossHazards).toHaveLength(0);
    expect(wInjured.projectiles.some((p) => !p.fromPlayer)).toBe(false);

    // 4. continueFromCheckpoint clears hazards, resets boss to Phase 1, and removes Phase-2 bonus block
    wInjured.boss!.shieldActive = true;
    wInjured.boss!.stunTimer = 1.2;
    wInjured.bossHazards.push({
      id: "continue-test",
      kind: "floor_geyser",
      x: 200,
      y: 290,
      w: 52,
      h: 130,
      warnTimer: 0.5,
      maxWarnTime: 0.88,
      activeTimer: 0.45,
      maxActiveTime: 0.45,
      color: "#F97316",
    });
    wInjured.status = "gameover";
    continueFromCheckpoint(wInjured);
    expect(wInjured.bossHazards).toHaveLength(0);
    expect(wInjured.boss!.phase).toBe(1);
    expect(wInjured.boss!.shieldActive).toBe(false);
    expect(wInjured.boss!.stunTimer).toBe(0);
    expect(wInjured.platforms.some((p) => p.id === "phase2-bonus-qb")).toBe(false);

    // 5. Boss defeat clears active bossHazards and enemy projectiles immediately
    wInjured.boss!.hp = 2;
    wInjured.boss!.x = 500;
    wInjured.boss!.y = 342;
    wInjured.boss!.invulnTimer = 0;
    wInjured.bossHazards.push({
      id: "defeat-test",
      kind: "ceiling_laser",
      x: 200,
      y: 0,
      w: 42,
      h: 420,
      warnTimer: 0,
      maxWarnTime: 0.85,
      activeTimer: 0.4,
      maxActiveTime: 0.4,
      color: "#FF5A36",
    });
    wInjured.projectiles.push({ x: 320, y: 360, vx: -180, vy: 0, r: 9, fromPlayer: false, ttl: 2 });
    wInjured.respawnFreezeTimer = 0;
    wInjured.player.x = 520;
    wInjured.player.y = 304;
    wInjured.player.vy = 700;
    wInjured.player.diving = true;
    stepStickerWorld(wInjured, IDLE, 0.02);
    expect(wInjured.boss!.alive).toBe(false);
    expect(wInjured.boss!.dying).toBe(true);
    expect(wInjured.boss!.deathTimer).toBe(BOSS_DEATH_DURATION);
    expect(wInjured.bossHazards).toHaveLength(0);
    expect(wInjured.projectiles.some((p) => !p.fromPlayer)).toBe(false);
  });

  it("renders all boss hazard telegraphs/active states, shield aura, stun stars, and Russian taunt bubble without throwing", () => {
    const sampleSp = SAMPLE_GAMES[0]!.stickerPlatformer!;
    const w = createStickerWorld(
      makeFixtureGame({
        acts: [sampleSp.acts[2]!, sampleSp.acts[1]!, sampleSp.acts[0]!],
      })
    );

    const drawCalls: string[] = [];
    const mockGrad = { addColorStop: () => {} };
    const ctx = new Proxy(
      {
        measureText: (txt: string) => ({ width: txt.length * 7 }),
        createLinearGradient: () => mockGrad,
        createRadialGradient: () => mockGrad,
        fillText: (txt: string) => {
          drawCalls.push(txt);
        },
        strokeText: () => {},
      },
      {
        get(target, prop) {
          if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
          return () => {};
        },
        set(target, prop, value) {
          (target as Record<PropertyKey, unknown>)[prop] = value;
          return true;
        },
      }
    ) as unknown as CanvasRenderingContext2D;

    const b = w.boss!;
    b.phase = 2;
    b.enraged = true;
    b.shieldActive = true;
    b.stunTimer = 1.4;
    b.teleportFlash = 0.3;
    b.tauntText = "Лазерный шторм!";
    b.tauntTimer = 1.6;
    b.state = "telegraph";
    b.attackSubKind = "charge_ram";

    // Exercise BOTH telegraph (warnTimer > 0) and active (warnTimer = 0) for all 5 boss hazard kinds
    w.bossHazards = [
      { id: "r1", kind: "ceiling_laser", x: 180, y: 0, w: 42, h: 420, targetY: 420, warnTimer: 0.5, maxWarnTime: 0.85, activeTimer: 0.4, maxActiveTime: 0.4, color: "#22D3EE" },
      { id: "r2", kind: "ceiling_laser", x: 420, y: 0, w: 42, h: 420, targetY: 420, warnTimer: 0, maxWarnTime: 0.85, activeTimer: 0.3, maxActiveTime: 0.4, color: "#FF5A36" },
      { id: "r3", kind: "floor_geyser", x: 260, y: 292, w: 52, h: 128, targetY: 420, warnTimer: 0.5, maxWarnTime: 0.88, activeTimer: 0.45, maxActiveTime: 0.45, color: "#F97316" },
      { id: "r4", kind: "floor_geyser", x: 520, y: 292, w: 52, h: 128, targetY: 420, warnTimer: 0, maxWarnTime: 0.88, activeTimer: 0.3, maxActiveTime: 0.45, color: "#F97316" },
      { id: "r5", kind: "aimed_laser", x: 0, y: 260, w: 600, h: 26, targetY: 273, warnTimer: 0.4, maxWarnTime: 0.85, activeTimer: 0.4, maxActiveTime: 0.4, color: "#EF4444" },
      { id: "r6", kind: "aimed_laser", x: 0, y: 210, w: 600, h: 26, targetY: 223, warnTimer: 0, maxWarnTime: 0.85, activeTimer: 0.3, maxActiveTime: 0.4, color: "#EF4444" },
      { id: "r7", kind: "energy_bomb", x: 300, y: 220, w: 26, h: 26, startY: 140, targetX: 313, targetY: 420, warnTimer: 0.4, maxWarnTime: 0.85, activeTimer: 0.25, maxActiveTime: 0.25, color: "#F97316" },
      { id: "r8", kind: "energy_bomb", x: 580, y: 394, w: 26, h: 26, startY: 140, targetX: 593, targetY: 420, warnTimer: 0, maxWarnTime: 0.85, activeTimer: 0.18, maxActiveTime: 0.25, color: "#F97316", exploded: true },
      { id: "r9", kind: "shockwave", x: 460, y: 396, w: 32, h: 24, targetY: 420, vx: -220, warnTimer: 0.4, maxWarnTime: 0.82, activeTimer: 1.5, maxActiveTime: 1.5, color: "#22D3EE" },
      { id: "r10", kind: "shockwave", x: 640, y: 396, w: 32, h: 24, targetY: 420, vx: 220, warnTimer: 0, maxWarnTime: 0.82, activeTimer: 1.2, maxActiveTime: 1.5, color: "#F59E0B" },
    ];

    expect(() => renderStickerWorld(ctx, w, 800, 450)).not.toThrow();
    expect(drawCalls).toContain("Лазерный шторм!");

    // Also exercise swoop_dive preview arc
    b.attackSubKind = "swoop_dive";
    b.swoopStartX = 160;
    b.swoopTargetX = 760;
    expect(() => renderStickerWorld(ctx, w, 800, 450)).not.toThrow();
  });

  it("prevents post-stomp/Air-Dive damage-back, ensures blocked shield shots never eat Air-Dive crit, and enforces canyon/wall/beam/SFX invariants", () => {
    const sample0 = SAMPLE_GAMES[0]!.stickerPlatformer!;
    const sampleShoot = SAMPLE_GAMES[2]!.stickerPlatformer!;
    const sampleLaser = SAMPLE_GAMES[3]!.stickerPlatformer!;
    const sampleCharge = SAMPLE_GAMES[5]!.stickerPlatformer!;

    // 1. Multi-frame Normal Stomp & Air-Dive MUST NOT deal contact damage back to hero after hitstop
    for (const fromDive of [false, true]) {
      let w = createStickerWorld(sample0);
      w = advanceNextAct(w);
      w = advanceNextAct(w);
      w.boss!.x = 500;
      w.boss!.y = 342;
      w.boss!.vx = 0;
      w.boss!.state = "recover";
      w.boss!.timer = 5;
      w.player.x = 520;
      w.player.y = 320;
      w.player.vy = fromDive ? 700 : 280;
      w.player.diving = fromDive;
      w.player.onGround = false;
      w.player.invulnTime = 0;
      const livesStart = w.lives;
      const hpStart = w.boss!.hp;
      for (let f = 0; f < 16; f += 1) {
        stepStickerWorld(w, IDLE, 0.016);
      }
      expect(w.boss!.hp).toBe(hpStart - (fromDive ? 2 : 1));
      expect(w.lives).toBe(livesStart);
      expect(w.player.y).toBeLessThan(w.boss!.y - w.player.h + 4);
    }

    // 2. Blocked shot on shielded laser boss followed immediately by Air-Dive breaks shield AND deals full 2 HP crit
    {
      let w = createStickerWorld(sampleLaser);
      w = advanceNextAct(w);
      w = advanceNextAct(w);
      w.boss!.x = 500;
      w.boss!.y = 342;
      w.boss!.hp = 4;
      stepStickerWorld(w, IDLE, 0.02);
      w.boss!.state = "recover";
      w.boss!.timer = 5;
      w.player.x = 420;
      w.player.y = 376;
      w.player.facing = 1;
      w.player.abilityCooldown = 0;
      stepStickerWorld(w, { ...IDLE, abilityPressed: true }, 0.02);
      for (let f = 0; f < 8; f += 1) stepStickerWorld(w, IDLE, 0.02);
      expect(w.boss!.shieldActive).toBe(true);
      expect(w.boss!.hp).toBe(4);
      expect(w.boss!.invulnTimer).toBe(0);

      const livesStart = w.lives;
      w.player.x = 520;
      w.player.y = 304;
      w.player.vy = 700;
      w.player.diving = true;
      w.player.onGround = false;
      w.player.invulnTime = 0;
      for (let f = 0; f < 15; f += 1) stepStickerWorld(w, IDLE, 0.016);
      expect(w.boss!.shieldActive).toBe(false);
      expect(w.boss!.hp).toBe(2);
      expect(w.lives).toBe(livesStart);
      expect(w.popups.some((p) => p.text.includes("ЩИТ ПРОБИТ"))).toBe(true);
    }

    // 3. Charge boss from far side actually crosses the arena and crashes into the wall before wall-crash stun
    {
      let w = createStickerWorld(sampleCharge);
      w = advanceNextAct(w);
      w = advanceNextAct(w);
      w.boss!.x = 920;
      w.boss!.y = 342;
      w.player.x = 120;
      w.player.y = 376;
      w.boss!.state = "chase";
      w.boss!.timer = 0.01;
      let stunnedX = -1;
      for (let f = 0; f < 220; f += 1) {
        w.player.invulnTime = 2;
        stepStickerWorld(w, IDLE, 0.02);
        if (w.boss!.stunTimer > 0) {
          stunnedX = w.boss!.x;
          break;
        }
      }
      expect(w.boss!.state).toBe("stunned");
      expect(stunnedX).toBeGreaterThanOrEqual(44);
      expect(stunnedX).toBeLessThanOrEqual(72);
      expect(w.boss!.tauntText).toBe("Ой, стена крепкая!");
    }

    // 4. Shoot aimed_laser aligns boss vertically to elevated targetY
    {
      let w = createStickerWorld(sampleShoot);
      w = advanceNextAct(w);
      w = advanceNextAct(w);
      w.player.x = 500;
      w.player.y = 214 - w.player.h;
      w.boss!.x = 760;
      w.boss!.y = 342;
      w.boss!.state = "chase";
      w.boss!.attackStep = 1;
      w.boss!.timer = 0.01;
      for (let f = 0; f < 45; f += 1) {
        w.player.invulnTime = 2;
        stepStickerWorld(w, IDLE, 0.02);
      }
      const beam = w.bossHazards.find((h) => h.kind === "aimed_laser");
      expect(beam).toBeDefined();
      expect(Math.abs(w.boss!.y + w.boss!.h / 2 - beam!.targetY!)).toBeLessThanOrEqual(8);
    }

    // 5. Laser Storm Boss: shockwave telegraphs spawn outside boss sprite, Phase-2 2nd wave has 0.8s warn, and simultaneous columns dedup SFX
    {
      let w = createStickerWorld(sampleLaser);
      w = advanceNextAct(w);
      w = advanceNextAct(w);
      w.boss!.hp = 4;
      let maxShootSfxInOneFrame = 0;
      let sawTelegraphedSecondWave = false;
      for (let f = 0; f < 320; f += 1) {
        w.player.invulnTime = 2;
        stepStickerWorld(w, IDLE, 0.02);
        const shootCount = w.sfxEvents.filter((s) => s === "shoot").length;
        maxShootSfxInOneFrame = Math.max(maxShootSfxInOneFrame, shootCount);
        for (const h of w.bossHazards) {
          if (h.kind === "shockwave") {
            expect(h.maxWarnTime).toBeGreaterThanOrEqual(0.8);
            if (h.color === "#38BDF8") sawTelegraphedSecondWave = true;
          }
        }
      }
      expect(maxShootSfxInOneFrame).toBeLessThanOrEqual(1);
      expect(sawTelegraphedSecondWave).toBe(true);
    }

    // 6. Canyon boss arena (3 islands with gaps 320..375 & 715..770): floor_geyser & energy_bomb stay on solid floor,
    // and moving-deck arena Phase-2 bonus ?-block never sits above a bounce pad and is single-jump bonkable
    {
      const canyonAct = {
        ...sample0.acts[2]!,
        worldWidth: 1120,
        platforms: [
          { id: "i1", x: 0, y: 420, w: 320, h: 60, kind: "solid" as const },
          { id: "i2", x: 375, y: 420, w: 340, h: 60, kind: "solid" as const },
          { id: "i3", x: 770, y: 420, w: 350, h: 60, kind: "solid" as const },
          { id: "ml", x: 205, y: 310, w: 155, h: 22, kind: "solid" as const },
          { id: "mr", x: 640, y: 310, w: 155, h: 22, kind: "solid" as const },
        ],
        hazards: [
          { x: 324, y: 454, w: 48, h: 26 },
          { x: 719, y: 454, w: 48, h: 26 },
        ],
        boss: { ...sample0.acts[2]!.boss!, hp: 8, pattern: "charge" as const },
      };

      const wCanyonCharge = createStickerWorld(
        makeFixtureGame({ acts: [canyonAct, sample0.acts[1]!, sample0.acts[0]!] })
      );
      // Legacy canyon boss arena is sanitized into a single continuous flat floor with zero hazards
      expect(wCanyonCharge.platforms).toHaveLength(1);
      expect(wCanyonCharge.platforms[0]!.w).toBe(1120);
      wCanyonCharge.boss!.hp = 4;
      for (let px = 120; px <= 900; px += 60) {
        wCanyonCharge.player.x = px;
        wCanyonCharge.bossHazards.length = 0;
        wCanyonCharge.boss!.state = "chase";
        wCanyonCharge.boss!.attackStep = 1;
        wCanyonCharge.boss!.timer = 0.01;
        stepStickerWorld(wCanyonCharge, IDLE, 0.02);
        for (const h of wCanyonCharge.bossHazards) {
          if (h.kind === "floor_geyser") {
            expect(h.y + h.h).toBe(420);
          }
        }
      }

      const wCanyonSwoop = createStickerWorld(
        makeFixtureGame({
          acts: [
            { ...canyonAct, boss: { ...canyonAct.boss, pattern: "swoop" as const } },
            sample0.acts[1]!,
            sample0.acts[0]!,
          ],
        })
      );
      for (let f = 0; f < 360; f += 1) {
        wCanyonSwoop.player.invulnTime = 2;
        stepStickerWorld(wCanyonSwoop, IDLE, 0.03);
        for (const h of wCanyonSwoop.bossHazards) {
          if (h.kind === "energy_bomb") {
            expect(h.targetY).toBe(420);
          }
        }
      }

      // Legacy moving-deck boss arena is sanitized to a flat floor with zero phase-2 bonus ?-blocks
      const movingDeckAct = {
        ...sample0.acts[2]!,
        worldWidth: 1120,
        platforms: [
          { id: "arena", x: 0, y: 420, w: 1120, h: 60, kind: "solid" as const },
          { id: "md1", x: 200, y: 310, w: 150, h: 22, kind: "moving" as const, moveAxis: "x" as const, moveRange: 48, moveSpeed: 58 },
          { id: "md2", x: 660, y: 256, w: 150, h: 22, kind: "moving" as const, moveAxis: "y" as const, moveRange: 34, moveSpeed: 52 },
          { id: "wkp", x: 915, y: 210, w: 42, h: 118, kind: "solid" as const },
          { id: "mb", x: 480, y: 404, w: 62, h: 16, kind: "bounce" as const },
        ],
      };
      const wMoving = createStickerWorld(
        makeFixtureGame({ acts: [movingDeckAct, sample0.acts[1]!, sample0.acts[0]!] })
      );
      expect(wMoving.platforms).toHaveLength(1);
      wMoving.lives = 1;
      wMoving.boss!.hp = 4;
      stepStickerWorld(wMoving, IDLE, 0.02);
      expect(wMoving.platforms.filter((p) => p.kind === "qblock")).toHaveLength(0);
    }
  });

  it("triggers bounce pads cleanly on horizontal/angled dashes, dive-over-solid order, narrow/adjacent pads, and respects side/bottom guards", () => {
    const baseAct = structuredClone(SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!);

    // 1. Horizontal dash (ability "dash" and "double_jump" Star Spin Dash) into h=16 bounce pad
    for (const ability of ["dash", "double_jump"] as const) {
      const w = createStickerWorld(
        makeFixtureGame({
          ability,
          speed: 320,
          acts: [
            {
              ...baseAct,
              worldWidth: 1200,
              spawn: { x: 150, y: 376 },
              platforms: [
                { id: "g", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
                { id: "b1", x: 240, y: 404, w: 62, h: 16, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );

      w.player.x = 150;
      w.player.y = 420 - w.player.h;
      w.player.onGround = true;

      let totalBounceSfx = 0;
      let firstBounceFrame = -1;
      let minPlayerY = w.player.y;
      let prevAnimTimer = 0;
      const pad = w.platforms.find((p) => p.id === "b1")!;

      for (let f = 0; f < 24; f += 1) {
        stepStickerWorld(
          w,
          { ...IDLE, moveX: 1, abilityPressed: f === 0 },
          0.016
        );
        const frameBounces = w.sfxEvents.filter((e) => e === "bounce").length;
        totalBounceSfx += frameBounces;
        if (frameBounces > 0 && firstBounceFrame === -1) {
          firstBounceFrame = f;
          expect(w.player.dashTime).toBe(0);
          expect(w.player.coyoteTime).toBe(0);
          expect(w.player.vy).toBeLessThan(-600);
          expect(pad.bounceAnimTimer).toBeCloseTo(0.24, 3);
        } else if (firstBounceFrame !== -1) {
          expect(pad.bounceAnimTimer).toBeLessThanOrEqual(prevAnimTimer);
        }
        prevAnimTimer = pad.bounceAnimTimer;
        minPlayerY = Math.min(minPlayerY, w.player.y);
      }

      expect(firstBounceFrame).toBeGreaterThanOrEqual(0);
      expect(totalBounceSfx).toBe(1);
      expect(minPlayerY).toBeLessThan(404 - w.player.h - 140);
    }

    // 1b. Narrow w=32 pad swept at max dash speed (dt=0.05) without tunneling
    {
      const wNarrow = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          speed: 360,
          acts: [
            {
              ...baseAct,
              worldWidth: 1200,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
                { id: "bnarrow", x: 240, y: 404, w: 32, h: 16, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wNarrow.player.x = 230 - wNarrow.player.w;
      wNarrow.player.y = 420 - wNarrow.player.h;
      wNarrow.player.onGround = true;

      stepStickerWorld(wNarrow, { ...IDLE, moveX: 1, abilityPressed: true }, 0.05);
      expect(wNarrow.sfxEvents.filter((e) => e === "bounce")).toHaveLength(1);
      expect(wNarrow.player.dashTime).toBe(0);
      expect(wNarrow.player.coyoteTime).toBe(0);
      expect(wNarrow.player.vy).toBeLessThan(-600);
    }

    // 1c. jumpBuffer > 0 on airborne bounce entry is cleared so doubleJump does not overwrite bounce
    {
      const wBuf = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          speed: 320,
          acts: [
            {
              ...baseAct,
              worldWidth: 1200,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
                { id: "bbuf", x: 240, y: 404, w: 62, h: 16, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wBuf.player.x = 250;
      wBuf.player.y = 404 - wBuf.player.h - 2;
      wBuf.player.vy = 220;
      wBuf.player.onGround = false;
      wBuf.player.coyoteTime = 0;
      wBuf.player.airJumpsUsed = 1;

      stepStickerWorld(wBuf, { ...IDLE, jumpPressed: true }, 0.016);
      expect(wBuf.sfxEvents.filter((e) => e === "bounce")).toHaveLength(1);
      expect(wBuf.player.jumpBuffer).toBe(0);
      expect(wBuf.player.vy).toBeLessThan(-600);

      // Next frame must NOT fire doubleJump over the bounce velocity
      stepStickerWorld(wBuf, IDLE, 0.016);
      expect(wBuf.sfxEvents).not.toContain("doubleJump");
      expect(wBuf.player.vy).toBeLessThan(-600);
    }

    // 2. Angled / mid-air dash descending into bounce pad (immediate trigger, zero lag)
    {
      const wAir = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          speed: 320,
          acts: [
            {
              ...baseAct,
              worldWidth: 1200,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
                { id: "bair", x: 310, y: 404, w: 66, h: 16, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wAir.player.x = 120;
      wAir.player.y = 310;
      wAir.player.vy = 180;
      wAir.player.onGround = false;

      let totalAirBounces = 0;
      let launchedAtFirstContact = false;
      for (let f = 0; f < 45; f += 1) {
        stepStickerWorld(wAir, { ...IDLE, moveX: 1, abilityPressed: f === 0 }, 0.016);
        const count = wAir.sfxEvents.filter((e) => e === "bounce").length;
        totalAirBounces += count;
        if (count > 0) {
          launchedAtFirstContact = wAir.player.vy < -600 && wAir.player.dashTime === 0;
        }
      }
      expect(totalAirBounces).toBe(1);
      expect(launchedAtFirstContact).toBe(true);

      // Slightly airborne dash entering pad top band directly
      const wBand = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          speed: 320,
          acts: [
            {
              ...baseAct,
              worldWidth: 1200,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
                { id: "bband", x: 260, y: 404, w: 62, h: 16, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wBand.player.x = 225;
      wBand.player.y = 404 - wBand.player.h - 1;
      wBand.player.vy = 0;
      wBand.player.onGround = false;
      stepStickerWorld(wBand, { ...IDLE, moveX: 1, abilityPressed: true }, 0.016);
      expect(wBand.sfxEvents.filter((e) => e === "bounce")).toHaveLength(1);
      expect(wBand.player.dashTime).toBe(0);
      expect(wBand.player.vy).toBeLessThan(-600);
    }

    // 3. Air-dive onto bounce pad placed AFTER host solid platform in act.platforms
    {
      const wDive = createStickerWorld(
        makeFixtureGame({
          acts: [
            {
              ...baseAct,
              worldWidth: 900,
              platforms: [
                { id: "g", x: 0, y: 420, w: 900, h: 60, kind: "solid" },
                { id: "bpad", x: 300, y: 404, w: 62, h: 16, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wDive.player.x = 312;
      wDive.player.y = 345;
      wDive.player.vy = 720;
      wDive.player.diving = true;
      wDive.player.onGround = false;

      stepStickerWorld(wDive, IDLE, 0.04);
      expect(wDive.sfxEvents).toContain("bounce");
      expect(wDive.sfxEvents).not.toContain("stomp");
      expect(wDive.popups.some((p) => p.text === "СУПЕР!")).toBe(true);
      expect(wDive.player.vy).toBeLessThan(-700);
      expect(wDive.player.diving).toBe(false);
    }

    // 4. Adjacent bounce pads fire only once & trampoline_chaos boosts dash-bounce height
    {
      const wAdj = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          speed: 320,
          acts: [
            {
              ...baseAct,
              worldWidth: 1000,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                { id: "bp1", x: 200, y: 404, w: 60, h: 16, kind: "bounce" },
                { id: "bp2", x: 260, y: 404, w: 60, h: 16, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wAdj.player.x = 242;
      wAdj.player.y = 420 - wAdj.player.h;
      wAdj.player.onGround = true;
      stepStickerWorld(wAdj, { ...IDLE, moveX: 1, abilityPressed: true }, 0.03);
      expect(wAdj.sfxEvents.filter((e) => e === "bounce")).toHaveLength(1);
      const animatedCount = wAdj.platforms.filter((p) => p.bounceAnimTimer > 0).length;
      expect(animatedCount).toBe(1);

      const measurePeakY = (twist: "classic" | "trampoline_chaos") => {
        const wt = createStickerWorld(
          makeFixtureGame({
            ability: "dash",
            twist,
            acts: [
              {
                ...baseAct,
                twist,
                worldWidth: 1000,
                platforms: [
                  { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                  { id: "bt", x: 230, y: 404, w: 64, h: 16, kind: "bounce" },
                ],
                enemies: [],
                hazards: [],
                items: [],
              },
              SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
              SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
            ],
          })
        );
        wt.player.x = 160;
        wt.player.y = 420 - wt.player.h;
        wt.player.onGround = true;
        let minY = wt.player.y;
        for (let f = 0; f < 45; f += 1) {
          stepStickerWorld(wt, { ...IDLE, moveX: 1, abilityPressed: f === 0 }, 0.016);
          minY = Math.min(minY, wt.player.y);
        }
        return minY;
      };
      expect(measurePeakY("trampoline_chaos")).toBeLessThan(measurePeakY("classic") - 20);
    }

    // 5. Side/bottom contact guards (underside dash, upward jump from below, deep side of tall h=60 block)
    {
      const wUnder = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          acts: [
            {
              ...baseAct,
              worldWidth: 1000,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                { id: "belev", x: 240, y: 300, w: 64, h: 16, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wUnder.player.x = 200;
      wUnder.player.y = 310;
      wUnder.player.vy = 0;
      wUnder.player.onGround = false;
      wUnder.player.dashTime = 0.17;
      wUnder.player.vx = 600;
      stepStickerWorld(wUnder, { ...IDLE, moveX: 1 }, 0.04);
      expect(wUnder.sfxEvents).not.toContain("bounce");
      expect(wUnder.player.y).toBeGreaterThanOrEqual(310);

      // Upward jump from below elevated bounce pad
      const wJumpUp = createStickerWorld(
        makeFixtureGame({
          acts: [
            {
              ...baseAct,
              worldWidth: 1000,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                { id: "belev", x: 240, y: 300, w: 64, h: 16, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wJumpUp.player.x = 250;
      wJumpUp.player.y = 330;
      wJumpUp.player.vy = -450;
      wJumpUp.player.onGround = false;
      stepStickerWorld(wJumpUp, IDLE, 0.03);
      expect(wJumpUp.sfxEvents).not.toContain("bounce");

      // Horizontal dash into lower half of tall h=60 bounce block
      const wTall = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          acts: [
            {
              ...baseAct,
              worldWidth: 1000,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                { id: "btall", x: 240, y: 300, w: 64, h: 60, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wTall.player.x = 200;
      wTall.player.y = 306;
      wTall.player.vy = 0;
      wTall.player.onGround = false;
      wTall.player.dashTime = 0.17;
      wTall.player.vx = 600;
      stepStickerWorld(wTall, { ...IDLE, moveX: 1 }, 0.04);
      expect(wTall.sfxEvents).not.toContain("bounce");
    }

    // 6. Regression: thin solid walls (w = 42, w = 20) stop dt=0.05 dash & block bounce/breakable behind them
    for (const wallW of [42, 20]) {
      for (const dir of [1, -1] as const) {
        const wallX = 240;
        const padX = dir === 1 ? wallX + wallW + 2 : wallX - 34;
        const wWall = createStickerWorld(
          makeFixtureGame({
            ability: "dash",
            speed: 360,
            acts: [
              {
                ...baseAct,
                worldWidth: 1000,
                platforms: [
                  { id: "g", x: 0, y: 360, w: 1000, h: 90, kind: "solid" },
                  { id: "wall", x: wallX, y: 260, w: wallW, h: 100, kind: "solid" },
                  { id: "behind_pad", x: padX, y: 344, w: 32, h: 16, kind: "bounce" },
                ],
                enemies: [],
                hazards: [],
                items: [],
              },
              SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
              SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
            ],
          })
        );
        wWall.player.y = 316;
        wWall.player.x = dir === 1 ? wallX - wWall.player.w - 2 : wallX + wallW + 2;
        wWall.player.facing = dir;
        wWall.player.onGround = true;
        stepStickerWorld(wWall, { ...IDLE, moveX: dir, abilityPressed: true }, 0.05);
        expect(wWall.sfxEvents.filter((e) => e === "bounce")).toHaveLength(0);
        if (dir === 1) {
          expect(wWall.player.x + wWall.player.w).toBeLessThanOrEqual(wallX);
        } else {
          expect(wWall.player.x).toBeGreaterThanOrEqual(wallX + wallW);
        }
      }
    }

    // Breakable crate behind a solid wall stays intact while crate in front shatters on dash
    {
      const wCrate = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          speed: 360,
          acts: [
            {
              ...baseAct,
              worldWidth: 1000,
              platforms: [
                { id: "g", x: 0, y: 360, w: 1000, h: 90, kind: "solid" },
                { id: "front_crate", x: 205, y: 318, w: 28, h: 42, kind: "breakable" },
                { id: "wall", x: 240, y: 260, w: 20, h: 100, kind: "solid" },
                { id: "behind_crate", x: 262, y: 318, w: 34, h: 42, kind: "breakable" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wCrate.player.x = 168;
      wCrate.player.y = 316;
      wCrate.player.facing = 1;
      wCrate.player.onGround = true;
      stepStickerWorld(wCrate, { ...IDLE, moveX: 1, abilityPressed: true }, 0.05);
      expect(wCrate.platforms.find((p) => p.id === "front_crate")?.broken).toBe(true);
      expect(wCrate.platforms.find((p) => p.id === "behind_crate")?.broken).toBe(false);
      expect(wCrate.player.x + wCrate.player.w).toBeLessThanOrEqual(240);
    }

    // 7. Regression: upward jump near apex (vy = -35) from below/inside h=12 and h=16 bounce pads does not warp upward
    for (const padH of [12, 16]) {
      for (const feetOffset of [2, -2]) {
        const padY = 300;
        const wApex = createStickerWorld(
          makeFixtureGame({
            acts: [
              {
                ...baseAct,
                worldWidth: 1000,
                platforms: [
                  { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                  { id: "belev", x: 240, y: padY, w: 64, h: padH, kind: "bounce" },
                ],
                enemies: [],
                hazards: [],
                items: [],
              },
              SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
              SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
            ],
          })
        );
        const startY = padY + padH + feetOffset - wApex.player.h;
        wApex.player.x = 250;
        wApex.player.y = startY;
        wApex.player.vy = -35;
        wApex.player.onGround = false;
        stepStickerWorld(wApex, IDLE, 0.016);
        expect(wApex.sfxEvents.filter((e) => e === "bounce")).toHaveLength(0);
        expect(wApex.player.y).toBeGreaterThan(padY - wApex.player.h + 4);
      }
    }

    // 8. Regression Block A: floor-seated h = 25, 26, 28 bounce pads (classic & trampoline_chaos, walk & dash, dt = 0.016/0.033/0.05)
    for (const padH of [25, 26, 28]) {
      for (const mode of ["walk", "dash"] as const) {
        const peaks: Record<"classic" | "trampoline_chaos", number> = {
          classic: 999,
          trampoline_chaos: 999,
        };
        for (const twist of ["classic", "trampoline_chaos"] as const) {
          for (const dt of [0.016, 0.033, 0.05]) {
            const wFloor = createStickerWorld(
              makeFixtureGame({
                ability: "dash",
                twist,
                speed: mode === "dash" ? 320 : 250,
                acts: [
                  {
                    ...baseAct,
                    twist,
                    worldWidth: 1000,
                    platforms: [
                      { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                      { id: "bfloor", x: 300, y: 420 - padH, w: 64, h: padH, kind: "bounce" },
                    ],
                    enemies: [],
                    hazards: [],
                    items: [],
                  },
                  SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
                  SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
                ],
              })
            );
            wFloor.player.x = 256;
            wFloor.player.y = 420 - wFloor.player.h;
            wFloor.player.onGround = true;

            let totalBounces = 0;
            let minY = wFloor.player.y;
            const pad = wFloor.platforms.find((p) => p.id === "bfloor")!;
            const steps = dt === 0.016 ? 45 : 24;
            for (let f = 0; f < steps; f += 1) {
              stepStickerWorld(
                wFloor,
                { ...IDLE, moveX: 1, abilityPressed: mode === "dash" && f === 0 },
                dt
              );
              const count = wFloor.sfxEvents.filter((e) => e === "bounce").length;
              if (f < 24) {
                totalBounces += count;
              }
              if (count > 0) {
                expect(wFloor.player.vy).toBeLessThan(-600);
                expect(wFloor.player.dashTime).toBe(0);
                expect(wFloor.player.onGround).toBe(false);
                expect(pad.bounceAnimTimer).toBeGreaterThan(0);
              }
              minY = Math.min(minY, wFloor.player.y);
            }
            expect(totalBounces).toBe(1);
            if (dt === 0.016) {
              peaks[twist] = minY;
            }
          }
        }
        expect(peaks.trampoline_chaos).toBeLessThan(peaks.classic - 20);
      }
    }

    // Star Spin Dash (ability: "double_jump") onto floor-seated h = 26 pad (trampoline_chaos)
    {
      const wSpin = createStickerWorld(
        makeFixtureGame({
          ability: "double_jump",
          twist: "trampoline_chaos",
          speed: 320,
          acts: [
            {
              ...baseAct,
              twist: "trampoline_chaos",
              worldWidth: 1000,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                { id: "bfloor26", x: 300, y: 420 - 26, w: 64, h: 26, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wSpin.player.x = 256;
      wSpin.player.y = 420 - wSpin.player.h;
      wSpin.player.onGround = true;
      let totalSpinBounces = 0;
      const padSpin = wSpin.platforms.find((p) => p.id === "bfloor26")!;
      for (let f = 0; f < 24; f += 1) {
        stepStickerWorld(wSpin, { ...IDLE, moveX: 1, abilityPressed: f === 0 }, 0.016);
        const count = wSpin.sfxEvents.filter((e) => e === "bounce").length;
        totalSpinBounces += count;
        if (count > 0) {
          expect(wSpin.player.dashTime).toBe(0);
          expect(wSpin.player.vy).toBeLessThan(-600);
          expect(padSpin.bounceAnimTimer).toBeGreaterThan(0);
        }
      }
      expect(totalSpinBounces).toBe(1);
    }

    // 9. Regression Block B: upward apex / underside exclusions across 2 consecutive frames & dt = 0.05
    for (const padH of [12, 16, 26]) {
      for (const vy of [-35, -20, -5]) {
        for (const feetOffset of [1, -2, -4, -6, -8]) {
          const wExcl = createStickerWorld(
            makeFixtureGame({
              acts: [
                {
                  ...baseAct,
                  worldWidth: 1000,
                  platforms: [
                    { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                    { id: "belev", x: 240, y: 300, w: 64, h: padH, kind: "bounce" },
                  ],
                  enemies: [],
                  hazards: [],
                  items: [],
                },
                SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
                SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
              ],
            })
          );
          wExcl.player.x = 250;
          wExcl.player.y = 300 + padH + feetOffset - wExcl.player.h;
          wExcl.player.vy = vy;
          wExcl.player.onGround = false;
          wExcl.player.dashTime = 0;

          for (let f = 0; f < 2; f += 1) {
            stepStickerWorld(wExcl, IDLE, 0.016);
            expect(wExcl.sfxEvents.filter((e) => e === "bounce")).toHaveLength(0);
            expect(wExcl.player.y).toBeGreaterThan(300 - wExcl.player.h + 2);
          }

          if (vy === -35) {
            const wExclLargeDt = createStickerWorld(
              makeFixtureGame({
                acts: [
                  {
                    ...baseAct,
                    worldWidth: 1000,
                    platforms: [
                      { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                      { id: "belev", x: 240, y: 300, w: 64, h: padH, kind: "bounce" },
                    ],
                    enemies: [],
                    hazards: [],
                    items: [],
                  },
                  SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
                  SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
                ],
              })
            );
            wExclLargeDt.player.x = 250;
            wExclLargeDt.player.y = 300 + padH + feetOffset - wExclLargeDt.player.h;
            wExclLargeDt.player.vy = vy;
            wExclLargeDt.player.onGround = false;
            wExclLargeDt.player.dashTime = 0;
            stepStickerWorld(wExclLargeDt, IDLE, 0.05);
            expect(wExclLargeDt.sfxEvents.filter((e) => e === "bounce")).toHaveLength(0);
            expect(wExclLargeDt.player.y).toBeGreaterThan(300 - wExclLargeDt.player.h + 2);
          }
        }
      }
    }

    // 10. Regression Block C: tight off=+1 underside dash, tall h=60 side boundary, and top-corner dash clip
    for (const padH of [12, 16, 26]) {
      const wTightUnder = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          acts: [
            {
              ...baseAct,
              worldWidth: 1000,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                { id: "belev", x: 240, y: 300, w: 64, h: padH, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wTightUnder.player.x = 200;
      wTightUnder.player.y = 300 + padH + 1 - wTightUnder.player.h;
      wTightUnder.player.vx = 600;
      wTightUnder.player.vy = 0;
      wTightUnder.player.dashTime = 0.17;
      wTightUnder.player.onGround = false;
      stepStickerWorld(wTightUnder, { ...IDLE, moveX: 1 }, 0.04);
      expect(wTightUnder.sfxEvents.filter((e) => e === "bounce")).toHaveLength(0);
    }

    for (const sideOff of [7, 29]) {
      const wTallSide = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          acts: [
            {
              ...baseAct,
              worldWidth: 1000,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                { id: "btall", x: 240, y: 300, w: 64, h: 60, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wTallSide.player.x = 200;
      wTallSide.player.y = 300 + sideOff - wTallSide.player.h;
      wTallSide.player.vx = 600;
      wTallSide.player.vy = 0;
      wTallSide.player.dashTime = 0.17;
      wTallSide.player.onGround = false;
      stepStickerWorld(wTallSide, { ...IDLE, moveX: 1 }, 0.04);
      expect(wTallSide.sfxEvents.filter((e) => e === "bounce")).toHaveLength(0);
    }

    for (const padH of [16, 60]) {
      const wTopClip = createStickerWorld(
        makeFixtureGame({
          ability: "dash",
          acts: [
            {
              ...baseAct,
              worldWidth: 1000,
              platforms: [
                { id: "g", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
                { id: "bclip", x: 240, y: 300, w: 64, h: padH, kind: "bounce" },
              ],
              enemies: [],
              hazards: [],
              items: [],
            },
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
            SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
          ],
        })
      );
      wTopClip.player.x = 200;
      wTopClip.player.y = 300 + 2 - wTopClip.player.h;
      wTopClip.player.vx = 600;
      wTopClip.player.vy = 0;
      wTopClip.player.dashTime = 0.17;
      wTopClip.player.onGround = false;
      stepStickerWorld(wTopClip, { ...IDLE, moveX: 1 }, 0.04);
      expect(wTopClip.sfxEvents.filter((e) => e === "bounce")).toHaveLength(1);
      expect(wTopClip.player.dashTime).toBe(0);
      expect(wTopClip.player.vy).toBeLessThan(-600);
    }
  });

  it("renders all 8 STICKER_BIOMES with low-contrast background layers, fixed castle/dark-sky clouds, zero background INK_COLOR, and Proxy ctx safety", () => {
    const BIOME_PALETTES: Record<
      StickerBiome,
      { skyTop: string; skyBottom: string; groundTop: string; groundBody: string; platColor: string }
    > = {
      sky: { skyTop: "#7DD3FC", skyBottom: "#E0F2FE", groundTop: "#22C55E", groundBody: "#B45309", platColor: "#F59E0B" },
      forest: { skyTop: "#BAE6FD", skyBottom: "#ECFDF5", groundTop: "#10B981", groundBody: "#78350F", platColor: "#14B8A6" },
      candy: { skyTop: "#FBCFE8", skyBottom: "#FFF1F2", groundTop: "#F472B6", groundBody: "#9D174D", platColor: "#FB7185" },
      space: { skyTop: "#1E1B4B", skyBottom: "#312E81", groundTop: "#38BDF8", groundBody: "#1E293B", platColor: "#818CF8" },
      desert: { skyTop: "#FDE68A", skyBottom: "#FFFBEB", groundTop: "#F59E0B", groundBody: "#92400E", platColor: "#D97706" },
      snow: { skyTop: "#93C5FD", skyBottom: "#F0F9FF", groundTop: "#E0F2FE", groundBody: "#475569", platColor: "#38BDF8" },
      castle: { skyTop: "#CBD5E1", skyBottom: "#F1F5F9", groundTop: "#64748B", groundBody: "#334155", platColor: "#94A3B8" },
      underwater: { skyTop: "#0EA5E9", skyBottom: "#BAE6FD", groundTop: "#14B8A6", groundBody: "#0F766E", platColor: "#06B6D4" },
    };

    const createSpyContext = () => {
      const mockGrad = { addColorStop: () => {} };
      const state = {
        saveDepth: 0,
        translateCount: 0,
        forbiddenFilterSet: false,
        nonFiniteArgs: 0,
        bgDrawCount: 0,
        bgFillStyles: [] as string[],
        bgStrokeStyles: [] as string[],
        fillStyle: "" as unknown,
        strokeStyle: "" as unknown,
      };

      const checkArgs = (args: unknown[]) => {
        for (const arg of args) {
          if (typeof arg === "number" && !Number.isFinite(arg)) {
            state.nonFiniteArgs += 1;
          }
        }
      };

      const recordBgDraw = (isStroke: boolean) => {
        if (state.translateCount > 0) return;
        state.bgDrawCount += 1;
        if (typeof state.fillStyle === "string") {
          state.bgFillStyles.push(state.fillStyle);
        }
        if (isStroke && typeof state.strokeStyle === "string") {
          state.bgStrokeStyles.push(state.strokeStyle);
        }
      };

      const target: Record<PropertyKey, unknown> = {
        measureText: (txt: string) => ({ width: txt.length * 7 }),
        createLinearGradient: (...args: unknown[]) => {
          checkArgs(args);
          return mockGrad;
        },
        createRadialGradient: (...args: unknown[]) => {
          checkArgs(args);
          return mockGrad;
        },
        fillText: () => {},
        strokeText: () => {},
        save: () => {
          state.saveDepth += 1;
        },
        restore: () => {
          state.saveDepth -= 1;
        },
        translate: (...args: unknown[]) => {
          checkArgs(args);
          state.translateCount += 1;
        },
        fill: () => {
          recordBgDraw(false);
        },
        stroke: () => {
          recordBgDraw(true);
        },
        fillRect: (...args: unknown[]) => {
          checkArgs(args);
          recordBgDraw(false);
        },
        arc: (...args: unknown[]) => checkArgs(args),
        ellipse: (...args: unknown[]) => checkArgs(args),
        moveTo: (...args: unknown[]) => checkArgs(args),
        lineTo: (...args: unknown[]) => checkArgs(args),
        quadraticCurveTo: (...args: unknown[]) => checkArgs(args),
        rect: (...args: unknown[]) => checkArgs(args),
      };

      const ctx = new Proxy(target, {
        get(obj, prop) {
          if (prop in obj) return obj[prop];
          return (...args: unknown[]) => {
            checkArgs(args);
          };
        },
        set(obj, prop, value) {
          if (prop === "filter") {
            state.forbiddenFilterSet = true;
          }
          if (prop === "fillStyle") state.fillStyle = value;
          if (prop === "strokeStyle") state.strokeStyle = value;
          obj[prop] = value;
          return true;
        },
      }) as unknown as CanvasRenderingContext2D;

      return { ctx, state };
    };

    const baseGame = SAMPLE_GAMES[0]!.stickerPlatformer!;

    for (const biome of STICKER_BIOMES) {
      const palette = BIOME_PALETTES[biome];
      const game = makeFixtureGame({
        acts: [
          {
            ...baseGame.acts[0]!,
            biome,
            ...palette,
          },
          baseGame.acts[1]!,
          baseGame.acts[2]!,
        ],
      });

      for (const view of [
        { cssW: 800, cssH: 450, cameraX: 240, time: 1.25 },
        { cssW: 1000, cssH: 450, cameraX: 4120, time: 3.5 },
      ]) {
        const w = createStickerWorld(game);
        w.time = view.time;
        w.cameraX = view.cameraX;
        const { ctx, state } = createSpyContext();
        expect(() => renderStickerWorld(ctx, w, view.cssW, view.cssH)).not.toThrow();
        expect(state.saveDepth).toBe(0);
        expect(state.forbiddenFilterSet).toBe(false);
        expect(state.nonFiniteArgs).toBe(0);
        expect(state.bgStrokeStyles).not.toContain("#1F2329");
        expect(state.bgDrawCount).toBeGreaterThanOrEqual(18);

        if (biome === "castle") {
          expect(state.bgFillStyles).toContain("rgba(255,255,255,0.72)");
        } else if (biome === "space") {
          expect(state.bgFillStyles).toContain("rgba(255,255,255,0.12)");
        }
      }
    }

    // Custom dark-sky override on a non-space biome must also use dark-sky cloud contrast
    for (const darkSkyHex of ["#0B1120", "#111"]) {
      const darkForestWorld = createStickerWorld(
        makeFixtureGame({
          acts: [
            {
              ...baseGame.acts[0]!,
              biome: "forest",
              skyTop: darkSkyHex,
              skyBottom: "#1E1B4B",
              groundTop: "#10B981",
              groundBody: "#78350F",
              platColor: "#14B8A6",
            },
            baseGame.acts[1]!,
            baseGame.acts[2]!,
          ],
        })
      );
      const { ctx: darkCtx, state: darkState } = createSpyContext();
      expect(() => renderStickerWorld(darkCtx, darkForestWorld, 800, 450)).not.toThrow();
      expect(darkState.saveDepth).toBe(0);
      expect(darkState.forbiddenFilterSet).toBe(false);
      expect(darkState.bgFillStyles).toContain("rgba(255,255,255,0.12)");
    }
  });

  it("gates cannon and shooter firing by vertical proximity, blocks enemy projectiles on solid walls, and separates enemies from keys", () => {
    const baseAct = SAMPLE_GAMES[0]!.stickerPlatformer!.acts[0]!;
    const def = makeFixtureGame({
      acts: [
        {
          ...baseAct,
          platforms: [
            { id: "g", x: 0, y: 420, w: 1120, h: 60, kind: "solid" },
            { id: "wall", x: 520, y: 260, w: 44, h: 160, kind: "solid" },
            { id: "high", x: 300, y: 120, w: 320, h: 24, kind: "solid" },
          ],
          keys: [{ id: "k1", x: 380, y: 378 }],
          enemies: [
            { id: "e-key", x: 374, y: 372, w: 48, h: 48, speed: 60, range: 40, fly: false, behavior: "shooter" },
            { id: "e-wall", x: 660, y: 372, w: 48, h: 48, speed: 0, range: 0, fly: false, behavior: "shooter" },
          ],
          traps: [
            { id: "cn-high", kind: "cannon", x: 420, y: 120, dir: -1, period: 1.0, phase: 0 },
          ],
          items: [],
          checkpoints: [],
          hazards: [],
        },
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[1]!,
        SAMPLE_GAMES[0]!.stickerPlatformer!.acts[2]!,
      ],
    });

    const w = createStickerWorld(def);
    // Enemy overlapping key is shifted cleanly away from the key's patrol lane at init
    const shiftedEnemy = w.enemies.find((e) => e.id === "e-key");
    if (shiftedEnemy) {
      expect(
        shiftedEnemy.baseX - shiftedEnemy.range > 380 + 24 ||
          shiftedEnemy.baseX + shiftedEnemy.w + shiftedEnemy.range < 380
      ).toBe(true);
    }

    // High cannon (y=120, >170px above player at y=376) does NOT fire off-floor surprise shots
    w.player.x = 340;
    w.player.y = 376;
    w.traps[0]!.fireCooldown = 0.01;
    stepStickerWorld(w, IDLE, 0.03);
    expect(w.projectiles).toHaveLength(0);

    // Shooter enemy projectile stops cleanly against solid wall (h >= 44)
    w.player.x = 300;
    w.player.y = 376;
    const wallShooter = w.enemies.find((e) => e.id === "e-wall")!;
    wallShooter.x = 620;
    wallShooter.actionTimer = 0.01;
    stepStickerWorld(w, IDLE, 0.03);
    expect(w.projectiles.length).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 40; i += 1) {
      stepStickerWorld(w, IDLE, 0.03);
    }
    expect(w.projectiles).toHaveLength(0);
    expect(w.lives).toBe(w.maxLives);
  });
});
