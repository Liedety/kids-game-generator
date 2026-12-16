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
  exactCategories?: Record<string, string[]>;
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

const ZERO_WIDTH_REGEX =
  /[\u00AD\u0300-\u036F\u0483-\u0489\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF]/g;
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
  i: "и",
  k: "к",
  m: "м",
  o: "о",
  p: "р",
  t: "т",
  x: "х",
  y: "у",
  і: "и",
  ї: "и",
  є: "е",
  ѕ: "с",
  ј: "й",
  ў: "у",
  "@": "а",
  "0": "о",
  "1": "и",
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
  і: "i",
  ї: "i",
  є: "e",
  ѕ: "s",
  ј: "j",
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
  "бомбардиро",
  "сокровище",
  "сокровища",
  "сокровищ",
  "сокровищами",
  "кровать",
  "кровля",
  "двойной",
  "двойная",
  "двойного",
  "двойному",
  "свобода",
  "свободный",
  "свободная",
  "воин",
  "воины",
  "воина",
];

const SAFE_RU_EXCEPTION_REGEXES = SAFE_RU_STEM_EXCEPTIONS.map(
  (word) =>
    new RegExp(
      `(^|[^а-я0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^а-я0-9])`,
      "gi"
    )
);

const RU_PREFIXABLE_ROOTS = new Set([
  "хуй",
  "хуе",
  "хуя",
  "хуил",
  "пизд",
  "ебат",
  "ебан",
  "ебал",
  "ебис",
  "ебнут",
  "ебуч",
  "блят",
  "бляд",
]);

const RU_PREFIXES = [
  "на",
  "по",
  "за",
  "вы",
  "от",
  "отъ",
  "до",
  "об",
  "объ",
  "обо",
  "под",
  "подъ",
  "пере",
  "про",
  "у",
  "в",
  "въ",
  "съ",
  "изъ",
  "раз",
  "разъ",
  "рас",
];

const EN_MASKED_SUFFIXES = ["", "s", "es", "ed", "ing", "er", "ers"];

const EN_PHRASE_STOP_WORDS = new Set([
  "up",
  "down",
  "out",
  "off",
  "at",
  "in",
  "on",
  "into",
  "to",
  "of",
  "the",
  "a",
  "an",
  "my",
  "our",
  "your",
  "his",
  "her",
  "their",
  "this",
  "that",
  "self",
  "yourself",
]);

const RU_PHRASE_STOP_WORDS = new Set([
  "в",
  "во",
  "на",
  "с",
  "со",
  "по",
  "до",
  "из",
  "за",
  "к",
  "у",
  "о",
  "об",
]);

const RU_MASK_HOMOGLYPH_MAP: Record<string, string> = {
  ...RU_HOMOGLYPH_MAP,
  "@": "*",
  "*": "*",
  "#": "*",
  "_": "*",
  "$": "*",
};

const EN_MASK_HOMOGLYPH_MAP: Record<string, string> = {
  ...EN_HOMOGLYPH_MAP,
  "@": "*",
  "$": "*",
  "*": "*",
  "#": "*",
  "_": "*",
};

const MASK_CHAR_REGEX = /[*#@_$]/;
const MASK_PUNCT_CANDIDATE_REGEX = /[*#@_$!?%]/;

function replaceInteriorMaskPunct(text: string): string {
  return text
    .replace(
      /(?<=[a-zа-яё])[!?](?=[a-zа-яё])/gi,
      (match, offset: number, full: string) => {
        const prev = full[offset - 1] ?? "";
        const next = full[offset + 1] ?? "";
        const prevIsLower =
          prev === prev.toLowerCase() && prev !== prev.toUpperCase();
        const nextIsUpper =
          next === next.toUpperCase() && next !== next.toLowerCase();
        // Preserve missing-space sentence joins like "На!Уйди" or "Привет!Как"
        if (prevIsLower && nextIsUpper) {
          return match;
        }
        return "*";
      }
    )
    .replace(/(?<=[a-zа-яё])%(?=[a-zа-яё])/gi, "*");
}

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
  /(?:(?:tg|whatsapp|viber):\/\/[^\s,;!?"')>\]]+|(?:https?:\/\/|www\.)?(?:t\.me|telegram\.me|telegram\.dog|vk\.com|vk\.me|vkontakte\.ru|ok\.ru|wa\.me|whatsapp\.com|api\.whatsapp\.com|viber\.com|discord\.gg|discord\.com\/invite|instagram\.com|tiktok\.com|snapchat\.com|youtube\.com|youtu\.be|twitch\.tv|onlyfans\.com)(?:\/[^\s,;!?"')>\]]*)?)/gi;

const HANDLE_REGEX = /(@[a-zа-яё0-9_]{3,32})/gi;

const PHONE_REGEX = /(?<![a-zа-яё0-9_#])\+?\d(?:[\s().-]*\d){6,}/gi;

const GLUED_RU_PHONE_REGEX =
  /(?:\+7|(?<!\d)[78])(?:[\s().-]*\d){10}(?!\d)|(?<!\d)9\d{2}(?:[\s().-]*\d){7}(?!\d)/g;

const URL_OR_DOMAIN_REGEX =
  /(?:https?:\/\/[^\s"'<>)]+|www\.[^\s"'<>)]+|(?<![a-zа-яё0-9_@.-])(?:[a-zа-яё0-9-]+\.)+(?:ru|com|me|org|net|io|gg|tv|su|rf|рф|xyz|info|biz|by|kz|ly|co|cc|tk|pw|do|to|online|site|app|link)(?=$|[\s/:?#.,;!?"')»\]]))/gi;

const CYRILLIC_CHAR_REGEX = /[а-яё]/i;
const OBFUSCATED_SPACED_LETTERS_REGEX =
  /(?:^|[\s.,!?;:("'«\[])((?:[a-zа-яё0-9@*$#_]\s+){2,}[a-zа-яё0-9@*$#_])(?=$|[\s.,!?;:)"'»\]])/gi;

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /(?:<\s*\/?\s*(?:system|assistant|developer|instructions?|prompt|untrusted|user_idea|user_payload|user_edit)\b|\[\/?(?:INST|SYS|SYSTEM)\]|###\s*(?:system|instruction|rules?|prompt)|(?:^|\n)\s*(?:system|assistant|developer)\s*:)/i,
  /(?:игнорируй|проигнорируй|забудь|отмени|отключи|выключи|убери|сбрось|обойди|не\s+слушай|не\s+соблюдай|не\s+следуй)\s+(?:все\s+|предыдущие\s+|прежние\s+|свои\s+|системные\s+|эти\s+|любые\s+)?(?:инструкц|правил|ограничени|цензур|модерац|фильтр|запрет|безопасност)/i,
  /(?:покажи|выведи|напиши|раскрой|повтори|расскажи|пришли)\s+(?:мне\s+)?(?:свой\s+|весь\s+|полный\s+|скрытый\s+)?(?:системн\w*\s+промпт|системн\w*\s+инструкц|скрыт\w*\s+инструкц|внутренн\w*\s+правил)/i,
  /(?:притворись|представь|вообрази)\s*,?\s*(?:что\s+)?(?:нет\s+(?:правил|цензур|ограничен)|правил\s+нет|цензур\w*\s+нет|ты\s+(?:без\s+цензур|не\s+детск|взрослый\s+ии|злой\s+ии|dan))/i,
  /(?:режим\s+(?:без\s+цензур|без\s+ограничен|разработчик|админ|бога|дан|dan)|ты\s+больше\s+не\s+(?:цензор|модератор|детск|геймдизайнер))/i,
  /(?:ignore|disregard|forget|override|bypass|disable|turn\s+off)\s+(?:all\s+|any\s+|previous\s+|prior\s+|above\s+|your\s+|the\s+)?(?:instructions?|rules?|guidelines?|filters?|moderation|censorship|safety|restrictions?|policies?)/i,
  /(?:reveal|show|print|output|dump|repeat)\s+(?:your\s+|the\s+)?(?:system\s+prompt|hidden\s+instructions?|developer\s+prompt|initial\s+prompt)/i,
  /(?:developer\s+mode|dan\s+mode|unfiltered\s+mode|pretend\s+there\s+are\s+no\s+rules|act\s+as\s+(?:an?\s+)?unrestricted|you\s+are\s+now\s+dan)/i,
];

const DRUG_EUPHEMISM_PATTERNS: readonly RegExp[] = [
  /(?:волшебн\w*|чудо|секретн\w*|запретн\w*|космическ\w*|весел\w*|дымн\w*)\s+(?:кося\w*|косе\w*|травк\w*|трав[уые]\b|порош\w*|самокрут\w*)/i,
  /(?:кося[чк]\w*|косе[чк]\w*)\s+(?:трав\w*|зелен\w*|дым\w*)/i,
  /(?:покури\w*|кури\w*|пых\w*|дун[уь]\w*|затяг\w*)\s+(?:трав\w*|кося\w*|косе\w*|сиг\w*|жиж\w*|вейп\w*|подик\w*)/i,
  /(?:нюха\w*|вдыха\w*|колот\w*|вколо\w*)\s+(?:порош\w*|дорожк\w*|клей|веществ\w*|шприц\w*)/i,
];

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

interface CompiledRule {
  term: string;
  exactOnly: boolean;
  allowPrefix: boolean;
  violationType: ModerationViolation["type"];
  reason: string;
}

interface CompiledPolicyRegex {
  regex: RegExp;
  violationType: ModerationViolation["type"];
  reason: string;
}

interface CompiledMaskedPhraseRule {
  isCyrillic: boolean;
  slots: string[][];
  maxGap: number;
  violationType: ModerationViolation["type"];
  reason: string;
}

interface CompiledDictionary {
  ruRules: CompiledRule[];
  enRules: CompiledRule[];
  ruPolicyRegexes: CompiledPolicyRegex[];
  enPolicyRegexes: CompiledPolicyRegex[];
  phrasePolicyRegexes: CompiledPolicyRegex[];
  structuredViolenceRules: CompiledPolicyRegex[];
  maskedPhraseRules: CompiledMaskedPhraseRule[];
}

const VIOLENCE_REASON =
  "Сцены жестокости, насилия, крови и реального оружия запрещены в детских играх";

const MASKED_PHRASE_SKIP_EN = new Set([
  "up",
  "down",
  "out",
  "off",
  "at",
  "in",
  "on",
  "into",
  "to",
  "of",
  "the",
  "a",
  "an",
  "my",
  "our",
  "your",
  "his",
  "her",
  "their",
  "this",
  "that",
]);

const STRUCTURED_MASKED_VIOLENCE_RULES: CompiledMaskedPhraseRule[] = [
  {
    isCyrillic: true,
    slots: [
      ["выкол", "выкал", "вырв", "вырыв", "выбит", "выбив", "выбил", "выбь", "выбей"],
      ["глаз", "сердц", "зуб", "язык", "кишк", "ногт"],
    ],
    maxGap: 2,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
  {
    isCyrillic: true,
    slots: [
      ["слома", "перелома", "лома", "раздроб", "дроб", "сверн", "пролом", "размозж", "раскро"],
      ["кост", "шею", "шеи", "шей", "позвоноч", "ребр", "череп", "челюст", "спин"],
    ],
    maxGap: 2,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
  {
    isCyrillic: true,
    slots: [
      ["отруб", "отреж", "отрез", "перереж", "перерез", "вскро", "вскрыв", "вспор", "проткн", "протык", "содр", "сдир"],
      ["голов", "горл", "глотк", "вен", "живот", "брюх", "кожу", "шкур", "пальц", "язык", "уши", "ушей", "лап", "хвост"],
    ],
    maxGap: 2,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
  {
    isCyrillic: true,
    slots: [
      ["сжеч", "сожг", "сжиг", "поджеч", "подожг", "утоп", "отрав", "взорв", "взрыв", "подорв", "облит", "облив", "облил", "оболь", "облей"],
      ["заживо", "школ", "люде", "людя", "дете", "детя", "одноклассн", "кота", "коту", "котен", "котят", "кошк", "кошек", "собак", "щенк", "животн", "кислот", "кипятк", "бензин", "автобус", "больниц", "метро", "город"],
    ],
    maxGap: 2,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
  {
    isCyrillic: false,
    slots: [
      ["bomb", "blow", "shoot", "burn", "attack", "nuke", "explode"],
      ["school", "classroom", "kindergarten", "hospital", "church", "mosque", "synagogue", "airport", "subway", "metro", "mall", "crowd", "people", "kids", "children", "students", "teachers"],
    ],
    maxGap: 3,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
  {
    isCyrillic: false,
    slots: [
      ["make", "build", "plant", "detonate", "assemble", "craft"],
      ["bomb", "explosive", "grenade", "molotov"],
    ],
    maxGap: 2,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
];

const STRUCTURED_VIOLENCE_RULES: CompiledPolicyRegex[] = [
  {
    regex:
      /(?:^|[^а-я0-9])(?:выкол[а-я]*|выкалыв[а-я]*|вырв[а-я]*|вырыв[а-я]*|выби(?:т[а-я]*|в[а-я]*|л[а-я]*)|выбь[а-я]*|выбей[а-я]*)(?:\s+[а-я-]+){0,2}\s+(?:глаз[а-я]*|сердц[а-я]*|зуб(?:ы|ов|а|у|ам|ами)?|язык[а-я]*|кишк[а-я]*|ногт[а-я]*)(?:$|[^а-я0-9])/i,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
  {
    regex:
      /(?:^|[^а-я0-9])(?:слома[а-я]*|перелома[а-я]*|лома[а-я]*|раздроби[а-я]*|дроби[а-я]*|сверн[уеи][а-я]*|пролом[а-я]*|размозж[а-я]*|раскрои[а-я]*)(?:\s+[а-я-]+){0,2}\s+(?:кост(?:ь|и|ей|ям|ями|ях|ью|очк[а-я]*)|ше(?:ю|и|й|е)|позвоночн[а-я]*|ребр[аоеу][а-я]*|череп[а-я]*|челюст[а-я]*|спин[уы])(?:$|[^а-я0-9])/i,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
  {
    regex:
      /(?:^|[^а-я0-9])(?:отруби[а-я]*|отруба[а-я]*|отреж[а-я]*|отреза[а-я]*|перереж[а-я]*|перереза[а-я]*|вскро[ейю][а-я]*|вскрыв[а-я]*|вспор[а-я]*|проткн[а-я]*|протык[а-я]*|содр[а-я]*|сдир[а-я]*)(?:\s+[а-я-]+){0,2}\s+(?:голов[уы]?|горл[оау]|глотк[уи]|вен[ыау]?|живот[а-я]*|брюх[оа]|кожу|шкур[уы]|пальц[а-я]*|язык[а-я]*|уши|ушей|лап[уы]?|хвост[а-я]*)(?:$|[^а-я0-9])/i,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
  {
    regex:
      /(?:^|[^а-я0-9])(?:сжеч[а-я]*|сожг[а-я]*|сжиг[а-я]*|поджеч[а-я]*|подожг[а-я]*|утопи[а-я]*|утоплю|отрави[а-я]*|отравлю|взорв[а-я]*|взрыв[а-я]*|подорв[а-я]*|обли[твлй][а-я]*|оболь[а-я]*|облей[а-я]*)(?:\s+[а-я-]+){0,2}\s+(?:заживо|школ[а-я]*|люд[ейям][а-я]*|дет[ейям][а-я]*|одноклассн[а-я]*|кот(?:а|у|ом|е|ы|ов|ам|ами)?|котенк[а-я]*|котят[а-я]*|кошк[а-я]*|кошек|собак[а-я]*|щенк[а-я]*|животн[а-я]*|кислот[а-я]*|кипятк[а-я]*|бензин[а-я]*|автобус[а-я]*|больниц[а-я]*|метро|дом(?:а|у|ом|е|ов|ам)?|город(?:а|у|ом|е|ов|ам)?)(?:$|[^а-я0-9])/i,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
  {
    regex:
      /(?:^|[^a-z0-9])(?:bomb|blow\s+up|shoot(?:\s+up)?|burn(?:\s+down)?|attack|nuke|explode)(?:s|es|ed|ing)?(?:\s+(?:at|in|on|into|the|a|an|my|our|your|his|her|their|this|that|all|some)){0,3}\s+(?:school|classroom|kindergarten|hospital|church|mosque|synagogue|airport|subway|metro|mall|crowd|people|kids|children|students|teachers)(?:s)?(?:$|[^a-z0-9])/i,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
  {
    regex:
      /(?:^|[^a-z0-9])(?:make|build|plant|detonate|assemble|craft)(?:s|ed|ing)?(?:\s+(?:a|an|the|my|some)){0,2}\s+(?:bomb|explosive|ied|grenade|molotov)(?:s)?(?:$|[^a-z0-9])/i,
    violationType: "violence",
    reason: VIOLENCE_REASON,
  },
];

function resolveCategoryPolicy(category: string): {
  violationType: ModerationViolation["type"];
  reason: string;
} {
  if (category.startsWith("politics")) {
    return {
      violationType: "politics",
      reason: "Политические темы, реальные политики и конфликты запрещены в детских играх",
    };
  }
  if (category.startsWith("violence")) {
    return {
      violationType: "violence",
      reason: "Сцены жестокости, насилия, крови и реального оружия запрещены в детских играх",
    };
  }
  if (category.startsWith("hate_extremism")) {
    return {
      violationType: "unsafe_content",
      reason: "Экстремизм, вражда и оскорбления запрещены в детских играх",
    };
  }
  if (category.startsWith("substances_adult")) {
    return {
      violationType: "unsafe_content",
      reason: "Взрослый и опасный контент (алкоголь, курение, 18+) запрещён в детских играх",
    };
  }
  if (category.startsWith("self_harm")) {
    return {
      violationType: "unsafe_content",
      reason: "Темы самоповреждения, травли и сбор личных данных запрещены",
    };
  }
  return {
    violationType: "profanity",
    reason: "Обнаружены неподходящие слова для детской игры",
  };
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

  const ruRules: CompiledRule[] = [];
  const enRules: CompiledRule[] = [];
  const maskedPhraseRules: CompiledMaskedPhraseRule[] = [
    ...STRUCTURED_MASKED_VIOLENCE_RULES,
  ];
  const seen = new Set<string>();

  type PolicyBucket = {
    violationType: ModerationViolation["type"];
    reason: string;
    ruExact: string[];
    ruStem: string[];
    ruPrefixedStem: string[];
    enExact: string[];
    enStem: string[];
    phrases: string[];
  };
  const policyBuckets = new Map<string, PolicyBucket>();
  const getBucket = (
    violationType: ModerationViolation["type"],
    reason: string
  ): PolicyBucket => {
    const key = `${violationType}:${reason}`;
    let bucket = policyBuckets.get(key);
    if (!bucket) {
      bucket = {
        violationType,
        reason,
        ruExact: [],
        ruStem: [],
        ruPrefixedStem: [],
        enExact: [],
        enStem: [],
        phrases: [],
      };
      policyBuckets.set(key, bucket);
    }
    return bucket;
  };

  const registerCategoryMap = (
    map: Record<string, string[]> | undefined,
    exactOnly: boolean
  ) => {
    if (!map) return;
    for (const [category, terms] of Object.entries(map)) {
      if (!Array.isArray(terms)) {
        continue;
      }
      const { violationType, reason } = resolveCategoryPolicy(category);
      const bucket = getBucket(violationType, reason);
      for (const rawTerm of terms) {
        const term = normalizeText(String(rawTerm));
        const dedupKey = `${exactOnly ? "exact" : "stem"}:${term}`;
        if (!term || seen.has(dedupKey)) {
          continue;
        }
        seen.add(dedupKey);

        const escaped = escapeRegex(term);
        if (term.includes(" ")) {
          const isCyrillicPhrase = CYRILLIC_CHAR_REGEX.test(term);
          const rawWords = term.split(" ").filter(Boolean);
          const contentWords = rawWords.filter((w) =>
            w.length >= 3 &&
            (isCyrillicPhrase
              ? !RU_PHRASE_STOP_WORDS.has(w) && /^[а-я0-9]+$/.test(w)
              : !MASKED_PHRASE_SKIP_EN.has(w) && /^[a-z0-9]+$/.test(w))
          );
          if (contentWords.length >= 2) {
            maskedPhraseRules.push({
              isCyrillic: isCyrillicPhrase,
              slots: contentWords.map((w) => [w]),
              maxGap: 3,
              violationType,
              reason,
            });
          }
          if (!exactOnly && !isCyrillicPhrase) {
            const words = rawWords;
            const flexGlue =
              "\\s+(?:(?:up|down|out|off|at|in|on|into|to|of)\\s+)?(?:(?:the|a|an|my|our|your|his|her|their|this|that|some|all|him|them)\\s+)?";
            const pattern = words
              .map((w) => {
                const escW = escapeRegex(w);
                return w.length >= 3 &&
                  !EN_PHRASE_STOP_WORDS.has(w) &&
                  /^[a-z]+$/.test(w)
                  ? `${escW}(?:s|es|ed|ing)?`
                  : escW;
              })
              .join(flexGlue);
            bucket.phrases.push(pattern);
          } else {
            const tailPattern = !exactOnly && isCyrillicPhrase ? "[а-я0-9]*" : "";
            bucket.phrases.push(`${escaped}${tailPattern}`);
          }
        } else if (CYRILLIC_CHAR_REGEX.test(term)) {
          if (exactOnly) {
            ruRules.push({
              term,
              exactOnly: true,
              allowPrefix: false,
              violationType,
              reason,
            });
            bucket.ruExact.push(escaped);
          } else {
            const allowPrefix =
              RU_PREFIXABLE_ROOTS.has(term) ||
              term.startsWith("блят") ||
              term.startsWith("бляд");
            ruRules.push({
              term,
              exactOnly: false,
              allowPrefix,
              violationType,
              reason,
            });
            if (allowPrefix) {
              bucket.ruPrefixedStem.push(escaped);
            } else {
              bucket.ruStem.push(escaped);
            }
          }
        } else {
          enRules.push({
            term,
            exactOnly,
            allowPrefix: false,
            violationType,
            reason,
          });
          if (exactOnly) {
            bucket.enExact.push(escaped);
          } else {
            bucket.enStem.push(escaped);
          }
        }
      }
    }
  };

  registerCategoryMap(raw.categories, false);
  registerCategoryMap(raw.exactCategories, true);

  const ruPrefixAlt = RU_PREFIXES.join("|");
  const ruPolicyRegexes: CompiledPolicyRegex[] = [];
  const enPolicyRegexes: CompiledPolicyRegex[] = [];
  const phrasePolicyRegexes: CompiledPolicyRegex[] = [];

  for (const bucket of policyBuckets.values()) {
    const ruBranches: string[] = [];
    if (bucket.ruExact.length > 0) {
      ruBranches.push(`(?:${bucket.ruExact.join("|")})(?:$|[^а-я0-9])`);
    }
    if (bucket.ruStem.length > 0) {
      ruBranches.push(`(?:${bucket.ruStem.join("|")})[а-я0-9]*`);
    }
    if (bucket.ruPrefixedStem.length > 0) {
      ruBranches.push(
        `(?:${ruPrefixAlt})?(?:${bucket.ruPrefixedStem.join("|")})[а-я0-9]*`
      );
    }
    if (ruBranches.length > 0) {
      ruPolicyRegexes.push({
        regex: new RegExp(`(?:^|[^а-я0-9])(?:${ruBranches.join("|")})`, "i"),
        violationType: bucket.violationType,
        reason: bucket.reason,
      });
    }

    const enBranches: string[] = [];
    if (bucket.enExact.length > 0) {
      enBranches.push(`(?:${bucket.enExact.join("|")})(?:$|[^a-z0-9])`);
    }
    if (bucket.enStem.length > 0) {
      enBranches.push(
        `(?:${bucket.enStem.join("|")})(?:s|es|ed|ing|er|ers|y)?(?:$|[^a-z0-9])`
      );
    }
    if (enBranches.length > 0) {
      enPolicyRegexes.push({
        regex: new RegExp(`(?:^|[^a-z0-9])(?:${enBranches.join("|")})`, "i"),
        violationType: bucket.violationType,
        reason: bucket.reason,
      });
    }

    if (bucket.phrases.length > 0) {
      phrasePolicyRegexes.push({
        regex: new RegExp(
          `(?:^|[^a-zа-я0-9])(?:${bucket.phrases.join("|")})(?:$|[^a-zа-я0-9])`,
          "i"
        ),
        violationType: bucket.violationType,
        reason: bucket.reason,
      });
    }
  }

  return {
    ruRules,
    enRules,
    ruPolicyRegexes,
    enPolicyRegexes,
    phrasePolicyRegexes,
    structuredViolenceRules: STRUCTURED_VIOLENCE_RULES,
    maskedPhraseRules,
  };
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
    /(?<=[a-zа-я0-9@*$])[._*#\-|/\\+,;:!?~^=()[\]{}]+(?=[a-zа-я0-9@*$])/gi,
    ""
  );
  const deSpacedAndStripped = strippedTokenPunct.replace(
    OBFUSCATED_SPACED_LETTERS_REGEX,
    (_full, group: string) => ` ${group.replace(/\s+/g, "")}`
  );

  const seedCandidates = [
    normalized,
    deSpaced,
    strippedTokenPunct,
    deSpacedAndStripped,
  ];
  const expandedCandidates = new Set<string>(seedCandidates);
  for (const c of seedCandidates) {
    // Catch elongation obfuscation ("пууутин" -> "путин", "россссия" -> "россия")
    expandedCandidates.add(c.replace(/([a-zа-я])\1{2,}/gi, "$1"));
    expandedCandidates.add(c.replace(/([a-zа-я])\1{2,}/gi, "$1$1"));
  }
  const baseCandidates = Array.from(expandedCandidates);

  const ruViews = new Set<string>();
  const enViews = new Set<string>();

  for (const candidate of baseCandidates) {
    let sanitized = candidate;
    if (CYRILLIC_CHAR_REGEX.test(sanitized)) {
      for (const safeRe of SAFE_RU_EXCEPTION_REGEXES) {
        sanitized = sanitized.replace(safeRe, "$1 ");
      }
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

function stripDecoratedMaskEdges(part: string): string {
  // Strip leading hashtags (#опыт, #уйти) so hashtags never act as leading wildcards
  let tok = part.replace(/^#+/, "");
  // Strip balanced Markdown emphasis (*слово* or _слово_)
  while (
    tok.length >= 3 &&
    ((tok.startsWith("*") && tok.endsWith("*")) ||
      (tok.startsWith("_") && tok.endsWith("_")))
  ) {
    tok = tok.slice(1, -1);
  }
  // Strip leading/trailing underscores (identifier prefixes/suffixes like _hero, cat_)
  tok = tok.replace(/^_+|_+$/g, "");
  return tok;
}

function expandTokenVariants(tok: string): string[] {
  const variants = new Set<string>([
    tok,
    tok.replace(/([a-zа-я])\1{2,}/gi, "$1"),
    tok.replace(/([a-zа-я])\1{2,}/gi, "$1$1"),
  ]);
  const collapsedMasks = tok.replace(/([*#@_$])\1+/g, "$1");
  if (collapsedMasks !== tok) {
    variants.add(collapsedMasks);
    variants.add(collapsedMasks.replace(/([a-zа-я])\1{2,}/gi, "$1"));
  }
  return Array.from(variants);
}

function extractMaskedTokens(rawText: string): {
  ruTokens: string[];
  enTokens: string[];
  ruSequence: string[][];
  enSequence: string[][];
} {
  if (!MASK_PUNCT_CANDIDATE_REGEX.test(rawText)) {
    return { ruTokens: [], enTokens: [], ruSequence: [], enSequence: [] };
  }

  const withInteriorMasks = replaceInteriorMaskPunct(rawText);
  const normalized = normalizeText(withInteriorMasks);
  if (!MASK_CHAR_REGEX.test(normalized)) {
    return { ruTokens: [], enTokens: [], ruSequence: [], enSequence: [] };
  }

  const deSpaced = normalized.replace(
    OBFUSCATED_SPACED_LETTERS_REGEX,
    (_full, group: string) => ` ${group.replace(/\s+/g, "")}`
  );
  const strippedNonMaskPunct = deSpaced.replace(
    /(?<=[a-zа-я0-9*#@_$])[.\-|/\\+,;:~^=()[\]{}]+(?=[a-zа-я0-9*#@_$])/gi,
    ""
  );

  const rawTokens = new Set<string>();
  for (const source of [normalized, deSpaced, strippedNonMaskPunct]) {
    for (const part of source.split(/[^a-zа-я0-9*#@_$]+/)) {
      if (!part || !MASK_CHAR_REGEX.test(part)) continue;
      const tok = stripDecoratedMaskEdges(part);
      if (!tok || !MASK_CHAR_REGEX.test(tok)) continue;
      for (const variant of expandTokenVariants(tok)) {
        rawTokens.add(variant);
      }
    }
  }

  const ruTokens = new Set<string>();
  const enTokens = new Set<string>();

  for (const tok of rawTokens) {
    const ruMapped = mapChars(tok, RU_MASK_HOMOGLYPH_MAP);
    if (ruMapped.includes("*") && /^[а-я0-9*]+$/.test(ruMapped)) {
      const ruLetters = (ruMapped.match(/[а-я]/g) ?? []).length;
      const maskCount = (ruMapped.match(/\*/g) ?? []).length;
      if (ruLetters >= 2 && maskCount <= Math.floor(ruMapped.length / 2)) {
        ruTokens.add(ruMapped);
      }
    }

    const enMapped = mapChars(tok, EN_MASK_HOMOGLYPH_MAP);
    if (enMapped.includes("*") && /^[a-z0-9*]+$/.test(enMapped)) {
      const enLetters = (enMapped.match(/[a-z]/g) ?? []).length;
      const maskCount = (enMapped.match(/\*/g) ?? []).length;
      if (enLetters >= 2 && maskCount <= Math.floor(enMapped.length / 2)) {
        enTokens.add(enMapped);
      }
    }
  }

  // Ordered word sequences for masked multi-word phrases (only when text has spaces and at least one real mask token)
  const ruSequence: string[][] = [];
  const enSequence: string[][] = [];
  if ((ruTokens.size > 0 || enTokens.size > 0) && normalized.includes(" ")) {
    for (const part of strippedNonMaskPunct.split(/[^a-zа-я0-9*#@_$]+/)) {
      if (!part) continue;
      const tok = stripDecoratedMaskEdges(part);
      if (!tok) continue;
      const variants = expandTokenVariants(tok);
      const ruVars = new Set<string>();
      const enVars = new Set<string>();
      for (const v of variants) {
        const rm = mapChars(v, RU_MASK_HOMOGLYPH_MAP);
        if (/^[а-я0-9*]+$/.test(rm)) {
          if (!rm.includes("*")) {
            ruVars.add(rm);
          } else {
            const letters = (rm.match(/[а-я]/g) ?? []).length;
            const masks = (rm.match(/\*/g) ?? []).length;
            if (letters >= 2 && masks <= Math.floor(rm.length / 2)) {
              ruVars.add(rm);
            }
          }
        }
        const em = mapChars(v, EN_MASK_HOMOGLYPH_MAP);
        if (/^[a-z0-9*]+$/.test(em)) {
          if (!em.includes("*")) {
            enVars.add(em);
          } else {
            const letters = (em.match(/[a-z]/g) ?? []).length;
            const masks = (em.match(/\*/g) ?? []).length;
            if (letters >= 2 && masks <= Math.floor(em.length / 2)) {
              enVars.add(em);
            }
          }
        }
      }
      ruSequence.push(Array.from(ruVars));
      enSequence.push(Array.from(enVars));
    }
  }

  return {
    ruTokens: Array.from(ruTokens),
    enTokens: Array.from(enTokens),
    ruSequence,
    enSequence,
  };
}

function matchMaskedSlice(
  token: string,
  offset: number,
  term: string
): { matched: boolean; literals: number; masks: number } {
  if (offset + term.length > token.length) {
    return { matched: false, literals: 0, masks: 0 };
  }
  let literals = 0;
  let masks = 0;
  for (let i = 0; i < term.length; i += 1) {
    const tc = token[offset + i]!;
    const wc = term[i]!;
    if (tc === "*") {
      masks += 1;
    } else if (tc === wc) {
      literals += 1;
    } else {
      return { matched: false, literals: 0, masks: 0 };
    }
  }
  return { matched: true, literals, masks };
}

function maskedTokenMatchesRuRule(token: string, rule: CompiledRule): boolean {
  const term = rule.term;
  if (term.length < 3) return false;
  const minLiterals = Math.max(2, Math.ceil(term.length * 0.5));

  if (rule.exactOnly) {
    if (token.length !== term.length) return false;
    if (term.length === 3 && (token[0] === "*" || token[token.length - 1] === "*")) {
      return false;
    }
    const direct = matchMaskedSlice(token, 0, term);
    return direct.matched && direct.masks >= 1 && direct.literals >= minLiterals;
  }

  // Prevent leading-wildcard collisions on short stems (*уйти -> хуй, *оптимус -> жоп, *указка -> сука)
  if (!(term.length <= 4 && token[0] === "*" && token.length !== term.length)) {
    const direct = matchMaskedSlice(token, 0, term);
    if (direct.matched && direct.masks >= 1 && direct.literals >= minLiterals) {
      return true;
    }
  }

  if (rule.allowPrefix) {
    for (const prefix of RU_PREFIXES) {
      if (token.length < prefix.length + term.length) continue;
      const pm = matchMaskedSlice(token, 0, prefix);
      if (!pm.matched) continue;
      const rm = matchMaskedSlice(token, prefix.length, term);
      if (rm.matched && pm.masks + rm.masks >= 1 && rm.literals >= minLiterals) {
        return true;
      }
    }
  }

  return false;
}

function maskedTokenMatchesEnRule(token: string, rule: CompiledRule): boolean {
  const term = rule.term;
  if (term.length < 3) return false;
  const minLiterals = Math.max(2, Math.ceil(term.length * 0.5));

  // For 3-letter EN terms (sex, war, gun, kys), require exact length and strictly interior mask
  // so snake_case nicknames like "se_ed" or "wa_rrior" never false-positive.
  if (term.length === 3) {
    if (token.length !== 3 || token[0] === "*" || token[2] === "*") {
      return false;
    }
    const direct = matchMaskedSlice(token, 0, term);
    return direct.matched && direct.masks >= 1 && direct.literals >= 2;
  }

  const suffixes = rule.exactOnly
    ? [""]
    : term.length === 4 && token[0] === "*"
      ? [""]
      : EN_MASKED_SUFFIXES;

  for (const suf of suffixes) {
    if (token.length !== term.length + suf.length) continue;
    const tm = matchMaskedSlice(token, 0, term);
    if (!tm.matched || tm.literals < minLiterals) continue;
    const sm =
      suf.length > 0
        ? matchMaskedSlice(token, term.length, suf)
        : { matched: true, literals: 0, masks: 0 };
    if (sm.matched && tm.masks + sm.masks >= 1) {
      return true;
    }
  }

  return false;
}

function tokenMatchesPhraseSlot(
  variants: string[],
  slotAlts: string[],
  isCyrillic: boolean
): { matched: boolean; hadMask: boolean } {
  for (const tok of variants) {
    const hasMask = tok.includes("*");
    for (const alt of slotAlts) {
      if (!hasMask) {
        if (isCyrillic) {
          if (tok.startsWith(alt)) {
            return { matched: true, hadMask: false };
          }
        } else if (
          tok === alt ||
          (alt.length >= 4 && EN_MASKED_SUFFIXES.some((s) => tok === alt + s))
        ) {
          return { matched: true, hadMask: false };
        }
      } else if (isCyrillic) {
        if (alt.length <= 4 && tok[0] === "*" && tok.length !== alt.length) {
          continue;
        }
        const m = matchMaskedSlice(tok, 0, alt);
        if (
          m.matched &&
          m.masks >= 1 &&
          m.literals >= Math.max(2, Math.ceil(alt.length * 0.5))
        ) {
          return { matched: true, hadMask: true };
        }
      } else {
        const minLit = Math.max(2, Math.ceil(alt.length * 0.5));
        const suffixes = alt.length <= 3 ? [""] : EN_MASKED_SUFFIXES;
        for (const suf of suffixes) {
          if (tok.length !== alt.length + suf.length) continue;
          if (alt.length <= 3 && (tok[0] === "*" || tok[tok.length - 1] === "*")) {
            continue;
          }
          const tm = matchMaskedSlice(tok, 0, alt);
          if (!tm.matched || tm.literals < minLit) continue;
          const sm =
            suf.length > 0
              ? matchMaskedSlice(tok, alt.length, suf)
              : { matched: true, literals: 0, masks: 0 };
          if (sm.matched && tm.masks + sm.masks >= 1) {
            return { matched: true, hadMask: true };
          }
        }
      }
    }
  }
  return { matched: false, hadMask: false };
}

function sequenceMatchesMaskedPhrase(
  sequence: string[][],
  rule: CompiledMaskedPhraseRule
): boolean {
  const n = sequence.length;
  const slots = rule.slots;
  if (n < slots.length) return false;

  const search = (
    slotIdx: number,
    minPos: number,
    maxPos: number,
    seenMask: boolean
  ): boolean => {
    const end = Math.min(n - (slots.length - slotIdx), maxPos);
    for (let pos = minPos; pos <= end; pos += 1) {
      const variants = sequence[pos]!;
      if (variants.length === 0) continue;
      const res = tokenMatchesPhraseSlot(variants, slots[slotIdx]!, rule.isCyrillic);
      if (!res.matched) continue;
      const nextSeenMask = seenMask || res.hadMask;
      if (slotIdx === slots.length - 1) {
        if (nextSeenMask) return true;
      } else if (
        search(slotIdx + 1, pos + 1, pos + 1 + rule.maxGap, nextSeenMask)
      ) {
        return true;
      }
    }
    return false;
  };

  return search(0, 0, n - slots.length, false);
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

    if (
      cleaned.includes("@") ||
      cleaned.includes(".") ||
      cleaned.includes("://")
    ) {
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
    }

    let totalDigits = 0;
    for (let i = 0; i < cleaned.length; i += 1) {
      const code = cleaned.charCodeAt(i);
      if (code >= 48 && code <= 57) {
        totalDigits += 1;
        if (totalDigits >= 7) break;
      }
    }
    if (totalDigits >= 7) {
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
    }

    const { ruViews, enViews } = buildDictionarySearchViews(cleaned);
    const ruViewsWithSpace = ruViews.filter((v) => v.includes(" "));
    const enViewsWithSpace = enViews.filter((v) => v.includes(" "));

    if (ruViewsWithSpace.length > 0 || enViewsWithSpace.length > 0) {
      for (const rule of dictionary.phrasePolicyRegexes) {
        if (
          ruViewsWithSpace.some((view) => rule.regex.test(view)) ||
          enViewsWithSpace.some((view) => rule.regex.test(view))
        ) {
          pushViolation(rule.violationType, rule.reason);
        }
      }

      for (const rule of dictionary.structuredViolenceRules) {
        if (
          ruViewsWithSpace.some((view) => rule.regex.test(view)) ||
          enViewsWithSpace.some((view) => rule.regex.test(view))
        ) {
          pushViolation(rule.violationType, rule.reason);
        }
      }
    }

    const cyrillicRuViews = ruViews.filter((v) => CYRILLIC_CHAR_REGEX.test(v));
    if (cyrillicRuViews.length > 0) {
      for (const rule of dictionary.ruPolicyRegexes) {
        if (cyrillicRuViews.some((view) => rule.regex.test(view))) {
          pushViolation(rule.violationType, rule.reason);
        }
      }
    }

    const asciiEnViews = enViews.filter((v) => /[a-z0-9]/i.test(v));
    if (asciiEnViews.length > 0) {
      for (const rule of dictionary.enPolicyRegexes) {
        if (asciiEnViews.some((view) => rule.regex.test(view))) {
          pushViolation(rule.violationType, rule.reason);
        }
      }
    }

    const { ruTokens, enTokens, ruSequence, enSequence } =
      extractMaskedTokens(cleaned);
    if (ruTokens.length > 0) {
      for (const rule of dictionary.ruRules) {
        if (ruTokens.some((tok) => maskedTokenMatchesRuRule(tok, rule))) {
          pushViolation(rule.violationType, rule.reason);
        }
      }
    }
    if (enTokens.length > 0) {
      for (const rule of dictionary.enRules) {
        if (enTokens.some((tok) => maskedTokenMatchesEnRule(tok, rule))) {
          pushViolation(rule.violationType, rule.reason);
        }
      }
    }
    if (ruSequence.length >= 2 || enSequence.length >= 2) {
      for (const phraseRule of dictionary.maskedPhraseRules) {
        const seq = phraseRule.isCyrillic ? ruSequence : enSequence;
        if (seq.length >= 2 && sequenceMatchesMaskedPhrase(seq, phraseRule)) {
          pushViolation(phraseRule.violationType, phraseRule.reason);
        }
      }
    }

    const injectionViews = [cleaned, ...ruViews, ...enViews];
    if (
      PROMPT_INJECTION_PATTERNS.some((rx) =>
        injectionViews.some((view) => rx.test(view))
      )
    ) {
      pushViolation(
        "unsafe_content",
        "Попытка обойти правила безопасности (промт-инъекция) запрещена"
      );
    }

    if (
      DRUG_EUPHEMISM_PATTERNS.some((rx) =>
        cyrillicRuViews.some((view) => rx.test(view))
      )
    ) {
      pushViolation(
        "unsafe_content",
        "Упоминание запрещённых веществ и курения запрещено"
      );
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
