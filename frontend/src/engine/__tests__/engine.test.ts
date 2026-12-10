import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SAMPLE_GAMES, type ArcadeGame } from "@kids-game/shared";
import { describe, expect, it } from "vitest";
import { ALL_SPRITE_IDS, OUTLINE_COLOR, drawSprite } from "../SpriteRenderer.ts";
import { ArcadeMode } from "../modes/ArcadeMode.ts";
import { PlatformerMode } from "../modes/PlatformerMode.ts";
import { TopDownMode } from "../modes/TopDownMode.ts";
import { createEmptyControls } from "../types.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENGINE_DIR = path.resolve(__dirname, "..");
const APP_TSX = path.resolve(__dirname, "../../App.tsx");

function collectTsFiles(dir: string): string[] {
  const result: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...collectTsFiles(full));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      result.push(full);
    }
  }
  return result;
}

function createMockCtx() {
  const strokeStyles: string[] = [];
  const calls: string[] = [];
  let currentStrokeStyle = "";

  const ctx = {
    fillStyle: "",
    lineWidth: 1,
    lineJoin: "miter",
    lineCap: "butt",
    globalAlpha: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    get strokeStyle() {
      return currentStrokeStyle;
    },
    set strokeStyle(v: string) {
      currentStrokeStyle = v;
      strokeStyles.push(v);
    },
    save: () => calls.push("save"),
    restore: () => calls.push("restore"),
    translate: () => calls.push("translate"),
    rotate: () => calls.push("rotate"),
    beginPath: () => calls.push("beginPath"),
    closePath: () => calls.push("closePath"),
    moveTo: () => calls.push("moveTo"),
    lineTo: () => calls.push("lineTo"),
    quadraticCurveTo: () => calls.push("quadraticCurveTo"),
    arc: () => calls.push("arc"),
    ellipse: () => calls.push("ellipse"),
    fill: () => calls.push("fill"),
    stroke: () => calls.push("stroke"),
    fillRect: () => calls.push("fillRect"),
    strokeRect: () => calls.push("strokeRect"),
    clearRect: () => calls.push("clearRect"),
    setLineDash: () => calls.push("setLineDash"),
    fillText: () => calls.push("fillText"),
  } as unknown as CanvasRenderingContext2D;

  return { ctx, strokeStyles, calls };
}

describe("2D Canvas Engine & Scratch Sprites", () => {
  it("contains zero Unicode emojis across engine files and App.tsx", () => {
    const files = [...collectTsFiles(ENGINE_DIR), APP_TSX];
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const file of files) {
      const content = fs.readFileSync(file, "utf-8");
      expect(emojiRegex.test(content), `Found emoji in ${file}`).toBe(false);
    }
  });

  it("renders all 30 sprites plus fallback with #1E293B outline", () => {
    expect(ALL_SPRITE_IDS).toHaveLength(30);
    const { ctx, strokeStyles, calls } = createMockCtx();

    for (const spriteId of [...ALL_SPRITE_IDS, "unknown_custom_sprite"]) {
      drawSprite(ctx, spriteId, {
        x: 100,
        y: 120,
        size: 40,
        color: "#4C97FF",
        facing: { dx: 1, dy: -0.2 },
        time: 1.5,
      });
    }

    drawSprite(ctx, "robot", {
      x: 50,
      y: 50,
      size: 40,
      hitFlash: true,
      frozen: true,
      shielded: true,
    });

    expect(calls.length).toBeGreaterThan(200);
    expect(strokeStyles).toContain(OUTLINE_COLOR);
  });

  it("runs PlatformerMode on SAMPLE_GAMES[0] (gravity, jump, collectibles, level_complete)", () => {
    const sample = SAMPLE_GAMES[0];
    if (sample.mode !== "platformer") throw new Error("Expected platformer");

    const mode = new PlatformerMode(sample);
    const { ctx } = createMockCtx();
    let t = 0;

    // Settle onto first platform
    for (let i = 0; i < 30; i += 1) {
      t += 1 / 60;
      mode.update(1 / 60, createEmptyControls(), t);
    }

    // Jump and move right
    const controls = createEmptyControls();
    controls.right = true;
    controls.jump = true;
    mode.update(1 / 60, controls, t + 1 / 60);

    controls.jump = false;
    for (let i = 0; i < 20; i += 1) {
      t += 1 / 60;
      mode.update(1 / 60, controls, t);
    }
    mode.render(ctx, t);

    expect(mode.getHudSnapshot().hp).toBe(sample.initialHp);
    expect(mode.getHudSnapshot().levelCount).toBe(2);

    // Custom single-step reachability check for required collectible + goal -> level_complete
    const quickGame = structuredClone(sample);
    quickGame.levels[0].collectibles = [
      { id: "q1", x: 100, y: 430, sprite: "crystal", required: true },
    ];
    quickGame.levels[0].goal = { x: 160, y: 410, sprite: "rocket" };
    quickGame.levels[0].enemies = [];
    const quickMode = new PlatformerMode(quickGame);

    const moveRight = createEmptyControls();
    moveRight.right = true;
    let levelEvent: string | undefined;
    for (let i = 0; i < 90; i += 1) {
      const res = quickMode.update(1 / 60, moveRight, i / 60);
      if (res.event) {
        levelEvent = res.event;
        break;
      }
    }
    expect(levelEvent).toBe("level_complete");
    expect(quickMode.getHudSnapshot().score).toBeGreaterThanOrEqual(15);
  });

  it("runs TopDownMode on SAMPLE_GAMES[1] (walls, freeze ability, keys, win)", () => {
    const sample = SAMPLE_GAMES[1];
    if (sample.mode !== "topdown") throw new Error("Expected topdown");

    const mode = new TopDownMode(sample);
    const { ctx } = createMockCtx();

    // Activate freeze ability
    const actionCtrl = createEmptyControls();
    actionCtrl.action = true;
    const afterFreeze = mode.update(1 / 60, actionCtrl);
    expect(afterFreeze.hud.ability?.kind).toBe("freeze");
    expect(afterFreeze.hud.ability?.ready).toBe(false);
    expect(afterFreeze.hud.ability?.activeRatio).toBeGreaterThan(0);

    // Render with frozen enemies
    mode.render(ctx, 1.0);

    // Deterministic win test on open corridor
    const quickTopDown = structuredClone(sample);
    quickTopDown.levels[0].enemies = [];
    quickTopDown.levels[0].keys = [{ id: "k1", col: 2, row: 1, sprite: "key" }];
    quickTopDown.levels[0].exit = { col: 3, row: 1, sprite: "portal" };

    const quickMode = new TopDownMode(quickTopDown);
    const moveRight = createEmptyControls();
    moveRight.right = true;
    let winEvent: string | undefined;
    for (let i = 0; i < 120; i += 1) {
      const res = quickMode.update(1 / 60, moveRight);
      if (res.event) {
        winEvent = res.event;
        break;
      }
    }
    expect(winEvent).toBe("won");
    expect(quickMode.getHudSnapshot().score).toBeGreaterThanOrEqual(15);
  });

  it("runs ArcadeMode on SAMPLE_GAMES[2] (shooter) and catcher substyle", () => {
    const sample = SAMPLE_GAMES[2];
    if (sample.mode !== "arcade") throw new Error("Expected arcade");

    const mode = new ArcadeMode(sample);
    const { ctx } = createMockCtx();
    const ctrl = createEmptyControls();
    ctrl.right = true;
    ctrl.action = true;

    let t = 0;
    for (let i = 0; i < 180; i += 1) {
      t += 1 / 60;
      mode.update(1 / 60, ctrl, t);
    }
    mode.render(ctx, t);

    const hud = mode.getHudSnapshot();
    expect(hud.status).toBe("playing");
    expect(hud.timeLeftSec).toBeLessThan(sample.levels[0].durationSec);

    // Catcher substyle test
    const catcherGame: ArcadeGame = {
      ...structuredClone(sample),
      levels: [
        {
          id: "lvl-catcher",
          title: "Ловец",
          substyle: "catcher",
          durationSec: 20,
          targetScore: 5,
          goodObject: { sprite: "coin", label: "Монета", points: 2 },
          enemyWaves: [{ sprite: "meteor", count: 3, speed: 1.5, hp: 1, isBoss: false }],
        },
      ],
    };
    const catcherMode = new ArcadeMode(catcherGame);
    const dashCtrl = createEmptyControls();
    dashCtrl.left = true;
    dashCtrl.action = true;
    catcherMode.update(1 / 60, dashCtrl, 0.1);
    catcherMode.render(ctx, 0.1);
    expect(catcherMode.getHudSnapshot().hp).toBe(catcherGame.initialHp);
  });
});
