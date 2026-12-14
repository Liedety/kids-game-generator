import { z } from "zod";
import { sanitizeStickerSvg } from "../utils/svgSanitizer.js";
import { HexColorSchema } from "./sprites.js";

export const STICKER_ABILITIES = ["double_jump", "dash", "shoot"] as const;
export const StickerAbilitySchema = z.enum(STICKER_ABILITIES);
export type StickerAbility = z.infer<typeof StickerAbilitySchema>;

export const STICKER_ACT_ARCHETYPES = ["run", "tower", "obby", "boss"] as const;
export const StickerActArchetypeSchema = z.enum(STICKER_ACT_ARCHETYPES);
export type StickerActArchetype = z.infer<typeof StickerActArchetypeSchema>;

export const STICKER_BIOMES = [
  "sky",
  "forest",
  "candy",
  "space",
  "desert",
  "snow",
  "castle",
  "underwater",
] as const;
export const StickerBiomeSchema = z.enum(STICKER_BIOMES);
export type StickerBiome = z.infer<typeof StickerBiomeSchema>;

export const STICKER_TWISTS = [
  "classic",
  "floor_is_lava",
  "low_gravity",
  "speed_chase",
  "dark_lantern",
  "ice_slip",
  "trampoline_chaos",
  "boss_rush",
] as const;
export const StickerTwistSchema = z.enum(STICKER_TWISTS);
export type StickerTwist = z.infer<typeof StickerTwistSchema>;

export const STICKER_ENEMY_BEHAVIORS = [
  "patrol",
  "fly",
  "hop",
  "shooter",
] as const;
export const StickerEnemyBehaviorSchema = z.enum(STICKER_ENEMY_BEHAVIORS);
export type StickerEnemyBehavior = z.infer<typeof StickerEnemyBehaviorSchema>;

export const STICKER_AMBIENTS = [
  "adventure",
  "space",
  "volcano",
  "night",
  "ocean",
  "candy",
  "cyber",
  "boss",
] as const;
export const StickerAmbientSchema = z.enum(STICKER_AMBIENTS);
export type StickerAmbient = z.infer<typeof StickerAmbientSchema>;

export const StickerSvgMarkupSchema = z
  .string()
  .trim()
  .min(20)
  .max(8000)
  .superRefine((val, ctx) => {
    const res = sanitizeStickerSvg(val);
    if (!res.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.reason,
      });
    }
  });

export const StickerSpritesSchema = z.object({
  heroSvg: StickerSvgMarkupSchema,
  enemySvg: StickerSvgMarkupSchema,
  itemSvg: StickerSvgMarkupSchema,
  goalSvg: StickerSvgMarkupSchema,
  bossSvg: StickerSvgMarkupSchema.optional(),
  heroLabel: z.string().trim().min(1).max(40),
  enemyLabel: z.string().trim().min(1).max(40),
  itemLabel: z.string().trim().min(1).max(40),
  goalLabel: z.string().trim().min(1).max(40),
  visualBrief: z.string().trim().min(2).max(220).optional(),
});
export type StickerSprites = z.infer<typeof StickerSpritesSchema>;

export const STICKER_PLATFORM_KINDS = [
  "solid",
  "moving",
  "crumbling",
  "bounce",
  "boost",
  "qblock",
  "breakable",
  "bridge",
] as const;
export const StickerPlatformKindSchema = z.enum(STICKER_PLATFORM_KINDS);
export type StickerPlatformKind = z.infer<typeof StickerPlatformKindSchema>;

export const STICKER_QBLOCK_REWARDS = ["coins", "heart", "shield", "boost"] as const;
export const StickerQBlockRewardSchema = z.enum(STICKER_QBLOCK_REWARDS);
export type StickerQBlockReward = z.infer<typeof StickerQBlockRewardSchema>;

export const StickerPlatformSchema = z.object({
  id: z.string().trim().min(1).max(32),
  x: z.number().min(-40).max(5600),
  y: z.number().min(-40).max(2400),
  w: z.number().min(32).max(5600),
  h: z.number().min(12).max(200).default(24),
  kind: StickerPlatformKindSchema.default("solid"),
  moveAxis: z.enum(["x", "y"]).optional(),
  moveRange: z.number().min(20).max(320).optional(),
  moveSpeed: z.number().min(20).max(180).optional(),
  qReward: StickerQBlockRewardSchema.optional(),
  triggerId: z.string().trim().min(1).max(32).optional(),
});
export type StickerPlatform = z.infer<typeof StickerPlatformSchema>;

export const StickerUpdraftSchema = z.object({
  id: z.string().trim().min(1).max(32),
  x: z.number().min(0).max(5600),
  y: z.number().min(0).max(2400),
  w: z.number().min(36).max(200).default(72),
  h: z.number().min(80).max(480).default(220),
  power: z.number().min(600).max(2200).default(1450),
});
export type StickerUpdraft = z.infer<typeof StickerUpdraftSchema>;

export const StickerKeySchema = z.object({
  id: z.string().trim().min(1).max(32),
  x: z.number().min(0).max(5600),
  y: z.number().min(0).max(2400),
});
export type StickerKey = z.infer<typeof StickerKeySchema>;

export const StickerHazardSchema = z.object({
  x: z.number().min(0).max(5600),
  y: z.number().min(0).max(2400),
  w: z.number().min(20).max(280),
  h: z.number().min(10).max(60).default(18),
});
export type StickerHazard = z.infer<typeof StickerHazardSchema>;

export const StickerEnemySchema = z.object({
  id: z.string().trim().min(1).max(32),
  x: z.number().min(0).max(5600),
  y: z.number().min(0).max(2400),
  w: z.number().min(28).max(80).default(44),
  h: z.number().min(28).max(80).default(44),
  speed: z.number().min(30).max(220).default(85),
  range: z.number().min(30).max(360).default(110),
  fly: z.boolean().default(false),
  behavior: StickerEnemyBehaviorSchema.optional(),
});
export type StickerEnemy = z.infer<typeof StickerEnemySchema>;

export const StickerItemSchema = z.object({
  id: z.string().trim().min(1).max(32),
  x: z.number().min(0).max(5600),
  y: z.number().min(0).max(2400),
});
export type StickerItem = z.infer<typeof StickerItemSchema>;

export const StickerCheckpointSchema = z.object({
  id: z.string().trim().min(1).max(32),
  x: z.number().min(0).max(5600),
  y: z.number().min(0).max(2400),
});
export type StickerCheckpoint = z.infer<typeof StickerCheckpointSchema>;

export const STICKER_BOSS_PATTERNS = [
  "hop",
  "charge",
  "shoot",
  "swoop",
  "laser",
] as const;
export const StickerBossPatternSchema = z.enum(STICKER_BOSS_PATTERNS);
export type StickerBossPattern = z.infer<typeof StickerBossPatternSchema>;

export const StickerBossSchema = z.object({
  name: z.string().trim().min(2).max(40),
  x: z.number().min(0).max(5600),
  y: z.number().min(0).max(2400),
  w: z.number().min(48).max(120).default(78),
  h: z.number().min(48).max(120).default(78),
  hp: z.number().int().min(3).max(10).default(8),
  pattern: StickerBossPatternSchema.default("hop"),
});
export type StickerBoss = z.infer<typeof StickerBossSchema>;

export const StickerSwitchSchema = z.object({
  id: z.string().trim().min(1).max(32),
  x: z.number().min(0).max(5600),
  y: z.number().min(0).max(2400),
  targetId: z.string().trim().min(1).max(32),
  color: HexColorSchema.optional(),
});
export type StickerSwitch = z.infer<typeof StickerSwitchSchema>;

export const StickerChestSchema = z.object({
  id: z.string().trim().min(1).max(32),
  x: z.number().min(0).max(5600),
  y: z.number().min(0).max(2400),
  reward: StickerQBlockRewardSchema.default("coins"),
});
export type StickerChest = z.infer<typeof StickerChestSchema>;

export const STICKER_TRAP_KINDS = ["timed_spikes", "pendulum", "cannon"] as const;
export const StickerTrapKindSchema = z.enum(STICKER_TRAP_KINDS);
export type StickerTrapKind = z.infer<typeof StickerTrapKindSchema>;

export const StickerTrapSchema = z.object({
  id: z.string().trim().min(1).max(32),
  kind: StickerTrapKindSchema,
  x: z.number().min(0).max(5600),
  y: z.number().min(0).max(2400),
  w: z.number().min(20).max(180).optional(),
  h: z.number().min(12).max(80).optional(),
  length: z.number().min(48).max(160).optional(),
  swingAngle: z.number().min(0.3).max(1.25).optional(),
  dir: z.union([z.literal(1), z.literal(-1)]).optional(),
  period: z.number().min(1.6).max(5.5).default(3.0),
  phase: z.number().min(0).max(6.28).default(0),
});
export type StickerTrap = z.infer<typeof StickerTrapSchema>;

export const StickerActDefSchema = z.object({
  index: z.number().int().min(0).max(2),
  title: z.string().trim().min(2).max(48),
  introLine: z.string().trim().min(2).max(110),
  archetype: StickerActArchetypeSchema,
  biome: StickerBiomeSchema,
  skyTop: HexColorSchema,
  skyBottom: HexColorSchema,
  groundTop: HexColorSchema,
  groundBody: HexColorSchema,
  platColor: HexColorSchema,
  worldWidth: z.number().min(800).max(5600),
  worldHeight: z.number().min(420).max(2400),
  spawn: z.object({
    x: z.number().min(0).max(5600),
    y: z.number().min(0).max(2400),
  }),
  goal: z.object({
    x: z.number().min(0).max(5600),
    y: z.number().min(0).max(2400),
  }),
  platforms: z.array(StickerPlatformSchema).min(1).max(150),
  hazards: z.array(StickerHazardSchema).max(40).default([]),
  enemies: z.array(StickerEnemySchema).max(32).default([]),
  items: z.array(StickerItemSchema).max(90).default([]),
  checkpoints: z.array(StickerCheckpointSchema).max(8).default([]),
  updrafts: z.array(StickerUpdraftSchema).max(12).optional(),
  keys: z.array(StickerKeySchema).max(4).optional(),
  switches: z.array(StickerSwitchSchema).max(12).optional(),
  chests: z.array(StickerChestSchema).max(8).optional(),
  traps: z.array(StickerTrapSchema).max(20).optional(),
  boss: StickerBossSchema.optional(),
  twist: StickerTwistSchema.optional(),
  storyBubble: z.string().trim().min(2).max(90).optional(),
  meteors: z.boolean().optional(),
  lavaSpeed: z.number().min(8).max(48).optional(),
  chaseSpeed: z.number().min(70).max(210).optional(),
});
export type StickerActDef = z.infer<typeof StickerActDefSchema>;

export const StickerGameDefSchema = z.object({
  version: z.literal(2),
  heroName: z.string().trim().min(2).max(40),
  ability: StickerAbilitySchema.default("double_jump"),
  speed: z.number().min(180).max(360).default(250),
  jumpPower: z.number().min(420).max(680).default(535),
  gravity: z.number().min(700).max(1750).default(1320),
  heroScale: z.number().min(0.75).max(1.6).optional(),
  levelSeed: z.number().int().min(0).optional(),
  twist: StickerTwistSchema.optional(),
  ambient: StickerAmbientSchema.optional(),
  lives: z.number().int().min(2).max(5).default(3),
  victoryLine: z.string().trim().min(2).max(110),
  sprites: StickerSpritesSchema,
  acts: z.array(StickerActDefSchema).min(3).max(3),
});
export type StickerGameDef = z.infer<typeof StickerGameDefSchema>;

export const StickerActBlueprintSchema = z.object({
  title: z.string().trim().min(2).max(48),
  introLine: z.string().trim().min(2).max(110),
  archetype: StickerActArchetypeSchema,
  biome: StickerBiomeSchema,
  twist: StickerTwistSchema.optional(),
  enemyBehavior: StickerEnemyBehaviorSchema.optional(),
  secondaryEnemyBehavior: StickerEnemyBehaviorSchema.optional(),
  storyBubble: z.string().trim().min(2).max(90).optional(),
  meteors: z.boolean().optional(),
  skyTop: HexColorSchema.optional(),
  skyBottom: HexColorSchema.optional(),
  groundTop: HexColorSchema.optional(),
  groundBody: HexColorSchema.optional(),
  platColor: HexColorSchema.optional(),
  enemyCount: z.number().int().min(0).max(8).default(3),
  itemCount: z.number().int().min(3).max(24).default(10),
  hasBounce: z.boolean().default(true),
  hasMoving: z.boolean().default(false),
  hasCrumbling: z.boolean().default(false),
  hasSwitches: z.boolean().optional(),
  hasBreakables: z.boolean().optional(),
  hasChests: z.boolean().optional(),
  hasTraps: z.boolean().optional(),
  bossName: z.string().trim().min(2).max(40).optional(),
  bossPattern: StickerBossPatternSchema.optional(),
});
export type StickerActBlueprint = z.infer<typeof StickerActBlueprintSchema>;

export const StickerBlueprintRecipesSchema = z.object({
  visualBrief: z.string().trim().min(2).max(220).optional(),
  heroRecipe: z.unknown().optional(),
  enemyRecipe: z.unknown().optional(),
  itemRecipe: z.unknown().optional(),
  goalRecipe: z.unknown().optional(),
  bossRecipe: z.unknown().optional(),
});
export type StickerBlueprintRecipes = z.infer<typeof StickerBlueprintRecipesSchema>;

export const StickerPlatformerBlueprintSchema = z.object({
  title: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(4).max(220),
  victoryLine: z.string().trim().min(2).max(110),
  heroName: z.string().trim().min(2).max(40),
  enemyName: z.string().trim().min(2).max(40),
  itemName: z.string().trim().min(2).max(40),
  goalName: z.string().trim().min(2).max(40),
  themeId: z.string().trim().min(2).max(40).default("custom"),
  ability: StickerAbilitySchema.default("double_jump"),
  difficulty: z.enum(["easy", "normal", "hard"]).default("normal"),
  ambient: StickerAmbientSchema.optional(),
  heroScale: z.number().min(0.75).max(1.6).optional(),
  speed: z.number().min(180).max(360).optional(),
  jumpPower: z.number().min(420).max(680).optional(),
  gravity: z.number().min(700).max(1750).optional(),
  recipes: StickerBlueprintRecipesSchema.optional(),
  acts: z.array(StickerActBlueprintSchema).min(3).max(3),
});
export type StickerPlatformerBlueprint = z.infer<
  typeof StickerPlatformerBlueprintSchema
>;
