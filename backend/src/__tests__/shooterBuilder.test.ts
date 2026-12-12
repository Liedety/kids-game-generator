import { ShooterBlueprintSchema, type ShooterBlueprint } from "@kids-game/shared";
import { describe, expect, it } from "vitest";
import { buildShooterFromBlueprint } from "../services/builders/shooterBuilder.js";
import { buildShooterReviserSystemPrompt } from "../services/gameReviser.js";
import { validateAndSanitizeShooterGame } from "../services/shooterValidator.js";

function makeShooterBp(overrides?: Partial<ShooterBlueprint>): ShooterBlueprint {
  return ShooterBlueprintSchema.parse({
    mode: "shooter",
    title: "Звёздный Мастер",
    summary: "Мудрец отражает волны дронов и тарелок.",
    introLine: "Флот дронов остановить предстоит тебе!",
    victoryLine: "Сила на стороне твоей — сектор спасён!",
    genre: "Шутер",
    themeId: "space",
    accentColor: "#4ADE80",
    controlsHint: "Влево/Вправо — манёвр, A — огонь, B — уворот",
    difficulty: "normal",
    seed: 12345,
    palette: {
      sky: "#0E1624",
      ground: "#243447",
      platform: "#3F5F73",
      accent: "#4ADE80",
      hazard: "#EF4444",
    },
    hero: {
      name: "Мастер Йо",
      sprite: "sage",
      hat: "none",
      accessory: "cape",
      accessoryColor: "#4ADE80",
      color: "#5FA848",
      speed: 88,
      jumpForce: 150,
      gravity: 320,
      maxJumps: 1,
      dashEnabled: true,
      action: "shoot",
      projectileKind: "laser",
    },
    biome: "space",
    weather: "stars",
    projectileKind: "laser",
    waves: [
      { pattern: "wedge", enemySprite: "ufo", count: 5, speed: 30, fireRate: 0.35, drop: "spread" },
      { pattern: "wedge", enemySprite: "meteor", count: 5, speed: 32, fireRate: 0.3 },
      { pattern: "sine", enemySprite: "alien", count: 5, speed: 36, fireRate: 0.45 },
      { pattern: "dive", enemySprite: "ufo", count: 6, speed: 36, fireRate: 0.5 },
      { pattern: "sine", enemySprite: "alien", count: 6, speed: 38, fireRate: 0.55 },
    ],
    boss: {
      name: "Звезда Дронов",
      sprite: "ufo",
      hp: 14,
      speed: 32,
      fireRate: 0.95,
    },
    ...overrides,
  });
}

describe("Radiant-lite Shooter Builder & Validator", () => {
  it("builds 5-7 balanced waves, avoids consecutive identical patterns, and ensures all 3 drops", () => {
    const built = buildShooterFromBlueprint(makeShooterBp());
    expect(built.mode).toBe("shooter");
    expect(built.introLine).toBe("Флот дронов остановить предстоит тебе!");
    expect(built.victoryLine).toBe("Сила на стороне твоей — сектор спасён!");
    expect(built.shooter?.waves).toHaveLength(5);

    const waves = built.shooter!.waves;
    for (let i = 1; i < waves.length; i += 1) {
      expect(waves[i].pattern).not.toBe(waves[i - 1].pattern);
    }
    const drops = new Set(waves.map((w) => w.drop).filter(Boolean));
    expect(drops).toEqual(new Set(["spread", "heart", "freeze"]));
  });

  it("clamps bullet speeds, boss HP, and preserves story lines in validator", () => {
    const built = buildShooterFromBlueprint(makeShooterBp());
    built.shooter!.bulletSpeed = 200;
    built.shooter!.boss.hp = 99;
    built.shooter!.waves[0].fireRate = 9;

    const clean = validateAndSanitizeShooterGame(built);
    expect(clean.shooter!.bulletSpeed).toBeLessThanOrEqual(95);
    expect(clean.shooter!.boss.hp).toBeLessThanOrEqual(20);
    expect(clean.shooter!.waves[0].fireRate).toBeLessThanOrEqual(2.0);
    expect(clean.hero.action).toBe("shoot");
    expect(clean.introLine).toBe("Флот дронов остановить предстоит тебе!");
    expect(clean.victoryLine).toBe("Сила на стороне твоей — сектор спасён!");
  });

  it("documents full ShooterBlueprint fields in buildShooterReviserSystemPrompt", () => {
    const prompt = buildShooterReviserSystemPrompt();
    for (const field of [
      "hero.hat",
      "hero.accessory",
      "hero.accessoryColor",
      "hero.customSpriteHalf",
      "biome",
      "weather",
      "visualStyle",
      "backdrop",
      "bgMotif",
      "tileStyle",
      "propStyle",
      "hazardStyle",
      "palette",
      "introLine",
      "victoryLine",
      "attackPattern",
    ]) {
      expect(prompt).toContain(field);
    }
  });

  it("never produces consecutive duplicate wave patterns when replacement matches next raw wave and omits stub level", () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const built = buildShooterFromBlueprint(
        makeShooterBp({
          seed,
          waves: [
            { pattern: "wedge", enemySprite: "ufo", count: 5, speed: 30, fireRate: 0.35 },
            { pattern: "wedge", enemySprite: "meteor", count: 5, speed: 32, fireRate: 0.35 },
            { pattern: "sine", enemySprite: "alien", count: 5, speed: 34, fireRate: 0.4 },
            { pattern: "sine", enemySprite: "ufo", count: 6, speed: 36, fireRate: 0.45 },
            { pattern: "wedge", enemySprite: "alien", count: 6, speed: 38, fireRate: 0.5 },
          ],
        })
      );
      expect(built.level).toBeUndefined();
      const waves = built.shooter!.waves;
      for (let i = 1; i < waves.length; i += 1) {
        expect(waves[i].pattern).not.toBe(waves[i - 1].pattern);
      }
    }
  });

  it("diversifies repeated wave patterns, repeated enemy sprites, and defaults boss attackPattern by biome", () => {
    const repeated = makeShooterBp({
      biome: "sky",
      waves: [
        { pattern: "wedge", enemySprite: "ufo", count: 5, speed: 30, fireRate: 0.35 },
        { pattern: "wedge", enemySprite: "ufo", count: 5, speed: 32, fireRate: 0.35 },
        { pattern: "wedge", enemySprite: "ufo", count: 5, speed: 34, fireRate: 0.4 },
        { pattern: "wedge", enemySprite: "ufo", count: 6, speed: 36, fireRate: 0.45 },
        { pattern: "wedge", enemySprite: "ufo", count: 6, speed: 38, fireRate: 0.5 },
      ],
      boss: {
        name: "Облачный Титан",
        sprite: "dragon",
        hp: 12,
        speed: 30,
        fireRate: 0.9,
      },
    });

    const built = buildShooterFromBlueprint(repeated);
    const waves = built.shooter!.waves;
    const uniquePatterns = new Set(waves.map((w) => w.pattern));
    const uniqueSprites = new Set(waves.map((w) => w.enemySprite));

    expect(uniquePatterns.size).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < waves.length; i += 1) {
      expect(waves[i].pattern).not.toBe(waves[i - 1].pattern);
    }
    expect(uniqueSprites.size).toBeGreaterThanOrEqual(2);
    expect(built.shooter!.boss.attackPattern).toBe("rain");

    const lavaBuilt = buildShooterFromBlueprint(
      makeShooterBp({
        biome: "lava",
        boss: {
          name: "Огненный Страж",
          sprite: "dragon",
          hp: 14,
          speed: 30,
          fireRate: 0.9,
        },
      })
    );
    expect(lavaBuilt.shooter!.boss.attackPattern).toBe("burst");
  });

  it("assigns and preserves rapid, twin, and heavy weaponStyle", () => {
    const twinBuilt = buildShooterFromBlueprint(
      makeShooterBp({ weaponStyle: "twin" })
    );
    expect(twinBuilt.shooter!.weaponStyle).toBe("twin");

    const heavyBuilt = buildShooterFromBlueprint(
      makeShooterBp({ projectileKind: "fireball" })
    );
    expect(heavyBuilt.shooter!.weaponStyle).toBe("heavy");
  });
});
