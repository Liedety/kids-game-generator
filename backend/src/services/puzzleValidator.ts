import {
  normalizeCustomSpriteHalf,
  resolvePuzzleCrateStyle,
  solvePuzzleRoomBfs,
  stripEmojis,
  type GameDefinition,
  type HeroDef,
  type PuzzleRoomDef,
} from "@kids-game/shared";
import {
  clampText,
  sanitizeRussianLabel,
  sanitizeRussianStoryLine,
} from "./builders/common.js";
import {
  buildGuaranteedPuzzleRoom,
  hashPuzzleGameSeed,
} from "./builders/puzzleBuilder.js";

function cleanText(raw: string): string {
  return stripEmojis(raw).replace(/[ \t]{2,}/g, " ").trim();
}

/**
 * Validates and sanitizes a Puzzle definition:
 * - Removes emojis and stray English words from introLine / victoryLine / room names
 * - Guarantees 4..6 BFS-solvable rooms with accurate parMoves
 * - Removes stale platformer/shooter fields
 */
export function validateAndSanitizePuzzleGame(
  definition: GameDefinition
): GameDefinition {
  const validCustomHalf = normalizeCustomSpriteHalf(
    definition.hero.customSpriteHalf
  );
  const cleanHero: HeroDef = {
    ...definition.hero,
    name: clampText(
      sanitizeRussianLabel(definition.hero.name, "Искатель", 32),
      2,
      40,
      "Искатель"
    ),
  };
  if (validCustomHalf) {
    cleanHero.customSpriteHalf = validCustomHalf;
  } else {
    delete cleanHero.customSpriteHalf;
  }

  const rawRooms = definition.puzzle?.rooms ?? [];
  const rooms: PuzzleRoomDef[] = [];
  const gameSeed = hashPuzzleGameSeed(
    definition.puzzleBlueprint?.seed,
    definition.title,
    definition.themeId,
    definition.summary
  );
  const usedSignatures = new Set<string>();

  for (let i = 0; i < Math.min(6, rawRooms.length); i += 1) {
    const r = rawRooms[i];
    const cleanName = sanitizeRussianLabel(r.name, `Комната ${i + 1}`);
    const candidate: PuzzleRoomDef = {
      ...r,
      name: cleanName,
      crateStyle: resolvePuzzleCrateStyle(r.biome, r.visualStyle, r.crateStyle),
    };
    const solved = solvePuzzleRoomBfs(candidate);
    if (solved.solvable && solved.parMoves >= 3 && solved.parMoves <= 40) {
      usedSignatures.add(`${candidate.width}x${candidate.height}:${candidate.grid.join("|")}`);
      rooms.push({ ...candidate, parMoves: solved.parMoves });
    } else {
      rooms.push(
        buildGuaranteedPuzzleRoom(
          {
            name: cleanName,
            biome: candidate.biome,
            weather: candidate.weather,
            visualStyle: candidate.visualStyle,
            palette: candidate.palette,
            crateStyle: candidate.crateStyle,
            gridSize: candidate.width >= 12 ? "12x8" : "10x7",
          },
          i,
          gameSeed,
          definition.difficulty,
          usedSignatures
        )
      );
    }
  }

  while (rooms.length < 4) {
    const idx = rooms.length;
    rooms.push(
      buildGuaranteedPuzzleRoom(
        {
          name: `Комната ${idx + 1}`,
          biome: idx % 2 === 0 ? "castle" : "snow",
          weather: "none",
          gridSize: idx >= 3 ? "12x8" : "10x7",
          mechanics: idx === 1 ? ["ice"] : idx === 2 ? ["key_door"] : [],
        },
        idx,
        gameSeed,
        definition.difficulty,
        usedSignatures
      )
    );
  }

  const cleanIntroLine = sanitizeRussianStoryLine(definition.introLine);
  const cleanVictoryLine = sanitizeRussianStoryLine(definition.victoryLine);

  const out: GameDefinition = {
    ...definition,
    mode: "puzzle",
    title: clampText(definition.title, 2, 80, "Тайная головоломка"),
    summary: clampText(definition.summary, 4, 220, "Увлекательная головоломка с ящиками"),
    genre: clampText(definition.genre, 2, 32, "Головоломка"),
    themeId: clampText(definition.themeId, 2, 40, "detectives"),
    controlsHint: clampText(
      definition.controlsHint,
      3,
      160,
      "Крестовина — шаг, A — подсказка, B — отмена"
    ),
    hero: cleanHero,
    puzzle: { rooms },
  };

  if (cleanIntroLine) out.introLine = cleanIntroLine;
  else delete out.introLine;
  if (cleanVictoryLine) out.victoryLine = cleanVictoryLine;
  else delete out.victoryLine;

  delete out.level;
  delete out.levels;
  delete out.blueprint;
  delete out.shooter;
  delete out.shooterBlueprint;
  delete out.free;
  delete out.freeBlueprint;

  return out;
}
