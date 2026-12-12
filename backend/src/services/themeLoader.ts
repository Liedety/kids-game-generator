import fs from "node:fs";
import path from "node:path";
import { ThemeConfigSchema, type ThemeConfig } from "@kids-game/shared";
import { REPO_ROOT } from "../config.js";

export const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

export interface ThemeLoader {
  getThemes(): ThemeConfig[];
  getThemeById(id: string): ThemeConfig | undefined;
}

const DEFAULT_THEMES_DIR = path.join(REPO_ROOT, "config", "themes");

export function loadThemes(themesDir = DEFAULT_THEMES_DIR): ThemeConfig[] {
  if (!fs.existsSync(themesDir)) {
    throw new Error(`Themes directory does not exist: ${themesDir}`);
  }

  const files = fs
    .readdirSync(themesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const themes: ThemeConfig[] = [];
  const seenIds = new Set<string>();

  for (const file of files) {
    const fullPath = path.join(themesDir, file);
    const rawText = fs.readFileSync(fullPath, "utf-8");
    const parsedJson: unknown = JSON.parse(rawText);
    const theme = ThemeConfigSchema.parse(parsedJson);

    if (EMOJI_REGEX.test(JSON.stringify(theme))) {
      throw new Error(`Theme file ${file} must not contain emojis`);
    }

    if (seenIds.has(theme.id)) {
      throw new Error(`Duplicate theme id "${theme.id}" in ${file}`);
    }
    seenIds.add(theme.id);
    themes.push(theme);
  }

  return themes;
}

function computeThemesSignature(themesDir: string): string {
  if (!fs.existsSync(themesDir)) {
    throw new Error(`Themes directory does not exist: ${themesDir}`);
  }

  const files = fs
    .readdirSync(themesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const parts: string[] = [];
  for (const name of files) {
    const st = fs.statSync(path.join(themesDir, name));
    parts.push(`${name}:${st.size}:${st.mtimeMs}:${st.ctimeMs}`);
  }
  return parts.join("|");
}

export function createThemeLoader(themesDir = DEFAULT_THEMES_DIR): ThemeLoader {
  // Validate themes on startup so misconfigured JSON files fail fast.
  let cachedSignature = computeThemesSignature(themesDir);
  let cachedThemes = loadThemes(themesDir);

  const ensureFresh = (): ThemeConfig[] => {
    const nextSignature = computeThemesSignature(themesDir);
    if (nextSignature !== cachedSignature) {
      cachedThemes = loadThemes(themesDir);
      cachedSignature = nextSignature;
    }
    return cachedThemes;
  };

  return {
    getThemes(): ThemeConfig[] {
      return ensureFresh();
    },
    getThemeById(id: string): ThemeConfig | undefined {
      return ensureFresh().find((theme) => theme.id === id);
    },
  };
}
