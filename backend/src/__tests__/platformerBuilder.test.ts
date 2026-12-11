import {
  PlatformerBlueprintSchema,
  type PlatformerBlueprint,
} from "@kids-game/shared";
import { describe, expect, it } from "vitest";
import { buildPlatformerFromBlueprint } from "../services/builders/index.js";
import { generateGame, resolveTargetLevelCount } from "../services/gameGenerator.js";
import { reviseGame } from "../services/gameReviser.js";
import { LlmClient } from "../services/llmClient.js";
import { validateAndSanitizePlatformerGame } from "../services/platformerValidator.js";

function makeBaseBlueprint(
  overrides: Partial<PlatformerBlueprint> = {}
): PlatformerBlueprint {
  return PlatformerBlueprintSchema.parse({
    mode: "platformer",
    subgenre: "classic",
    title: "Рыцарь и Замок",
    summary: "Собери ключи, открой мост и победи босса.",
    genre: "Приключения",
    themeId: "castle",
    accentColor: "#E3B341",
    difficulty: "normal",
    seed: 12345,
    palette: {
      sky: "#1E2A44",
      ground: "#4A7844",
      platform: "#6C543A",
      accent: "#E3B341",
      hazard: "#C9483B",
    },
    hero: {
      name: "Рыцарь",
      sprite: "knight",
      color: "#E3B341",
      speed: 78,
      jumpForce: 156,
      gravity: 325,
      maxJumps: 2,
      dashEnabled: true,
      action: "shoot",
      projectileKind: "star",
    },
    levels: [
      {
        name: "Уровень 1",
        biome: "forest",
        weather: "clouds",
        itemSprite: "coin",
        enemySprite: "slime",
        goalSprite: "flag",
        powerUp: "shield",
        blocks: ["start", "gap", "stairs", "key_high", "goal"],
      },
      {
        name: "Уровень 2",
        biome: "castle",
        weather: "rain",
        itemSprite: "gem",
        enemySprite: "bat",
        goalSprite: "chest",
        powerUp: "superJump",
        blocks: ["start", "bridge_chasm", "hazard_moving", "bounce", "goal"],
      },
      {
        name: "Финал",
        biome: "lava",
        weather: "embers",
        itemSprite: "crown",
        enemySprite: "golem",
        goalSprite: "trophy",
        powerUp: "speed",
        bossSprite: "dragon",
        bossPattern: "hop",
        bossHp: 4,
        blocks: ["start", "stairs", "hazard_moving", "boss_goal"],
      },
    ],
    ...overrides,
  });
}

describe("Platformer Block Builder", () => {
  it("builds all 8 horizontal blocks across 3 levels with true chasm, BFS reachability, and boss only on final level", () => {
    const bp = makeBaseBlueprint({
      levels: [
        {
          name: "Уровень 1",
          biome: "forest",
          weather: "clouds",
          itemSprite: "coin",
          enemySprite: "slime",
          goalSprite: "flag",
          powerUp: "shield",
          // Even if LLM mistakenly requests boss_goal on level 1, builder must forbid it
          blocks: ["start", "gap", "stairs", "key_high", "boss_goal"],
        },
        {
          name: "Уровень 2",
          biome: "castle",
          weather: "rain",
          itemSprite: "gem",
          enemySprite: "bat",
          goalSprite: "chest",
          powerUp: "superJump",
          blocks: ["start", "bridge_chasm", "hazard_moving", "bounce", "goal"],
        },
        {
          name: "Финал",
          biome: "lava",
          weather: "embers",
          itemSprite: "crown",
          enemySprite: "golem",
          goalSprite: "trophy",
          powerUp: "speed",
          bossSprite: "dragon",
          bossPattern: "hop",
          bossHp: 5,
          blocks: ["start", "gap", "boss_goal"],
        },
      ],
    });

    const built = buildPlatformerFromBlueprint(bp);
    const validated = validateAndSanitizePlatformerGame(built);

    expect(validated.levels).toHaveLength(3);
    expect(validated.levels![0].boss).toBeUndefined();
    expect(validated.levels![1].boss).toBeUndefined();
    expect(validated.levels![2].boss).toBeDefined();
    expect(validated.levels![2].boss!.hp).toBe(5);

    // Level 2 bridge_chasm must have a true void under the bridge (no solid platform spanning bridgeX)
    const lvl2 = built.levels![1];
    expect(lvl2.switches?.length).toBeGreaterThanOrEqual(1);
    const sw = lvl2.switches![0];
    const groundUnderBridge = lvl2.platforms.some(
      (p) =>
        p.kind === "solid" &&
        p.y >= 110 &&
        p.x < sw.bridgeX + 10 &&
        p.x + p.w > sw.bridgeX + (sw.bridgeW ?? 44) - 10
    );
    expect(groundUnderBridge).toBe(false);

    // Moving platform sweep [x, x + w + moveRange] must never overlap adjacent solid platforms
    const movingPlat = lvl2.platforms.find((p) => p.kind === "moving");
    expect(movingPlat).toBeDefined();
    const sweepLeft = movingPlat!.x;
    const sweepRight = movingPlat!.x + movingPlat!.w + (movingPlat!.moveRange ?? 0);
    const overlapsSolid = lvl2.platforms.some(
      (p) =>
        p !== movingPlat &&
        p.kind === "solid" &&
        p.y < movingPlat!.y + movingPlat!.h &&
        p.y + p.h > movingPlat!.y &&
        p.x < sweepRight &&
        p.x + p.w > sweepLeft
    );
    expect(overlapsSolid).toBe(false);

    // Validator should NOT need to insert emergency stepping stones on cleanly built levels
    expect(validated.levels![0].platforms.length).toBe(built.levels![0].platforms.length);
    expect(validated.levels![1].platforms.length).toBe(built.levels![1].platforms.length);
  });

  it("builds vertical jumper tower deterministically from seed", () => {
    const bp = makeBaseBlueprint({
      subgenre: "jumper",
      seed: 9988,
      levels: [
        {
          name: "Башня 1",
          biome: "sky",
          weather: "clouds",
          itemSprite: "star",
          enemySprite: "bee",
          goalSprite: "planet",
          blocks: ["v_start", "v_climb", "v_bounce", "v_boss_top"],
        },
        {
          name: "Башня 2",
          biome: "space",
          weather: "stars",
          itemSprite: "crystal",
          enemySprite: "ufo",
          goalSprite: "rocket",
          powerUp: "shield",
          bossSprite: "ufo",
          bossPattern: "swoop",
          blocks: ["v_start", "v_climb", "v_bounce", "v_climb", "v_boss_top"],
        },
      ],
    });

    const a = buildPlatformerFromBlueprint(bp);
    const b = buildPlatformerFromBlueprint(bp);
    expect(a).toEqual(b);

    const validated = validateAndSanitizePlatformerGame(a);
    expect(validated.levels![0].width).toBe(160);
    expect(validated.levels![0].height).toBeGreaterThanOrEqual(380);
    expect(validated.levels![0].spawn.y).toBeGreaterThan(validated.levels![0].goal.y);
    expect(validated.levels![0].boss).toBeUndefined();
    expect(validated.levels![1].boss).toBeDefined();
  });

  it("generates and revises compact blueprints via LLM without sending raw platform arrays", async () => {
    const bp = makeBaseBlueprint();
    const revisedBp = makeBaseBlueprint({
      hero: {
        ...bp.hero,
        sprite: "ninja",
      },
      levels: [
        {
          ...bp.levels[0],
          biome: "snow",
          weather: "snow",
        },
        bp.levels[1],
        bp.levels[2],
      ],
    });

    const client = new LlmClient({
      provider: "openai_compatible",
      apiKey: "test-key",
      baseUrl: "https://example.invalid/v1",
      model: "mock-model",
      timeoutMs: 5000,
      maxRetries: 0,
    });

    let callIdx = 0;
    client.chatJson = (async () => {
      callIdx += 1;
      if (callIdx === 1) return bp;
      return {
        blueprint: revisedBp,
        changeSummary: "Герой стал ниндзя, а первый уровень теперь снежный.",
      };
    }) as typeof client.chatJson;

    const generated = await generateGame(
      { freeIdea: "рыцарь спасает замок", themeId: "castle" },
      client
    );
    expect(generated.blueprint).toBeDefined();
    expect(generated.levels).toHaveLength(3);
    expect(generated.levels![0].platforms.length).toBeGreaterThan(4);

    const revised = await reviseGame(
      generated,
      { instruction: "сделай героя ниндзя и первый уровень снежным" },
      client
    );
    expect(revised.definition.hero.sprite).toBe("ninja");
    expect(revised.definition.levels![0].biome).toBe("snow");
    expect(revised.definition.blueprint?.levels[0].biome).toBe("snow");
    expect(revised.changeSummary).toContain("ниндзя");
  });

  it("resolves target level count from explicit prompt or varies across 3-5 levels by default", () => {
    expect(resolveTargetLevelCount({ freeIdea: "сделай 5 уровней в космосе" })).toBe(5);
    expect(resolveTargetLevelCount({ freeIdea: "хочу 2 уровня про кота" })).toBe(2);
    expect(resolveTargetLevelCount({ goal: "пройти 4 этапа" })).toBe(4);

    expect(resolveTargetLevelCount({ freeIdea: "приключение" }, () => 0.0)).toBe(3);
    expect(resolveTargetLevelCount({ freeIdea: "приключение" }, () => 0.5)).toBe(4);
    expect(resolveTargetLevelCount({ freeIdea: "приключение" }, () => 0.95)).toBe(5);
  });
});
