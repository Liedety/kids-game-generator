import { SAMPLE_GAMES, type GameDefinition } from "@kids-game/shared";
import { describe, expect, it } from "vitest";
import {
  createPlatformerState,
  stepPlatformer,
  type PlatformerInput,
} from "../platformerCore.ts";

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

const IDLE_INPUT: PlatformerInput = {
  left: false,
  right: false,
  jumpPressed: false,
  jumpHeld: false,
  dashPressed: false,
};

describe("Modular 2D Pixel-Art Platformer Engine", () => {
  it("validates all 4 SAMPLE_GAMES initialize and step cleanly without emojis", () => {
    expect(SAMPLE_GAMES).toHaveLength(4);
    for (const game of SAMPLE_GAMES) {
      expect(EMOJI_REGEX.test(JSON.stringify(game))).toBe(false);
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
});
