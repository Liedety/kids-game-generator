import { z } from "zod";
import { CoverArtIdSchema, DifficultySchema, HeroDefSchema } from "./blueprint.js";
import {
  BiomeTypeSchema,
  EnemySpriteSchema,
  HexColorSchema,
  ProjectileKindSchema,
  VisualStyleSchema,
  WeatherTypeSchema,
  WorldPaletteSchema,
} from "./sprites.js";

export const SHOOTER_WAVE_PATTERNS = [
  "wedge",
  "sine",
  "dive",
  "diamond",
  "pincer",
  "wall",
] as const;
export const ShooterWavePatternSchema = z.enum(SHOOTER_WAVE_PATTERNS);
export type ShooterWavePattern = z.infer<typeof ShooterWavePatternSchema>;

export const SHOOTER_BOSS_ATTACK_PATTERNS = [
  "spread",
  "aimed",
  "rain",
  "burst",
] as const;
export const ShooterBossAttackPatternSchema = z.enum(
  SHOOTER_BOSS_ATTACK_PATTERNS
);
export type ShooterBossAttackPattern = z.infer<
  typeof ShooterBossAttackPatternSchema
>;

export const SHOOTER_DROP_KINDS = ["spread", "heart", "freeze"] as const;
export const ShooterDropKindSchema = z.enum(SHOOTER_DROP_KINDS);
export type ShooterDropKind = z.infer<typeof ShooterDropKindSchema>;

export const SHOOTER_WEAPON_STYLES = ["rapid", "twin", "heavy"] as const;
export const ShooterWeaponStyleSchema = z.enum(SHOOTER_WEAPON_STYLES);
export type ShooterWeaponStyle = z.infer<typeof ShooterWeaponStyleSchema>;

export const ShooterWaveDefSchema = z.object({
  pattern: ShooterWavePatternSchema.default("wedge"),
  enemySprite: EnemySpriteSchema.default("ufo"),
  count: z.number().int().min(3).max(9).default(5),
  speed: z.number().min(18).max(60).default(32),
  fireRate: z.number().min(0).max(2.0).default(0.45),
  drop: ShooterDropKindSchema.optional(),
});
export type ShooterWaveDef = z.infer<typeof ShooterWaveDefSchema>;

export const ShooterBossDefSchema = z.object({
  name: z.string().trim().min(2).max(40).default("Командир"),
  sprite: EnemySpriteSchema.default("ufo"),
  hp: z.number().int().min(6).max(24).default(12),
  speed: z.number().min(18).max(52).default(30),
  fireRate: z.number().min(0.4).max(2.0).default(0.95),
  attackPattern: ShooterBossAttackPatternSchema.optional(),
});
export type ShooterBossDef = z.infer<typeof ShooterBossDefSchema>;

export const ShooterDefSchema = z.object({
  biome: BiomeTypeSchema.default("space"),
  weather: WeatherTypeSchema.default("stars"),
  visualStyle: VisualStyleSchema.optional(),
  projectileKind: ProjectileKindSchema.default("laser"),
  weaponStyle: ShooterWeaponStyleSchema.optional(),
  bulletSpeed: z.number().min(45).max(110).default(72),
  waves: z.array(ShooterWaveDefSchema).min(5).max(7),
  boss: ShooterBossDefSchema,
});
export type ShooterDef = z.infer<typeof ShooterDefSchema>;

export const ShooterBlueprintSchema = z.object({
  mode: z.literal("shooter").default("shooter"),
  title: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(4).max(220),
  introLine: z.string().trim().min(4).max(110).optional(),
  victoryLine: z.string().trim().min(4).max(110).optional(),
  genre: z.string().trim().min(2).max(60).default("Шутер"),
  themeId: z.string().trim().min(1).max(40).default("space"),
  accentColor: HexColorSchema.default("#4ADE80"),
  coverArt: CoverArtIdSchema.nullable().optional(),
  controlsHint: z
    .string()
    .trim()
    .min(2)
    .max(160)
    .default("Влево/Вправо — манёвр, A — огонь, B — уворот"),
  difficulty: DifficultySchema.default("normal"),
  seed: z.number().int().min(1).max(999999).optional(),
  palette: WorldPaletteSchema,
  hero: HeroDefSchema,
  biome: BiomeTypeSchema.default("space"),
  weather: WeatherTypeSchema.default("stars"),
  visualStyle: VisualStyleSchema.optional(),
  projectileKind: ProjectileKindSchema.default("laser"),
  weaponStyle: ShooterWeaponStyleSchema.optional(),
  waves: z.array(ShooterWaveDefSchema).min(5).max(7),
  boss: ShooterBossDefSchema,
});
export type ShooterBlueprint = z.infer<typeof ShooterBlueprintSchema>;
