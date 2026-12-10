import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ThemesResponseSchema } from "@kids-game/shared";
import { buildApp } from "../app.js";
import { createThemeLoader, loadThemes } from "../services/themeLoader.js";

describe("themeLoader & GET /api/themes (ФТ-7)", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("loads and validates all default config/themes/*.json files without emojis", () => {
    const themes = loadThemes();
    expect(themes.length).toBeGreaterThanOrEqual(4);
    expect(themes.map((t) => t.id)).toEqual(
      expect.arrayContaining(["space", "magic-forest", "detectives", "pirates"])
    );
  });

  it("serves GET /api/themes matching ThemesResponseSchema", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const res = await app.inject({
        method: "GET",
        url: "/api/themes",
      });
      expect(res.statusCode).toBe(200);
      const parsed = ThemesResponseSchema.parse(res.json());
      expect(parsed.themes.length).toBeGreaterThanOrEqual(4);
    } finally {
      await app.close();
    }
  });

  it("dynamically picks up newly added JSON theme files in themesDir", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kids-themes-"));
    tempDirs.push(dir);

    const baseTheme = loadThemes()[0];
    fs.writeFileSync(
      path.join(dir, "space.json"),
      JSON.stringify(baseTheme),
      "utf-8"
    );

    const loader = createThemeLoader(dir);
    expect(loader.getThemes()).toHaveLength(1);

    const dinoTheme = {
      ...baseTheme,
      id: "dino-park",
      title: "Динопарк",
      description: "Мир добрых динозавров и древних кристаллов.",
      icon: "Flame",
    };
    fs.writeFileSync(
      path.join(dir, "dino-park.json"),
      JSON.stringify(dinoTheme),
      "utf-8"
    );

    const updated = loader.getThemes();
    expect(updated).toHaveLength(2);
    expect(loader.getThemeById("dino-park")?.title).toBe("Динопарк");
  });

  it("rejects theme files containing emojis", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kids-themes-bad-"));
    tempDirs.push(dir);

    const baseTheme = loadThemes()[0];
    fs.writeFileSync(
      path.join(dir, "bad.json"),
      JSON.stringify({ ...baseTheme, title: "Космос 🚀" }),
      "utf-8"
    );

    expect(() => createThemeLoader(dir)).toThrow(/emoji/i);
  });
});
