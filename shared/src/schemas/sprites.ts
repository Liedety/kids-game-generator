import { z } from "zod";

export const HERO_SPRITES = [
  "robot",
  "cat",
  "astronaut",
  "knight",
  "fox",
  "dino",
  "pirate",
  "wizard",
  "ninja",
  "penguin",
  "bunny",
  "dragon_kid",
  "capybara",
  "unicorn",
  "panda",
  "dog",
  "frog",
  "shark",
  "sage",
  "owl",
  "raccoon",
  "samurai",
  "superhero",
  "cowboy",
  "diver",
  "bee_hero",
  "alien_friend",
  "mech",
  "wolf",
  "verity",
] as const;

export const ENEMY_SPRITES = [
  "slime",
  "ghost",
  "dragon",
  "ufo",
  "spider",
  "meteor",
  "crab",
  "crab_bot",
  "bat",
  "snowman",
  "golem",
  "bee",
  "alien",
  "skeleton",
  "pumpkin",
  "shark_bot",
  "scorpion",
  "mummy",
  "yeti",
  "jellyfish",
  "turret",
  "drone",
  "pirate_skull",
  "fire_imp",
  "octopus",
  "beetle",
] as const;

export const ITEM_SPRITES = [
  "star",
  "crystal",
  "key",
  "coin",
  "battery",
  "pizza",
  "scroll",
  "shell",
  "gem",
  "heart",
  "apple",
  "crown",
  "book",
  "bell",
  "potion",
  "gear",
  "candy",
  "burger",
  "donut",
  "backpack",
  "berry",
  "feather",
  "mushroom",
] as const;

export const HERO_HAT_TYPES = [
  "none",
  "crown",
  "wizard_hat",
  "pirate_hat",
  "cap",
  "headphones",
  "helmet",
  "bow",
  "horns",
] as const;

export const HERO_ACCESSORY_TYPES = [
  "none",
  "cape",
  "jetpack",
  "wings",
  "backpack",
  "scarf",
  "glasses",
] as const;

export const GOAL_SPRITES = [
  "portal",
  "rocket",
  "chest",
  "castle_gate",
  "planet",
  "flag",
  "trophy",
  "crown_gate",
] as const;

export const ABILITY_TYPES = ["dash", "shield", "freeze"] as const;

export const BIOME_TYPES = [
  "forest",
  "space",
  "lava",
  "snow",
  "castle",
  "desert",
  "underwater",
  "sky",
] as const;

export const WEATHER_TYPES = [
  "none",
  "snow",
  "rain",
  "stars",
  "embers",
  "clouds",
] as const;

export const POWERUP_TYPES = [
  "shield",
  "superJump",
  "magnet",
  "speed",
] as const;

export const HERO_ACTIONS = ["dash", "shoot"] as const;

export const PROJECTILE_KINDS = [
  "snowball",
  "laser",
  "fireball",
  "star",
] as const;

export const BOSS_PATTERNS = ["patrol", "hop", "swoop"] as const;

export const HeroSpriteSchema = z.enum(HERO_SPRITES);
export const EnemySpriteSchema = z.enum(ENEMY_SPRITES);
export const ItemSpriteSchema = z.enum(ITEM_SPRITES);
export const GoalSpriteSchema = z.enum(GOAL_SPRITES);
export const AbilityTypeSchema = z.enum(ABILITY_TYPES);
export const BiomeTypeSchema = z.enum(BIOME_TYPES);
export const WeatherTypeSchema = z.enum(WEATHER_TYPES);
export const PowerUpTypeSchema = z.enum(POWERUP_TYPES);
export const HeroActionSchema = z.enum(HERO_ACTIONS);
export const ProjectileKindSchema = z.enum(PROJECTILE_KINDS);
export const BossPatternSchema = z.enum(BOSS_PATTERNS);
export const HeroHatTypeSchema = z.enum(HERO_HAT_TYPES);
export const HeroAccessoryTypeSchema = z.enum(HERO_ACCESSORY_TYPES);

export type HeroSpriteId = z.infer<typeof HeroSpriteSchema>;
export type EnemySpriteId = z.infer<typeof EnemySpriteSchema>;
export type ItemSpriteId = z.infer<typeof ItemSpriteSchema>;
export type GoalSpriteId = z.infer<typeof GoalSpriteSchema>;
export type AbilityType = z.infer<typeof AbilityTypeSchema>;
export type BiomeType = z.infer<typeof BiomeTypeSchema>;
export type WeatherType = z.infer<typeof WeatherTypeSchema>;
export type PowerUpType = z.infer<typeof PowerUpTypeSchema>;
export type HeroAction = z.infer<typeof HeroActionSchema>;
export type ProjectileKind = z.infer<typeof ProjectileKindSchema>;
export type BossPattern = z.infer<typeof BossPatternSchema>;
export type HeroHatType = z.infer<typeof HeroHatTypeSchema>;
export type HeroAccessoryType = z.infer<typeof HeroAccessoryTypeSchema>;

const CUSTOM_HALF_ROW_RE = /^[.1234]{6}$/;

/**
 * Validates an experimental 12x6 left-half hero sprite from LLM (.1234 alphabet, 20%-80% density).
 * Returns a clean 12-row copy or undefined on any defect for silent fallback to hero.sprite.
 */
export function normalizeCustomSpriteHalf(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw) || raw.length !== 12) return undefined;
  let filled = 0;
  const rows: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !CUSTOM_HALF_ROW_RE.test(item)) {
      return undefined;
    }
    for (let i = 0; i < 6; i += 1) {
      if (item[i] !== ".") filled += 1;
    }
    rows.push(item);
  }
  const density = filled / 72;
  if (density < 0.2 || density > 0.8) {
    return undefined;
  }
  return rows;
}

const CUSTOM_PIXEL_MAP: Record<string, string> = {
  ".": ".",
  "1": "#",
  "2": "A",
  "3": "E",
  "4": "W",
};

/**
 * Mirrors a validated 12x6 half-sprite horizontally into a 12x12 drawPixelSprite16Bit matrix.
 */
export function expandCustomSpriteHalf(half: string[]): string[] {
  return half.map((row) => {
    let left = "";
    let right = "";
    for (let i = 0; i < 6; i += 1) {
      const ch = CUSTOM_PIXEL_MAP[row[i]] ?? ".";
      left += ch;
    }
    for (let i = 5; i >= 0; i -= 1) {
      const ch = CUSTOM_PIXEL_MAP[row[i]] ?? ".";
      right += ch;
    }
    return left + right;
  });
}

export const HexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Expected hex color #RRGGBB");

export const WorldPaletteSchema = z.object({
  sky: HexColorSchema,
  ground: HexColorSchema,
  platform: HexColorSchema,
  accent: HexColorSchema,
  hazard: HexColorSchema,
});

export type WorldPalette = z.infer<typeof WorldPaletteSchema>;

export const BACKDROP_TYPES = [
  "sky_day",
  "sky_sunset",
  "sky_night",
  "indoor_wall",
  "space",
  "cave",
  "underwater",
] as const;

export const BG_MOTIF_TYPES = [
  "trees",
  "mountains",
  "city",
  "castle",
  "chalkboard_windows",
  "bookshelves",
  "lab_monitors",
  "candy_hills",
  "clouds",
  "stars",
  "coral",
  "volcano",
] as const;

export const TILE_STYLE_TYPES = [
  "grass",
  "wood_desk",
  "brick",
  "stone",
  "metal",
  "ice",
  "sand",
  "candy",
  "dark_rock",
] as const;

export const PROP_STYLE_TYPES = [
  "none",
  "flowers",
  "books_chalk",
  "lamps",
  "torches",
  "monitors",
  "crystals",
  "candy_canes",
] as const;

export const HAZARD_STYLE_TYPES = [
  "spikes",
  "lava",
  "electric",
  "acid",
  "thorns",
  "ice_spikes",
  "tacks",
] as const;

export const BackdropTypeSchema = z.enum(BACKDROP_TYPES);
export const BgMotifTypeSchema = z.enum(BG_MOTIF_TYPES);
export const TileStyleTypeSchema = z.enum(TILE_STYLE_TYPES);
export const PropStyleTypeSchema = z.enum(PROP_STYLE_TYPES);
export const HazardStyleTypeSchema = z.enum(HAZARD_STYLE_TYPES);

export type BackdropType = z.infer<typeof BackdropTypeSchema>;
export type BgMotifType = z.infer<typeof BgMotifTypeSchema>;
export type TileStyleType = z.infer<typeof TileStyleTypeSchema>;
export type PropStyleType = z.infer<typeof PropStyleTypeSchema>;
export type HazardStyleType = z.infer<typeof HazardStyleTypeSchema>;

export const VisualStyleSchema = z.object({
  backdrop: BackdropTypeSchema.optional(),
  bgMotif: BgMotifTypeSchema.optional(),
  tileStyle: TileStyleTypeSchema.optional(),
  propStyle: PropStyleTypeSchema.optional(),
  hazardStyle: HazardStyleTypeSchema.optional(),
});

export type VisualStyle = z.infer<typeof VisualStyleSchema>;

export interface ResolvedVisualStyle {
  backdrop: BackdropType;
  bgMotif: BgMotifType;
  tileStyle: TileStyleType;
  propStyle: PropStyleType;
  hazardStyle: HazardStyleType;
}

const BIOME_DEFAULT_VISUAL_STYLE: Record<BiomeType, ResolvedVisualStyle> = {
  forest: {
    backdrop: "sky_day",
    bgMotif: "trees",
    tileStyle: "grass",
    propStyle: "flowers",
    hazardStyle: "thorns",
  },
  space: {
    backdrop: "space",
    bgMotif: "stars",
    tileStyle: "metal",
    propStyle: "monitors",
    hazardStyle: "electric",
  },
  lava: {
    backdrop: "cave",
    bgMotif: "volcano",
    tileStyle: "dark_rock",
    propStyle: "torches",
    hazardStyle: "lava",
  },
  snow: {
    backdrop: "sky_day",
    bgMotif: "mountains",
    tileStyle: "ice",
    propStyle: "crystals",
    hazardStyle: "ice_spikes",
  },
  castle: {
    backdrop: "sky_night",
    bgMotif: "castle",
    tileStyle: "stone",
    propStyle: "torches",
    hazardStyle: "spikes",
  },
  desert: {
    backdrop: "sky_sunset",
    bgMotif: "mountains",
    tileStyle: "sand",
    propStyle: "crystals",
    hazardStyle: "thorns",
  },
  underwater: {
    backdrop: "underwater",
    bgMotif: "coral",
    tileStyle: "stone",
    propStyle: "crystals",
    hazardStyle: "acid",
  },
  sky: {
    backdrop: "sky_day",
    bgMotif: "clouds",
    tileStyle: "brick",
    propStyle: "lamps",
    hazardStyle: "electric",
  },
};

export function resolveVisualStyle(
  biome: BiomeType = "forest",
  visualStyle?: VisualStyle
): ResolvedVisualStyle {
  const base = BIOME_DEFAULT_VISUAL_STYLE[biome] ?? BIOME_DEFAULT_VISUAL_STYLE.forest;
  if (!visualStyle) return { ...base };
  return {
    backdrop: visualStyle.backdrop ?? base.backdrop,
    bgMotif: visualStyle.bgMotif ?? base.bgMotif,
    tileStyle: visualStyle.tileStyle ?? base.tileStyle,
    propStyle: visualStyle.propStyle ?? base.propStyle,
    hazardStyle: visualStyle.hazardStyle ?? base.hazardStyle,
  };
}
