import { z } from "zod";
import {
  COVER_ART_IDS,
  CoverArtIdSchema,
  DifficultySchema,
  HeroDefSchema,
  PLATFORMER_SUBGENRES,
  PlatformerBlueprintSchema,
  PlatformerSubgenreSchema,
  type CoverArtId,
  type Difficulty,
  type HeroDef,
  type PlatformerSubgenre,
} from "./blueprint.js";
import {
  ShooterBlueprintSchema,
  ShooterDefSchema,
  type ShooterBlueprint,
  type ShooterDef,
} from "./shooter.js";
import {
  PuzzleBlueprintSchema,
  PuzzleDefSchema,
  type PuzzleBlueprint,
  type PuzzleDef,
} from "./puzzle.js";
import {
  FreeBlueprintSchema,
  FreeDefSchema,
  type FreeBlueprint,
  type FreeDef,
} from "./free.js";
import {
  StickerGameDefSchema,
  type StickerGameDef,
} from "./stickerPlatformer.js";
import {
  BiomeTypeSchema,
  BossPatternSchema,
  EnemySpriteSchema,
  GoalSpriteSchema,
  HexColorSchema,
  ItemSpriteSchema,
  PowerUpTypeSchema,
  VisualStyleSchema,
  WeatherTypeSchema,
  WorldPaletteSchema,
} from "./sprites.js";

export {
  COVER_ART_IDS,
  CoverArtIdSchema,
  DifficultySchema,
  HeroDefSchema,
  PLATFORMER_SUBGENRES,
  PlatformerSubgenreSchema,
  type CoverArtId,
  type Difficulty,
  type HeroDef,
  type PlatformerSubgenre,
  type ShooterBlueprint,
  type ShooterDef,
  type PuzzleBlueprint,
  type PuzzleDef,
  type FreeBlueprint,
  type FreeDef,
  type StickerGameDef,
};

export const GameModeSchema = z.enum(["platformer", "shooter", "puzzle", "free"]);
export type GameMode = z.infer<typeof GameModeSchema>;

export const ROUTED_GAME_MODES = [
  "platformer",
  "shooter",
  "puzzle",
  "free",
] as const;
export const RoutedGameModeSchema = z.enum(ROUTED_GAME_MODES);
export type RoutedGameMode = z.infer<typeof RoutedGameModeSchema>;

export const GENERATION_ROUTE_SOURCES = [
  "explicit",
  "llm",
  "llm_low_confidence",
  "keyword",
  "default",
] as const;
export const GenerationRouteSourceSchema = z.enum(GENERATION_ROUTE_SOURCES);
export type GenerationRouteSource = z.infer<typeof GenerationRouteSourceSchema>;

export const GenerationRouteMetaSchema = z.object({
  mode: RoutedGameModeSchema,
  source: GenerationRouteSourceSchema,
  confidence: z.number().min(0).max(1),
  reason: z.string().trim().max(160).optional(),
  rawMode: RoutedGameModeSchema.optional(),
  freeModeEnabled: z.boolean(),
});
export type GenerationRouteMeta = z.infer<typeof GenerationRouteMetaSchema>;

export const GENERATION_STATUSES = [
  "llm",
  "repaired",
  "autofixed",
  "archetype_fallback",
] as const;
export const GenerationStatusSchema = z.enum(GENERATION_STATUSES);
export type GenerationStatus = z.infer<typeof GenerationStatusSchema>;

export const GenerationMetaSchema = z.object({
  route: GenerationRouteMetaSchema.optional(),
  status: GenerationStatusSchema.default("llm"),
  retries: z.number().int().min(0).max(10).default(0),
  lintCodes: z.array(z.string().max(48)).max(20).optional(),
  autofixApplied: z.boolean().optional(),
  archetypeId: z.string().max(48).optional(),
  validationMs: z.number().min(0).optional(),
});
export type GenerationMeta = z.infer<typeof GenerationMetaSchema>;

export const PLATFORM_KINDS = [
  "solid",
  "bounce",
  "moving",
  "disappearing",
  "ice",
  "conveyor",
  "hazard",
  "mystery",
  "breakable",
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
  reward: z.enum(["coin", "powerUp"]).optional(),
});
export type PlatformTile = z.infer<typeof PlatformTileSchema>;

export const WindZoneDefSchema = z.object({
  x: z.number().min(0).max(1600),
  y: z.number().min(0).max(1200),
  w: z.number().min(8).max(200),
  h: z.number().min(16).max(400),
  force: z.number().min(80).max(520).default(240),
});
export type WindZoneDef = z.infer<typeof WindZoneDefSchema>;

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

export const LevelDefSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  biome: BiomeTypeSchema.optional(),
  weather: WeatherTypeSchema.optional(),
  visualStyle: VisualStyleSchema.optional(),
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
  goalCoinsRequired: z.number().int().min(0).max(20).optional(),
  itemSprite: ItemSpriteSchema.default("coin"),
  platforms: z.array(PlatformTileSchema).min(1).max(60),
  enemies: z.array(EnemyDefSchema).max(20).default([]),
  coins: z.array(CoinDefSchema).max(40).default([]),
  checkpoints: z.array(CheckpointDefSchema).max(12).default([]),
  teleports: z.array(TeleportDefSchema).max(6).default([]),
  keys: z.array(KeyDefSchema).max(6).optional(),
  switches: z.array(SwitchDefSchema).max(6).optional(),
  powerUps: z.array(PowerUpDefSchema).max(8).optional(),
  windZones: z.array(WindZoneDefSchema).max(8).optional(),
  boss: BossDefSchema.optional(),
});
export type LevelDef = z.infer<typeof LevelDefSchema>;

const BaseGameDefinitionSchema = z.object({
  mode: GameModeSchema.default("platformer"),
  subgenre: PlatformerSubgenreSchema.default("classic"),
  title: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(4).max(220),
  introLine: z.string().trim().min(4).max(110).optional(),
  victoryLine: z.string().trim().min(4).max(110).optional(),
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
  level: LevelDefSchema.optional(),
  levels: z.array(LevelDefSchema).min(1).max(5).optional(),
  blueprint: PlatformerBlueprintSchema.optional(),
  shooter: ShooterDefSchema.optional(),
  shooterBlueprint: ShooterBlueprintSchema.optional(),
  puzzle: PuzzleDefSchema.optional(),
  puzzleBlueprint: PuzzleBlueprintSchema.optional(),
  free: FreeDefSchema.optional(),
  freeBlueprint: FreeBlueprintSchema.optional(),
  stickerPlatformer: StickerGameDefSchema.optional(),
  generationMeta: GenerationMetaSchema.optional(),
}).superRefine((data, ctx) => {
  if (data.mode === "platformer") {
    const hasLevels = Array.isArray(data.levels) && data.levels.length > 0;
    if (!data.stickerPlatformer && !data.level && !hasLevels) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["level"],
        message: "Платформер должен содержать stickerPlatformer, level или levels",
      });
    }
  } else if (data.mode === "shooter") {
    if (!data.shooter) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["shooter"],
        message: "Шутер должен содержать секцию shooter",
      });
    }
  } else if (data.mode === "puzzle") {
    if (!data.puzzle) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["puzzle"],
        message: "Головоломка должна содержать секцию puzzle",
      });
    }
  } else if (data.mode === "free") {
    if (!data.free) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["free"],
        message: "Свободный режим должен содержать секцию free",
      });
    }
  }
});

export const GameDefinitionSchema = z.preprocess((raw) => {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    if (
      obj.mode !== "shooter" &&
      obj.mode !== "puzzle" &&
      obj.mode !== "free" &&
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

/** Returns all levels of a game, falling back to `[def.level]` for legacy single-level definitions. */
export function getGameLevels(def: GameDefinition): LevelDef[] {
  if (def.levels && def.levels.length > 0) {
    return def.levels;
  }
  return def.level ? [def.level] : [];
}
