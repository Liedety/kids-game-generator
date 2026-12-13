import fs from "node:fs";
import path from "node:path";
import {
  hasEmoji,
  sanitizeStickerSvg,
  type GameDefinition,
  type ModerationViolation,
} from "@kids-game/shared";
import { REPO_ROOT } from "../config.js";

export interface BannedWordsConfig {
  version?: number;
  description?: string;
  categories: Record<string, string[]>;
}

export interface ModerationResult {
  ok: boolean;
  violations: ModerationViolation[];
}

export interface ModerationService {
  normalizeText(text: string): string;
  moderateText(text: string, field?: string): ModerationResult;
  moderateFields(
    fields: Record<string, string | undefined | null>
  ): ModerationResult;
  deepModerateJson(value: unknown, rootPath?: string): ModerationResult;
  moderateGameDefinition(definition: GameDefinition): ModerationResult;
}

const DEFAULT_BANNED_WORDS_PATH = path.join(
  REPO_ROOT,
  "config",
  "moderation",
  "banned-words.json"
);

const ZERO_WIDTH_REGEX = /[\u200B-\u200D\uFEFF]/g;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const GRID_ROW_REGEX = /^[.#~]{5,}$/;
const PUZZLE_GRID_ROW_REGEX = /^[#.TICKDX~]{5,}$/;
const FREE_TILE_ROW_REGEX = /^[#.~=ESBIP+]{5,}$/;
const CUSTOM_SPRITE_HALF_ROW_REGEX = /^[.1234]{6}$/;

const RU_HOMOGLYPH_MAP: Record<string, string> = {
  a: "а",
  b: "в",
  c: "с",
  e: "е",
  h: "н",
  k: "к",
  m: "м",
  o: "о",
  p: "р",
  t: "т",
  x: "х",
  y: "у",
  "@": "а",
  "0": "о",
  "3": "з",
  "4": "ч",
  "6": "б",
};

const EN_HOMOGLYPH_MAP: Record<string, string> = {
  а: "a",
  в: "b",
  с: "c",
  е: "e",
  н: "h",
  к: "k",
  м: "m",
  о: "o",
  р: "p",
  т: "t",
  х: "x",
  у: "y",
  "@": "a",
  $: "s",
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
};

const SAFE_RU_STEM_EXCEPTIONS = [
  "героиня",
  "героини",
  "героиню",
  "героиней",
  "героиням",
  "героинях",
  "героинями",
];

const RU_PREFIXABLE_ROOTS = new Set([
  "хуй",
  "пизд",
  "ебат",
  "ебан",
  "блят",
  "бляд",
]);

const CONTACT_LATIN_HOMOGLYPH_MAP: Record<string, string> = {
  а: "a",
  в: "b",
  с: "c",
  е: "e",
  н: "h",
  к: "k",
  м: "m",
  о: "o",
  р: "p",
  т: "t",
  х: "x",
  у: "y",
  і: "i",
  ј: "j",
};

const EMAIL_REGEX = /[a-zа-яё0-9._%+-]+@[a-zа-яё0-9.-]+\.[a-zа-яё]{2,}/gi;

const MESSENGER_REGEX =
  /(?:(?:tg|whatsapp|viber):\/\/[^\s,;!?"')>\]]+|(?:https?:\/\/|www\.)?(?:t\.me|telegram\.me|telegram\.dog|vk\.com|vkontakte\.ru|wa\.me|whatsapp\.com|api\.whatsapp\.com|discord\.gg|discord\.com\/invite|instagram\.com|tiktok\.com)(?:\/[^\s,;!?"')>\]]*)?)/gi;

const HANDLE_REGEX = /(@[a-zа-яё0-9_]{3,32})/gi;

const PHONE_REGEX = /(?<![a-zа-яё0-9_#])\+?\d(?:[\s().-]*\d){6,}/gi;

const GLUED_RU_PHONE_REGEX =
  /(?:\+7|(?<!\d)[78])(?:[\s().-]*\d){10}(?!\d)|(?<!\d)9\d{2}(?:[\s().-]*\d){7}(?!\d)/g;

const URL_OR_DOMAIN_REGEX =
  /(?:https?:\/\/[^\s"'<>)]+|www\.[^\s"'<>)]+|(?<![a-zа-яё0-9_@.-])(?:[a-zа-яё0-9-]+\.)+(?:ru|com|me|org|net|io|gg|tv|su|rf|рф|xyz|info|biz|by|kz|ly|co|cc|tk|pw|do|to|online|site|app|link)(?=$|[\s/:?#.,;!?"')»\]]))/gi;

const CYRILLIC_CHAR_REGEX = /[а-яё]/i;
const OBFUSCATED_SPACED_LETTERS_REGEX =
  /(?:^|\s)((?:[a-zа-яё0-9@*$]\s+){2,}[a-zа-яё0-9@*$])(?=$|\s)/gi;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mapChars(text: string, mapping: Record<string, string>): string {
  let result = "";
  for (const ch of text) {
    result += mapping[ch] ?? ch;
  }
  return result;
}

export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(ZERO_WIDTH_REGEX, "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\s+/g, " ")
    .trim();
}

interface TextSpan {
  start: number;
  end: number;
}

function isWithinSpans(start: number, end: number, spans: TextSpan[]): boolean {
  return spans.some((span) => start >= span.start && end <= span.end);
}

interface CompiledDictionary {
  ruRules: Array<{ term: string; regex: RegExp }>;
  enRules: Array<{ term: string; regex: RegExp }>;
  phraseRules: Array<{ term: string; regex: RegExp }>;
}

function compileDictionary(bannedWordsPath: string): CompiledDictionary {
  if (!fs.existsSync(bannedWordsPath)) {
    throw new Error(`Banned words file not found: ${bannedWordsPath}`);
  }
  const raw = JSON.parse(
    fs.readFileSync(bannedWordsPath, "utf-8")
  ) as BannedWordsConfig;

  if (!raw || typeof raw !== "object" || !raw.categories) {
    throw new Error(`Invalid banned-words config at ${bannedWordsPath}`);
  }

  const ruRules: Array<{ term: string; regex: RegExp }> = [];
  const enRules: Array<{ term: string; regex: RegExp }> = [];
  const phraseRules: Array<{ term: string; regex: RegExp }> = [];
  const seen = new Set<string>();

  for (const terms of Object.values(raw.categories)) {
    if (!Array.isArray(terms)) {
      continue;
    }
    for (const rawTerm of terms) {
      const term = normalizeText(String(rawTerm));
      if (!term || seen.has(term)) {
        continue;
      }
      seen.add(term);

      const escaped = escapeRegex(term);
      if (term.includes(" ")) {
        phraseRules.push({
          term,
          regex: new RegExp(`(?:^|[^a-zа-я0-9])${escaped}(?:$|[^a-zа-я0-9])`, "i"),
        });
      } else if (CYRILLIC_CHAR_REGEX.test(term)) {
        const allowPrefix =
          RU_PREFIXABLE_ROOTS.has(term) ||
          term.startsWith("блят") ||
          term.startsWith("бляд");
        const prefixPart = allowPrefix
          ? "(?:на|по|за|вы|от|до|об|обо|под|пере|про|у|в|въ|съ|раз|рас)?"
          : "";
        ruRules.push({
          term,
          regex: new RegExp(
            `(?:^|[^а-я0-9])${prefixPart}${escaped}[а-я0-9]*`,
            "i"
          ),
        });
      } else {
        enRules.push({
          term,
          regex: new RegExp(
            `(?:^|[^a-z0-9])${escaped}(?:s|es|ed|ing|er|ers|y)?(?:$|[^a-z0-9])`,
            "i"
          ),
        });
      }
    }
  }

  return { ruRules, enRules, phraseRules };
}

function buildDictionarySearchViews(rawText: string): {
  ruViews: string[];
  enViews: string[];
} {
  const normalized = normalizeText(rawText);
  const deSpaced = normalized.replace(
    OBFUSCATED_SPACED_LETTERS_REGEX,
    (_full, group: string) => ` ${group.replace(/\s+/g, "")}`
  );
  const strippedTokenPunct = normalized.replace(
    /(?<=[a-zа-я0-9@*$])[._*\-|/\\]+(?=[a-zа-я0-9@*$])/gi,
    ""
  );
  const deSpacedAndStripped = strippedTokenPunct.replace(
    OBFUSCATED_SPACED_LETTERS_REGEX,
    (_full, group: string) => ` ${group.replace(/\s+/g, "")}`
  );

  const baseCandidates = Array.from(
    new Set([normalized, deSpaced, strippedTokenPunct, deSpacedAndStripped])
  );

  const ruViews = new Set<string>();
  const enViews = new Set<string>();

  for (const candidate of baseCandidates) {
    let sanitized = candidate;
    for (const safeWord of SAFE_RU_STEM_EXCEPTIONS) {
      sanitized = sanitized.replaceAll(safeWord, " ");
    }
    ruViews.add(sanitized);
    ruViews.add(mapChars(sanitized, RU_HOMOGLYPH_MAP));

    enViews.add(sanitized);
    enViews.add(mapChars(sanitized, EN_HOMOGLYPH_MAP));
  }

  return {
    ruViews: Array.from(ruViews),
    enViews: Array.from(enViews),
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function createModerationService(
  bannedWordsPath = DEFAULT_BANNED_WORDS_PATH
): ModerationService {
  const dictionary = compileDictionary(bannedWordsPath);

  function moderateText(text: string, field = "text"): ModerationResult {
    const violations: ModerationViolation[] = [];
    const seenReasons = new Set<string>();

    const pushViolation = (
      type: ModerationViolation["type"],
      reason: string
    ) => {
      const key = `${type}:${reason}`;
      if (!seenReasons.has(key)) {
        seenReasons.add(key);
        violations.push({ type, field, reason });
      }
    };

    const cleaned = text.normalize("NFKC").replace(ZERO_WIDTH_REGEX, "");
    if (hasEmoji(text) || hasEmoji(cleaned)) {
      pushViolation("invalid_schema", "Эмодзи запрещены");
    }

    const latinProjected = mapChars(
      cleaned.toLowerCase(),
      CONTACT_LATIN_HOMOGLYPH_MAP
    );
    const contactViews =
      latinProjected !== cleaned ? [cleaned, latinProjected] : [cleaned];

    for (const view of contactViews) {
      const contactSpans: TextSpan[] = [];

      for (const match of view.matchAll(EMAIL_REGEX)) {
        const start = match.index ?? 0;
        contactSpans.push({ start, end: start + match[0].length });
        pushViolation("contact", "Электронная почта запрещена");
      }

      for (const match of view.matchAll(MESSENGER_REGEX)) {
        const start = match.index ?? 0;
        contactSpans.push({ start, end: start + match[0].length });
        pushViolation("contact", "Ссылка на мессенджер или соцсеть запрещена");
      }

      for (const match of view.matchAll(HANDLE_REGEX)) {
        const fullMatch = match[0];
        const handle = match[1];
        const fullStart = match.index ?? 0;
        const handleStart = fullStart + fullMatch.indexOf(handle);
        const handleEnd = handleStart + handle.length;
        if (!isWithinSpans(handleStart, handleEnd, contactSpans)) {
          contactSpans.push({ start: handleStart, end: handleEnd });
          pushViolation("contact", "Упоминание аккаунта (@username) запрещено");
        }
      }

      for (const match of view.matchAll(URL_OR_DOMAIN_REGEX)) {
        const start = match.index ?? 0;
        const end = start + match[0].length;
        if (!isWithinSpans(start, end, contactSpans)) {
          pushViolation("link", "Внешние ссылки и домены запрещены");
        }
      }
    }

    let phoneFound = false;
    for (const match of cleaned.matchAll(PHONE_REGEX)) {
      const digitCount = match[0].replace(/\D/g, "").length;
      if (digitCount >= 7) {
        phoneFound = true;
        break;
      }
    }
    if (!phoneFound && GLUED_RU_PHONE_REGEX.test(cleaned)) {
      phoneFound = true;
    }
    GLUED_RU_PHONE_REGEX.lastIndex = 0;
    if (phoneFound) {
      pushViolation("contact", "Номер телефона или длинный набор цифр запрещён");
    }

    const { ruViews, enViews } = buildDictionarySearchViews(cleaned);

    let profanityFound = false;

    for (const rule of dictionary.phraseRules) {
      if (ruViews.some((view) => rule.regex.test(view))) {
        profanityFound = true;
        break;
      }
    }

    if (!profanityFound) {
      for (const rule of dictionary.ruRules) {
        if (ruViews.some((view) => rule.regex.test(view))) {
          profanityFound = true;
          break;
        }
      }
    }

    if (!profanityFound) {
      for (const rule of dictionary.enRules) {
        if (enViews.some((view) => rule.regex.test(view))) {
          profanityFound = true;
          break;
        }
      }
    }

    if (profanityFound) {
      pushViolation("profanity", "Обнаружены неподходящие слова для детской игры");
    }

    return {
      ok: violations.length === 0,
      violations,
    };
  }

  function moderateFields(
    fields: Record<string, string | undefined | null>
  ): ModerationResult {
    const violations: ModerationViolation[] = [];
    for (const [field, value] of Object.entries(fields)) {
      if (typeof value === "string" && value.trim().length > 0) {
        const result = moderateText(value, field);
        violations.push(...result.violations);
      }
    }
    return {
      ok: violations.length === 0,
      violations,
    };
  }

  function deepModerateJson(
    value: unknown,
    rootPath = "",
    keyName = ""
  ): ModerationResult {
    const violations: ModerationViolation[] = [];
    const visited = new WeakSet<object>();

    const walk = (
      node: unknown,
      currentPath: string,
      currentKey: string
    ): void => {
      if (typeof node === "string") {
        const trimmed = node.trim();
        const isPuzzleGridRow =
          /(?:^|\.)grid\[\d+\]$/.test(currentPath) &&
          PUZZLE_GRID_ROW_REGEX.test(trimmed);
        const isFreeTileRow =
          /(?:^|\.)tiles\[\d+\]$/.test(currentPath) &&
          FREE_TILE_ROW_REGEX.test(trimmed);
        const isCustomSpriteRow =
          /(?:^|\.)(?:half|customSpriteHalf)\[\d+\]$/.test(currentPath) &&
          CUSTOM_SPRITE_HALF_ROW_REGEX.test(trimmed);
        const isStickerSvgField =
          /(?:^|\.)stickerPlatformer\.sprites\.(?:heroSvg|enemySvg|itemSvg|goalSvg|bossSvg)$/.test(
            currentPath
          );
        if (isStickerSvgField) {
          const svgCheck = sanitizeStickerSvg(trimmed);
          if (!svgCheck.ok) {
            violations.push({
              type: "invalid_schema",
              field: currentPath,
              reason: svgCheck.reason,
            });
          }
          return;
        }
        if (
          trimmed.length === 0 ||
          HEX_COLOR_REGEX.test(trimmed) ||
          GRID_ROW_REGEX.test(trimmed) ||
          isPuzzleGridRow ||
          isFreeTileRow ||
          isCustomSpriteRow
        ) {
          return;
        }
        const res = moderateText(node, currentPath || "value");
        violations.push(...res.violations);
        return;
      }

      if (Array.isArray(node)) {
        if (visited.has(node)) {
          return;
        }
        visited.add(node);
        for (let i = 0; i < node.length; i += 1) {
          const nextPath = currentPath ? `${currentPath}[${i}]` : `[${i}]`;
          walk(node[i], nextPath, "");
        }
        return;
      }

      if (isPlainObject(node)) {
        if (visited.has(node)) {
          return;
        }
        visited.add(node);
        for (const [key, child] of Object.entries(node)) {
          const nextPath = currentPath ? `${currentPath}.${key}` : key;
          walk(child, nextPath, key);
        }
      }
    };

    walk(value, rootPath, keyName);

    return {
      ok: violations.length === 0,
      violations,
    };
  }

  function moderateGameDefinition(definition: GameDefinition): ModerationResult {
    const violations: ModerationViolation[] = [];
    const seen = new Set<string>();

    const pushAll = (items: ModerationViolation[]) => {
      for (const v of items) {
        const key = `${v.type}:${v.field}:${v.reason}`;
        if (!seen.has(key)) {
          seen.add(key);
          violations.push(v);
        }
      }
    };

    const topFields: Record<string, string | undefined | null> = {
      title: definition.title,
      summary: definition.summary,
      genre: definition.genre,
      controlsHint: definition.controlsHint,
      "hero.name": definition.hero.name,
    };
    if (definition.stickerPlatformer) {
      topFields["stickerPlatformer.heroName"] = definition.stickerPlatformer.heroName;
      topFields["stickerPlatformer.victoryLine"] = definition.stickerPlatformer.victoryLine;
      topFields["stickerPlatformer.sprites.heroLabel"] = definition.stickerPlatformer.sprites.heroLabel;
      topFields["stickerPlatformer.sprites.enemyLabel"] = definition.stickerPlatformer.sprites.enemyLabel;
      topFields["stickerPlatformer.sprites.itemLabel"] = definition.stickerPlatformer.sprites.itemLabel;
      topFields["stickerPlatformer.sprites.goalLabel"] = definition.stickerPlatformer.sprites.goalLabel;
      definition.stickerPlatformer.acts.forEach((act, i) => {
        topFields[`stickerPlatformer.acts[${i}].title`] = act.title;
        topFields[`stickerPlatformer.acts[${i}].introLine`] = act.introLine;
        if (act.boss?.name) {
          topFields[`stickerPlatformer.acts[${i}].boss.name`] = act.boss.name;
        }
      });
    }
    if (definition.freeBlueprint) {
      definition.freeBlueprint.entities.forEach((ent, i) => {
        topFields[`freeBlueprint.entities[${i}].name`] = ent.name;
      });
      definition.freeBlueprint.customSprites.forEach((cs, i) => {
        topFields[`freeBlueprint.customSprites[${i}].name`] = cs.name;
      });
      definition.freeBlueprint.stages.forEach((st, i) => {
        topFields[`freeBlueprint.stages[${i}].name`] = st.name;
        if (st.boss?.name) {
          topFields[`freeBlueprint.stages[${i}].boss.name`] = st.boss.name;
        }
      });
    }
    if (definition.free) {
      definition.free.customSprites.forEach((cs, i) => {
        topFields[`free.customSprites[${i}].name`] = cs.name;
      });
      definition.free.stages.forEach((st, i) => {
        topFields[`free.stages[${i}].name`] = st.name;
        if (st.boss?.name) {
          topFields[`free.stages[${i}].boss.name`] = st.boss.name;
        }
      });
    }
    pushAll(moderateFields(topFields).violations);
    pushAll(deepModerateJson(definition).violations);

    if (hasEmoji(JSON.stringify(definition))) {
      pushAll([
        {
          type: "invalid_schema",
          field: "definition",
          reason: "Эмодзи запрещены в описании игры.",
        },
      ]);
    }

    return {
      ok: violations.length === 0,
      violations,
    };
  }

  return {
    normalizeText,
    moderateText,
    moderateFields,
    deepModerateJson,
    moderateGameDefinition,
  };
}

let defaultService: ModerationService | null = null;

function getDefaultService(): ModerationService {
  if (!defaultService) {
    defaultService = createModerationService();
  }
  return defaultService;
}

export function moderateText(text: string, field = "text"): ModerationResult {
  return getDefaultService().moderateText(text, field);
}

export function moderateFields(
  fields: Record<string, string | undefined | null>
): ModerationResult {
  return getDefaultService().moderateFields(fields);
}

export function deepModerateJson(
  value: unknown,
  rootPath = ""
): ModerationResult {
  return getDefaultService().deepModerateJson(value, rootPath);
}

export function moderateGameDefinition(
  definition: GameDefinition
): ModerationResult {
  return getDefaultService().moderateGameDefinition(definition);
}
