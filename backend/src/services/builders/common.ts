import { stripEmojis, type Difficulty } from "@kids-game/shared";

/**
 * Deterministic 32-bit PRNG (Mulberry32) used across all genre builders.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Difficulty speed/rate multiplier shared by genre builders.
 */
export function diffMult(difficulty: Difficulty, hardMult = 1.18): number {
  if (difficulty === "easy") return 0.85;
  if (difficulty === "hard") return hardMult;
  return 1.0;
}

/**
 * Generates a fresh seed in [1000, 900999] for new game builds.
 */
export function generateFreshSeed(): number {
  return Math.floor(1000 + Math.random() * 900000);
}

const EN_TO_RU_WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bcrystals\b/gi, "кристаллы"],
  [/\bcrystal\b/gi, "кристалл"],
  [/\bspace\b/gi, "космос"],
  [/\blaboratory\b/gi, "лаборатория"],
  [/\blab\b/gi, "лаборатория"],
  [/\bboss\b/gi, "босс"],
  [/\blevels\b/gi, "уровни"],
  [/\blevel\b/gi, "уровень"],
  [/\brooms\b/gi, "комнаты"],
  [/\broom\b/gi, "комната"],
  [/\bquest\b/gi, "приключение"],
  [/\bpuzzles\b/gi, "головоломки"],
  [/\bpuzzle\b/gi, "головоломка"],
  [/\bhero\b/gi, "герой"],
  [/\bcastle\b/gi, "замок"],
  [/\bforest\b/gi, "лес"],
  [/\bkeys\b/gi, "ключи"],
  [/\bkey\b/gi, "ключ"],
  [/\bcoins\b/gi, "монеты"],
  [/\bcoin\b/gi, "монета"],
  [/\bstars\b/gi, "звёзды"],
  [/\bstar\b/gi, "звезда"],
  [/\brobot\b/gi, "робот"],
  [/\bdragon\b/gi, "дракон"],
  [/\bpirates\b/gi, "пираты"],
  [/\bpirate\b/gi, "пират"],
  [/\bmagic\b/gi, "магия"],
  [/\bportal\b/gi, "портал"],
  [/\bvictory\b/gi, "победа"],
  [/\bstart\b/gi, "старт"],
  [/\bgame\b/gi, "игра"],
  [/\bmission\b/gi, "миссия"],
  [/\bworld\b/gi, "мир"],
  [/\btower\b/gi, "башня"],
  [/\bisland\b/gi, "остров"],
  [/\bship\b/gi, "корабль"],
  [/\bplanet\b/gi, "планета"],
  [/\bdungeon\b/gi, "подземелье"],
  [/\bcave\b/gi, "пещера"],
  [/\bice\b/gi, "лёд"],
  [/\blava\b/gi, "лава"],
  [/\bschool\b/gi, "школа"],
  [/\blibrary\b/gi, "библиотека"],
  [/\bcity\b/gi, "город"],
  [/\bcandy\b/gi, "сладости"],
  [/\bfinal\b/gi, "финал"],
  [/\bstage\b/gi, "этап"],
];

function replaceLeakedEnglish(raw: string): string {
  let text = stripEmojis(raw);
  for (const [pattern, replacement] of EN_TO_RU_WORDS) {
    text = text.replace(pattern, replacement);
  }
  // Strip any remaining stray English words / identifiers (e.g. level2, Boss_1)
  text = text.replace(/\b[A-Za-z]{2,}[A-Za-z0-9_-]*\b/g, "");
  text = text
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/([—\-:,;])\s*([—\-:,;])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[\s—\-:,;.]+|[\s—\-:,;]+$/g, "")
    .trim();
  return text;
}

/**
 * Cleans emojis and stray English words from introLine / victoryLine.
 * Falls back to `fallback` (or undefined) if no Cyrillic text remains.
 */
export function sanitizeRussianStoryLine(
  raw?: string,
  fallback?: string,
  maxLen = 110
): string | undefined {
  if (!raw) return fallback;
  const cleaned = replaceLeakedEnglish(raw).slice(0, maxLen).trim();
  if (cleaned.length < 4 || !/[А-Яа-яЁё]/.test(cleaned)) {
    return fallback;
  }
  return cleaned;
}

/**
 * Cleans emojis and stray English words from short level/room labels.
 */
export function sanitizeRussianLabel(
  raw: string | undefined,
  fallback: string,
  maxLen = 40
): string {
  if (!raw) return fallback;
  const cleaned = replaceLeakedEnglish(raw).slice(0, maxLen).trim();
  if (cleaned.length < 2 || !/[А-Яа-яЁё]/.test(cleaned)) {
    return fallback;
  }
  return cleaned;
}

/**
 * Strips emojis, collapses horizontal whitespace, clamps length to [minLen, maxLen],
 * and falls back if the remaining string is shorter than `minLen`.
 */
export function clampText(
  raw: string | undefined,
  minLen: number,
  maxLen: number,
  fallback: string
): string {
  const cleaned = stripEmojis(raw ?? "")
    .replace(/[ \t]{2,}/g, " ")
    .trim()
    .slice(0, maxLen)
    .trim();
  return cleaned.length >= minLen ? cleaned : fallback;
}
