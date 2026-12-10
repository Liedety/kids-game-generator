import { z } from "zod";
import {
  AbilityTypeSchema,
  EnemySpriteSchema,
  GoalSpriteSchema,
  HeroSpriteSchema,
  HexColorSchema,
  ItemSpriteSchema,
  WorldPaletteSchema,
} from "./sprites.js";

export const GameModeSchema = z.enum(["platformer", "topdown", "arcade"]);
export type GameMode = z.infer<typeof GameModeSchema>;

export const DifficultySchema = z.enum(["easy", "normal", "hard"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const HeroConfigSchema = z.object({
  name: z.string().min(2).max(40),
  sprite: HeroSpriteSchema,
  color: HexColorSchema,
  speed: z.number().min(0.6).max(1.8).default(1),
});
export type HeroConfig = z.infer<typeof HeroConfigSchema>;

export const EndingsSchema = z.object({
  winTitle: z.string().min(2).max(80),
  winText: z.string().min(4).max(240),
  loseTitle: z.string().min(2).max(80),
  loseText: z.string().min(4).max(240),
});
export type Endings = z.infer<typeof EndingsSchema>;

const BaseGameFields = {
  title: z.string().min(3).max(80),
  summary: z.string().min(5).max(220),
  themeId: z.string().min(2).max(40),
  palette: WorldPaletteSchema,
  hero: HeroConfigSchema,
  goalText: z.string().min(3).max(140),
  difficulty: DifficultySchema.default("normal"),
  initialHp: z.number().int().min(1).max(5).default(3),
  endings: EndingsSchema,
};

// --- Режим 1: 2D Обби / Платформер ---
export const PlatformSchema = z.object({
  x: z.number().min(0).max(2400),
  y: z.number().min(40).max(700),
  w: z.number().min(40).max(800),
  h: z.number().min(16).max(64).default(24),
  kind: z.enum(["solid", "moving", "bounce"]).default("solid"),
  moveDx: z.number().min(0).max(320).optional(),
  moveSpeed: z.number().min(0.3).max(4).optional(),
});

export const HazardSchema = z.object({
  x: z.number().min(0).max(2400),
  y: z.number().min(40).max(700),
  w: z.number().min(20).max(400),
  h: z.number().min(12).max(60).default(20),
  kind: z.enum(["spike", "lava"]).default("spike"),
});

export const PlatformerCollectibleSchema = z.object({
  id: z.string().min(1).max(40),
  x: z.number().min(20).max(2360),
  y: z.number().min(20).max(680),
  sprite: ItemSpriteSchema,
  required: z.boolean().default(false),
});

export const PlatformerEnemySchema = z.object({
  x: z.number().min(20).max(2360),
  y: z.number().min(20).max(680),
  minX: z.number().min(0).max(2360),
  maxX: z.number().min(20).max(2400),
  speed: z.number().min(0.5).max(5).default(1.8),
  sprite: EnemySpriteSchema,
});

export const PlatformerLevelSchema = z.object({
  id: z.string().min(1).max(40),
  title: z.string().min(2).max(80),
  worldWidth: z.number().int().min(800).max(2400).default(1400),
  worldHeight: z.number().int().min(480).max(720).default(560),
  gravity: z.number().min(0.25).max(1.4).default(0.75),
  iceFriction: z.boolean().default(false),
  spawn: z.object({
    x: z.number().min(20).max(400),
    y: z.number().min(40).max(660),
  }),
  goal: z.object({
    x: z.number().min(100).max(2360),
    y: z.number().min(40).max(660),
    sprite: GoalSpriteSchema,
  }),
  platforms: z.array(PlatformSchema).min(3).max(24),
  hazards: z.array(HazardSchema).max(12).default([]),
  collectibles: z.array(PlatformerCollectibleSchema).max(16).default([]),
  enemies: z.array(PlatformerEnemySchema).max(8).default([]),
});
export type PlatformerLevel = z.infer<typeof PlatformerLevelSchema>;

export const PlatformerGameSchema = z.object({
  ...BaseGameFields,
  mode: z.literal("platformer"),
  levels: z.array(PlatformerLevelSchema).min(1).max(3),
});
export type PlatformerGame = z.infer<typeof PlatformerGameSchema>;

// --- Режим 2: 2D Бродилка с видом сверху ---
export const TopDownEnemySchema = z.object({
  col: z.number().int().min(0).max(15),
  row: z.number().int().min(0).max(15),
  sprite: EnemySpriteSchema,
  behavior: z.enum(["patrol", "chase"]).default("patrol"),
  speed: z.number().min(0.5).max(4).default(1.5),
});

export const TopDownItemNodeSchema = z.object({
  id: z.string().min(1).max(40),
  col: z.number().int().min(0).max(15),
  row: z.number().int().min(0).max(15),
  sprite: ItemSpriteSchema,
});

export const TopDownLevelSchema = z
  .object({
    id: z.string().min(1).max(40),
    title: z.string().min(2).max(80),
    cols: z.number().int().min(10).max(16).default(12),
    rows: z.number().int().min(10).max(16).default(12),
    ability: AbilityTypeSchema.default("dash"),
    grid: z.array(z.string().regex(/^[.#~]+$/)).min(10).max(16),
    spawn: z.object({
      col: z.number().int().min(0).max(15),
      row: z.number().int().min(0).max(15),
    }),
    exit: z.object({
      col: z.number().int().min(0).max(15),
      row: z.number().int().min(0).max(15),
      sprite: GoalSpriteSchema,
    }),
    keys: z.array(TopDownItemNodeSchema).min(1).max(5),
    bonuses: z.array(TopDownItemNodeSchema).max(8).default([]),
    enemies: z.array(TopDownEnemySchema).max(8).default([]),
    npc: z
      .object({
        col: z.number().int().min(0).max(15),
        row: z.number().int().min(0).max(15),
        name: z.string().min(2).max(40),
        hintText: z.string().min(3).max(160),
      })
      .optional(),
  })
  .superRefine((lvl, ctx) => {
    if (lvl.grid.length !== lvl.rows) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `grid row count (${lvl.grid.length}) must equal rows (${lvl.rows})`,
        path: ["grid"],
      });
    }
    for (let r = 0; r < lvl.grid.length; r += 1) {
      if (lvl.grid[r].length !== lvl.cols) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `grid[${r}] length (${lvl.grid[r].length}) must equal cols (${lvl.cols})`,
          path: ["grid", r],
        });
      }
    }
  });
export type TopDownLevel = z.infer<typeof TopDownLevelSchema>;

export const TopDownGameSchema = z.object({
  ...BaseGameFields,
  mode: z.literal("topdown"),
  levels: z.array(TopDownLevelSchema).min(1).max(3),
});
export type TopDownGame = z.infer<typeof TopDownGameSchema>;

// --- Режим 3: 2D Аркада (защита / сбор / стрелялка) ---
export const ArcadeWaveSchema = z.object({
  sprite: EnemySpriteSchema,
  count: z.number().int().min(1).max(15),
  speed: z.number().min(0.8).max(6).default(2),
  hp: z.number().int().min(1).max(4).default(1),
  isBoss: z.boolean().default(false),
});

export const ArcadeLevelSchema = z.object({
  id: z.string().min(1).max(40),
  title: z.string().min(2).max(80),
  substyle: z.enum(["shooter", "catcher"]).default("shooter"),
  durationSec: z.number().int().min(15).max(45).default(25),
  targetScore: z.number().int().min(5).max(30).default(12),
  goodObject: z.object({
    sprite: ItemSpriteSchema,
    label: z.string().min(2).max(40),
    points: z.number().int().min(1).max(3).default(1),
  }),
  enemyWaves: z.array(ArcadeWaveSchema).min(1).max(4),
  powerUp: z
    .object({
      sprite: ItemSpriteSchema,
      kind: z.enum(["shield", "rapid", "heal"]),
    })
    .optional(),
});
export type ArcadeLevel = z.infer<typeof ArcadeLevelSchema>;

export const ArcadeGameSchema = z.object({
  ...BaseGameFields,
  mode: z.literal("arcade"),
  levels: z.array(ArcadeLevelSchema).min(1).max(3),
});
export type ArcadeGame = z.infer<typeof ArcadeGameSchema>;

export const GameDefinitionSchema = z.discriminatedUnion("mode", [
  PlatformerGameSchema,
  TopDownGameSchema,
  ArcadeGameSchema,
]);
export type GameDefinition = z.infer<typeof GameDefinitionSchema>;
