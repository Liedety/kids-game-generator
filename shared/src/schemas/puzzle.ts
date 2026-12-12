import { z } from "zod";
import { CoverArtIdSchema, DifficultySchema, HeroDefSchema } from "./blueprint.js";
import {
  BiomeTypeSchema,
  HexColorSchema,
  VisualStyleSchema,
  WeatherTypeSchema,
  WorldPaletteSchema,
  type BiomeType,
  type VisualStyle,
} from "./sprites.js";

export const PUZZLE_CRATE_STYLES = [
  "chest",
  "battery",
  "book",
  "crystal",
  "barrel",
] as const;
export const PuzzleCrateStyleSchema = z.enum(PUZZLE_CRATE_STYLES);
export type PuzzleCrateStyle = z.infer<typeof PuzzleCrateStyleSchema>;

export const PUZZLE_MECHANICS = ["ice", "key_door", "cracked"] as const;
export const PuzzleMechanicSchema = z.enum(PUZZLE_MECHANICS);
export type PuzzleMechanic = z.infer<typeof PuzzleMechanicSchema>;

export const PUZZLE_GRID_SIZES = ["10x7", "12x8"] as const;
export const PuzzleGridSizeSchema = z.enum(PUZZLE_GRID_SIZES);
export type PuzzleGridSize = z.infer<typeof PuzzleGridSizeSchema>;

export const PuzzleCoordSchema = z.object({
  x: z.number().int().min(0).max(11),
  y: z.number().int().min(0).max(7),
});
export type PuzzleCoord = z.infer<typeof PuzzleCoordSchema>;

export const PuzzleRoomDefSchema = z
  .object({
    name: z.string().trim().min(1).max(40).default("Комната 1"),
    biome: BiomeTypeSchema.default("castle"),
    weather: WeatherTypeSchema.default("none"),
    visualStyle: VisualStyleSchema.optional(),
    palette: WorldPaletteSchema.optional(),
    crateStyle: PuzzleCrateStyleSchema.optional(),
    width: z.number().int().min(10).max(12).default(10),
    height: z.number().int().min(7).max(8).default(7),
    grid: z.array(z.string().min(10).max(12)).min(7).max(8),
    spawn: PuzzleCoordSchema,
    crates: z.array(PuzzleCoordSchema).min(1).max(4),
    parMoves: z.number().int().min(3).max(40).default(10),
  })
  .superRefine((room, ctx) => {
    if (room.grid.length !== room.height) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["grid"],
        message: `grid.length (${room.grid.length}) должен совпадать с height (${room.height})`,
      });
    }

    let targetCount = 0;
    for (let y = 0; y < room.grid.length; y += 1) {
      const row = room.grid[y];
      if (row.length !== room.width) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["grid", y],
          message: `Длина строки grid[${y}] (${row.length}) должна совпадать с width (${room.width})`,
        });
      }
      if (!/^[#.TICKDX]+$/.test(row)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["grid", y],
          message: `Строка grid[${y}] содержит недопустимые символы тайлов`,
        });
      }
      for (let x = 0; x < row.length; x += 1) {
        if (row[x] === "T") {
          targetCount += 1;
        }
      }
    }

    const spawnInBounds =
      room.spawn.x >= 0 &&
      room.spawn.x < room.width &&
      room.spawn.y >= 0 &&
      room.spawn.y < room.height &&
      room.spawn.y < room.grid.length &&
      room.spawn.x < room.grid[room.spawn.y].length;

    if (!spawnInBounds) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["spawn"],
        message: "Координаты spawn выходят за пределы комнаты",
      });
    } else {
      const spawnTile = room.grid[room.spawn.y][room.spawn.x];
      if (spawnTile === "#" || spawnTile === "X") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["spawn"],
          message: `Точка spawn не может находиться на непроходимом тайле (${spawnTile})`,
        });
      }
    }

    const seenCrates = new Set<string>();
    for (let i = 0; i < room.crates.length; i += 1) {
      const crate = room.crates[i];
      const crateInBounds =
        crate.x >= 0 &&
        crate.x < room.width &&
        crate.y >= 0 &&
        crate.y < room.height &&
        crate.y < room.grid.length &&
        crate.x < room.grid[crate.y].length;

      if (!crateInBounds) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["crates", i],
          message: "Координаты ящика выходят за пределы комнаты",
        });
        continue;
      }

      const crateTile = room.grid[crate.y][crate.x];
      if (crateTile === "#" || crateTile === "X") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["crates", i],
          message: `Ящик не может находиться на непроходимом тайле (${crateTile})`,
        });
      }

      if (crate.x === room.spawn.x && crate.y === room.spawn.y) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["crates", i],
          message: "Ящик не может совпадать со стартовой позицией spawn",
        });
      }

      const key = `${crate.x},${crate.y}`;
      if (seenCrates.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["crates", i],
          message: `Дублирующиеся координаты ящика (${key})`,
        });
      } else {
        seenCrates.add(key);
      }
    }

    if (targetCount < room.crates.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["crates"],
        message: `Количество целей T (${targetCount}) меньше количества ящиков (${room.crates.length})`,
      });
    }
  });
export type PuzzleRoomDef = z.infer<typeof PuzzleRoomDefSchema>;

export const PuzzleDefSchema = z.object({
  rooms: z.array(PuzzleRoomDefSchema).min(4).max(6),
});
export type PuzzleDef = z.infer<typeof PuzzleDefSchema>;

export const PuzzleBlueprintRoomSchema = z.object({
  name: z.string().trim().min(1).max(40).default("Комната"),
  biome: BiomeTypeSchema.default("castle"),
  weather: WeatherTypeSchema.default("none"),
  visualStyle: VisualStyleSchema.optional(),
  palette: WorldPaletteSchema.optional(),
  crateStyle: PuzzleCrateStyleSchema.optional(),
  gridSize: PuzzleGridSizeSchema.default("10x7"),
  crateCount: z.number().int().min(2).max(4).default(2),
  mechanics: z.array(PuzzleMechanicSchema).max(3).default([]),
});
export type PuzzleBlueprintRoom = z.infer<typeof PuzzleBlueprintRoomSchema>;

export const PuzzleBlueprintSchema = z.object({
  mode: z.literal("puzzle").default("puzzle"),
  title: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(4).max(220),
  introLine: z.string().trim().min(4).max(110).optional(),
  victoryLine: z.string().trim().min(4).max(110).optional(),
  genre: z.string().trim().min(2).max(60).default("Головоломка"),
  themeId: z.string().trim().min(1).max(40).default("detectives"),
  accentColor: HexColorSchema.default("#E5B24C"),
  coverArt: CoverArtIdSchema.nullable().optional(),
  controlsHint: z
    .string()
    .trim()
    .min(2)
    .max(160)
    .default("Крестовина — шаг, A — подсказка, B — отмена"),
  difficulty: DifficultySchema.default("normal"),
  seed: z.number().int().min(1).max(999999).optional(),
  palette: WorldPaletteSchema,
  hero: HeroDefSchema,
  crateStyle: PuzzleCrateStyleSchema.optional(),
  rooms: z.array(PuzzleBlueprintRoomSchema).min(4).max(6),
});
export type PuzzleBlueprint = z.infer<typeof PuzzleBlueprintSchema>;

/**
 * Resolves the thematic crate skin from an explicit override or biome/visualStyle defaults.
 */
export function resolvePuzzleCrateStyle(
  biome: BiomeType,
  visualStyle?: VisualStyle,
  explicit?: PuzzleCrateStyle
): PuzzleCrateStyle {
  if (explicit) return explicit;
  if (
    visualStyle?.propStyle === "books_chalk" ||
    visualStyle?.bgMotif === "bookshelves"
  ) {
    return "book";
  }
  if (
    visualStyle?.bgMotif === "lab_monitors" ||
    visualStyle?.tileStyle === "metal" ||
    biome === "space"
  ) {
    return "battery";
  }
  if (
    visualStyle?.backdrop === "cave" ||
    visualStyle?.tileStyle === "ice" ||
    biome === "snow" ||
    biome === "lava"
  ) {
    return "crystal";
  }
  if (
    biome === "desert" ||
    biome === "underwater" ||
    visualStyle?.tileStyle === "wood_desk"
  ) {
    return "barrel";
  }
  return "chest";
}
