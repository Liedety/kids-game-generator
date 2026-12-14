import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BIOME_TYPES,
  BOSS_PATTERNS,
  EMOJI_REGEX,
  ENEMY_SPRITES,
  expandCustomSpriteHalf,
  GameDefinitionSchema,
  GenerationMetaSchema,
  GOAL_SPRITES,
  hasEmoji,
  HERO_ACCESSORY_TYPES,
  HERO_ACTIONS,
  HERO_HAT_TYPES,
  HERO_SPRITES,
  HeroDefSchema,
  ITEM_SPRITES,
  normalizeCustomSpriteHalf,
  POWERUP_TYPES,
  PROJECTILE_KINDS,
  resolveVisualStyle,
  SAMPLE_GAME_ENTRIES,
  SAMPLE_GAMES,
  sanitizeStickerSvg,
  STICKER_BOSS_PATTERNS,
  StickerBossSchema,
  StickerGameDefSchema,
  stripEmojis,
  stripEmojisDeep,
  ThemeConfigSchema,
  VisualStyleSchema,
  WEATHER_TYPES,
} from "../index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const THEMES_DIR = path.resolve(__dirname, "../../../config/themes");
const TRENDS_FILE = path.resolve(__dirname, "../../../config/trends/characters.json");

describe("@kids-game/shared schemas & fixtures", () => {
  it("validates all 6 sticker platformer SAMPLE_GAMES without emojis", () => {
    expect(SAMPLE_GAMES).toHaveLength(6);
    const archetypes = new Set<string>();
    const abilities = new Set<string>();

    for (const sample of SAMPLE_GAMES) {
      const parsed = GameDefinitionSchema.parse(sample);
      expect(parsed.mode).toBe("platformer");
      expect(parsed.stickerPlatformer).toBeDefined();
      const sp = StickerGameDefSchema.parse(parsed.stickerPlatformer);
      expect(sp.acts).toHaveLength(3);
      abilities.add(sp.ability);
      for (const act of sp.acts) {
        archetypes.add(act.archetype);
        expect(act.platforms.length).toBeGreaterThanOrEqual(
          act.archetype === "boss" ? 1 : 3
        );
      }
      expect(parsed.introLine).toBeTruthy();
      expect(parsed.victoryLine).toBeTruthy();
      expect(EMOJI_REGEX.test(JSON.stringify(parsed))).toBe(false);
    }

    expect(abilities).toEqual(new Set(["double_jump", "dash", "shoot"]));
    expect(archetypes).toEqual(new Set(["run", "tower", "obby", "boss"]));

    // All 5 revamped boss archetypes are represented across starter games with 8 HP
    expect(STICKER_BOSS_PATTERNS).toEqual(["hop", "charge", "shoot", "swoop", "laser"]);
    const starterBossPatterns = new Set<string>();
    for (const sample of SAMPLE_GAMES) {
      for (const act of sample.stickerPlatformer!.acts) {
        if (act.boss) {
          starterBossPatterns.add(act.boss.pattern);
          expect(act.boss.hp).toBe(8);
        }
      }
    }
    expect(starterBossPatterns).toEqual(new Set(STICKER_BOSS_PATTERNS));

    // Backward-compatible boss schema: accepts legacy HP 3..10 and defaults to 8
    expect(StickerBossSchema.parse({ name: "Старый Босс", x: 600, y: 340, hp: 3, pattern: "hop" }).hp).toBe(3);
    expect(StickerBossSchema.parse({ name: "Шторм", x: 600, y: 340, pattern: "laser" }).hp).toBe(8);
  });

  it("ensures regenerated SAMPLE_GAMES have sanitized sprites, bossSvg, parkour Acts 2-3, and zero boss pillars", () => {
    for (const entry of SAMPLE_GAME_ENTRIES) {
      const sp = entry.definition.stickerPlatformer!;
      const svgs = [
        sp.sprites.heroSvg,
        sp.sprites.enemySvg,
        sp.sprites.itemSvg,
        sp.sprites.goalSvg,
        ...(sp.sprites.bossSvg ? [sp.sprites.bossSvg] : []),
      ];
      for (const svg of svgs) {
        expect(sanitizeStickerSvg(svg).ok).toBe(true);
      }

      const hasBossAct = sp.acts.some((a) => a.archetype === "boss");
      if (hasBossAct) {
        expect(sp.sprites.bossSvg).toBeTruthy();
      }

      for (const act of sp.acts) {
        if (act.archetype === "boss") {
          expect(act.platforms).toHaveLength(1);
          expect(act.hazards).toHaveLength(0);
          expect(act.updrafts ?? []).toHaveLength(0);
          expect(act.meteors).toBeFalsy();
        } else if (act.index >= 1) {
          expect(act.platforms.some((p) => p.kind === "solid" && p.h >= 60 && p.w <= 130)).toBe(true);
          expect(act.platforms.some((p) => p.kind === "breakable")).toBe(true);
          expect(act.platforms.some((p) => p.kind === "boost")).toBe(true);
          expect(act.platforms.some((p) => p.kind === "bounce")).toBe(true);
        }
      }
    }
  });

  it("validates all config/themes/*.json and config/trends/characters.json without emojis", () => {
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

    const trendsRaw = JSON.parse(fs.readFileSync(TRENDS_FILE, "utf-8")) as {
      characters: Array<{ id: string; aliases: string[]; displayName: string; cartoonSafeBrief: string }>;
    };
    expect(trendsRaw.characters.length).toBeGreaterThanOrEqual(20);
    expect(EMOJI_REGEX.test(JSON.stringify(trendsRaw))).toBe(false);
  });

  it("rejects legacy html5 mode, missing platformer payload, and bad hex color", () => {
    const base = structuredClone(SAMPLE_GAMES[0]);

    expect(() =>
      GameDefinitionSchema.parse({ ...base, mode: "html5" })
    ).toThrow();

    expect(() =>
      GameDefinitionSchema.parse({
        ...base,
        stickerPlatformer: undefined,
        level: undefined,
        levels: undefined,
      })
    ).toThrow();

    expect(() =>
      GameDefinitionSchema.parse({
        ...base,
        accentColor: "not-a-hex",
      })
    ).toThrow();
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

  it("resolves modular visualStyle defaults for all biomes", () => {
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
  });

  it("validates customSpriteHalf normalization and stripEmojisDeep", () => {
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
    expect(expanded[2]).toBe(".###EWWE###.");

    const parsedHero = HeroDefSchema.parse({
      name: "Капи",
      sprite: "capybara",
      hat: "crown",
      accessory: "cape",
      accessoryColor: "#C9483B",
      customSpriteHalf: validHalf,
    });
    expect(parsedHero.hat).toBe("crown");

    const ids = SAMPLE_GAME_ENTRIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);

    expect(hasEmoji("Привет \u{23F0} мир")).toBe(true);
    expect(stripEmojis("Привет \u{1F680} \u{23F0} мир")).toBe("Привет мир");
    expect(
      stripEmojisDeep({
        title: "Игра \u{1F680}",
        accentColor: "#D9A414",
        nested: ["Тест \u{2600}\u{FE0F}"],
      })
    ).toEqual({
      title: "Игра",
      accentColor: "#D9A414",
      nested: ["Тест"],
    });
  });

  it("validates GenerationMetaSchema on GameDefinitionSchema", () => {
    const meta = GenerationMetaSchema.parse({
      route: {
        mode: "platformer",
        source: "default",
        confidence: 1,
        reason: "Единый стикер-платформер",
        freeModeEnabled: false,
      },
      status: "llm",
      retries: 0,
      validationMs: 12,
    });

    const parsed = GameDefinitionSchema.parse({
      ...structuredClone(SAMPLE_GAMES[0]),
      generationMeta: meta,
    });
    expect(parsed.generationMeta?.route?.mode).toBe("platformer");
  });
});
