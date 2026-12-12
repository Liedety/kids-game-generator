import type { ThemeConfig } from "@kids-game/shared";

interface ReplacementRule {
  pattern: RegExp;
  replacement: string;
}

const CHILD_PHONETIC_RULES: readonly ReplacementRule[] = [
  { pattern: /(^|[^а-яёa-z0-9])капибал([ауеы]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1капибар$2" },
  { pattern: /(^|[^а-яёa-z0-9])диноза(в|б)(?:ал|л|р|ар)([ауеы]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1динозавр$3" },
  { pattern: /(^|[^а-яёa-z0-9])косм[ао]с([ауе]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1космос$2" },
  { pattern: /(^|[^а-яёa-z0-9])в\s+косм[ао]х(?=$|[^а-яёa-z0-9])/giu, replacement: "$1в космосе" },
  { pattern: /(^|[^а-яёa-z0-9])в\s+косм[еа](?=$|[^а-яёa-z0-9])/giu, replacement: "$1в космосе" },
  { pattern: /(^|[^а-яёa-z0-9])единарог([ауеи]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1единорог$2" },
  { pattern: /(^|[^а-яёa-z0-9])астр[ао]навт([ауеы]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1астронавт$2" },
  { pattern: /(^|[^а-яёa-z0-9])рыцал([ьяюе]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1рыцар$2" },
  { pattern: /(^|[^а-яёa-z0-9])лабот([ауеы]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1робот$2" },
  { pattern: /(^|[^а-яёa-z0-9])лабилит([ауеы]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1лабиринт$2" },
  { pattern: /(^|[^а-яёa-z0-9])манет([аыу]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1монет$2" },
  { pattern: /(^|[^а-яёa-z0-9])пл?атфом[еи]р([ауеы]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1платформер$2" },
  { pattern: /(^|[^а-яёa-z0-9])батуд([ауеы]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1батут$2" },
  { pattern: /(^|[^а-яёa-z0-9])лаб([аыуе])(?=$|[^а-яёa-z0-9])/giu, replacement: "$1лав$2" },
  { pattern: /(^|[^а-яёa-z0-9])драко(?=$|[^а-яёa-z0-9])/giu, replacement: "$1дракон" },
  { pattern: /(^|[^а-яёa-z0-9])пилат([ауеы]?)(?=$|[^а-яёa-z0-9])/giu, replacement: "$1пират$2" },
];

const KID_GAME_VOCAB_PATTERNS: readonly RegExp[] = [
  /кот|котик|робот|дино|дракон|рыцар|пират|маг|ниндз|единорог|капибар|панд|астронавт|лис|пингвин|зайц|лягуш|акул/i,
  /космос|лес|пират|замок|лав[аыуе]|школ|конфет|подземел|снег|лёд|лед|пустын|город|лабиринт|обби|джампер|раннер|платформер|шутер/i,
  /монет|кристалл|зв[её]зд|батут|враг|босс|слиз|призрак|прыг|бег|стрел|ключ|флаг|портал|щит|быстре|легче|сложн|больше|меньше/i,
];

/** Normalizes unclear 6-year-old Russian speech-to-text transcripts without harming normal words. */
export function cleanChildRussianSpeech(raw: string): string {
  let text = raw.replace(/\s+/g, " ").trim();
  if (!text) return "";

  // Remove drawn-out hesitation fillers at boundaries or standalone
  text = text.replace(/(^|\s)(?:э{2,}|м{2,}|ну{2,}|а{2,})(?=\s|$)/giu, " ").trim();

  // Deduplicate accidental immediate word repetitions ("про про космос")
  text = text.replace(
    /(^|[^а-яёa-z0-9])([а-яёa-z0-9]{2,})\s+\2(?=$|[^а-яёa-z0-9])/giu,
    "$1$2"
  );

  for (const rule of CHILD_PHONETIC_RULES) {
    text = text.replace(rule.pattern, rule.replacement);
  }

  return text.replace(/\s+/g, " ").trim();
}

function scoreTranscriptCandidate(
  candidate: string,
  themes: readonly ThemeConfig[],
  originalIndex: number
): number {
  const lower = candidate.toLowerCase();
  let score = Math.max(0, 5 - originalIndex);

  for (const pattern of KID_GAME_VOCAB_PATTERNS) {
    if (pattern.test(lower)) {
      score += 12;
    }
  }

  for (const theme of themes) {
    const titleWord = theme.title.toLowerCase().split(/\s+/)[0] ?? "";
    if (titleWord.length >= 3 && lower.includes(titleWord)) {
      score += 10;
    }
    for (const hero of theme.suggestedHeroes) {
      const heroWord = hero.name.toLowerCase().split(/\s+/)[0] ?? "";
      if (heroWord.length >= 3 && lower.includes(heroWord)) {
        score += 8;
      }
    }
  }

  // Slight preference for well-formed multi-word phrases
  const wordCount = candidate.split(/\s+/).filter(Boolean).length;
  score += Math.min(wordCount, 6) * 1.5;

  return score;
}

/** Picks the best game-relevant hypothesis among ASR alternatives and applies child phonetic cleanup. */
export function selectBestTranscript(
  alternatives: readonly string[],
  themes: readonly ThemeConfig[]
): string {
  const cleanedUnique: string[] = [];
  for (const raw of alternatives) {
    if (typeof raw !== "string") continue;
    const fixed = cleanChildRussianSpeech(raw);
    if (fixed && !cleanedUnique.includes(fixed)) {
      cleanedUnique.push(fixed);
    }
  }

  if (cleanedUnique.length === 0) return "";
  if (cleanedUnique.length === 1) return cleanedUnique[0];

  let best = cleanedUnique[0];
  let bestScore = scoreTranscriptCandidate(best, themes, 0);

  for (let i = 1; i < cleanedUnique.length; i += 1) {
    const candidate = cleanedUnique[i];
    const score = scoreTranscriptCandidate(candidate, themes, i);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  return best;
}
