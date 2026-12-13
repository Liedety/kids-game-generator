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

let cachedPath = "";
let cachedMtimeMs = -1;
let cachedTrends: TrendCharacterEntry[] = [];

const GENERIC_TREND_STOPWORDS = new Set([
  "герой",
  "героя",
  "игрок",
  "синий",
  "синяя",
  "синего",
  "голубой",
  "красный",
  "красная",
  "красной",
  "красные",
  "зеленый",
  "зеленая",
  "зеленого",
  "желтый",
  "рыжий",
  "рыжая",
  "белый",
  "белая",
  "добрый",
  "добрая",
  "добряк",
  "веселый",
  "веселая",
  "пушистый",
  "пушистая",
  "блочный",
  "человек",
  "монстрик",
  "супер",
  "кепка",
  "кепке",
  "штаны",
  "блок",
  "мышь",
  "мышонок",
  "губка",
  "мишка",
  "плюшевый",
  "кошечка",
  "кошка",
  "пилот",
  "агент",
  "ниндзя",
  "исследователь",
  "робот",
  "чашка",
  "кроссовках",
  "кедах",
  "найках",
  "жилетке",
  "колпаке",
  "толстовке",
  "броня",
  "алмазная",
  "квадратные",
  "паутинный",
  "скоростной",
  "электро",
  "ушастый",
  "зубастик",
  "инопланетянин",
  "скелетик",
  "банан",
  "банановый",
  "деревянный",
  "палка",
  "лицом",
  "барабанчик",
  "крокодил",
  "самолет",
  "пропеллером",
  "мандарином",
  "хамелеон",
  "кактус",
  "принцесса",
  "королева",
]);

function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeMatchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findWholePhrasePos(normText: string, normAlias: string): number {
  if (!normText || !normAlias) return -1;
  const re = new RegExp(`(?:^| )(${escapeRe(normAlias)})(?=$| )`);
  const m = re.exec(normText);
  if (!m) return -1;
  return m.index + (normText[m.index] === " " ? 1 : 0);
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

/** Loads curated trending child characters from config/trends/characters.json with mtime hot-reload. */
export function loadTrendCharacters(trendsPath = DEFAULT_TRENDS_PATH): TrendCharacterEntry[] {
  if (!fs.existsSync(trendsPath)) {
    return [];
  }
  try {
    const stat = fs.statSync(trendsPath);
    if (trendsPath === cachedPath && stat.mtimeMs === cachedMtimeMs) {
      return cachedTrends;
    }
    const raw = JSON.parse(fs.readFileSync(trendsPath, "utf-8")) as TrendsFilePayload;
    const list = Array.isArray(raw.characters) ? raw.characters : [];
    cachedPath = trendsPath;
    cachedMtimeMs = stat.mtimeMs;
    cachedTrends = list;
    return list;
  } catch {
    return [];
  }
}

interface TrendHit {
  entry: TrendCharacterEntry;
  pos: number;
  len: number;
  score: number;
}

function collectTrendHits(
  norm: string,
  characters: readonly TrendCharacterEntry[]
): TrendHit[] {
  const hits = new Map<string, TrendHit>();

  // 1. Exact word-bounded phrase / alias matches
  for (const entry of characters) {
    const candidates = [entry.displayName, ...(entry.aliases ?? [])];
    for (const alias of candidates) {
      const normAlias = normalizeMatchText(alias);
      if (!normAlias) continue;
      const pos = findWholePhrasePos(norm, normAlias);
      if (pos === -1) continue;
      const prev = hits.get(entry.id);
      if (!prev || pos < prev.pos || (pos === prev.pos && normAlias.length > prev.len)) {
        hits.set(entry.id, { entry, pos, len: normAlias.length, score: 1.0 });
      }
    }
  }

  // 2. Safe fuzzy pass for voice-to-text typos (ONLY on distinctive single-word aliases or whole multi-word aliases)
  const words = norm.split(" ").filter((w) => w.length >= 3);
  if (words.length === 0) {
    return Array.from(hits.values()).sort((a, b) =>
      a.pos !== b.pos ? a.pos - b.pos : b.len - a.len
    );
  }

  // Compute word start character positions in `norm` for ordering
  const wordPositions: number[] = [];
  let cursor = 0;
  for (const w of words) {
    const idx = norm.indexOf(w, cursor);
    wordPositions.push(idx >= 0 ? idx : cursor);
    cursor = (idx >= 0 ? idx : cursor) + w.length;
  }

  for (const entry of characters) {
    if (hits.has(entry.id)) continue;

    for (const alias of entry.aliases ?? []) {
      const normAlias = normalizeMatchText(alias);
      if (!normAlias) continue;
      const aliasTokens = normAlias.split(" ").filter(Boolean);

      if (aliasTokens.length === 1) {
        const aw = aliasTokens[0]!;
        if (aw.length < 5 || GENERIC_TREND_STOPWORDS.has(aw)) continue;
        const maxDist = aw.length >= 7 ? 2 : 1;

        for (let wi = 0; wi < words.length; wi += 1) {
          const w = words[wi]!;
          if (GENERIC_TREND_STOPWORDS.has(w)) continue;
          if (Math.abs(w.length - aw.length) > maxDist) continue;
          const dist = levenshtein(w, aw);
          if (dist <= maxDist) {
            const score = 1 - dist / Math.max(w.length, aw.length);
            const prev = hits.get(entry.id);
            if (!prev || score > prev.score) {
              hits.set(entry.id, {
                entry,
                pos: wordPositions[wi] ?? 0,
                len: normAlias.length,
                score,
              });
            }
          }
        }
      } else if (aliasTokens.length >= 2 && words.length >= aliasTokens.length) {
        const k = aliasTokens.length;
        for (let start = 0; start <= words.length - k; start += 1) {
          let totalDist = 0;
          let allTokensClose = true;
          let hasDistinctiveMatch = false;

          for (let j = 0; j < k; j += 1) {
            const aw = aliasTokens[j]!;
            const w = words[start + j]!;
            const d = levenshtein(w, aw);
            if (d > (aw.length >= 6 ? 2 : 1)) {
              allTokensClose = false;
              break;
            }
            if (!GENERIC_TREND_STOPWORDS.has(aw) && aw.length >= 4) {
              hasDistinctiveMatch = true;
            }
            totalDist += d;
          }

          if (allTokensClose && hasDistinctiveMatch && totalDist <= 2) {
            const score = 1 - totalDist / Math.max(8, normAlias.length);
            const prev = hits.get(entry.id);
            if (!prev || score > prev.score) {
              hits.set(entry.id, {
                entry,
                pos: wordPositions[start] ?? 0,
                len: normAlias.length,
                score,
              });
            }
          }
        }
      }
    }
  }

  return Array.from(hits.values()).sort((a, b) =>
    a.pos !== b.pos ? a.pos - b.pos : b.score !== a.score ? b.score - a.score : b.len - a.len
  );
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
  return collectTrendHits(norm, characters).map((h) => h.entry);
}

/**
 * Finds the best matching trending character entry for a user idea or hero name.
 * Uses word-bounded phrase matching first, then safe fuzzy matching on distinctive aliases.
 */
export function findMatchingTrend(
  text: string,
  trendsPath = DEFAULT_TRENDS_PATH
): TrendCharacterEntry | null {
  const norm = normalizeMatchText(text);
  if (!norm) return null;
  const characters = loadTrendCharacters(trendsPath);
  const hits = collectTrendHits(norm, characters);
  if (hits.length === 0) return null;
  // Prefer highest score (exact 1.0 over fuzzy), breaking ties by longest alias match
  const best = [...hits].sort((a, b) =>
    b.score !== a.score ? b.score - a.score : b.len - a.len
  )[0];
  return best?.entry ?? null;
}
