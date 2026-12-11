import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  GameDefinitionSchema,
  SAMPLE_GAMES,
  ThemeConfigSchema,
} from "../index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const THEMES_DIR = path.resolve(__dirname, "../../../config/themes");

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe("@kids-game/shared schemas & fixtures", () => {
  it("validates all 4 HTML5 SAMPLE_GAMES without emojis and with valid JS scripts", () => {
    expect(SAMPLE_GAMES).toHaveLength(4);
    const coverArts = new Set<string>();

    for (const sample of SAMPLE_GAMES) {
      const parsed = GameDefinitionSchema.parse(sample);
      expect(parsed.mode).toBe("html5");
      if (parsed.coverArt) coverArts.add(parsed.coverArt);
      expect(EMOJI_REGEX.test(JSON.stringify(parsed))).toBe(false);

      const scriptMatch = parsed.htmlCode.match(/<script>([\s\S]*?)<\/script>/);
      expect(scriptMatch).toBeTruthy();
      expect(() => new Function(scriptMatch![1])).not.toThrow();
    }

    expect(coverArts).toEqual(new Set(["catPizza", "dino", "tower", "castle"]));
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

  it("rejects invalid game mode, too-short htmlCode, and bad hex color", () => {
    const base = structuredClone(SAMPLE_GAMES[0]);

    expect(() =>
      GameDefinitionSchema.parse({ ...base, mode: "platformer" })
    ).toThrow();

    expect(() =>
      GameDefinitionSchema.parse({ ...base, htmlCode: "<p>short</p>" })
    ).toThrow();

    expect(() =>
      GameDefinitionSchema.parse({
        ...base,
        accentColor: "not-a-hex",
      })
    ).toThrow();
  });
});
