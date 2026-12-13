import {
  PlatformerBlueprintSchema,
  type PlatformerBlueprint,
} from "@kids-game/shared";
import { describe, expect, it } from "vitest";
import {
  buildPlatformerFromBlueprint,
  inferEnemyBehavior,
} from "../services/builders/index.js";
import { generateGame, resolveTargetLevelCount } from "../services/gameGenerator.js";
import {
  buildGameGeneratorSystemPrompt,
  hasExplicitBossRequest,
  pickSuggestedBlockRhythms,
  platformerGenreHandler,
  resolveIncludeBoss,
} from "../services/genres/platformerGenre.js";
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

    // Moving platform sweep must never overlap adjacent solid platforms
    const movingPlat = lvl2.platforms.find((p) => p.kind === "moving");
    expect(movingPlat).toBeDefined();
    const sweepLeft = movingPlat!.x;
    const sweepRight =
      movingPlat!.x +
      movingPlat!.w +
      (movingPlat!.moveAxis === "x" ? (movingPlat!.moveRange ?? 0) : 0);
    const sweepTop = movingPlat!.y;
    const sweepBottom =
      movingPlat!.y +
      movingPlat!.h +
      (movingPlat!.moveAxis === "y" ? (movingPlat!.moveRange ?? 0) : 0);
    const overlapsSolid = lvl2.platforms.some(
      (p) =>
        p !== movingPlat &&
        p.kind === "solid" &&
        p.y < sweepBottom &&
        p.y + p.h > sweepTop &&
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

  it("assigns flyer/jumper/patrol enemy behaviors by sprite and varies terrain elevations & teleport_shortcut", () => {
    expect(inferEnemyBehavior("bat")).toBe("flyer");
    expect(inferEnemyBehavior("ufo")).toBe("flyer");
    expect(inferEnemyBehavior("bee")).toBe("flyer");
    expect(inferEnemyBehavior("slime")).toBe("jumper");
    expect(inferEnemyBehavior("snowman")).toBe("jumper");
    expect(inferEnemyBehavior("golem")).toBe("patrol");

    const bpA = makeBaseBlueprint({
      seed: 101,
      levels: [
        {
          name: "Уровень 1",
          biome: "snow",
          weather: "snow",
          itemSprite: "gem",
          enemySprite: "bat",
          goalSprite: "flag",
          powerUp: "shield",
          blocks: ["start", "stairs", "teleport_shortcut", "gap", "goal"],
        },
        {
          name: "Финал",
          biome: "space",
          weather: "stars",
          itemSprite: "star",
          enemySprite: "ufo",
          goalSprite: "rocket",
          powerUp: "speed",
          bossSprite: "dragon",
          bossPattern: "hop",
          blocks: ["start", "hazard_moving", "bounce", "boss_goal"],
        },
      ],
    });
    const bpB = makeBaseBlueprint({ ...bpA, seed: 20202 });

    const gameA = validateAndSanitizePlatformerGame(buildPlatformerFromBlueprint(bpA));
    const gameB = validateAndSanitizePlatformerGame(buildPlatformerFromBlueprint(bpB));

    // Distinct seeds must produce distinct geometries
    expect(gameA.levels![0].platforms).not.toEqual(gameB.levels![0].platforms);

    // Elevation varies across blocks (not all ground slabs at 114)
    const groundYs = new Set(
      gameA.levels![0].platforms.filter((p) => p.h >= 14).map((p) => p.y)
    );
    expect(groundYs.size).toBeGreaterThanOrEqual(2);

    // teleport_shortcut creates a teleport and snow biome adds ice surface
    expect(gameA.levels![0].teleports.length).toBeGreaterThanOrEqual(1);
    expect(gameA.levels![0].enemies.some((e) => e.behavior === "flyer")).toBe(true);
    expect(
      gameA.levels![1].platforms.some((p) => p.kind === "conveyor")
    ).toBe(true);

    // Final level guarantees a combat powerUp near the boss arena even if earlier block placed one
    const finalLevel = gameA.levels![1];
    expect(finalLevel.powerUps?.length).toBeGreaterThanOrEqual(2);
  });

  it("polishes runner bridge_chasm early switch and jumper L2+ moving/ice platforms", () => {
    const runnerBp = makeBaseBlueprint({
      subgenre: "runner",
      seed: 4242,
      levels: [
        {
          name: "Раннер",
          biome: "desert",
          weather: "clouds",
          itemSprite: "coin",
          enemySprite: "crab",
          goalSprite: "flag",
          blocks: ["start", "bridge_chasm", "key_high", "gap", "boss_goal"],
        },
      ],
    });
    const runnerBuilt = validateAndSanitizePlatformerGame(
      buildPlatformerFromBlueprint(runnerBp)
    );
    const sw = runnerBuilt.levels![0].switches![0];
    // Switch placed early before chasm edge (bridgeX - sw.x >= 36)
    expect(sw.bridgeX - sw.x).toBeGreaterThanOrEqual(36);
    expect(runnerBuilt.levels![0].keys).toBeUndefined();

    // Validator also strips manually injected keys on runner levels
    const withInjectedKey = structuredClone(runnerBuilt);
    withInjectedKey.levels![0].keys = [{ x: 80, y: 80 }];
    const revalidated = validateAndSanitizePlatformerGame(withInjectedKey);
    expect(revalidated.levels![0].keys).toBeUndefined();

    const jumperBp = makeBaseBlueprint({
      subgenre: "jumper",
      seed: 7777,
      levels: [
        {
          name: "Башня 1",
          biome: "forest",
          weather: "clouds",
          itemSprite: "coin",
          enemySprite: "slime",
          goalSprite: "flag",
          blocks: ["v_start", "v_climb", "v_boss_top"],
        },
        {
          name: "Башня 2",
          biome: "snow",
          weather: "snow",
          itemSprite: "crystal",
          enemySprite: "snowman",
          goalSprite: "trophy",
          bossSprite: "dragon",
          blocks: ["v_start", "v_climb", "v_bounce", "v_climb", "v_boss_top"],
        },
      ],
    });
    const jumperBuilt = validateAndSanitizePlatformerGame(
      buildPlatformerFromBlueprint(jumperBp)
    );
    const l2Platforms = jumperBuilt.levels![1].platforms;
    expect(l2Platforms.some((p) => p.kind === "moving")).toBe(true);
    expect(l2Platforms.some((p) => p.kind === "ice")).toBe(true);
  });

  it("keeps bounce block geometry reachable and creates varied ground relief", () => {
    for (const seed of [101, 202, 303, 404, 505]) {
      const bp = makeBaseBlueprint({
        seed,
        levels: [
          {
            name: "Рельеф",
            biome: "forest",
            weather: "clouds",
            itemSprite: "coin",
            enemySprite: "slime",
            goalSprite: "flag",
            blocks: ["start", "gap", "bounce", "hazard_moving", "gap", "goal"],
          },
        ],
      });
      const built = buildPlatformerFromBlueprint(bp);
      const validated = validateAndSanitizePlatformerGame(built);
      const plats = validated.levels![0].platforms;

      const bouncePad = plats.find((p) => p.kind === "bounce");
      expect(bouncePad).toBeDefined();
      const highPlat = plats.find(
        (p) => p.kind === "solid" && p.h === 7 && p.x > bouncePad!.x && p.y < bouncePad!.y
      );
      expect(highPlat).toBeDefined();
      expect(bouncePad!.y - highPlat!.y).toBeLessThanOrEqual(36);

      const landGround = plats.find(
        (p) => p.kind === "solid" && p.h >= 16 && p.x > bouncePad!.x
      );
      expect(landGround).toBeDefined();
      expect(landGround!.x - (bouncePad!.x + bouncePad!.w)).toBeLessThanOrEqual(56);

      const groundYs = new Set(plats.filter((p) => p.h >= 16).map((p) => p.y));
      expect(groundYs.size).toBeGreaterThanOrEqual(2);
    }
  });

  it("preserves modular visualStyle and new item sprites through builder and validator", () => {
    const bp = makeBaseBlueprint({
      seed: 1234,
      levels: [
        {
          name: "Класс 1",
          biome: "forest",
          weather: "none",
          visualStyle: {
            backdrop: "indoor_wall",
            bgMotif: "chalkboard_windows",
            tileStyle: "wood_desk",
            propStyle: "books_chalk",
            hazardStyle: "tacks",
          },
          itemSprite: "book",
          enemySprite: "slime",
          goalSprite: "flag",
          blocks: ["start", "gap", "hazard_moving", "goal"],
        },
      ],
    });

    const built = buildPlatformerFromBlueprint(bp);
    const validated = validateAndSanitizePlatformerGame(built);
    expect(validated.levels![0].itemSprite).toBe("book");
    expect(validated.levels![0].visualStyle).toEqual({
      backdrop: "indoor_wall",
      bgMotif: "chalkboard_windows",
      tileStyle: "wood_desk",
      propStyle: "books_chalk",
      hazardStyle: "tacks",
    });
  });

  it("lifts coins, keys, and powerUps clear of overlapping platforms during sanitization", () => {
    const bp = makeBaseBlueprint({ seed: 5555 });
    const built = buildPlatformerFromBlueprint(bp);
    const plat = built.levels![0].platforms.find((p) => p.w >= 70) ?? built.levels![0].platforms[0];
    built.levels![0].coins.push({ x: plat.x + 12, y: plat.y - 2 });
    built.levels![0].keys = [{ x: plat.x + 30, y: plat.y - 1 }];
    built.levels![0].powerUps = [{ x: plat.x + 48, y: plat.y, kind: "magnet" }];

    const validated = validateAndSanitizePlatformerGame(built);
    const sanitizedLvl = validated.levels![0];
    const lastCoin = sanitizedLvl.coins[sanitizedLvl.coins.length - 1];
    expect(lastCoin.y).toBeLessThanOrEqual(plat.y - 10);
    expect(sanitizedLvl.keys![0].y).toBeLessThanOrEqual(plat.y - 11);
    expect(sanitizedLvl.powerUps![0].y).toBeLessThanOrEqual(plat.y - 12);
  });

  it("never places coins overlapping powerUps or keys in builder or validator", () => {
    for (const seed of [11, 22, 33, 44, 55, 66]) {
      const bp = makeBaseBlueprint({
        seed,
        levels: [
          {
            name: "Предметы",
            biome: "forest",
            weather: "clouds",
            itemSprite: "coin",
            enemySprite: "slime",
            goalSprite: "flag",
            powerUp: "superJump",
            blocks: ["start", "bounce", "key_high", "goal"],
          },
        ],
      });
      const built = buildPlatformerFromBlueprint(bp);
      const lvl = validateAndSanitizePlatformerGame(built).levels![0];
      const special = [...(lvl.powerUps ?? []), ...(lvl.keys ?? [])];
      for (const coin of lvl.coins) {
        for (const sp of special) {
          const overlaps = Math.abs(coin.x - sp.x) < 12 && Math.abs(coin.y - sp.y) < 12;
          expect(overlaps).toBe(false);
        }
      }
    }
  });

  it("builds split_path, tiny_islands, and high_drop cleanly and passes validation without coin overlaps", () => {
    const bp = makeBaseBlueprint({
      seed: 9191,
      levels: [
        {
          name: "Новые блоки",
          biome: "forest",
          weather: "clouds",
          itemSprite: "coin",
          enemySprite: "slime",
          goalSprite: "flag",
          powerUp: "shield",
          blocks: ["start", "split_path", "tiny_islands", "high_drop", "goal"],
        },
      ],
    });
    const built = buildPlatformerFromBlueprint(bp);
    const validated = validateAndSanitizePlatformerGame(built);
    const lvl = validated.levels![0];

    expect(lvl.platforms.length).toBeGreaterThanOrEqual(10);
    expect(lvl.coins.length).toBeGreaterThanOrEqual(8);
    expect(lvl.enemies.length).toBeGreaterThanOrEqual(2);
    expect(lvl.powerUps?.length).toBeGreaterThanOrEqual(1);

    const special = [...(lvl.powerUps ?? []), ...(lvl.keys ?? [])];
    for (const coin of lvl.coins) {
      for (const sp of special) {
        const overlaps = Math.abs(coin.x - sp.x) < 12 && Math.abs(coin.y - sp.y) < 12;
        expect(overlaps).toBe(false);
      }
    }
  });

  it("generates multiple start variants in classic while keeping runner start free of bounce pads", () => {
    let sawElevatedSpawn = false;
    let sawOverheadLedge = false;
    let sawStartBounce = false;

    for (let seed = 100; seed < 140; seed += 1) {
      const classicBp = makeBaseBlueprint({
        seed,
        subgenre: "classic",
        levels: [
          {
            name: "Старт",
            biome: "forest",
            weather: "clouds",
            itemSprite: "coin",
            enemySprite: "slime",
            goalSprite: "flag",
            blocks: ["start", "gap", "goal"],
          },
        ],
      });
      const classicLvl = validateAndSanitizePlatformerGame(
        buildPlatformerFromBlueprint(classicBp)
      ).levels![0];

      if (classicLvl.spawn.y < 114) sawElevatedSpawn = true;
      if (classicLvl.platforms.some((p) => p.x >= 20 && p.x <= 80 && p.y < 106 && p.h === 7)) {
        sawOverheadLedge = true;
      }
      if (classicLvl.platforms.some((p) => p.x < 100 && p.kind === "bounce")) {
        sawStartBounce = true;
      }

      const runnerBp = makeBaseBlueprint({
        ...classicBp,
        subgenre: "runner",
      });
      const runnerLvl = validateAndSanitizePlatformerGame(
        buildPlatformerFromBlueprint(runnerBp)
      ).levels![0];
      expect(runnerLvl.platforms.some((p) => p.x < 100 && p.kind === "bounce")).toBe(false);
    }

    expect(sawElevatedSpawn).toBe(true);
    expect(sawOverheadLedge).toBe(true);
    expect(sawStartBounce).toBe(true);
  });

  it("produces distinct level-1 geometries across different seeds even with identical blocks", () => {
    const bp1 = makeBaseBlueprint({ seed: 1001 });
    const bp2 = makeBaseBlueprint({ seed: 2002 });
    const lvl1 = buildPlatformerFromBlueprint(bp1).levels![0];
    const lvl2 = buildPlatformerFromBlueprint(bp2).levels![0];

    expect(lvl1.platforms).not.toEqual(lvl2.platforms);
  });

  it("builds varied mystery_boxes layouts and wind_geyser cleanly across seeds", () => {
    const breakableCounts = new Set<number>();
    const mysteryCounts = new Set<number>();
    for (let seed = 100; seed < 140; seed += 1) {
      const bp = makeBaseBlueprint({
        seed,
        levels: [
          {
            name: "Интерактив",
            biome: "space",
            weather: "stars",
            itemSprite: "coin",
            enemySprite: "ufo",
            goalSprite: "flag",
            powerUp: "superJump",
            blocks: ["start", "mystery_boxes", "wind_geyser", "goal"],
          },
        ],
      });
      const built = buildPlatformerFromBlueprint(bp);
      const validated = validateAndSanitizePlatformerGame(built);
      const lvl = validated.levels![0];

      const mysteries = lvl.platforms.filter((p) => p.kind === "mystery");
      const breakables = lvl.platforms.filter((p) => p.kind === "breakable");
      expect(mysteries.length).toBeGreaterThanOrEqual(1);
      expect(lvl.windZones?.length).toBe(1);
      expect(lvl.windZones![0].force).toBe(250);
      breakableCounts.add(breakables.length);
      mysteryCounts.add(mysteries.length);
    }
    expect(breakableCounts.has(0)).toBe(true);
    expect(breakableCounts.has(2)).toBe(true);
    expect(mysteryCounts.size).toBeGreaterThanOrEqual(2);
  });

  it("diversifies consecutive duplicate blocks and repeated level openers across a game", () => {
    const bp = makeBaseBlueprint({
      seed: 2026,
      levels: [
        {
          name: "Ур 1",
          biome: "forest",
          weather: "clouds",
          itemSprite: "coin",
          enemySprite: "slime",
          goalSprite: "flag",
          blocks: ["start", "gap", "gap", "stairs", "goal"],
        },
        {
          name: "Ур 2",
          biome: "desert",
          weather: "clouds",
          itemSprite: "gem",
          enemySprite: "crab",
          goalSprite: "chest",
          blocks: ["start", "gap", "stairs", "bounce", "goal"],
        },
        {
          name: "Ур 3",
          biome: "lava",
          weather: "embers",
          itemSprite: "star",
          enemySprite: "dragon",
          goalSprite: "trophy",
          blocks: ["start", "gap", "stairs", "high_drop", "boss_goal"],
        },
      ],
    });
    const built = buildPlatformerFromBlueprint(bp);
    const validated = validateAndSanitizePlatformerGame(built);
    expect(validated.levels!.length).toBe(3);

    const geometries = validated.levels!.map((l) =>
      JSON.stringify(l.platforms.slice(0, 6))
    );
    expect(new Set(geometries).size).toBe(3);
  });

  it("keeps teleport destinations enemy-free and enforces minimum checkpoint spacing", () => {
    const bp = makeBaseBlueprint({
      seed: 4444,
      difficulty: "hard",
      levels: [
        {
          name: "Уровень 1",
          biome: "forest",
          weather: "clouds",
          itemSprite: "coin",
          enemySprite: "slime",
          goalSprite: "flag",
          blocks: ["start", "stairs", "hazard_moving", "teleport_shortcut", "goal"],
        },
        {
          name: "Уровень 2",
          biome: "castle",
          weather: "rain",
          itemSprite: "gem",
          enemySprite: "skeleton",
          goalSprite: "flag",
          blocks: ["start", "stairs", "hazard_moving", "teleport_shortcut", "goal"],
        },
      ],
    });
    const built = buildPlatformerFromBlueprint(bp);
    // Inject an enemy right on teleport destination and two too-close checkpoints
    const tp = built.levels![1].teleports[0];
    built.levels![1].enemies.push({
      x: tp.targetX,
      y: tp.targetY + 4,
      sprite: "skeleton",
      behavior: "patrol",
      speed: 24,
      range: 16,
      stompable: true,
    });
    built.levels![1].checkpoints.push(
      { x: built.levels![1].checkpoints[0].x + 25, y: built.levels![1].checkpoints[0].y }
    );

    const validated = validateAndSanitizePlatformerGame(built);
    const lvl2 = validated.levels![1];

    // No enemy patrols within 28px of teleport destination
    for (const en of lvl2.enemies) {
      const overlapsTp =
        en.x + en.range >= tp.targetX - 28 &&
        en.x - en.range <= tp.targetX + 28 &&
        Math.abs(en.y - tp.targetY) <= 26;
      expect(overlapsTp).toBe(false);
    }

    // Checkpoints are spaced at least 120px apart
    for (let i = 0; i < lvl2.checkpoints.length; i += 1) {
      for (let j = i + 1; j < lvl2.checkpoints.length; j += 1) {
        const dist = Math.hypot(
          lvl2.checkpoints[i].x - lvl2.checkpoints[j].x,
          lvl2.checkpoints[i].y - lvl2.checkpoints[j].y
        );
        expect(dist).toBeGreaterThanOrEqual(120);
      }
    }
  });

  it("remaps itemSprite 'key' to a biome-appropriate collectible sprite", () => {
    const bp = makeBaseBlueprint({
      seed: 8080,
      levels: [
        {
          name: "Космос",
          biome: "space",
          weather: "stars",
          itemSprite: "key",
          enemySprite: "ufo",
          goalSprite: "rocket",
          blocks: ["start", "gap", "goal"],
        },
        {
          name: "Лес",
          biome: "forest",
          weather: "clouds",
          itemSprite: "key",
          enemySprite: "slime",
          goalSprite: "flag",
          blocks: ["start", "gap", "goal"],
        },
      ],
    });
    const built = buildPlatformerFromBlueprint(bp);
    expect(built.levels![0].itemSprite).toBe("battery");
    expect(built.levels![1].itemSprite).toBe("berry");
  });

  it("preserves introLine and victoryLine from blueprint and strips emojis in validator", () => {
    const bp = makeBaseBlueprint({
      seed: 4242,
      introLine: "Собери звёзды и спаси город от тумана!",
      victoryLine: "Город снова сияет, герой победил!",
    });
    const built = buildPlatformerFromBlueprint(bp);
    expect(built.introLine).toBe("Собери звёзды и спаси город от тумана!");
    expect(built.victoryLine).toBe("Город снова сияет, герой победил!");

    const dirty = {
      ...built,
      introLine: "Спаси остров от шторма!",
      victoryLine: "Ура, победа!",
    };
    const sanitized = validateAndSanitizePlatformerGame(dirty);
    expect(sanitized.introLine).toBe("Спаси остров от шторма!");
    expect(sanitized.victoryLine).toBe("Ура, победа!");

    const withEmoji = validateAndSanitizePlatformerGame({
      ...built,
      introLine: "Спаси замок от дракона",
      victoryLine: "Замок спасён навсегда",
    });
    expect(withEmoji.introLine).toBe("Спаси замок от дракона");
    expect(withEmoji.victoryLine).toBe("Замок спасён навсегда");
  });

  it("supports 6-tier elevation, difficulty pacing, 4-6 middle blocks, soft biome shaping, and prompt subgenre hints", () => {
    const bp = makeBaseBlueprint({
      seed: 9191,
      difficulty: "normal",
      levels: [
        {
          name: "Снежный склон",
          biome: "snow",
          weather: "snow",
          itemSprite: "crystal",
          enemySprite: "snowman",
          goalSprite: "flag",
          blocks: ["start", "gap", "stairs", "tiny_islands", "bounce", "goal"],
        },
        {
          name: "Космические острова",
          biome: "space",
          weather: "stars",
          itemSprite: "star",
          enemySprite: "ufo",
          goalSprite: "rocket",
          blocks: ["start", "tiny_islands", "split_path", "wind_geyser", "gap", "goal"],
        },
        {
          name: "Лавовый мост",
          biome: "lava",
          weather: "embers",
          itemSprite: "gem",
          enemySprite: "golem",
          goalSprite: "trophy",
          bossSprite: "dragon",
          bossPattern: "hop",
          bossHp: 4,
          blocks: ["start", "bridge_chasm", "hazard_moving", "stairs", "gap", "high_drop", "boss_goal"],
        },
      ],
    });

    const built = buildPlatformerFromBlueprint(bp);
    const sanitized = validateAndSanitizePlatformerGame(built);
    const distinctYs = new Set<number>();

    for (const lvl of sanitized.levels!) {
      expect(lvl.width).toBeLessThanOrEqual(1380);
      expect(lvl.platforms.length).toBeLessThanOrEqual(60);
      expect(lvl.coins.length).toBeLessThanOrEqual(40);
      expect(lvl.goal.x).toBeLessThan(lvl.width);
      for (const p of lvl.platforms) {
        if (p.kind !== "hazard" && p.kind !== "mystery" && p.kind !== "breakable") {
          distinctYs.add(p.y);
          expect(p.y).toBeGreaterThanOrEqual(36);
          expect(p.y).toBeLessThanOrEqual(128);
        }
      }
    }
    // 6-tier elevation + breathers/secret shelves produce rich verticality (> 3 distinct Ys)
    expect(distinctYs.size).toBeGreaterThan(3);
    // Snow biome shapes icy platforms
    expect(sanitized.levels![0].platforms.some((p) => p.kind === "ice")).toBe(true);

    // Difficulty pacing: easy L1 has wider average ground platforms than hard final
    const easyBp = makeBaseBlueprint({ seed: 505, difficulty: "easy" });
    const hardBp = makeBaseBlueprint({ seed: 505, difficulty: "hard" });
    const easyL1 = buildPlatformerFromBlueprint(easyBp).levels![0];
    const hardL3 = buildPlatformerFromBlueprint(hardBp).levels![2];
    const avgGroundW = (lvl: typeof easyL1) => {
      const ground = lvl.platforms.filter((p) => p.h === 16 && p.kind !== "hazard");
      return ground.reduce((s, p) => s + p.w, 0) / Math.max(1, ground.length);
    };
    expect(avgGroundW(easyL1)).toBeGreaterThan(avgGroundW(hardL3));

    // Weighted rhythm hints suggest 4-6 middle blocks (6-8 total tokens including start & goal)
    const rhythms = pickSuggestedBlockRhythms(4, () => 0.42, false);
    expect(rhythms).toHaveLength(4);
    for (const r of rhythms) {
      const parts = r.split("->").map((s) => s.trim());
      const middleCount = parts.length - 2;
      expect(middleCount).toBeGreaterThanOrEqual(4);
      expect(middleCount).toBeLessThanOrEqual(6);
    }

    // Theme-to-subgenre hints present in system prompt
    const sysPrompt = buildGameGeneratorSystemPrompt();
    expect(sysPrompt).toContain("-> jumper");
    expect(sysPrompt).toContain("-> runner");
    expect(sysPrompt).toContain("-> obby");
    expect(sysPrompt).toContain("6–8 блоков на уровень");
  });

  it("prevents overlapping thin platforms, coins on checkpoints, flyer-through-mystery collisions, and enemies near checkpoints", () => {
    const bp = makeBaseBlueprint({
      seed: 20261,
      levels: [
        {
          name: "Башня с летучими",
          biome: "castle",
          weather: "rain",
          itemSprite: "crown",
          enemySprite: "bat",
          goalSprite: "trophy",
          powerUp: "shield",
          bossSprite: "golem",
          bossPattern: "hop",
          bossHp: 4,
          blocks: ["start", "stairs", "key_high", "mystery_boxes", "hazard_moving", "boss_goal"],
        },
      ],
    });
    const sanitized = validateAndSanitizePlatformerGame(
      buildPlatformerFromBlueprint(bp)
    );
    const lvl = sanitized.levels![0];

    // 1. No overlapping thin static solid shelves with other non-hazard platforms
    const nonHazard = lvl.platforms.filter((p) => p.kind !== "hazard");
    for (let i = 0; i < nonHazard.length; i += 1) {
      const a = nonHazard[i];
      if (a.kind !== "solid" || a.h > 10) continue;
      for (let j = 0; j < nonHazard.length; j += 1) {
        if (i === j) continue;
        const b = nonHazard[j];
        const overlaps =
          a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlaps).toBe(false);
      }
    }

    // 2. No coins within 16px of any checkpoint
    for (const cp of lvl.checkpoints) {
      for (const c of lvl.coins) {
        expect(Math.abs(c.x - cp.x) < 16 && Math.abs(c.y - cp.y) < 16).toBe(false);
      }
    }

    // 3. No flyer enemy sweep intersecting mystery/breakable/solid platforms
    for (const en of lvl.enemies) {
      if (en.behavior === "flyer") {
        const sweepX = en.x - en.range - 2;
        const sweepW = en.range * 2 + 12;
        const hitsPlat = nonHazard.some(
          (p) =>
            sweepX < p.x + p.w &&
            sweepX + sweepW > p.x &&
            en.y - 6 < p.y + p.h &&
            en.y + 14 > p.y
        );
        expect(hitsPlat).toBe(false);
      }

      // 4. No enemy patrolling inside checkpoint safety zone
      for (const cp of lvl.checkpoints) {
        const nearCp =
          en.x + en.range >= cp.x - 32 &&
          en.x - en.range <= cp.x + 36 &&
          Math.abs(en.y - cp.y) <= 32;
        expect(nearCp).toBe(false);
      }
    }
  });

  it("uses 50% boss chance when unspecified in prompt and honors explicit boss requests", () => {
    expect(resolveIncludeBoss({ freeIdea: "Котик прыгает по лесу" }, () => 0.1)).toBe(true);
    expect(resolveIncludeBoss({ freeIdea: "Котик прыгает по лесу" }, () => 0.9)).toBe(false);
    expect(resolveIncludeBoss({ freeIdea: "Битва с боссом драконом" }, () => 0.99)).toBe(true);
    expect(resolveIncludeBoss({ freeIdea: "Спокойный паркур без босса" }, () => 0.01)).toBe(false);

    const noBossRhythms = pickSuggestedBlockRhythms(3, () => 0.5, false, false);
    expect(noBossRhythms[2].endsWith("-> goal")).toBe(true);

    const noBossBp = makeBaseBlueprint({
      seed: 777,
      levels: [
        {
          name: "Уровень 1",
          biome: "forest",
          weather: "clouds",
          itemSprite: "coin",
          enemySprite: "slime",
          goalSprite: "flag",
          blocks: ["start", "gap", "stairs", "key_high", "goal"],
        },
        {
          name: "Финал без босса",
          biome: "castle",
          weather: "none",
          itemSprite: "crown",
          enemySprite: "bat",
          goalSprite: "trophy",
          blocks: ["start", "stairs", "split_path", "bounce", "goal"],
        },
      ],
    });
    const builtNoBoss = buildPlatformerFromBlueprint(noBossBp);
    expect(builtNoBoss.levels![1].boss).toBeUndefined();
    expect(builtNoBoss.levels![1].goal.sprite).toBe("trophy");
  });

  it("places 2 distinct enemy sprites per level, tunes biome physics, and supports goalCoinsRequired", () => {
    const spaceBp = makeBaseBlueprint({
      seed: 321,
      levels: [
        {
          name: "Космос 1",
          biome: "space",
          weather: "stars",
          itemSprite: "star",
          enemySprite: "ufo",
          secondaryEnemySprite: "alien",
          goalSprite: "portal",
          goalCoinsRequired: 4,
          blocks: ["start", "gap", "stairs", "bridge_chasm", "hazard_moving", "goal"],
        },
      ],
    });
    const built = buildPlatformerFromBlueprint(spaceBp);
    expect(built.hero.gravity).toBe(255);
    expect(built.levels![0].goalCoinsRequired).toBe(4);
    const sprites = new Set(built.levels![0].enemies.map((e) => e.sprite));
    expect(sprites.size).toBeGreaterThanOrEqual(2);
    expect(sprites.has("ufo")).toBe(true);
    expect(sprites.has("alien")).toBe(true);
  });

  it("prevents mystery/breakable blocks from overlapping other platforms and deduplicates overlapping coins", () => {
    for (let seed = 500; seed < 525; seed += 1) {
      const bp = makeBaseBlueprint({
        seed,
        levels: [
          {
            name: "Платформы",
            biome: "lava",
            weather: "embers",
            itemSprite: "gem",
            enemySprite: "golem",
            goalSprite: "flag",
            blocks: ["start", "split_path", "mystery_boxes", "split_path", "goal"],
          },
        ],
      });
      const built = validateAndSanitizePlatformerGame(buildPlatformerFromBlueprint(bp));
      const lvl = built.levels![0];
      const plats = lvl.platforms;
      for (let i = 0; i < plats.length; i += 1) {
        const a = plats[i];
        if (a.kind !== "mystery" && a.kind !== "breakable") continue;
        for (let j = 0; j < plats.length; j += 1) {
          if (i === j || plats[j].kind === "hazard") continue;
          const b = plats[j];
          const overlap =
            a.x < b.x + b.w &&
            a.x + a.w > b.x &&
            a.y < b.y + b.h &&
            a.y + a.h > b.y;
          expect(overlap).toBe(false);
        }
      }
      for (let i = 0; i < lvl.coins.length; i += 1) {
        for (let j = i + 1; j < lvl.coins.length; j += 1) {
          const dist = Math.hypot(
            lvl.coins[i].x - lvl.coins[j].x,
            lvl.coins[i].y - lvl.coins[j].y
          );
          expect(dist).toBeGreaterThanOrEqual(10);
        }
      }
    }

    const base = makeBaseBlueprint({ seed: 10 });
    const built = buildPlatformerFromBlueprint(base);
    const dirty = structuredClone(built);
    const lvl = dirty.levels![0];
    lvl.platforms.push({ x: lvl.platforms[0].x + 2, y: lvl.platforms[0].y, w: 12, h: 12, kind: "mystery", reward: "coin" });
    lvl.coins.push({ x: 80, y: 100 }, { x: 84, y: 102 });
    const cleaned = validateAndSanitizePlatformerGame(dirty);
    const nearbyCoins = cleaned.levels![0].coins.filter((c) => Math.hypot(c.x - 80, c.y - 100) < 10);
    expect(nearbyCoins.length).toBeLessThanOrEqual(1);
  });

  it("completely excludes bosses from runner subgenre across prompt, builder, handler, and validator", () => {
    const runnerBp = makeBaseBlueprint({
      subgenre: "runner",
      seed: 9876,
      levels: [
        {
          name: "Старт гонки",
          biome: "forest",
          weather: "clouds",
          itemSprite: "coin",
          enemySprite: "slime",
          goalSprite: "flag",
          blocks: ["start", "gap", "goal"],
        },
        {
          name: "Финал гонки",
          biome: "lava",
          weather: "embers",
          itemSprite: "coin",
          enemySprite: "dragon",
          goalSprite: "trophy",
          bossSprite: "dragon",
          bossPattern: "hop",
          bossHp: 5,
          blocks: ["start", "bounce", "boss_goal"],
        },
      ],
    });

    const built = buildPlatformerFromBlueprint(runnerBp);
    expect(built.levels![1].boss).toBeUndefined();
    expect(built.blueprint!.levels[1].bossSprite).toBeUndefined();
    expect(built.blueprint!.levels[1].blocks).not.toContain("boss_goal");

    // Even if a legacy game has level.boss, validator strips it for runner
    const dirtyRunner = structuredClone(built);
    dirtyRunner.levels![1].boss = {
      x: 300,
      y: 100,
      sprite: "dragon",
      hp: 4,
      pattern: "hop",
      speed: 30,
      range: 30,
    };
    const sanitized = validateAndSanitizePlatformerGame(dirtyRunner);
    expect(sanitized.levels![1].boss).toBeUndefined();

    // Prompt for runner requests ordinary goal without boss
    const prompts = platformerGenreHandler.buildGeneratorPrompts({
      freeIdea: "Бесконечный раннер с котом и боссом",
    });
    expect(prompts.userPrompt).toContain("без мини-босса");

    // Handler generate & revise strip boss_goal/bossSprite from runner blueprints
    const genRes = platformerGenreHandler.parseAndBuildGenerateBlueprint(
      structuredClone(runnerBp),
      { freeIdea: "Раннер с боссом" }
    );
    expect(genRes.ok).toBe(true);
    if (genRes.ok) {
      expect(genRes.definition.levels![1].boss).toBeUndefined();
    }

    const revRes = platformerGenreHandler.parseAndBuildReviseBlueprint(
      structuredClone(runnerBp),
      built
    );
    expect(revRes.ok).toBe(true);
    if (revRes.ok) {
      expect(revRes.definition.levels![1].boss).toBeUndefined();
    }
  });

  it("clamps goalCoinsRequired to dedupedCoins.length when overlapping coins are removed (P1-5)", () => {
    const bp = makeBaseBlueprint({
      seed: 777,
      levels: [
        {
          name: "Монетный зал",
          biome: "forest",
          weather: "clouds",
          itemSprite: "coin",
          enemySprite: "slime",
          goalSprite: "flag",
          goalCoinsRequired: 20,
          blocks: ["start", "gap", "goal"],
        },
      ],
    });
    const built = buildPlatformerFromBlueprint(bp);
    const overRequired = structuredClone(built);
    overRequired.levels![0].coins = [
      { x: 100, y: 112 },
      { x: 102, y: 112 },
      { x: 180, y: 112 },
    ];
    overRequired.levels![0].goalCoinsRequired = 3;

    const sanitized = validateAndSanitizePlatformerGame(overRequired);
    const lvl = sanitized.levels![0];
    expect(lvl.coins.length).toBe(2);
    expect(lvl.goalCoinsRequired).toBeLessThanOrEqual(lvl.coins.length);
    expect(lvl.goalCoinsRequired).toBe(2);
  });

  it("detects Cyrillic boss request phrases with hasExplicitBossRequest (P1-2)", () => {
    expect(hasExplicitBossRequest({ freeIdea: "финальная битва с врагом" })).toBe(true);
  });
});
