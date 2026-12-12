import type { GameMode } from "@kids-game/shared";
import { freeGenreHandler } from "./freeGenre.js";
import { platformerGenreHandler } from "./platformerGenre.js";
import { puzzleGenreHandler } from "./puzzleGenre.js";
import { shooterGenreHandler } from "./shooterGenre.js";
import type { GenreHandler } from "./types.js";

export const GENRE_REGISTRY: Record<GameMode, GenreHandler> = {
  platformer: platformerGenreHandler,
  shooter: shooterGenreHandler,
  puzzle: puzzleGenreHandler,
  free: freeGenreHandler,
};

export function getGenreHandler(mode: GameMode = "platformer"): GenreHandler {
  return GENRE_REGISTRY[mode] ?? platformerGenreHandler;
}

export {
  buildFreeGeneratorSystemPrompt,
  buildFreeReviserSystemPrompt,
  buildFreeUserPrompt,
  freeGenreHandler,
  generateFreeGameWithPipeline,
  reviseFreeGameWithDiff,
} from "./freeGenre.js";

export {
  applySharedRevisionFields,
  buildRevisionEditsLines,
  formatZodIssues,
  normalizeGenerateCoverArt,
} from "./helpers.js";
export {
  buildBlueprintReviserSystemPrompt,
  buildGameGeneratorSystemPrompt,
  buildReviserSystemPrompt,
  pickSuggestedBlockRhythms,
  platformerGenreHandler,
  resolveTargetLevelCount,
} from "./platformerGenre.js";
export {
  buildPuzzleGeneratorSystemPrompt,
  buildPuzzleReviserSystemPrompt,
  puzzleGenreHandler,
} from "./puzzleGenre.js";
export {
  buildShooterGeneratorSystemPrompt,
  buildShooterReviserSystemPrompt,
  pickSuggestedShooterWaveRhythm,
  shooterGenreHandler,
} from "./shooterGenre.js";
export type {
  BlueprintParseResult,
  GenreHandler,
  GenrePrompts,
  PreparedRevisionPrompts,
} from "./types.js";
