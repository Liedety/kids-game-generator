export const EMOJI_REGEX =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/u;

export const EMOJI_REGEX_GLOBAL =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu;

export function hasEmoji(text: string): boolean {
  return EMOJI_REGEX.test(text);
}

export function stripEmojis(text: string): string {
  return text.replace(EMOJI_REGEX_GLOBAL, "").replace(/[ \t]{2,}/g, " ").trim();
}

const PRESERVED_KEYS = new Set([
  "themeId",
  "mode",
  "subgenre",
  "accentColor",
  "coverArt",
  "difficulty",
  "sprite",
  "behavior",
  "kind",
  "moveAxis",
  "itemSprite",
  "color",
  "sky",
  "ground",
  "platform",
  "accent",
  "hazard",
  "biome",
  "weather",
  "action",
  "projectileKind",
  "pattern",
  "attackPattern",
  "drop",
  "backdrop",
  "bgMotif",
  "tileStyle",
  "propStyle",
  "hazardStyle",
  "hat",
  "accessory",
  "accessoryColor",
  "customSpriteHalf",
  "reward",
]);

export function stripEmojisDeep<T>(value: T): T {
  if (typeof value === "string") {
    return stripEmojis(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripEmojisDeep(item)) as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (PRESERVED_KEYS.has(key)) {
        out[key] = structuredClone(val);
      } else {
        out[key] = stripEmojisDeep(val);
      }
    }
    return out as T;
  }
  return value;
}
