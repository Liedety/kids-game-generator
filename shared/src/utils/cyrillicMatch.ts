const WORD_CHAR_RE = /[а-яa-z0-9]/i;

const NEGATION_BEFORE_RE =
  /(?:^|[^а-яa-z0-9])(убер[а-я]*|удал[а-я]*|без|выключ[а-я]*|отключ[а-я]*|отмен[а-я]*|не\s+надо|не\s+делай[а-я]*|не\s+добавл[а-я]*|верни\s+обычн[а-я]*|убрать)\s*$/i;

const NEGATION_AFTER_RE =
  /^\s*(?:не\s+надо|убер[а-я]*|удал[а-я]*|выключ[а-я]*|отключ[а-я]*|отмен[а-я]*)/i;

function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Normalizes Russian/English text: lowercase, ё -> е, collapsed whitespace. */
export function normalizeRu(text: string): string {
  return text.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
}

/**
 * Matches any prefix ONLY at word start (after start-of-string or non-letter/digit),
 * preventing substring hijacks like "главный" -> "лав" or "игрушка" -> "уш".
 */
export function hasWordPrefix(text: string, prefixes: readonly string[]): boolean {
  const norm = normalizeRu(text);
  if (!norm || prefixes.length === 0) return false;
  const alts = prefixes.map((p) => escapeRe(normalizeRu(p))).join("|");
  const re = new RegExp(`(?:^|[^а-яa-z0-9])(?:${alts})`, "i");
  return re.test(norm);
}

/**
 * Matches any whole word bounded on both sides by start/end or non-letter/digit.
 */
export function hasExactWord(text: string, words: readonly string[]): boolean {
  const norm = normalizeRu(text);
  if (!norm || words.length === 0) return false;
  const alts = words.map((w) => escapeRe(normalizeRu(w))).join("|");
  const re = new RegExp(`(?:^|[^а-яa-z0-9])(?:${alts})(?=$|[^а-яa-z0-9])`, "i");
  return re.test(norm);
}

/**
 * Returns true if any word-start prefix is explicitly negated nearby (e.g. "убери лаву", "без льда").
 */
export function hasNegatedConcept(text: string, prefixes: readonly string[]): boolean {
  const norm = normalizeRu(text);
  if (!norm || prefixes.length === 0) return false;
  const alts = prefixes.map((p) => escapeRe(normalizeRu(p))).join("|");
  const re = new RegExp(`(?:^|[^а-яa-z0-9])((?:${alts})[а-яa-z0-9]*)`, "gi");

  let match: RegExpExecArray | null;
  while ((match = re.exec(norm)) !== null) {
    const tokenStart = match.index + (WORD_CHAR_RE.test(norm[match.index] ?? "") ? 0 : 1);
    const beforeSlice = norm.slice(Math.max(0, tokenStart - 28), tokenStart);
    const afterStart = tokenStart + (match[1]?.length ?? 0);
    const afterSlice = norm.slice(afterStart, Math.min(norm.length, afterStart + 20));
    if (NEGATION_BEFORE_RE.test(beforeSlice) || NEGATION_AFTER_RE.test(afterSlice)) {
      return true;
    }
  }
  return false;
}

export interface RuColorTriplet {
  primary: string;
  secondary: string;
  accent: string;
}

/**
 * Extracts explicit Russian color triplet from text using word-start boundaries.
 */
export function extractRuColorHex(text: string): RuColorTriplet | null {
  const norm = normalizeRu(text);
  if (!norm) return null;

  if (hasWordPrefix(norm, ["красн", "алый", "алом", "алую"])) {
    return { primary: "#EF4444", secondary: "#FCA5A5", accent: "#FACC15" };
  }
  if (hasWordPrefix(norm, ["син", "голуб", "лазур"])) {
    return { primary: "#3B82F6", secondary: "#93C5FD", accent: "#FACC15" };
  }
  if (hasWordPrefix(norm, ["зелен", "изумруд", "салат"])) {
    return { primary: "#22C55E", secondary: "#86EFAC", accent: "#FACC15" };
  }
  if (hasWordPrefix(norm, ["желт", "золот", "лимон"])) {
    return { primary: "#FACC15", secondary: "#FEF08A", accent: "#FF5A36" };
  }
  if (hasWordPrefix(norm, ["фиолет", "сирен", "лилов"])) {
    return { primary: "#8B5CF6", secondary: "#C4B5FD", accent: "#F472B6" };
  }
  if (hasWordPrefix(norm, ["розов", "малин"])) {
    return { primary: "#EC4899", secondary: "#FBCFE8", accent: "#FACC15" };
  }
  if (hasWordPrefix(norm, ["оранж", "рыж", "мандарин"])) {
    return { primary: "#F97316", secondary: "#FDBA74", accent: "#00A896" };
  }
  if (hasWordPrefix(norm, ["бирюз", "мятн", "циан"])) {
    return { primary: "#06B6D4", secondary: "#67E8F9", accent: "#FF5A36" };
  }
  if (hasWordPrefix(norm, ["черн", "темн", "мрач"])) {
    return { primary: "#334155", secondary: "#94A3B8", accent: "#38BDF8" };
  }
  if (hasWordPrefix(norm, ["бел", "снежн", "серебр"])) {
    return { primary: "#F8FAFC", secondary: "#CBD5E1", accent: "#3B82F6" };
  }
  return null;
}
