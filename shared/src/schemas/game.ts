import { z } from "zod";
import { HexColorSchema } from "./sprites.js";

export const GameModeSchema = z.literal("html5");
export type GameMode = z.infer<typeof GameModeSchema>;

export const DifficultySchema = z.enum(["easy", "normal", "hard"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const COVER_ART_IDS = ["catPizza", "dino", "tower", "castle"] as const;
export const CoverArtIdSchema = z.enum(COVER_ART_IDS);
export type CoverArtId = z.infer<typeof CoverArtIdSchema>;

export const GameDefinitionSchema = z.object({
  mode: GameModeSchema.default("html5"),
  title: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(4).max(220),
  genre: z.string().trim().min(2).max(32).default("Аркада"),
  themeId: z.string().trim().min(2).max(40).default("custom"),
  accentColor: HexColorSchema.default("#F2C960"),
  coverArt: CoverArtIdSchema.nullable().optional(),
  controlsHint: z
    .string()
    .trim()
    .min(3)
    .max(160)
    .default("Управляй пальцем, мышкой или стрелками"),
  difficulty: DifficultySchema.default("normal"),
  htmlCode: z.string().min(80).max(60000),
});

export type GameDefinition = z.infer<typeof GameDefinitionSchema>;
