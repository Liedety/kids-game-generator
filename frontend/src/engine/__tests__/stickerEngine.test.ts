import { describe, expect, it, vi } from "vitest";
import { SAMPLE_GAMES, type StickerGameDef } from "@kids-game/shared";
import {
  advanceNextAct,
  computeVictoryStars,
  continueFromCheckpoint,
  createStickerWorld,
  stepStickerWorld,
  type StickerInputState,
} from "../stickerEngine/physics.ts";
import { ensureSvgXmlns, svgMarkupToDataUrl } from "../stickerEngine/svgCache.ts";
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

    // Goal now triggers act_clear -> act 2 -> act 3 -> victory
    w.player.x = 850;
    w.player.y = 350;
    stepStickerWorld(w, IDLE, 0.02);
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

    // 4. Boss act floating platform overlapping goal is shifted left cleanly on init
    const wBoss = createStickerWorld({
      ...def,
      acts: [def.acts[2]!, def.acts[1]!, def.acts[2]!],
    });
    const br = wBoss.platforms.find((p) => p.id === "br")!;
    expect(br.curX + br.w).toBeLessThanOrEqual(800);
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

    // 3. Legacy low boss-arena ledge (y=344, bottom=366 > boss.y 342) auto-lifts cleanly above boss
    const wBoss = createStickerWorld({
      ...def,
      acts: [def.acts[2]!, def.acts[1]!, def.acts[2]!],
    });
    const lowLedge = wBoss.platforms.find((p) => p.id === "low-ledge")!;
    expect(lowLedge.curY + lowLedge.h).toBeLessThanOrEqual(wBoss.boss!.y - 8);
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
      // Distant valid qblock must remain intact
      expect(w.platforms.some((p) => p.id === "qb-far"), `Archetype ${name} dropped valid distant qblock`).toBe(true);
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
});
