import { z } from "zod";
import {
  BiomeTypeSchema,
  BossPatternSchema,
  EnemySpriteSchema,
  GoalSpriteSchema,
  HeroActionSchema,
  HeroSpriteSchema,
  HexColorSchema,
  ItemSpriteSchema,
  PowerUpTypeSchema,
  ProjectileKindSchema,
  WeatherTypeSchema,
  WorldPaletteSchema,
} from "./sprites.js";

export const GameModeSchema = z.literal("platformer");
export type GameMode = z.infer<typeof GameModeSchema>;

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

export const PLATFORM_KINDS = [
  "solid",
  "bounce",
  "moving",
  "disappearing",
  "ice",
  "conveyor",
  "hazard",
] as const;
export const PlatformKindSchema = z.enum(PLATFORM_KINDS);
export type PlatformKind = z.infer<typeof PlatformKindSchema>;

export const PlatformTileSchema = z.object({
  x: z.number().min(-40).max(1600),
  y: z.number().min(-40).max(1200),
  w: z.number().min(8).max(400),
  h: z.number().min(4).max(120).default(8),
  kind: PlatformKindSchema.default("solid"),
  moveAxis: z.enum(["x", "y"]).optional(),
  moveRange: z.number().min(8).max(180).optional(),
  moveSpeed: z.number().min(8).max(90).optional(),
  conveyorSpeed: z.number().min(-90).max(90).optional(),
  bounceForce: z.number().min(150).max(300).optional(),
});
export type PlatformTile = z.infer<typeof PlatformTileSchema>;

export const ENEMY_BEHAVIORS = ["patrol", "jumper", "flyer"] as const;
export const EnemyBehaviorSchema = z.enum(ENEMY_BEHAVIORS);
export type EnemyBehavior = z.infer<typeof EnemyBehaviorSchema>;

export const EnemyDefSchema = z.object({
  x: z.number().min(0).max(1600),
  y: z.number().min(0).max(1200),
  sprite: EnemySpriteSchema.default("slime"),
  behavior: EnemyBehaviorSchema.default("patrol"),
  speed: z.number().min(10).max(90).default(28),
  range: z.number().min(12).max(180).default(44),
  stompable: z.boolean().default(true),
});
export type EnemyDef = z.infer<typeof EnemyDefSchema>;

export const CoinDefSchema = z.object({
  x: z.number().min(0).max(1600),
  y: z.number().min(0).max(1200),
  sprite: ItemSpriteSchema.optional(),
});
export type CoinDef = z.infer<typeof CoinDefSchema>;

export const CheckpointDefSchema = z.object({
  x: z.number().min(0).max(1600),
  y: z.number().min(0).max(1200),
});
export type CheckpointDef = z.infer<typeof CheckpointDefSchema>;

export const TeleportDefSchema = z.object({
  x: z.number().min(0).max(1600),
  y: z.number().min(0).max(1200),
  targetX: z.number().min(0).max(1600),
  targetY: z.number().min(0).max(1200),
  color: HexColorSchema.optional(),
});
export type TeleportDef = z.infer<typeof TeleportDefSchema>;

export const KeyDefSchema = z.object({
  x: z.number().min(0).max(1600),
  y: z.number().min(0).max(1200),
});
export type KeyDef = z.infer<typeof KeyDefSchema>;

export const SwitchDefSchema = z.object({
  x: z.number().min(0).max(1600),
  y: z.number().min(0).max(1200),
  bridgeX: z.number().min(0).max(1600),
  bridgeY: z.number().min(0).max(1200),
  bridgeW: z.number().min(16).max(140).default(44),
  color: HexColorSchema.optional(),
});
export type SwitchDef = z.infer<typeof SwitchDefSchema>;

export const PowerUpDefSchema = z.object({
  x: z.number().min(0).max(1600),
  y: z.number().min(0).max(1200),
  kind: PowerUpTypeSchema,
});
export type PowerUpDef = z.infer<typeof PowerUpDefSchema>;

export const BossDefSchema = z.object({
  x: z.number().min(0).max(1600),
  y: z.number().min(0).max(1200),
  sprite: EnemySpriteSchema.default("dragon"),
  hp: z.number().int().min(2).max(12).default(4),
  pattern: BossPatternSchema.default("patrol"),
  speed: z.number().min(14).max(80).default(30),
  range: z.number().min(16).max(160).default(48),
});
export type BossDef = z.infer<typeof BossDefSchema>;

export const HeroDefSchema = z.object({
  name: z.string().trim().min(2).max(40).default("Герой"),
  sprite: HeroSpriteSchema.default("cat"),
  color: HexColorSchema.default("#E5B24C"),
  speed: z.number().min(45).max(130).default(74),
  jumpForce: z.number().min(115).max(215).default(154),
  gravity: z.number().min(240).max(460).default(330),
  maxJumps: z.number().int().min(1).max(3).default(2),
  dashEnabled: z.boolean().default(true),
  action: HeroActionSchema.optional(),
  projectileKind: ProjectileKindSchema.optional(),
});
export type HeroDef = z.infer<typeof HeroDefSchema>;

export const LevelDefSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  biome: BiomeTypeSchema.optional(),
  weather: WeatherTypeSchema.optional(),
  palette: WorldPaletteSchema.optional(),
  width: z.number().min(160).max(1400).default(640),
  height: z.number().min(120).max(1000).default(144),
  spawn: z.object({
    x: z.number().min(0).max(1600),
    y: z.number().min(0).max(1200),
  }),
  goal: z.object({
    x: z.number().min(0).max(1600),
    y: z.number().min(0).max(1200),
    sprite: GoalSpriteSchema.default("flag"),
  }),
  itemSprite: ItemSpriteSchema.default("coin"),
  platforms: z.array(PlatformTileSchema).min(1).max(60),
  enemies: z.array(EnemyDefSchema).max(20).default([]),
  coins: z.array(CoinDefSchema).max(40).default([]),
  checkpoints: z.array(CheckpointDefSchema).max(12).default([]),
  teleports: z.array(TeleportDefSchema).max(6).default([]),
  keys: z.array(KeyDefSchema).max(6).optional(),
  switches: z.array(SwitchDefSchema).max(6).optional(),
  powerUps: z.array(PowerUpDefSchema).max(8).optional(),
  boss: BossDefSchema.optional(),
});
export type LevelDef = z.infer<typeof LevelDefSchema>;

const BaseGameDefinitionSchema = z.object({
  mode: GameModeSchema.default("platformer"),
  subgenre: PlatformerSubgenreSchema.default("classic"),
  title: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(4).max(220),
  genre: z.string().trim().min(2).max(32).default("Платформер"),
  themeId: z.string().trim().min(2).max(40).default("custom"),
  accentColor: HexColorSchema.default("#D9A414"),
  coverArt: CoverArtIdSchema.nullable().optional(),
  controlsHint: z
    .string()
    .trim()
    .min(3)
    .max(160)
    .default("Крестовина — бег, A — прыжок, B — рывок"),
  difficulty: DifficultySchema.default("normal"),
  palette: WorldPaletteSchema,
  hero: HeroDefSchema,
  level: LevelDefSchema,
  levels: z.array(LevelDefSchema).min(1).max(5).optional(),
});

export const GameDefinitionSchema = z.preprocess((raw) => {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    if (
      obj.level === undefined &&
      Array.isArray(obj.levels) &&
      obj.levels.length > 0
    ) {
      return { ...obj, level: obj.levels[0] };
    }
  }
  return raw;
}, BaseGameDefinitionSchema);

export type GameDefinition = z.infer<typeof GameDefinitionSchema>;

function levelsMatchHeader(a: LevelDef, b: LevelDef): boolean {
  return (
    a === b ||
    (a.width === b.width &&
      a.height === b.height &&
      a.spawn.x === b.spawn.x &&
      a.spawn.y === b.spawn.y &&
      a.goal.x === b.goal.x &&
      a.goal.y === b.goal.y &&
      a.platforms.length === b.platforms.length)
  );
}

/** Returns all levels of a game, falling back to `[def.level]` for legacy or overridden single-level definitions. */
export function getGameLevels(def: GameDefinition): LevelDef[] {
  if (def.levels && def.levels.length > 0 && levelsMatchHeader(def.level, def.levels[0])) {
    return def.levels;
  }
  return [def.level];
}
