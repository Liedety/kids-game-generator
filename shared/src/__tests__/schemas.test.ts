import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BIOME_TYPES,
  BOSS_PATTERNS,
  ENEMY_SPRITES,
  expandCustomSpriteHalf,
  GameDefinitionSchema,
  getGameLevels,
  GOAL_SPRITES,
  HERO_ACCESSORY_TYPES,
  HERO_ACTIONS,
  HERO_HAT_TYPES,
  HERO_SPRITES,
  HeroDefSchema,
  ITEM_SPRITES,
  normalizeCustomSpriteHalf,
  PLATFORMER_SUBGENRES,
  POWERUP_TYPES,
  PROJECTILE_KINDS,
  resolveVisualStyle,
  SAMPLE_GAMES,
  ThemeConfigSchema,
  VisualStyleSchema,
  WEATHER_TYPES,
} from "../index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const THEMES_DIR = path.resolve(__dirname, "../../../config/themes");

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe("@kids-game/shared schemas & fixtures", () => {
  it("validates all 9 SAMPLE_GAMES (7 platformer + 2 shooter) without emojis", () => {
    expect(SAMPLE_GAMES).toHaveLength(9);
    const coverArts = new Set<string>();
    const subgenres = new Set<string>();
    const modes = new Set<string>();

    for (const sample of SAMPLE_GAMES) {
      const parsed = GameDefinitionSchema.parse(sample);
      modes.add(parsed.mode);
      subgenres.add(parsed.subgenre);
      if (parsed.coverArt) coverArts.add(parsed.coverArt);
      if (parsed.mode === "platformer") {
        expect(parsed.level.platforms.length).toBeGreaterThanOrEqual(5);
      } else {
        expect(parsed.shooter?.waves.length).toBeGreaterThanOrEqual(5);
        expect(parsed.shooter?.boss).toBeDefined();
      }
      expect(parsed.introLine).toBeTruthy();
      expect(parsed.victoryLine).toBeTruthy();
      expect(EMOJI_REGEX.test(JSON.stringify(parsed))).toBe(false);
    }

    expect(modes).toEqual(new Set(["platformer", "shooter"]));
    expect(coverArts).toEqual(new Set(["catPizza", "dino", "tower", "castle"]));
    expect(subgenres).toEqual(new Set(PLATFORMER_SUBGENRES));
  });

  it("validates all config/themes/*.json files against ThemeConfigSchema without emojis", () => {
    const files = fs
      .readdirSync(THEMES_DIR)
      .filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThanOrEqual(4);

    for (const file of files) {
      const raw = JSON.parse(
        fs.readFileSync(path.join(THEMES_DIR, file), "utf-8")
      );
      const parsed = ThemeConfigSchema.parse(raw);
      expect(parsed.id).toBe(path.basename(file, ".json"));
      expect(EMOJI_REGEX.test(JSON.stringify(parsed))).toBe(false);
    }
  });

  it("rejects legacy html5 mode, empty platforms, and bad hex color", () => {
    const base = structuredClone(SAMPLE_GAMES[0]);

    expect(() =>
      GameDefinitionSchema.parse({ ...base, mode: "html5" })
    ).toThrow();

    expect(() =>
      GameDefinitionSchema.parse({
        ...base,
        level: { ...base.level, platforms: [] },
      })
    ).toThrow();

    expect(() =>
      GameDefinitionSchema.parse({
        ...base,
        accentColor: "not-a-hex",
      })
    ).toThrow();
  });

  it("verifies all 4 upgraded SAMPLE_GAMES have 3 levels covering biomes, weather, keys, switches, power-ups, shoot, and boss", () => {
    const biomes = new Set<string>();
    const weathers = new Set<string>();
    const powerUps = new Set<string>();
    const actions = new Set<string>();
    let totalKeys = 0;
    let totalSwitches = 0;
    let totalBosses = 0;

    for (const sample of SAMPLE_GAMES.filter((g) => g.mode === "platformer")) {
      const parsed = GameDefinitionSchema.parse(sample);
      const levels = getGameLevels(parsed);
      expect(levels).toHaveLength(3);
      actions.add(parsed.hero.action ?? "dash");

      for (const lvl of levels) {
        if (lvl.biome) biomes.add(lvl.biome);
        if (lvl.weather) weathers.add(lvl.weather);
        totalKeys += lvl.keys?.length ?? 0;
        totalSwitches += lvl.switches?.length ?? 0;
        for (const pu of lvl.powerUps ?? []) powerUps.add(pu.kind);
        if (lvl.boss) totalBosses += 1;
      }
      expect(levels[2].boss).toBeDefined();
    }

    expect(biomes.size).toBe(BIOME_TYPES.length);
    expect(weathers).toEqual(new Set(["clouds", "rain", "stars", "embers", "snow", "none"]));
    expect(powerUps).toEqual(new Set(POWERUP_TYPES));
    expect(actions).toEqual(new Set(HERO_ACTIONS));
    expect(totalKeys).toBeGreaterThanOrEqual(4);
    expect(totalSwitches).toBeGreaterThanOrEqual(4);
    expect(totalBosses).toBe(7);
  });

  it("supports legacy single-level games and levels-only multi-level input via getGameLevels", () => {
    const legacy = structuredClone(SAMPLE_GAMES[0]) as Record<string, unknown>;
    delete legacy.levels;
    const legacyHero = legacy.hero as Record<string, unknown>;
    delete legacyHero.action;
    delete legacyHero.projectileKind;

    const parsedLegacy = GameDefinitionSchema.parse(legacy);
    expect(parsedLegacy.levels).toBeUndefined();
    expect(getGameLevels(parsedLegacy)).toHaveLength(1);
    expect(getGameLevels(parsedLegacy)[0]).toEqual(parsedLegacy.level);

    const levelsOnly = structuredClone(SAMPLE_GAMES[1]) as Record<string, unknown>;
    delete levelsOnly.level;
    const parsedMulti = GameDefinitionSchema.parse(levelsOnly);
    expect(parsedMulti.level).toEqual(parsedMulti.levels?.[0]);
    expect(getGameLevels(parsedMulti)).toHaveLength(3);
  });

  it("exposes all expanded v2 sprite, biome, weather, power-up, projectile, and boss enums", () => {
    expect(HERO_SPRITES).toEqual(expect.arrayContaining(["ninja", "penguin", "bunny", "dragon_kid"]));
    expect(ENEMY_SPRITES).toEqual(expect.arrayContaining(["bat", "snowman", "golem", "bee"]));
    expect(ITEM_SPRITES).toEqual(expect.arrayContaining(["gem", "heart", "apple", "crown"]));
    expect(GOAL_SPRITES).toEqual(expect.arrayContaining(["trophy", "crown_gate"]));
    expect(BIOME_TYPES).toHaveLength(8);
    expect(WEATHER_TYPES).toHaveLength(6);
    expect(POWERUP_TYPES).toHaveLength(4);
    expect(PROJECTILE_KINDS).toHaveLength(4);
    expect(BOSS_PATTERNS).toHaveLength(3);
  });

  it("resolves modular visualStyle defaults for all biomes and supports partial overrides", () => {
    expect(ITEM_SPRITES).toEqual(
      expect.arrayContaining(["book", "bell", "potion", "gear", "candy"])
    );

    for (const biome of BIOME_TYPES) {
      const resolved = resolveVisualStyle(biome);
      expect(resolved.backdrop).toBeTruthy();
      expect(resolved.bgMotif).toBeTruthy();
      expect(resolved.tileStyle).toBeTruthy();
      expect(resolved.propStyle).toBeTruthy();
      expect(resolved.hazardStyle).toBeTruthy();
    }

    const school = VisualStyleSchema.parse({
      backdrop: "indoor_wall",
      bgMotif: "chalkboard_windows",
      tileStyle: "wood_desk",
      propStyle: "books_chalk",
      hazardStyle: "tacks",
    });
    expect(resolveVisualStyle("forest", school)).toEqual(school);

    const partial = resolveVisualStyle("castle", { bgMotif: "bookshelves" });
    expect(partial.backdrop).toBe("sky_night");
    expect(partial.bgMotif).toBe("bookshelves");
    expect(partial.tileStyle).toBe("stone");
  });

  it("validates expanded sprite catalog, hero gear fields, and customSpriteHalf normalization", () => {
    expect(HERO_SPRITES).toEqual(
      expect.arrayContaining(["capybara", "unicorn", "panda", "dog", "frog", "shark", "sage"])
    );
    expect(ENEMY_SPRITES).toEqual(
      expect.arrayContaining(["alien", "skeleton", "pumpkin", "shark_bot"])
    );
    expect(ITEM_SPRITES).toEqual(
      expect.arrayContaining(["burger", "donut", "backpack"])
    );
    expect(HERO_HAT_TYPES).toHaveLength(9);
    expect(HERO_ACCESSORY_TYPES).toHaveLength(7);

    const validHalf = [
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
    const normalized = normalizeCustomSpriteHalf(validHalf);
    expect(normalized).toEqual(validHalf);
    const expanded = expandCustomSpriteHalf(normalized!);
    expect(expanded).toHaveLength(12);
    expect(expanded.every((row) => row.length === 12)).toBe(true);
    expect(expanded[2]).toBe(".###EWWE###.");

    // Rejects wrong row count, wrong length, bad chars, too sparse (<20%), too dense (>80%)
    expect(normalizeCustomSpriteHalf(validHalf.slice(0, 11))).toBeUndefined();
    expect(normalizeCustomSpriteHalf(["12345", ...validHalf.slice(1)])).toBeUndefined();
    expect(normalizeCustomSpriteHalf(["12345X", ...validHalf.slice(1)])).toBeUndefined();
    expect(normalizeCustomSpriteHalf(Array(12).fill("......"))).toBeUndefined();
    expect(normalizeCustomSpriteHalf(Array(12).fill("111111"))).toBeUndefined();

    const parsedHero = HeroDefSchema.parse({
      name: "Капи",
      sprite: "capybara",
      hat: "crown",
      accessory: "cape",
      accessoryColor: "#C9483B",
      customSpriteHalf: validHalf,
    });
    expect(parsedHero.hat).toBe("crown");
    expect(parsedHero.accessory).toBe("cape");
  });
});
