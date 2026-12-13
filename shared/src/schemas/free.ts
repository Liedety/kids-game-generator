import { z } from "zod";
import { CoverArtIdSchema, DifficultySchema, HeroDefSchema } from "./blueprint.js";
import {
  BiomeTypeSchema,
  ENEMY_SPRITES,
  HexColorSchema,
  ITEM_SPRITES,
  VisualStyleSchema,
  WeatherTypeSchema,
  WorldPaletteSchema,
} from "./sprites.js";

export const FREE_HERO_ACTIONS = ["shoot", "pulse", "slash"] as const;
export const FreeHeroActionSchema = z.enum(FREE_HERO_ACTIONS);
export type FreeHeroAction = z.infer<typeof FreeHeroActionSchema>;

export const FREE_POWERUP_TYPES = ["shield", "magnet", "speed", "heart"] as const;
export const FreePowerUpTypeSchema = z.enum(FREE_POWERUP_TYPES);
export type FreePowerUpType = z.infer<typeof FreePowerUpTypeSchema>;

export const FREE_STAGE_FEATURES = ["crates", "plates", "boosts", "ice"] as const;
export const FreeStageFeatureSchema = z.enum(FREE_STAGE_FEATURES);
export type FreeStageFeature = z.infer<typeof FreeStageFeatureSchema>;

export const FREE_LIGHTING_TYPES = ["normal", "dark"] as const;
export const FreeLightingTypeSchema = z.enum(FREE_LIGHTING_TYPES);
export type FreeLightingType = z.infer<typeof FreeLightingTypeSchema>;

export const FREE_BOSS_PATTERNS = ["charge", "burst", "orbit"] as const;
export const FreeBossPatternSchema = z.enum(FREE_BOSS_PATTERNS);
export type FreeBossPattern = z.infer<typeof FreeBossPatternSchema>;

export const FREE_CRATE_DROPS = ["coin", "heart", "shield", "magnet", "speed"] as const;
export const FreeCrateDropSchema = z.enum(FREE_CRATE_DROPS);
export type FreeCrateDrop = z.infer<typeof FreeCrateDropSchema>;

export const FREE_PLATE_EFFECTS = [
  "spawn_bonus",
  "enemies_flee",
  "speed_up",
  "open_exit",
] as const;
export const FreePlateEffectSchema = z.enum(FREE_PLATE_EFFECTS);
export type FreePlateEffect = z.infer<typeof FreePlateEffectSchema>;

export const FREE_ENTITY_ROLES = ["enemy", "item", "hazard"] as const;
export const FreeEntityRoleSchema = z.enum(FREE_ENTITY_ROLES);
export type FreeEntityRole = z.infer<typeof FreeEntityRoleSchema>;

export const FREE_ENTITY_BEHAVIORS = [
  "patrol",
  "chase",
  "flee",
  "turret",
  "collectible",
  "timed_hazard",
] as const;
export const FreeEntityBehaviorSchema = z.enum(FREE_ENTITY_BEHAVIORS);
export type FreeEntityBehavior = z.infer<typeof FreeEntityBehaviorSchema>;

export const FREE_LAYOUT_TYPES = ["maze", "rooms", "arena", "islands"] as const;
export const FreeLayoutTypeSchema = z.enum(FREE_LAYOUT_TYPES);
export type FreeLayoutType = z.infer<typeof FreeLayoutTypeSchema>;

export const FREE_MAP_SIZES = ["S", "M", "L"] as const;
export const FreeMapSizeSchema = z.enum(FREE_MAP_SIZES);
export type FreeMapSize = z.infer<typeof FreeMapSizeSchema>;

export const FREE_MAP_DENSITIES = ["low", "mid", "high"] as const;
export const FreeMapDensitySchema = z.enum(FREE_MAP_DENSITIES);
export type FreeMapDensity = z.infer<typeof FreeMapDensitySchema>;

export const FREE_MAP_DIMENSIONS: Record<
  FreeMapSize,
  { width: number; height: number }
> = {
  S: { width: 16, height: 12 },
  M: { width: 22, height: 16 },
  L: { width: 28, height: 20 },
};

export const FREE_MAX_GRID_WIDTH = 48;
export const FREE_MAX_GRID_HEIGHT = 32;
export const FREE_MAX_INSTANCES = 60;

export const FREE_WIN_TYPES = [
  "collect_n",
  "reach_exit",
  "survive_seconds",
  "defeat_n",
  "deliver_n",
  "defeat_boss",
] as const;
export const FreeWinTypeSchema = z.enum(FREE_WIN_TYPES);
export type FreeWinType = z.infer<typeof FreeWinTypeSchema>;

export const FREE_LOSE_TYPES = ["hp_zero", "timer_out", "caught"] as const;
export const FreeLoseTypeSchema = z.enum(FREE_LOSE_TYPES);
export type FreeLoseType = z.infer<typeof FreeLoseTypeSchema>;

export const FREE_TRIGGER_WHENS = [
  "collected_all",
  "collected_n",
  "timer",
  "defeated_n",
] as const;
export const FreeTriggerWhenSchema = z.enum(FREE_TRIGGER_WHENS);
export type FreeTriggerWhen = z.infer<typeof FreeTriggerWhenSchema>;

export const FREE_TRIGGER_THENS = [
  "open_exit",
  "spawn",
  "enemies_flee",
  "speed_up",
] as const;
export const FreeTriggerThenSchema = z.enum(FREE_TRIGGER_THENS);
export type FreeTriggerThen = z.infer<typeof FreeTriggerThenSchema>;

export const FREE_ENTITY_ID_REGEX = /^[a-z][a-z0-9_]{1,15}$/;
const CUSTOM_SPRITE_REF_REGEX = /^custom:[01]$/;
const FREE_CUSTOM_HALF_ROW_REGEX = /^[.1234]{6}$/;
const FREE_TILE_ROW_REGEX = /^[#.~=ESBIP+]+$/;

const VALID_ENTITY_SPRITES = new Set<string>([...ENEMY_SPRITES, ...ITEM_SPRITES]);

/**
 * Validates a 12x6 mirrored custom sprite for free mode (15%..90% fill heuristic).
 */
export function normalizeFreeCustomSpriteHalf(
  raw: unknown
): string[] | undefined {
  if (!Array.isArray(raw) || raw.length !== 12) return undefined;
  let filled = 0;
  const rows: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !FREE_CUSTOM_HALF_ROW_REGEX.test(item)) {
      return undefined;
    }
    for (let i = 0; i < 6; i += 1) {
      if (item[i] !== ".") filled += 1;
    }
    rows.push(item);
  }
  const density = filled / 72;
  if (density < 0.15 || density > 0.9) {
    return undefined;
  }
  return rows;
}

export const FreeEntitySpriteSchema = z
  .string()
  .trim()
  .refine(
    (val) => VALID_ENTITY_SPRITES.has(val) || CUSTOM_SPRITE_REF_REGEX.test(val),
    "Спрайт должен быть из каталога ENEMY_SPRITES/ITEM_SPRITES или custom:0 / custom:1"
  );
export type FreeEntitySprite = z.infer<typeof FreeEntitySpriteSchema>;

export const FreeCustomSpriteSchema = z.object({
  name: z.string().trim().min(2).max(24),
  half: z
    .array(z.string().regex(FREE_CUSTOM_HALF_ROW_REGEX, "Строка спрайта должна состоять из 6 символов [.1234]"))
    .length(12),
});
export type FreeCustomSprite = z.infer<typeof FreeCustomSpriteSchema>;

export const FreeHeroDefSchema = HeroDefSchema.extend({
  freeAction: FreeHeroActionSchema.default("pulse"),
});
export type FreeHeroDef = z.infer<typeof FreeHeroDefSchema>;

export const FreeEntityBlueprintSchema = z.object({
  id: z.string().regex(FREE_ENTITY_ID_REGEX, "id сущности должен соответствовать ^[a-z][a-z0-9_]{1,15}$"),
  name: z.string().trim().min(2).max(24),
  role: FreeEntityRoleSchema,
  behavior: FreeEntityBehaviorSchema,
  sprite: FreeEntitySpriteSchema,
  speed: z.number().min(0.1).max(1.0).default(0.5),
  count: z.number().int().min(1).max(12).default(3),
  hp: z.number().int().min(1).max(5).optional(),
});
export type FreeEntityBlueprint = z.infer<typeof FreeEntityBlueprintSchema>;

export const FreeLayoutParamsSchema = z.object({
  size: FreeMapSizeSchema.default("M"),
  density: FreeMapDensitySchema.default("mid"),
});
export type FreeLayoutParams = z.infer<typeof FreeLayoutParamsSchema>;

export const FreeWinRuleSchema = z.object({
  type: FreeWinTypeSchema,
  target: z.string().regex(FREE_ENTITY_ID_REGEX).optional(),
  n: z.number().int().min(1).max(20).optional(),
  seconds: z.number().int().min(5).max(180).optional(),
});
export type FreeWinRule = z.infer<typeof FreeWinRuleSchema>;

export const FreeLoseRuleSchema = z.object({
  type: FreeLoseTypeSchema,
  seconds: z.number().int().min(5).max(300).optional(),
});
export type FreeLoseRule = z.infer<typeof FreeLoseRuleSchema>;

export const FreeTriggerSchema = z.object({
  when: FreeTriggerWhenSchema,
  then: FreeTriggerThenSchema,
  entityId: z.string().regex(FREE_ENTITY_ID_REGEX).optional(),
  value: z.number().min(1).max(180).optional(),
});
export type FreeTrigger = z.infer<typeof FreeTriggerSchema>;

export const FreeBossBlueprintSchema = z.object({
  name: z.string().trim().min(2).max(28),
  sprite: z.enum(ENEMY_SPRITES),
  pattern: FreeBossPatternSchema.default("charge"),
  hp: z.number().int().min(4).max(8).default(5),
});
export type FreeBossBlueprint = z.infer<typeof FreeBossBlueprintSchema>;

export const FreeStageBlueprintSchema = z.object({
  name: z.string().trim().min(2).max(40),
  biome: BiomeTypeSchema.default("forest"),
  weather: WeatherTypeSchema.default("none"),
  visualStyle: VisualStyleSchema.optional(),
  palette: WorldPaletteSchema.optional(),
  layout: FreeLayoutTypeSchema,
  layoutParams: FreeLayoutParamsSchema.default({ size: "M", density: "mid" }),
  win: FreeWinRuleSchema,
  lose: z.array(FreeLoseRuleSchema).min(1).max(2),
  triggers: z.array(FreeTriggerSchema).max(3).default([]),
  difficulty: z.number().min(0.6).max(1.5).default(1.0),
  seed: z.number().int().min(1).max(999999).optional(),
  lighting: FreeLightingTypeSchema.optional(),
  features: z.array(FreeStageFeatureSchema).max(3).optional(),
  boss: FreeBossBlueprintSchema.optional(),
});
export type FreeStageBlueprint = z.infer<typeof FreeStageBlueprintSchema>;

function winSignature(win: FreeWinRule): string {
  return `${win.type}|${win.target ?? ""}|${win.n ?? ""}|${win.seconds ?? ""}`;
}

export const FreeBlueprintBaseSchema = z.object({
  mode: z.literal("free").default("free"),
  title: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(4).max(220),
  introLine: z.string().trim().min(4).max(110).optional(),
  victoryLine: z.string().trim().min(4).max(110).optional(),
  genre: z.string().trim().min(2).max(32).default("Приключение"),
  themeId: z.string().trim().min(2).max(40).default("custom"),
  accentColor: HexColorSchema.default("#E5B24C"),
  coverArt: CoverArtIdSchema.nullable().optional(),
  controlsHint: z
    .string()
    .trim()
    .min(3)
    .max(160)
    .default("Крестовина — движение, A — действие, B — рывок"),
  difficulty: DifficultySchema.default("normal"),
  seed: z.number().int().min(1).max(999999).optional(),
  palette: WorldPaletteSchema,
  hero: FreeHeroDefSchema,
  customSprites: z.array(FreeCustomSpriteSchema).max(2).default([]),
  entities: z.array(FreeEntityBlueprintSchema).min(1).max(6),
  stages: z.array(FreeStageBlueprintSchema).length(3),
});

export const FreeBlueprintSchema = FreeBlueprintBaseSchema.superRefine((bp, ctx) => {
  const entityMap = new Map<string, FreeEntityBlueprint>();
  for (let i = 0; i < bp.entities.length; i += 1) {
    const ent = bp.entities[i];
    if (entityMap.has(ent.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["entities", i, "id"],
        message: `Дублирующийся id сущности "${ent.id}"`,
      });
    } else {
      entityMap.set(ent.id, ent);
    }

    if (ent.sprite.startsWith("custom:")) {
      const idx = Number.parseInt(ent.sprite.slice("custom:".length), 10);
      if (!Number.isInteger(idx) || idx < 0 || idx >= bp.customSprites.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["entities", i, "sprite"],
          message: `Ссылка "${ent.sprite}" требует наличие customSprites[${idx}]`,
        });
      }
    }
  }

  for (let sIdx = 0; sIdx < bp.stages.length; sIdx += 1) {
    const stage = bp.stages[sIdx];
    if (stage.win.target !== undefined) {
      const targetEntity = entityMap.get(stage.win.target);
      if (!targetEntity) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["stages", sIdx, "win", "target"],
          message: `win.target "${stage.win.target}" не найден в entities[]`,
        });
      } else if (
        (stage.win.type === "collect_n" || stage.win.type === "deliver_n") &&
        targetEntity.behavior !== "collectible"
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["stages", sIdx, "win", "target"],
          message: `Для ${stage.win.type} сущность "${targetEntity.id}" должна иметь behavior="collectible"`,
        });
      } else if (
        stage.win.type === "defeat_n" &&
        (targetEntity.role !== "enemy" || targetEntity.behavior === "collectible")
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["stages", sIdx, "win", "target"],
          message: `Для defeat_n сущность "${targetEntity.id}" должна иметь role="enemy" и не быть collectible`,
        });
      }
    }

    for (let tIdx = 0; tIdx < stage.triggers.length; tIdx += 1) {
      const trigger = stage.triggers[tIdx];
      if (trigger.entityId !== undefined && !entityMap.has(trigger.entityId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["stages", sIdx, "triggers", tIdx, "entityId"],
          message: `triggers[${tIdx}].entityId "${trigger.entityId}" не найден в entities[]`,
        });
      }
    }
  }

  const winSigs = new Set(bp.stages.map((s) => winSignature(s.win)));
  if (winSigs.size <= 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["stages"],
      message: "Цели всех трёх этапов не должны быть полностью идентичны",
    });
  }
});

export type FreeBlueprint = z.infer<typeof FreeBlueprintSchema>;

export const FreeTileCoordSchema = z.object({
  x: z.number().int().min(0).max(FREE_MAX_GRID_WIDTH - 1),
  y: z.number().int().min(0).max(FREE_MAX_GRID_HEIGHT - 1),
});
export type FreeTileCoord = z.infer<typeof FreeTileCoordSchema>;

export const FreeExitDefSchema = z.object({
  x: z.number().int().min(0).max(FREE_MAX_GRID_WIDTH - 1),
  y: z.number().int().min(0).max(FREE_MAX_GRID_HEIGHT - 1),
  locked: z.boolean().default(false),
});
export type FreeExitDef = z.infer<typeof FreeExitDefSchema>;

export const FreeEntityInstanceSchema = z.object({
  id: z.string().min(1).max(32),
  entityId: z.string().regex(FREE_ENTITY_ID_REGEX),
  name: z.string().trim().min(2).max(24),
  x: z.number().min(0).max(FREE_MAX_GRID_WIDTH - 1),
  y: z.number().min(0).max(FREE_MAX_GRID_HEIGHT - 1),
  role: FreeEntityRoleSchema,
  behavior: FreeEntityBehaviorSchema,
  sprite: FreeEntitySpriteSchema,
  speed: z.number().min(0.1).max(1.0),
  hp: z.number().int().min(1).max(5).default(1),
});
export type FreeEntityInstance = z.infer<typeof FreeEntityInstanceSchema>;

export const FreeCrateDefSchema = z.object({
  id: z.string().min(1).max(32),
  x: z.number().int().min(0).max(FREE_MAX_GRID_WIDTH - 1),
  y: z.number().int().min(0).max(FREE_MAX_GRID_HEIGHT - 1),
  drop: FreeCrateDropSchema.default("coin"),
});
export type FreeCrateDef = z.infer<typeof FreeCrateDefSchema>;

export const FreePlateDefSchema = z.object({
  id: z.string().min(1).max(32),
  x: z.number().int().min(0).max(FREE_MAX_GRID_WIDTH - 1),
  y: z.number().int().min(0).max(FREE_MAX_GRID_HEIGHT - 1),
  effect: FreePlateEffectSchema.default("spawn_bonus"),
});
export type FreePlateDef = z.infer<typeof FreePlateDefSchema>;

export const FreePickupDefSchema = z.object({
  id: z.string().min(1).max(32),
  x: z.number().int().min(0).max(FREE_MAX_GRID_WIDTH - 1),
  y: z.number().int().min(0).max(FREE_MAX_GRID_HEIGHT - 1),
  kind: FreePowerUpTypeSchema,
});
export type FreePickupDef = z.infer<typeof FreePickupDefSchema>;

export const FreeBossDefSchema = z.object({
  name: z.string().trim().min(2).max(28),
  sprite: z.enum(ENEMY_SPRITES),
  x: z.number().min(0).max(FREE_MAX_GRID_WIDTH - 1),
  y: z.number().min(0).max(FREE_MAX_GRID_HEIGHT - 1),
  hp: z.number().int().min(4).max(8),
  pattern: FreeBossPatternSchema,
  speed: z.number().min(0.25).max(0.75),
});
export type FreeBossDef = z.infer<typeof FreeBossDefSchema>;

export const FreeStageDefSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    biome: BiomeTypeSchema.default("forest"),
    weather: WeatherTypeSchema.default("none"),
    visualStyle: VisualStyleSchema.optional(),
    palette: WorldPaletteSchema.optional(),
    layout: FreeLayoutTypeSchema,
    width: z.number().int().min(8).max(FREE_MAX_GRID_WIDTH),
    height: z.number().int().min(8).max(FREE_MAX_GRID_HEIGHT),
    tiles: z.array(z.string().min(8).max(FREE_MAX_GRID_WIDTH)).min(8).max(FREE_MAX_GRID_HEIGHT),
    spawn: FreeTileCoordSchema,
    exit: FreeExitDefSchema.optional(),
    base: FreeTileCoordSchema.optional(),
    lighting: FreeLightingTypeSchema.optional(),
    crates: z.array(FreeCrateDefSchema).max(12).optional(),
    plates: z.array(FreePlateDefSchema).max(4).optional(),
    pickups: z.array(FreePickupDefSchema).max(8).optional(),
    boss: FreeBossDefSchema.optional(),
    instances: z.array(FreeEntityInstanceSchema).max(FREE_MAX_INSTANCES),
    win: FreeWinRuleSchema,
    lose: z.array(FreeLoseRuleSchema).min(1).max(2),
    triggers: z.array(FreeTriggerSchema).max(3).default([]),
    difficulty: z.number().min(0.6).max(1.5).default(1.0),
    seed: z.number().int().min(1),
  })
  .superRefine((stage, ctx) => {
    if (stage.tiles.length !== stage.height) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tiles"],
        message: `tiles.length (${stage.tiles.length}) должен совпадать с height (${stage.height})`,
      });
    }

    for (let y = 0; y < stage.tiles.length; y += 1) {
      const row = stage.tiles[y];
      if (row.length !== stage.width) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["tiles", y],
          message: `Длина строки tiles[${y}] (${row.length}) должна совпадать с width (${stage.width})`,
        });
      }
      if (!FREE_TILE_ROW_REGEX.test(row)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["tiles", y],
          message: `Строка tiles[${y}] содержит недопустимые символы тайлов`,
        });
      }
    }

    const isWalkable = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || y >= stage.tiles.length || x >= (stage.tiles[y]?.length ?? 0)) {
        return false;
      }
      const ch = stage.tiles[y][x];
      return ch !== "#" && ch !== "~";
    };

    if (!isWalkable(stage.spawn.x, stage.spawn.y)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["spawn"],
        message: "Координаты spawn должны находиться на проходимом тайле",
      });
    }

    if (stage.exit && !isWalkable(stage.exit.x, stage.exit.y)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["exit"],
        message: "Координаты exit должны находиться на проходимом тайле",
      });
    }

    if (stage.base && !isWalkable(stage.base.x, stage.base.y)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["base"],
        message: "Координаты base должны находиться на проходимом тайле",
      });
    }

    if (stage.boss && !isWalkable(Math.floor(stage.boss.x), Math.floor(stage.boss.y))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["boss"],
        message: "Координаты boss должны находиться на проходимом тайле",
      });
    }

    const seenIds = new Set<string>();
    for (let i = 0; i < stage.instances.length; i += 1) {
      const inst = stage.instances[i];
      if (seenIds.has(inst.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["instances", i, "id"],
          message: `Дублирующийся id экземпляра "${inst.id}"`,
        });
      } else {
        seenIds.add(inst.id);
      }
      const tx = Math.floor(inst.x);
      const ty = Math.floor(inst.y);
      if (!isWalkable(tx, ty)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["instances", i],
          message: `Экземпляр "${inst.id}" находится на непроходимом тайле (${tx},${ty})`,
        });
      }
    }

    for (let i = 0; i < (stage.crates?.length ?? 0); i += 1) {
      const crate = stage.crates![i];
      if (!isWalkable(crate.x, crate.y)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["crates", i],
          message: `Ящик "${crate.id}" находится на непроходимом тайле (${crate.x},${crate.y})`,
        });
      }
    }

    for (let i = 0; i < (stage.plates?.length ?? 0); i += 1) {
      const plate = stage.plates![i];
      if (!isWalkable(plate.x, plate.y)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["plates", i],
          message: `Плита "${plate.id}" находится на непроходимом тайле (${plate.x},${plate.y})`,
        });
      }
    }

    for (let i = 0; i < (stage.pickups?.length ?? 0); i += 1) {
      const pickup = stage.pickups![i];
      if (!isWalkable(pickup.x, pickup.y)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pickups", i],
          message: `Бонус "${pickup.id}" находится на непроходимом тайле (${pickup.x},${pickup.y})`,
        });
      }
    }
  });
export type FreeStageDef = z.infer<typeof FreeStageDefSchema>;

export const FreeDefSchema = z.object({
  heroAction: FreeHeroActionSchema.default("pulse"),
  customSprites: z.array(FreeCustomSpriteSchema).max(2).default([]),
  stages: z.array(FreeStageDefSchema).length(3),
});
export type FreeDef = z.infer<typeof FreeDefSchema>;
