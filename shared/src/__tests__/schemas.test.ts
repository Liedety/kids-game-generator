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
  it("validates all 3 SAMPLE_GAMES against GameDefinitionSchema without emojis", () => {
    expect(SAMPLE_GAMES).toHaveLength(3);
    const modes = new Set<string>();

    for (const sample of SAMPLE_GAMES) {
      const parsed = GameDefinitionSchema.parse(sample);
      modes.add(parsed.mode);
      expect(EMOJI_REGEX.test(JSON.stringify(parsed))).toBe(false);
    }

    expect(modes).toEqual(new Set(["platformer", "topdown", "arcade"]));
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

  it("rejects invalid game mode, empty levels, >3 levels, and bad hex color", () => {
    const base = structuredClone(SAMPLE_GAMES[0]);

    expect(() =>
      GameDefinitionSchema.parse({ ...base, mode: "unknown_mode" })
    ).toThrow();

    expect(() =>
      GameDefinitionSchema.parse({ ...base, levels: [] })
    ).toThrow();

    if (base.mode === "platformer") {
      expect(() =>
        GameDefinitionSchema.parse({
          ...base,
          levels: [
            base.levels[0],
            base.levels[0],
            base.levels[0],
            base.levels[0],
          ],
        })
      ).toThrow();
    }

    expect(() =>
      GameDefinitionSchema.parse({
        ...base,
        hero: { ...base.hero, color: "not-a-hex" },
      })
    ).toThrow();
  });
});
