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
