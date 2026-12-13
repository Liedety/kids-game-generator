import { z } from "zod";
import {
  BiomeTypeSchema,
  BossPatternSchema,
  EnemySpriteSchema,
  GoalSpriteSchema,
  HeroAccessoryTypeSchema,
  HeroActionSchema,
  HeroHatTypeSchema,
  HeroSpriteSchema,
  HexColorSchema,
  ItemSpriteSchema,
  PowerUpTypeSchema,
  ProjectileKindSchema,
  VisualStyleSchema,
  WeatherTypeSchema,
  WorldPaletteSchema,
} from "./sprites.js";

export const PLATFORMER_SUBGENRES = [
  "classic",
  "obby",
  "jumper",
  "runner",
] as const;
export const PlatformerSubgenreSchema = z.enum(PLATFORMER_SUBGENRES);
export type PlatformerSubgenre = z.infer<typeof PlatformerSubgenreSchema>;

export const DifficultySchema = z.enum(["easy", "normal", "hard"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const COVER_ART_IDS = ["catPizza", "dino", "tower", "castle"] as const;
export const CoverArtIdSchema = z.enum(COVER_ART_IDS);
export type CoverArtId = z.infer<typeof CoverArtIdSchema>;

export const HeroDefSchema = z.object({
  name: z.string().trim().min(2).max(40).default("Герой"),
  sprite: HeroSpriteSchema.default("cat"),
  color: HexColorSchema.default("#E5B24C"),
  speed: z.number().min(45).max(130).default(74),
  jumpForce: z.number().min(115).max(215).default(154),
  gravity: z.number().min(200).max(460).default(330),
  maxJumps: z.number().int().min(1).max(3).default(2),
  dashEnabled: z.boolean().default(true),
  action: HeroActionSchema.optional(),
  projectileKind: ProjectileKindSchema.optional(),
  hat: HeroHatTypeSchema.optional(),
  accessory: HeroAccessoryTypeSchema.optional(),
  accessoryColor: HexColorSchema.optional(),
  customSpriteHalf: z.array(z.string()).optional(),
});
export type HeroDef = z.infer<typeof HeroDefSchema>;

export const HORIZONTAL_BLOCK_TYPES = [
  "start",
  "gap",
  "stairs",
  "bridge_chasm",
  "key_high",
  "hazard_moving",
  "bounce",
  "teleport_shortcut",
  "split_path",
  "tiny_islands",
  "high_drop",
  "mystery_boxes",
  "wind_geyser",
  "goal",
  "boss_goal",
] as const;

export const VERTICAL_BLOCK_TYPES = [
  "v_start",
  "v_climb",
  "v_bounce",
  "v_boss_top",
] as const;

export const ALL_BLOCK_TYPES = [
  ...HORIZONTAL_BLOCK_TYPES,
  ...VERTICAL_BLOCK_TYPES,
] as const;

export const BlockTypeSchema = z.enum(ALL_BLOCK_TYPES);
export type BlockType = z.infer<typeof BlockTypeSchema>;
export type HorizontalBlockType = (typeof HORIZONTAL_BLOCK_TYPES)[number];
export type VerticalBlockType = (typeof VERTICAL_BLOCK_TYPES)[number];

export const LevelBlueprintSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  biome: BiomeTypeSchema.default("forest"),
  weather: WeatherTypeSchema.default("clouds"),
  visualStyle: VisualStyleSchema.optional(),
  palette: WorldPaletteSchema.optional(),
  itemSprite: ItemSpriteSchema.default("coin"),
  enemySprite: EnemySpriteSchema.default("slime"),
  secondaryEnemySprite: EnemySpriteSchema.optional(),
  goalSprite: GoalSpriteSchema.default("flag"),
  goalCoinsRequired: z.number().int().min(0).max(20).optional(),
  powerUp: PowerUpTypeSchema.optional(),
  bossSprite: EnemySpriteSchema.optional(),
  bossPattern: BossPatternSchema.optional(),
  bossHp: z.number().int().min(3).max(8).optional(),
  blocks: z.array(BlockTypeSchema).min(3).max(10),
});
export type LevelBlueprint = z.infer<typeof LevelBlueprintSchema>;

export const PlatformerBlueprintSchema = z.object({
  mode: z.literal("platformer").default("platformer"),
  subgenre: PlatformerSubgenreSchema.default("classic"),
  title: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(4).max(220),
  introLine: z.string().trim().min(4).max(110).optional(),
  victoryLine: z.string().trim().min(4).max(110).optional(),
  genre: z.string().trim().min(2).max(32).default("Платформер"),
  themeId: z.string().trim().min(2).max(40).default("custom"),
  accentColor: HexColorSchema.default("#E3B341"),
  coverArt: CoverArtIdSchema.nullable().optional(),
  controlsHint: z
    .string()
    .trim()
    .min(3)
    .max(160)
    .default("Крестовина — бег, A — прыжок, B — действие"),
  difficulty: DifficultySchema.default("normal"),
  seed: z.number().int().min(1).max(999999).optional(),
  palette: WorldPaletteSchema,
  hero: HeroDefSchema,
  levels: z.array(LevelBlueprintSchema).min(1).max(5),
});
export type PlatformerBlueprint = z.infer<typeof PlatformerBlueprintSchema>;
