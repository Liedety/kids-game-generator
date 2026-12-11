import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  GameDefinitionSchema,
  PLATFORMER_SUBGENRES,
  SAMPLE_GAMES,
  ThemeConfigSchema,
} from "../index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const THEMES_DIR = path.resolve(__dirname, "../../../config/themes");

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe("@kids-game/shared schemas & fixtures", () => {
  it("validates all 4 platformer SAMPLE_GAMES covering all subgenres without emojis", () => {
    expect(SAMPLE_GAMES).toHaveLength(4);
    const coverArts = new Set<string>();
    const subgenres = new Set<string>();

    for (const sample of SAMPLE_GAMES) {
      const parsed = GameDefinitionSchema.parse(sample);
      expect(parsed.mode).toBe("platformer");
      subgenres.add(parsed.subgenre);
      if (parsed.coverArt) coverArts.add(parsed.coverArt);
      expect(parsed.level.platforms.length).toBeGreaterThanOrEqual(5);
      expect(EMOJI_REGEX.test(JSON.stringify(parsed))).toBe(false);
    }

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
});
