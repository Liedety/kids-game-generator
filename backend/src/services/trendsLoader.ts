import fs from "node:fs";
import path from "node:path";
import type { StickerAbility, StickerBiome, StickerHeroPresetId } from "@kids-game/shared";
import { REPO_ROOT } from "../config.js";

export interface TrendCharacterEntry {
  id: string;
  aliases: string[];
  displayName: string;
  cartoonSafeBrief: string;
  suggestedAbility?: StickerAbility;
  suggestedBiome?: StickerBiome;
  exactPresetId?: StickerHeroPresetId;
  fallbackHeroId?: StickerHeroPresetId;
}

interface TrendsFilePayload {
  version: number;
  characters: TrendCharacterEntry[];
}

const DEFAULT_TRENDS_PATH = path.join(REPO_ROOT, "config", "trends", "characters.json");

let cachedTrends: TrendCharacterEntry[] | null = null;

function normalizeMatchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const tmp = dp[j]!;
      dp[j] =
        a[i - 1] === b[j - 1]
          ? prev
          : 1 + Math.min(prev, dp[j]!, dp[j - 1]!);
      prev = tmp;
    }
  }
  return dp[n]!;
}

/** Loads curated trending child characters from config/trends/characters.json. */
export function loadTrendCharacters(trendsPath = DEFAULT_TRENDS_PATH): TrendCharacterEntry[] {
  if (trendsPath === DEFAULT_TRENDS_PATH && cachedTrends) {
    return cachedTrends;
  }
  if (!fs.existsSync(trendsPath)) {
    return [];
  }
  try {
    const raw = JSON.parse(fs.readFileSync(trendsPath, "utf-8")) as TrendsFilePayload;
    const list = Array.isArray(raw.characters) ? raw.characters : [];
    if (trendsPath === DEFAULT_TRENDS_PATH) {
      cachedTrends = list;
    }
    return list;
  } catch {
    return [];
  }
}

/**
 * Finds all distinct matching trending character entries mentioned in text,
 * ordered by first appearance in the prompt (so "hero saves goal" yields [hero, goal]).
 */
export function findAllMatchingTrends(
  text: string,
  trendsPath = DEFAULT_TRENDS_PATH
): TrendCharacterEntry[] {
  const norm = normalizeMatchText(text);
  if (!norm) return [];

  const characters = loadTrendCharacters(trendsPath);
  const hits = new Map<string, { entry: TrendCharacterEntry; pos: number; len: number }>();

  for (const entry of characters) {
    const candidates = [entry.displayName, ...(entry.aliases ?? [])];
    for (const alias of candidates) {
      const normAlias = normalizeMatchText(alias);
      if (!normAlias) continue;
      const idx = norm.indexOf(normAlias);
      if (idx === -1) continue;
      const prev = hits.get(entry.id);
      if (!prev || idx < prev.pos || (idx === prev.pos && normAlias.length > prev.len)) {
        hits.set(entry.id, { entry, pos: idx, len: normAlias.length });
      }
    }
  }

  if (hits.size > 0) {
    return Array.from(hits.values())
      .sort((a, b) => (a.pos !== b.pos ? a.pos - b.pos : b.len - a.len))
      .map((h) => h.entry);
  }

  const single = findMatchingTrend(text, trendsPath);
  return single ? [single] : [];
}

/**
 * Finds the best matching trending character entry for a user idea or hero name.
 * Uses exact substring matching first, then token-level Levenshtein fuzzy matching
 * so common voice-to-text or spelling variations (e.g. "Тралалело" -> "Тралалеро") still hit.
 */
export function findMatchingTrend(
  text: string,
  trendsPath = DEFAULT_TRENDS_PATH
): TrendCharacterEntry | null {
  const norm = normalizeMatchText(text);
  if (!norm) return null;

  const characters = loadTrendCharacters(trendsPath);
  let bestEntry: TrendCharacterEntry | null = null;
  let bestScore = 0;

  for (const entry of characters) {
    const candidates = [entry.displayName, ...(entry.aliases ?? [])];
    for (const alias of candidates) {
      const normAlias = normalizeMatchText(alias);
      if (!normAlias) continue;
      if (norm === normAlias) {
        return entry;
      }
      if (norm.includes(normAlias) && normAlias.length > bestScore) {
        bestScore = normAlias.length;
        bestEntry = entry;
      }
    }
  }

  if (bestEntry) {
    return bestEntry;
  }

  // Fuzzy token-level pass for voice typos / word variants
  const words = norm.split(" ").filter((w) => w.length >= 4);
  if (words.length === 0) return null;

  let bestFuzzyEntry: TrendCharacterEntry | null = null;
  let bestFuzzyRatio = 0;

  for (const entry of characters) {
    const candidates = [entry.displayName, ...(entry.aliases ?? [])];
    for (const alias of candidates) {
      const aliasWords = normalizeMatchText(alias).split(" ").filter((w) => w.length >= 4);
      for (const aw of aliasWords) {
        const maxDist = aw.length >= 6 ? 2 : 1;
        for (const w of words) {
          if (Math.abs(w.length - aw.length) > maxDist) continue;
          const dist = levenshtein(w, aw);
          if (dist <= maxDist) {
            const score = 1 - dist / Math.max(w.length, aw.length);
            if (score > bestFuzzyRatio) {
              bestFuzzyRatio = score;
              bestFuzzyEntry = entry;
            }
          }
        }
      }
    }
  }

  return bestFuzzyEntry;
}
