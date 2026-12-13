import { z } from "zod";
import { extractRuColorHex, hasWordPrefix, normalizeRu } from "./cyrillicMatch.js";

export const STICKER_BODY_SHAPES = [
  "log",
  "cup",
  "cube",
  "round",
  "cat",
  "shark",
  "ghost",
  "slime",
  "robot",
  "dino",
  "star",
  "crystal",
  "donut",
  "rocket",
  "cloud",
  "car",
  "dog",
  "fox",
  "penguin",
  "astronaut",
  "wizard",
  "knight_body",
  "jellyfish",
  "bee",
  "ufo",
  "chest",
  "pizza",
] as const;

export const STICKER_EYE_STYLES = [
  "big",
  "happy",
  "cool_visor",
  "angry",
  "lashes",
  "pixel",
] as const;

export const STICKER_HAT_STYLES = [
  "none",
  "crown",
  "cap",
  "ninja_band",
  "helmet",
  "foam_heart",
  "bunny_ears",
  "pirate_hat",
  "antenna",
  "wizard_hat",
  "horns",
  "halo",
  "headphones",
] as const;

export const STICKER_OUTFIT_STYLES = [
  "none",
  "tutu",
  "cape",
  "tie",
  "armor",
  "sneakers",
  "wings",
  "jetpack",
  "scarf",
] as const;

export const STICKER_PROP_STYLES = [
  "none",
  "bat",
  "sword",
  "wand",
  "blaster",
  "shield",
  "flag",
  "trident",
  "staff",
  "hammer",
] as const;

const HexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/)
  .catch("#38BDF8");

export const StickerRecipeSchema = z.object({
  body: z.enum(STICKER_BODY_SHAPES).catch("round"),
  eyes: z.enum(STICKER_EYE_STYLES).catch("big"),
  hat: z.enum(STICKER_HAT_STYLES).catch("none"),
  outfit: z.enum(STICKER_OUTFIT_STYLES).catch("none"),
  prop: z.enum(STICKER_PROP_STYLES).catch("none"),
  primaryColor: HexColorSchema,
  secondaryColor: HexColorSchema.catch("#FACC15"),
  accentColor: HexColorSchema.catch("#FF5A36"),
});

export type StickerRecipe = z.infer<typeof StickerRecipeSchema>;

const FALLBACK_PALETTES = [
  { primary: "#38BDF8", secondary: "#FACC15", accent: "#FF5A36" },
  { primary: "#F472B6", secondary: "#FEF3C7", accent: "#00A896" },
  { primary: "#22C55E", secondary: "#FDE047", accent: "#F97316" },
  { primary: "#A855F7", secondary: "#E0F2FE", accent: "#FACC15" },
  { primary: "#FB923C", secondary: "#FFF7ED", accent: "#EF4444" },
];

const NON_BIPEDAL_BODIES = new Set<StickerRecipe["body"]>([
  "star",
  "crystal",
  "donut",
  "rocket",
  "car",
  "ufo",
  "chest",
  "pizza",
  "jellyfish",
  "bee",
]);

function renderBody(body: StickerRecipe["body"], p: string, s: string): {
  markup: string;
  eyeY: number;
  hasFace: boolean;
} {
  switch (body) {
    case "log":
      return {
        eyeY: 26,
        hasFace: true,
        markup: `<rect x="20" y="10" width="24" height="38" rx="9" fill="${p}" stroke="#111827" stroke-width="2.8"/><ellipse cx="32" cy="12" rx="10" ry="3.5" fill="${s}" stroke="#111827" stroke-width="2.2"/><path d="M25 19 V43 M39 18 V44" stroke="#111827" stroke-width="1.5" opacity="0.35"/>`,
      };
    case "cup":
      return {
        eyeY: 28,
        hasFace: true,
        markup: `<path d="M45 22 C53 22 53 34 45 34" fill="none" stroke="#111827" stroke-width="3" stroke-linecap="round"/><path d="M18 19 H46 L42 42 Q32 45 22 42 Z" fill="${p}" stroke="#111827" stroke-width="2.8" stroke-linejoin="round"/><ellipse cx="32" cy="19" rx="14" ry="5" fill="${s}" stroke="#111827" stroke-width="2.2"/>`,
      };
    case "cube":
      return {
        eyeY: 25,
        hasFace: true,
        markup: `<rect x="17" y="12" width="30" height="30" rx="5" fill="${p}" stroke="#111827" stroke-width="2.8"/><rect x="20" y="42" width="24" height="11" rx="3" fill="${s}" stroke="#111827" stroke-width="2.4"/><ellipse cx="24" cy="17" rx="4" ry="2" fill="#FFFFFF" opacity="0.25"/>`,
      };
    case "cat":
      return {
        eyeY: 29,
        hasFace: true,
        markup: `<path d="M17 24 L15 9 L27 17 Z" fill="${p}" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/><path d="M47 24 L49 9 L37 17 Z" fill="${p}" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/><circle cx="32" cy="30" r="16" fill="${p}" stroke="#111827" stroke-width="2.8"/><rect x="23" y="44" width="18" height="10" rx="5" fill="${s}" stroke="#111827" stroke-width="2.4"/><ellipse cx="25" cy="21" rx="4" ry="2" fill="#FFFFFF" opacity="0.22"/>`,
      };
    case "shark":
      return {
        eyeY: 27,
        hasFace: true,
        markup: `<path d="M26 16 L33 6 L37 17 Z" fill="${p}" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/><path d="M10 34 L5 24 L15 28 L7 40 Z" fill="${p}" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/><ellipse cx="34" cy="31" rx="19" ry="14" fill="${p}" stroke="#111827" stroke-width="2.8"/><path d="M21 36 Q34 44 49 36 Q45 43 34 44 Z" fill="${s}"/>`,
      };
    case "ghost":
      return {
        eyeY: 27,
        hasFace: true,
        markup: `<path d="M16 32 A16 16 0 0 1 48 32 V50 L41 45 L35 50 L29 45 L23 50 L16 45 Z" fill="${p}" stroke="#111827" stroke-width="2.8" stroke-linejoin="round"/><ellipse cx="25" cy="22" rx="4" ry="2.2" fill="#FFFFFF" opacity="0.26"/>`,
      };
    case "slime":
      return {
        eyeY: 32,
        hasFace: true,
        markup: `<path d="M13 42 Q14 17 32 17 Q50 17 51 42 Q51 50 32 50 Q13 50 13 42 Z" fill="${p}" stroke="#111827" stroke-width="2.8"/><ellipse cx="25" cy="24" rx="5" ry="2.5" fill="#FFFFFF" opacity="0.55"/>`,
      };
    case "robot":
      return {
        eyeY: 26,
        hasFace: true,
        markup: `<rect x="17" y="15" width="30" height="23" rx="6" fill="${p}" stroke="#111827" stroke-width="2.8"/><rect x="21" y="38" width="22" height="14" rx="5" fill="${s}" stroke="#111827" stroke-width="2.6"/><circle cx="32" cy="45" r="3" fill="#22D3EE" stroke="#111827" stroke-width="1.6"/>`,
      };
    case "dino":
      return {
        eyeY: 25,
        hasFace: true,
        markup: `<path d="M18 22 L14 14 L23 16 L27 10 L33 15 Z" fill="${s}" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/><circle cx="33" cy="28" r="15" fill="${p}" stroke="#111827" stroke-width="2.8"/><ellipse cx="42" cy="31" rx="8" ry="6" fill="${p}" stroke="#111827" stroke-width="2.4"/><rect x="22" y="42" width="18" height="12" rx="5" fill="${p}" stroke="#111827" stroke-width="2.6"/>`,
      };
    case "star":
      return {
        eyeY: 31,
        hasFace: false,
        markup: `<polygon points="32,8 39,23 55,25 43,36 46,53 32,45 18,53 21,36 9,25 25,23" fill="${p}" stroke="#111827" stroke-width="2.8" stroke-linejoin="round"/><circle cx="32" cy="32" r="9" fill="${s}" opacity="0.8"/>`,
      };
    case "crystal":
      return {
        eyeY: 31,
        hasFace: false,
        markup: `<polygon points="32,9 51,26 32,55 13,26" fill="${p}" stroke="#111827" stroke-width="2.8" stroke-linejoin="round"/><polygon points="32,9 41,26 32,55 23,26" fill="${s}" opacity="0.65"/>`,
      };
    case "donut":
      return {
        eyeY: 28,
        hasFace: false,
        markup: `<circle cx="32" cy="32" r="19" fill="${p}" stroke="#111827" stroke-width="2.8"/><path d="M14 29 Q22 20 32 20 Q42 20 50 29 Q45 36 39 33 Q32 37 25 33 Q19 36 14 29 Z" fill="${s}" stroke="#111827" stroke-width="2.2"/><circle cx="32" cy="32" r="6.5" fill="#FAF9F6" stroke="#111827" stroke-width="2.4"/>`,
      };
    case "rocket":
      return {
        eyeY: 26,
        hasFace: false,
        markup: `<path d="M32 7 C42 17 44 34 40 46 H24 C20 34 22 17 32 7 Z" fill="${p}" stroke="#111827" stroke-width="2.8" stroke-linejoin="round"/><path d="M24 36 L14 48 L24 46 Z" fill="${s}" stroke="#111827" stroke-width="2.2"/><path d="M40 36 L50 48 L40 46 Z" fill="${s}" stroke="#111827" stroke-width="2.2"/><circle cx="32" cy="25" r="5.5" fill="#38BDF8" stroke="#111827" stroke-width="2.2"/><polygon points="27,46 32,57 37,46" fill="#F59E0B"/>`,
      };
    case "cloud":
      return {
        eyeY: 32,
        hasFace: true,
        markup: `<circle cx="24" cy="33" r="11" fill="${p}" stroke="#111827" stroke-width="2.6"/><circle cx="40" cy="33" r="11" fill="${p}" stroke="#111827" stroke-width="2.6"/><circle cx="32" cy="25" r="13" fill="${p}" stroke="#111827" stroke-width="2.6"/><rect x="18" y="30" width="28" height="13" rx="6" fill="${p}"/>`,
      };
    case "car":
      return {
        eyeY: 30,
        hasFace: false,
        markup: `<path d="M14 34 L20 22 H42 L49 34 Z" fill="${s}" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/><rect x="8" y="32" width="48" height="14" rx="6" fill="${p}" stroke="#111827" stroke-width="2.8"/><rect x="21" y="24" width="19" height="8" rx="2.5" fill="#E0F2FE" stroke="#111827" stroke-width="2"/><circle cx="18" cy="46" r="6" fill="#1E293B" stroke="#111827" stroke-width="2.4"/><circle cx="18" cy="46" r="2.3" fill="#CBD5E1"/><circle cx="46" cy="46" r="6" fill="#1E293B" stroke="#111827" stroke-width="2.4"/><circle cx="46" cy="46" r="2.3" fill="#CBD5E1"/><circle cx="52" cy="38" r="2.5" fill="#FACC15"/>`,
      };
    case "dog":
      return {
        eyeY: 28,
        hasFace: true,
        markup: `<ellipse cx="14" cy="29" rx="5.5" ry="10" fill="${s}" stroke="#111827" stroke-width="2.5"/><ellipse cx="50" cy="29" rx="5.5" ry="10" fill="${s}" stroke="#111827" stroke-width="2.5"/><circle cx="32" cy="29" r="16" fill="${p}" stroke="#111827" stroke-width="2.8"/><rect x="23" y="43" width="18" height="10" rx="5" fill="${p}" stroke="#111827" stroke-width="2.4"/><ellipse cx="32" cy="34" rx="4" ry="2.6" fill="#111827"/>`,
      };
    case "fox":
      return {
        eyeY: 29,
        hasFace: true,
        markup: `<path d="M16 25 L14 8 L28 17 Z" fill="${p}" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/><path d="M48 25 L50 8 L36 17 Z" fill="${p}" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/><circle cx="32" cy="30" r="16" fill="${p}" stroke="#111827" stroke-width="2.8"/><path d="M17 34 Q32 45 47 34 Q41 44 32 45 Q23 44 17 34 Z" fill="${s}"/><rect x="23" y="44" width="18" height="10" rx="5" fill="${p}" stroke="#111827" stroke-width="2.4"/><circle cx="32" cy="36" r="2.3" fill="#111827"/>`,
      };
    case "penguin":
      return {
        eyeY: 26,
        hasFace: true,
        markup: `<ellipse cx="14" cy="38" rx="5" ry="10" transform="rotate(18 14 38)" fill="${p}" stroke="#111827" stroke-width="2.4"/><ellipse cx="50" cy="38" rx="5" ry="10" transform="rotate(-18 50 38)" fill="${p}" stroke="#111827" stroke-width="2.4"/><ellipse cx="32" cy="33" rx="16" ry="19" fill="${p}" stroke="#111827" stroke-width="2.8"/><ellipse cx="32" cy="36" rx="11" ry="14" fill="${s}"/><polygon points="28,31 36,31 32,37" fill="#F97316" stroke="#111827" stroke-width="2" stroke-linejoin="round"/>`,
      };
    case "astronaut":
      return {
        eyeY: 26,
        hasFace: true,
        markup: `<circle cx="32" cy="26" r="16" fill="${p}" stroke="#111827" stroke-width="2.8"/><rect x="20" y="18" width="24" height="16" rx="8" fill="#0F172A" stroke="#111827" stroke-width="2.2"/><rect x="21" y="41" width="22" height="12" rx="5" fill="${p}" stroke="#111827" stroke-width="2.6"/><rect x="27" y="44" width="10" height="5" rx="2" fill="${s}" stroke="#111827" stroke-width="1.6"/>`,
      };
    case "wizard":
      return {
        eyeY: 28,
        hasFace: true,
        markup: `<circle cx="32" cy="27" r="14" fill="#FDE68A" stroke="#111827" stroke-width="2.6"/><path d="M18 40 Q32 34 46 40 L49 53 H15 Z" fill="${p}" stroke="#111827" stroke-width="2.8" stroke-linejoin="round"/><path d="M23 36 L32 45 L41 36" fill="${s}" stroke="#111827" stroke-width="2" stroke-linejoin="round"/>`,
      };
    case "knight_body":
      return {
        eyeY: 26,
        hasFace: true,
        markup: `<rect x="17" y="13" width="30" height="25" rx="10" fill="${p}" stroke="#111827" stroke-width="2.8"/><rect x="19" y="38" width="26" height="14" rx="5" fill="${s}" stroke="#111827" stroke-width="2.6"/><line x1="32" y1="38" x2="32" y2="52" stroke="#111827" stroke-width="2"/>`,
      };
    case "jellyfish":
      return {
        eyeY: 28,
        hasFace: true,
        markup: `<path d="M14 34 A18 17 0 0 1 50 34 Z" fill="${p}" stroke="#111827" stroke-width="2.8" stroke-linejoin="round"/><path d="M20 34 Q18 44 22 52 M28 34 Q26 45 30 53 M36 34 Q38 45 34 53 M44 34 Q46 44 42 52" fill="none" stroke="${s}" stroke-width="3.2" stroke-linecap="round"/><ellipse cx="25" cy="21" rx="5" ry="2.5" fill="#FFFFFF" opacity="0.35"/>`,
      };
    case "bee":
      return {
        eyeY: 29,
        hasFace: true,
        markup: `<polygon points="10,32 17,28 17,36" fill="#111827"/><ellipse cx="34" cy="32" rx="18" ry="14" fill="${p}" stroke="#111827" stroke-width="2.8"/><rect x="27" y="19" width="5" height="26" fill="${s}"/><rect x="37" y="20" width="5" height="24" fill="${s}"/><ellipse cx="34" cy="32" rx="18" ry="14" fill="none" stroke="#111827" stroke-width="2.8"/>`,
      };
    case "ufo":
      return {
        eyeY: 24,
        hasFace: false,
        markup: `<path d="M20 29 A12 12 0 0 1 44 29 Z" fill="#BAE6FD" stroke="#111827" stroke-width="2.6"/><ellipse cx="32" cy="34" rx="22" ry="9" fill="${p}" stroke="#111827" stroke-width="2.8"/><circle cx="20" cy="35" r="2.6" fill="${s}"/><circle cx="32" cy="36" r="2.6" fill="${s}"/><circle cx="44" cy="35" r="2.6" fill="${s}"/>`,
      };
    case "chest":
      return {
        eyeY: 30,
        hasFace: false,
        markup: `<rect x="13" y="20" width="38" height="29" rx="6" fill="${p}" stroke="#111827" stroke-width="2.8"/><line x1="13" y1="31" x2="51" y2="31" stroke="#111827" stroke-width="2.6"/><rect x="27" y="27" width="10" height="9" rx="2.5" fill="${s}" stroke="#111827" stroke-width="2.2"/><rect x="19" y="20" width="4" height="29" fill="${s}" opacity="0.75"/><rect x="41" y="20" width="4" height="29" fill="${s}" opacity="0.75"/>`,
      };
    case "pizza":
      return {
        eyeY: 30,
        hasFace: false,
        markup: `<polygon points="32,54 12,16 52,16" fill="${p}" stroke="#111827" stroke-width="2.8" stroke-linejoin="round"/><rect x="10" y="12" width="44" height="7" rx="3.5" fill="#D97706" stroke="#111827" stroke-width="2.4"/><circle cx="27" cy="27" r="3.8" fill="${s}" stroke="#111827" stroke-width="1.6"/><circle cx="38" cy="31" r="3.5" fill="${s}" stroke="#111827" stroke-width="1.6"/><circle cx="31" cy="40" r="3.2" fill="${s}" stroke="#111827" stroke-width="1.6"/>`,
      };
    case "round":
    default:
      return {
        eyeY: 29,
        hasFace: true,
        markup: `<rect x="16" y="15" width="32" height="31" rx="14" fill="${p}" stroke="#111827" stroke-width="2.8"/><ellipse cx="32" cy="36" rx="10" ry="6" fill="${s}" opacity="0.45"/><ellipse cx="24" cy="21" rx="4" ry="2" fill="#FFFFFF" opacity="0.25"/>`,
      };
  }
}

function renderEyes(eyes: StickerRecipe["eyes"], y: number, accent: string): string {
  switch (eyes) {
    case "cool_visor":
      return `<rect x="20" y="${y - 4}" width="24" height="9" rx="4.5" fill="#0F172A" stroke="#111827" stroke-width="2"/><circle cx="27" cy="${y + 0.5}" r="2" fill="${accent}"/><circle cx="37" cy="${y + 0.5}" r="2" fill="${accent}"/>`;
    case "angry":
      return `<circle cx="26" cy="${y}" r="3.4" fill="#FFFFFF" stroke="#111827" stroke-width="2"/><circle cx="38" cy="${y}" r="3.4" fill="#FFFFFF" stroke="#111827" stroke-width="2"/><circle cx="27" cy="${y}" r="1.6" fill="#111827"/><circle cx="39" cy="${y}" r="1.6" fill="#111827"/><path d="M22 ${y - 5} L29 ${y - 2} M42 ${y - 5} L35 ${y - 2}" stroke="#111827" stroke-width="2.2" stroke-linecap="round"/><path d="M27 ${y + 8} Q32 ${y + 5} 37 ${y + 8}" fill="none" stroke="#111827" stroke-width="2.2" stroke-linecap="round"/>`;
    case "lashes":
      return `<circle cx="27" cy="${y}" r="2.6" fill="#111827"/><circle cx="37" cy="${y}" r="2.6" fill="#111827"/><path d="M23 ${y - 3} L26 ${y - 1.5} M41 ${y - 3} L38 ${y - 1.5}" stroke="#111827" stroke-width="2" stroke-linecap="round"/><circle cx="24" cy="${y + 3}" r="2.2" fill="#F472B6" opacity="0.65"/><circle cx="40" cy="${y + 3}" r="2.2" fill="#F472B6" opacity="0.65"/>`;
    case "pixel":
      return `<rect x="23" y="${y - 3}" width="5.5" height="5.5" fill="#111827"/><rect x="35.5" y="${y - 3}" width="5.5" height="5.5" fill="#111827"/><rect x="27" y="${y + 6}" width="10" height="3" rx="1" fill="#111827"/>`;
    case "happy":
      return `<path d="M23 ${y + 1} Q26 ${y - 3} 29 ${y + 1}" fill="none" stroke="#111827" stroke-width="2.4" stroke-linecap="round"/><path d="M35 ${y + 1} Q38 ${y - 3} 41 ${y + 1}" fill="none" stroke="#111827" stroke-width="2.4" stroke-linecap="round"/><path d="M27 ${y + 7} Q32 ${y + 11} 37 ${y + 7}" fill="none" stroke="#111827" stroke-width="2.4" stroke-linecap="round"/>`;
    case "big":
    default:
      return `<circle cx="27" cy="${y}" r="4.2" fill="#FFFFFF" stroke="#111827" stroke-width="2"/><circle cx="37" cy="${y}" r="4.2" fill="#FFFFFF" stroke="#111827" stroke-width="2"/><circle cx="28" cy="${y}" r="1.9" fill="#111827"/><circle cx="38" cy="${y}" r="1.9" fill="#111827"/><path d="M27 ${y + 8} Q32 ${y + 12} 37 ${y + 8}" fill="none" stroke="#111827" stroke-width="2.2" stroke-linecap="round"/>`;
  }
}

function renderHat(hat: StickerRecipe["hat"], accent: string): string {
  switch (hat) {
    case "crown":
      return `<polygon points="21,15 24,5 32,11 40,5 43,15" fill="#FACC15" stroke="#111827" stroke-width="2.4" stroke-linejoin="round"/>`;
    case "cap":
      return `<path d="M19 16 C20 8 44 8 45 16 Z" fill="${accent}" stroke="#111827" stroke-width="2.4"/><rect x="30" y="13" width="19" height="4" rx="2" fill="${accent}" stroke="#111827" stroke-width="2"/>`;
    case "ninja_band":
      return `<rect x="16" y="16" width="32" height="6" rx="2.5" fill="${accent}" stroke="#111827" stroke-width="2.2"/><path d="M16 19 L7 14 L9 21 Z" fill="${accent}" stroke="#111827" stroke-width="2"/>`;
    case "helmet":
      return `<path d="M17 19 A15 15 0 0 1 47 19 Z" fill="#22D3EE" stroke="#111827" stroke-width="2.4"/>`;
    case "foam_heart":
      return `<path d="M29 18 C29 15 32 16 32 18 C32 16 35 15 35 18 C35 20 32 21.5 32 21.5 C32 21.5 29 20 29 18 Z" fill="#92400E"/>`;
    case "bunny_ears":
      return `<path d="M22 18 L18 4 L29 14 Z" fill="${accent}" stroke="#111827" stroke-width="2.4" stroke-linejoin="round"/><path d="M42 18 L46 4 L35 14 Z" fill="${accent}" stroke="#111827" stroke-width="2.4" stroke-linejoin="round"/>`;
    case "pirate_hat":
      return `<path d="M15 16 H49 L43 8 H21 Z" fill="#1E293B" stroke="#111827" stroke-width="2.4" stroke-linejoin="round"/>`;
    case "antenna":
      return `<line x1="32" y1="15" x2="32" y2="6" stroke="#111827" stroke-width="2.6" stroke-linecap="round"/><circle cx="32" cy="6" r="3.5" fill="${accent}" stroke="#111827" stroke-width="2"/>`;
    case "wizard_hat":
      return `<ellipse cx="32" cy="16" rx="17" ry="3.5" fill="${accent}" stroke="#111827" stroke-width="2.2"/><polygon points="21,15 32,2 43,15" fill="${accent}" stroke="#111827" stroke-width="2.4" stroke-linejoin="round"/><circle cx="32" cy="10" r="2" fill="#FACC15"/>`;
    case "horns":
      return `<path d="M21 17 Q14 9 19 4 Q23 9 25 15 Z" fill="#DC2626" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/><path d="M43 17 Q50 9 45 4 Q41 9 39 15 Z" fill="#DC2626" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/>`;
    case "halo":
      return `<ellipse cx="32" cy="8" rx="11" ry="3.2" fill="none" stroke="#FACC15" stroke-width="3"/><ellipse cx="32" cy="8" rx="11" ry="3.2" fill="none" stroke="#111827" stroke-width="1" opacity="0.45"/>`;
    case "headphones":
      return `<path d="M16 27 A16 16 0 0 1 48 27" fill="none" stroke="#111827" stroke-width="3"/><rect x="12" y="23" width="6" height="11" rx="3" fill="${accent}" stroke="#111827" stroke-width="2"/><rect x="46" y="23" width="6" height="11" rx="3" fill="${accent}" stroke="#111827" stroke-width="2"/>`;
    case "none":
    default:
      return "";
  }
}

function renderBackOutfit(outfit: StickerRecipe["outfit"], accent: string): string {
  if (outfit === "wings") {
    return `<path d="M17 28 Q5 18 9 35 Q13 40 19 36 Z" fill="#E0F2FE" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/><path d="M47 28 Q59 18 55 35 Q51 40 45 36 Z" fill="#E0F2FE" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/>`;
  }
  if (outfit === "jetpack") {
    return `<rect x="11" y="26" width="8" height="18" rx="3.5" fill="${accent}" stroke="#111827" stroke-width="2.2"/><rect x="45" y="26" width="8" height="18" rx="3.5" fill="${accent}" stroke="#111827" stroke-width="2.2"/><polygon points="12,44 15,52 18,44" fill="#F59E0B"/><polygon points="46,44 49,52 52,44" fill="#F59E0B"/>`;
  }
  return "";
}

function renderOutfit(outfit: StickerRecipe["outfit"], accent: string): string {
  switch (outfit) {
    case "tutu":
      return `<path d="M16 40 L48 40 L53 49 Q42 53 32 49 Q22 53 11 49 Z" fill="#F472B6" stroke="#111827" stroke-width="2.4" stroke-linejoin="round"/><path d="M26 49 V55 M38 49 V55" stroke="#111827" stroke-width="2.6" stroke-linecap="round"/>`;
    case "cape":
      return `<path d="M18 32 L10 52 L22 50 Z" fill="${accent}" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/>`;
    case "tie":
      return `<polygon points="32,39 35,47 32,52 29,47" fill="${accent}" stroke="#111827" stroke-width="1.8"/>`;
    case "armor":
      return `<rect x="21" y="40" width="22" height="12" rx="3" fill="#94A3B8" stroke="#111827" stroke-width="2.2"/>`;
    case "scarf":
      return `<rect x="20" y="38" width="24" height="6" rx="3" fill="${accent}" stroke="#111827" stroke-width="2"/><path d="M36 42 L43 52 L35 51 Z" fill="${accent}" stroke="#111827" stroke-width="1.8" stroke-linejoin="round"/>`;
    case "sneakers":
      return `<rect x="19" y="48" width="12" height="7" rx="3" fill="${accent}" stroke="#111827" stroke-width="2.2"/><rect x="33" y="48" width="12" height="7" rx="3" fill="${accent}" stroke="#111827" stroke-width="2.2"/><rect x="19" y="52.5" width="13" height="3" rx="1.5" fill="#FFFFFF" stroke="#111827" stroke-width="1.6"/><rect x="33" y="52.5" width="13" height="3" rx="1.5" fill="#FFFFFF" stroke="#111827" stroke-width="1.6"/>`;
    case "wings":
    case "jetpack":
    case "none":
    default:
      return `<rect x="21" y="48" width="9" height="7" rx="3" fill="${accent}" stroke="#111827" stroke-width="2"/><rect x="34" y="48" width="9" height="7" rx="3" fill="${accent}" stroke="#111827" stroke-width="2"/>`;
  }
}

function renderProp(prop: StickerRecipe["prop"], accent: string): string {
  switch (prop) {
    case "bat":
      return `<path d="M44 33 L56 17 L59 20 L47 36 Z" fill="#92400E" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/>`;
    case "sword":
      return `<path d="M46 36 L57 18 L59 20 L48 38 Z" fill="#E2E8F0" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/><line x1="43" y1="33" x2="51" y2="39" stroke="#FACC15" stroke-width="3" stroke-linecap="round"/>`;
    case "wand":
      return `<line x1="45" y1="38" x2="55" y2="21" stroke="#78350F" stroke-width="2.8" stroke-linecap="round"/><circle cx="56" cy="19" r="4" fill="#FACC15" stroke="#111827" stroke-width="2"/>`;
    case "blaster":
      return `<rect x="44" y="30" width="13" height="7" rx="2.5" fill="${accent}" stroke="#111827" stroke-width="2.2"/><circle cx="57" cy="33.5" r="2.2" fill="#38BDF8"/>`;
    case "shield":
      return `<path d="M44 27 H56 V36 C56 41 50 44 50 44 C50 44 44 41 44 36 Z" fill="${accent}" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/>`;
    case "flag":
      return `<line x1="49" y1="45" x2="49" y2="16" stroke="#111827" stroke-width="2.6"/><path d="M49 16 L60 21 L49 26 Z" fill="${accent}" stroke="#111827" stroke-width="2" stroke-linejoin="round"/>`;
    case "trident":
      return `<line x1="51" y1="46" x2="51" y2="18" stroke="#FACC15" stroke-width="2.8" stroke-linecap="round"/><path d="M46 21 V15 M51 20 V13 M56 21 V15 M46 21 H56" fill="none" stroke="#FACC15" stroke-width="2.4" stroke-linecap="round"/>`;
    case "staff":
      return `<line x1="50" y1="48" x2="53" y2="18" stroke="#78350F" stroke-width="2.8" stroke-linecap="round"/><circle cx="53" cy="15" r="4.5" fill="${accent}" stroke="#111827" stroke-width="2"/>`;
    case "hammer":
      return `<line x1="49" y1="45" x2="53" y2="23" stroke="#92400E" stroke-width="2.8" stroke-linecap="round"/><rect x="45" y="16" width="14" height="9" rx="2.5" fill="#64748B" stroke="#111827" stroke-width="2.2"/>`;
    case "none":
    default:
      return "";
  }
}

/** Composes a clean, thick-outlined cartoon sticker SVG from modular Lego-style parts. */
export function composeStickerFromRecipe(
  rawRecipe: Partial<StickerRecipe>,
  seed = 1
): string {
  const pal = FALLBACK_PALETTES[Math.abs(Math.floor(seed)) % FALLBACK_PALETTES.length]!;
  const recipe = StickerRecipeSchema.parse({
    body: rawRecipe.body ?? "round",
    eyes: rawRecipe.eyes ?? "big",
    hat: rawRecipe.hat ?? "none",
    outfit: rawRecipe.outfit ?? "none",
    prop: rawRecipe.prop ?? "none",
    primaryColor: rawRecipe.primaryColor ?? pal.primary,
    secondaryColor: rawRecipe.secondaryColor ?? pal.secondary,
    accentColor: rawRecipe.accentColor ?? pal.accent,
  });

  const { markup, eyeY, hasFace } = renderBody(
    recipe.body,
    recipe.primaryColor,
    recipe.secondaryColor
  );
  const backOutfit = renderBackOutfit(recipe.outfit, recipe.accentColor);
  const outfit = NON_BIPEDAL_BODIES.has(recipe.body)
    ? ""
    : renderOutfit(recipe.outfit, recipe.accentColor);
  const eyes = hasFace ? renderEyes(recipe.eyes, eyeY, recipe.accentColor) : "";
  const hat = renderHat(recipe.hat, recipe.accentColor);
  const prop = renderProp(recipe.prop, recipe.accentColor);

  return `<svg viewBox="0 0 64 64"><ellipse cx="32" cy="58" rx="15" ry="3.5" fill="#111827" opacity="0.18"/>${backOutfit}${outfit}${markup}${eyes}${hat}${prop}</svg>`;
}

/** Infers a modular sticker recipe from a Russian or English character description when LLM is unavailable. */
export function inferStickerRecipeFromText(
  text: string,
  role: "hero" | "enemy" | "item" | "goal",
  seed = 1
): StickerRecipe {
  const t = normalizeRu(text);
  const pal = FALLBACK_PALETTES[Math.abs(Math.floor(seed)) % FALLBACK_PALETTES.length]!;

  let body: StickerRecipe["body"] =
    role === "item" ? "star" : role === "goal" ? "crystal" : role === "enemy" ? "slime" : "round";
  let eyes: StickerRecipe["eyes"] = role === "enemy" ? "angry" : "big";
  let hat: StickerRecipe["hat"] = "none";
  let outfit: StickerRecipe["outfit"] = "none";
  let prop: StickerRecipe["prop"] = "none";
  let primaryColor = pal.primary;
  let secondaryColor = pal.secondary;
  let accentColor = pal.accent;
  let hasIconicTrend = false;

  if (hasWordPrefix(t, ["полен", "бревн", "деревян", "сахур", "барабан", "палк"])) {
    body = "log";
    primaryColor = "#C68642";
    secondaryColor = "#E6B17A";
    accentColor = "#EF4444";
    outfit = "sneakers";
    prop = "bat";
    hasIconicTrend = hasWordPrefix(t, ["сахур"]);
  } else if (hasWordPrefix(t, ["капучин", "чашк", "кофе", "кружк", "латте", "чай"])) {
    body = "cup";
    primaryColor = "#FFFFFF";
    secondaryColor = "#D97706";
    hat = "foam_heart";
  } else if (hasWordPrefix(t, ["машин", "авто", "гонк", "тачк"])) {
    body = "car";
    primaryColor = "#EF4444";
    secondaryColor = "#F97316";
  } else if (hasWordPrefix(t, ["щен", "собак", "пес", "пса", "корги"])) {
    body = "dog";
    primaryColor = "#F59E0B";
    secondaryColor = "#92400E";
  } else if (hasWordPrefix(t, ["лис", "лисен"])) {
    body = "fox";
    primaryColor = "#F97316";
    secondaryColor = "#FFF7ED";
  } else if (hasWordPrefix(t, ["пингвин"])) {
    body = "penguin";
    primaryColor = "#1E293B";
    secondaryColor = "#F8FAFC";
  } else if (hasWordPrefix(t, ["космонавт", "астронавт"])) {
    body = "astronaut";
    primaryColor = "#F8FAFC";
    secondaryColor = "#38BDF8";
    outfit = "jetpack";
  } else if (hasWordPrefix(t, ["маг", "волшебник", "колдун", "чароде"])) {
    body = "wizard";
    primaryColor = "#6366F1";
    secondaryColor = "#FACC15";
    hat = "wizard_hat";
    prop = "staff";
  } else if (hasWordPrefix(t, ["рыцар", "паладин", "воин"])) {
    body = "knight_body";
    primaryColor = "#94A3B8";
    secondaryColor = "#CBD5E1";
    hat = "helmet";
    outfit = "armor";
    prop = "sword";
  } else if (hasWordPrefix(t, ["медуз", "осьминог", "кальмар"])) {
    body = "jellyfish";
    primaryColor = "#38BDF8";
    secondaryColor = "#C4B5FD";
  } else if (hasWordPrefix(t, ["пчел", "шмел", "оса", "жук"])) {
    body = "bee";
    primaryColor = "#FACC15";
    secondaryColor = "#1E293B";
    outfit = "wings";
  } else if (hasWordPrefix(t, ["нло", "тарелк", "пришелец"])) {
    body = "ufo";
    primaryColor = "#94A3B8";
    secondaryColor = "#22D3EE";
  } else if (hasWordPrefix(t, ["сундук", "клад", "сокровищ"])) {
    body = "chest";
    primaryColor = "#B45309";
    secondaryColor = "#FACC15";
  } else if (hasWordPrefix(t, ["пицц", "бургер", "сыр"])) {
    body = "pizza";
    primaryColor = "#FACC15";
    secondaryColor = "#EF4444";
  } else if (hasWordPrefix(t, ["акул"])) {
    body = "shark";
    primaryColor = "#38BDF8";
    secondaryColor = "#F8FAFC";
    outfit = "sneakers";
  } else if (hasWordPrefix(t, ["кот", "кош", "кис"])) {
    body = "cat";
    primaryColor = "#A5B4FC";
    secondaryColor = "#6366F1";
  } else if (hasWordPrefix(t, ["робот", "дрон", "киборг", "камер", "тостер"])) {
    body = "robot";
    eyes = "cool_visor";
    hat = "antenna";
    primaryColor = "#94A3B8";
  } else if (hasWordPrefix(t, ["призрак", "тень", "привид", "монстр"])) {
    body = "ghost";
    primaryColor = "#A855F7";
  } else if (hasWordPrefix(t, ["дракон", "дино", "крокодил"])) {
    body = "dino";
    primaryColor = "#22C55E";
    secondaryColor = "#FACC15";
  } else if (hasWordPrefix(t, ["блок", "куб", "майнкрафт", "крипер", "роблокс"])) {
    body = "cube";
    eyes = "pixel";
    primaryColor = hasWordPrefix(t, ["зелен", "крипер"]) ? "#22C55E" : "#38BDF8";
  } else if (hasWordPrefix(t, ["пончик", "торт", "пирож", "конфет", "слад"])) {
    body = "donut";
    primaryColor = "#F59E0B";
    secondaryColor = "#F472B6";
  } else if (hasWordPrefix(t, ["ракет", "космо", "звездолет"])) {
    body = "rocket";
    primaryColor = "#F8FAFC";
    secondaryColor = "#EF4444";
  } else if (hasWordPrefix(t, ["облак", "неб", "туч"])) {
    body = "cloud";
    primaryColor = "#FFFFFF";
  } else if (hasWordPrefix(t, ["кристалл", "алмаз"])) {
    body = "crystal";
    primaryColor = "#22D3EE";
  } else if (hasWordPrefix(t, ["звезд", "монет", "трофе", "флаг"])) {
    body = "star";
    primaryColor = "#FACC15";
  }

  if (hasWordPrefix(t, ["балерин", "принцес", "фея", "пачк", "танц"])) {
    outfit = "tutu";
    eyes = "lashes";
    accentColor = "#F472B6";
  } else if (hasWordPrefix(t, ["пират", "корсар"])) {
    hat = "pirate_hat";
    prop = prop === "none" ? "sword" : prop;
  } else if (hasWordPrefix(t, ["корол", "корон"])) {
    hat = "crown";
  } else if (hasWordPrefix(t, ["ниндз", "шиноби"])) {
    hat = "ninja_band";
    prop = prop === "none" ? "sword" : prop;
  } else if (hasWordPrefix(t, ["шлем"])) {
    hat = "helmet";
  } else if (hasWordPrefix(t, ["зайк", "зайч", "кролик", "ушаст", "ушки", "ушек", "лабубу"])) {
    hat = "bunny_ears";
  } else if (hasWordPrefix(t, ["рог", "демон", "дьявол"])) {
    hat = "horns";
  } else if (hasWordPrefix(t, ["наушник", "диджей", "музык"])) {
    hat = "headphones";
  } else if (hasWordPrefix(t, ["лазер", "бластер", "стрел", "пушк"])) {
    prop = "blaster";
  } else if (hasWordPrefix(t, ["молот", "кувалд"])) {
    prop = "hammer";
  } else if (hasWordPrefix(t, ["трезуб"])) {
    prop = "trident";
  } else if (hasWordPrefix(t, ["посох"])) {
    prop = "staff";
  }

  if (outfit === "none") {
    if (hasWordPrefix(t, ["крыл", "ангел", "дракон"])) {
      outfit = "wings";
    } else if (hasWordPrefix(t, ["джетпак", "ранец"])) {
      outfit = "jetpack";
    } else if (hasWordPrefix(t, ["шарф"])) {
      outfit = "scarf";
    } else if (hasWordPrefix(t, ["плащ", "супер", "костюм"])) {
      outfit = "cape";
    }
  }

  const explicitColor = extractRuColorHex(t);
  if (explicitColor && (!hasIconicTrend || hasWordPrefix(t, ["перерис", "перекрас", "цвет", "костюм"]))) {
    primaryColor = explicitColor.primary;
    secondaryColor = explicitColor.secondary;
    accentColor = explicitColor.accent;
  }

  return StickerRecipeSchema.parse({
    body,
    eyes,
    hat,
    outfit,
    prop,
    primaryColor,
    secondaryColor,
    accentColor,
  });
}

/**
 * Builds an unmistakable boss sticker recipe (angry eyes, crown/horns, armor/wings/cape, heavy prop)
 * derived from the boss/enemy labels so bosses never look like scaled-up regular minions.
 */
export function buildBossStickerRecipe(
  enemyLabel: string,
  bossName: string,
  idea: string,
  seed = 1
): StickerRecipe {
  const base = inferStickerRecipeFromText(`${bossName} ${enemyLabel} ${idea}`, "enemy", seed + 17);
  const body =
    base.body === "star" || base.body === "crystal" || base.body === "donut"
      ? "dino"
      : base.body;
  const eyes: StickerRecipe["eyes"] =
    body === "robot" || body === "ufo" || body === "astronaut" ? "cool_visor" : "angry";
  const hat: StickerRecipe["hat"] =
    base.hat === "none" ? (seed % 2 === 0 ? "horns" : "crown") : base.hat;
  const outfit: StickerRecipe["outfit"] =
    base.outfit === "none" ? (seed % 2 === 0 ? "armor" : "cape") : base.outfit;
  const prop: StickerRecipe["prop"] =
    base.prop === "none" ? (seed % 3 === 0 ? "hammer" : seed % 3 === 1 ? "trident" : "sword") : base.prop;

  return StickerRecipeSchema.parse({
    ...base,
    body,
    eyes,
    hat,
    outfit,
    prop,
    accentColor: "#DC2626",
  });
}
