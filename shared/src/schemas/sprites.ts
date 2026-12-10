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
] as const;

export const GOAL_SPRITES = [
  "portal",
  "rocket",
  "chest",
  "castle_gate",
  "planet",
  "flag",
] as const;

export const ABILITY_TYPES = ["dash", "shield", "freeze"] as const;

export const HeroSpriteSchema = z.enum(HERO_SPRITES);
export const EnemySpriteSchema = z.enum(ENEMY_SPRITES);
export const ItemSpriteSchema = z.enum(ITEM_SPRITES);
export const GoalSpriteSchema = z.enum(GOAL_SPRITES);
export const AbilityTypeSchema = z.enum(ABILITY_TYPES);

export type HeroSpriteId = z.infer<typeof HeroSpriteSchema>;
export type EnemySpriteId = z.infer<typeof EnemySpriteSchema>;
export type ItemSpriteId = z.infer<typeof ItemSpriteSchema>;
export type GoalSpriteId = z.infer<typeof GoalSpriteSchema>;
export type AbilityType = z.infer<typeof AbilityTypeSchema>;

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
