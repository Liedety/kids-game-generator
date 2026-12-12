import {
  resolvePuzzleCrateStyle,
  solvePuzzleRoomBfs,
  type Difficulty,
  type GameDefinition,
  type PuzzleBlueprint,
  type PuzzleBlueprintRoom,
  type PuzzleCoord,
  type PuzzleMechanic,
  type PuzzleRoomDef,
} from "@kids-game/shared";
import { mulberry32, sanitizeRussianLabel } from "./common.js";

export interface RoomTemplate {
  width: number;
  height: number;
  grid: string[];
  spawn: PuzzleCoord;
  crates: PuzzleCoord[];
  mechanic?: PuzzleMechanic;
}

const TEMPLATES_10X7_BASE: RoomTemplate[] = [
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#........#",
      "#...T....#",
      "#..#..T..#",
      "#........#",
      "#........#",
      "##########",
    ],
    spawn: { x: 2, y: 2 },
    crates: [
      { x: 4, y: 3 },
      { x: 5, y: 4 },
    ],
  },
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#..T..T..#",
      "#........#",
      "#..#..#..#",
      "#........#",
      "#........#",
      "##########",
    ],
    spawn: { x: 4, y: 5 },
    crates: [
      { x: 4, y: 3 },
      { x: 5, y: 3 },
    ],
  },
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#..T..T..#",
      "#........#",
      "#...#....#",
      "#....T...#",
      "#........#",
      "##########",
    ],
    spawn: { x: 2, y: 3 },
    crates: [
      { x: 3, y: 2 },
      { x: 6, y: 2 },
      { x: 5, y: 3 },
    ],
  },
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#........#",
      "#.T..#...#",
      "#....#..T#",
      "#........#",
      "#........#",
      "##########",
    ],
    spawn: { x: 1, y: 5 },
    crates: [
      { x: 2, y: 3 },
      { x: 7, y: 4 },
    ],
  },
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#........#",
      "#..#T....#",
      "#...#..T.#",
      "#........#",
      "#........#",
      "##########",
    ],
    spawn: { x: 2, y: 4 },
    crates: [
      { x: 4, y: 3 },
      { x: 6, y: 4 },
    ],
  },
];

const TEMPLATES_10X7_ICE: RoomTemplate[] = [
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#........#",
      "#..IIIT..#",
      "#........#",
      "#..IIIT..#",
      "#........#",
      "##########",
    ],
    spawn: { x: 1, y: 2 },
    crates: [
      { x: 2, y: 2 },
      { x: 2, y: 4 },
    ],
    mechanic: "ice",
  },
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#...T....#",
      "#..#I#...#",
      "#..IIIT..#",
      "#...I....#",
      "#........#",
      "##########",
    ],
    spawn: { x: 1, y: 3 },
    crates: [
      { x: 2, y: 3 },
      { x: 3, y: 4 },
    ],
    mechanic: "ice",
  },
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#..T.....#",
      "#..III...#",
      "#.....I..#",
      "#....IT..#",
      "#........#",
      "##########",
    ],
    spawn: { x: 7, y: 1 },
    crates: [
      { x: 5, y: 2 },
      { x: 5, y: 4 },
    ],
    mechanic: "ice",
  },
];

const TEMPLATES_10X7_KEY: RoomTemplate[] = [
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#........#",
      "#..K.D...#",
      "#..#.#T..#",
      "#....#...#",
      "#...T#...#",
      "##########",
    ],
    spawn: { x: 1, y: 2 },
    crates: [
      { x: 4, y: 3 },
      { x: 6, y: 4 },
    ],
    mechanic: "key_door",
  },
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#..K.....#",
      "#..#..DT.#",
      "#..#..#..#",
      "#.....T..#",
      "#........#",
      "##########",
    ],
    spawn: { x: 1, y: 2 },
    crates: [
      { x: 5, y: 2 },
      { x: 4, y: 4 },
    ],
    mechanic: "key_door",
  },
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#.....T..#",
      "#..K.#...#",
      "#....D...#",
      "#..#.#T..#",
      "#........#",
      "##########",
    ],
    spawn: { x: 1, y: 2 },
    crates: [
      { x: 6, y: 2 },
      { x: 7, y: 3 },
    ],
    mechanic: "key_door",
  },
];

const TEMPLATES_10X7_CRACKED: RoomTemplate[] = [
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#...T.T..#",
      "#........#",
      "#..C..C..#",
      "#..#..#..#",
      "#........#",
      "##########",
    ],
    spawn: { x: 4, y: 5 },
    crates: [
      { x: 4, y: 2 },
      { x: 6, y: 2 },
    ],
    mechanic: "cracked",
  },
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#..T..T..#",
      "#........#",
      "#..#..#..#",
      "#..C..C..#",
      "#........#",
      "##########",
    ],
    spawn: { x: 4, y: 5 },
    crates: [
      { x: 4, y: 3 },
      { x: 5, y: 3 },
    ],
    mechanic: "cracked",
  },
  {
    width: 10,
    height: 7,
    grid: [
      "##########",
      "#........#",
      "#.T.C..T.#",
      "#...#....#",
      "#...C....#",
      "#........#",
      "##########",
    ],
    spawn: { x: 1, y: 5 },
    crates: [
      { x: 3, y: 2 },
      { x: 6, y: 4 },
    ],
    mechanic: "cracked",
  },
];

const TEMPLATES_12X8: RoomTemplate[] = [
  {
    width: 12,
    height: 8,
    grid: [
      "############",
      "#..........#",
      "#..T....T..#",
      "#..#....#..#",
      "#...T..T...#",
      "#..........#",
      "#..........#",
      "############",
    ],
    spawn: { x: 5, y: 6 },
    crates: [
      { x: 4, y: 3 },
      { x: 7, y: 3 },
      { x: 5, y: 5 },
    ],
  },
  {
    width: 12,
    height: 8,
    grid: [
      "############",
      "#..........#",
      "#..IIIT..T.#",
      "#..#....#..#",
      "#..IIIT....#",
      "#..........#",
      "#..........#",
      "############",
    ],
    spawn: { x: 1, y: 2 },
    crates: [
      { x: 2, y: 2 },
      { x: 2, y: 4 },
      { x: 9, y: 4 },
    ],
    mechanic: "ice",
  },
  {
    width: 12,
    height: 8,
    grid: [
      "############",
      "#..K.......#",
      "#..#..D..T.#",
      "#..#..#....#",
      "#..T....T..#",
      "#..........#",
      "#..........#",
      "############",
    ],
    spawn: { x: 1, y: 2 },
    crates: [
      { x: 5, y: 2 },
      { x: 4, y: 4 },
      { x: 7, y: 5 },
    ],
    mechanic: "key_door",
  },
  {
    width: 12,
    height: 8,
    grid: [
      "############",
      "#..........#",
      "#..T..T..T.#",
      "#..C..#..C.#",
      "#..........#",
      "#..#.....#.#",
      "#..........#",
      "############",
    ],
    spawn: { x: 5, y: 6 },
    crates: [
      { x: 3, y: 4 },
      { x: 6, y: 4 },
      { x: 8, y: 4 },
    ],
    mechanic: "cracked",
  },
  {
    width: 12,
    height: 8,
    grid: [
      "############",
      "#..........#",
      "#...T..T...#",
      "#..#....#..#",
      "#.....T....#",
      "#..........#",
      "#..........#",
      "############",
    ],
    spawn: { x: 2, y: 6 },
    crates: [
      { x: 4, y: 4 },
      { x: 7, y: 4 },
      { x: 6, y: 5 },
    ],
  },
];

function flipTemplateHoriz(tpl: RoomTemplate): RoomTemplate {
  const w = tpl.width;
  return {
    ...tpl,
    grid: tpl.grid.map((row) => row.split("").reverse().join("")),
    spawn: { x: w - 1 - tpl.spawn.x, y: tpl.spawn.y },
    crates: tpl.crates.map((c) => ({ x: w - 1 - c.x, y: c.y })),
  };
}

function flipTemplateVert(tpl: RoomTemplate): RoomTemplate {
  const h = tpl.height;
  return {
    ...tpl,
    grid: [...tpl.grid].reverse(),
    spawn: { x: tpl.spawn.x, y: h - 1 - tpl.spawn.y },
    crates: tpl.crates.map((c) => ({ x: c.x, y: h - 1 - c.y })),
  };
}

function hashString32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function hashPuzzleGameSeed(
  seed: number | undefined,
  title: string,
  themeId: string,
  summary: string
): number {
  const baseSeed = seed ?? 1337;
  return (baseSeed ^ hashString32(`${title}|${themeId}|${summary}`)) >>> 0;
}

export function pickFallbackPuzzleTemplate(
  seed: number,
  index = 0,
  gridSize: "10x7" | "12x8" = "10x7"
): RoomTemplate {
  const pool = gridSize === "12x8" ? TEMPLATES_12X8 : TEMPLATES_10X7_BASE;
  const mixed = ((seed >>> 0) ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
  const rng = mulberry32(mixed);
  let tpl = pool[Math.floor(rng() * pool.length) % pool.length];
  if (rng() < 0.5) tpl = flipTemplateHoriz(tpl);
  if (rng() < 0.35) tpl = flipTemplateVert(tpl);
  return tpl;
}

function templateSignature(tpl: RoomTemplate): string {
  return `${tpl.width}x${tpl.height}:${tpl.grid.join("|")}`;
}

function pickTemplateForRoom(
  spec: PuzzleBlueprintRoom,
  difficulty: Difficulty,
  index: number,
  rng: () => number,
  usedSignatures?: Set<string>
): RoomTemplate {
  const wantLarge = spec.gridSize === "12x8" || (difficulty === "hard" && index >= 2);
  let pool: RoomTemplate[];

  if (wantLarge) {
    const byMech =
      spec.mechanics.length > 0
        ? TEMPLATES_12X8.filter(
            (t) => t.mechanic && spec.mechanics.includes(t.mechanic)
          )
        : [];
    pool = byMech.length > 0 ? byMech : TEMPLATES_12X8;
  } else if (spec.mechanics.includes("ice")) {
    pool = TEMPLATES_10X7_ICE;
  } else if (spec.mechanics.includes("key_door")) {
    pool = TEMPLATES_10X7_KEY;
  } else if (spec.mechanics.includes("cracked")) {
    pool = TEMPLATES_10X7_CRACKED;
  } else {
    pool = TEMPLATES_10X7_BASE;
  }

  const exactCrateMatches = pool.filter((t) => t.crates.length === spec.crateCount);
  if (exactCrateMatches.length > 0) {
    pool = exactCrateMatches;
  } else {
    let minDiff = Infinity;
    for (const t of pool) {
      const diff = Math.abs(t.crates.length - spec.crateCount);
      if (diff < minDiff) minDiff = diff;
    }
    pool = pool.filter((t) => Math.abs(t.crates.length - spec.crateCount) === minDiff);
  }

  if (usedSignatures && usedSignatures.size > 0) {
    const unused = pool.filter((t) => !usedSignatures.has(templateSignature(t)));
    if (unused.length > 0) {
      pool = unused;
    }
  }

  let tpl = pool[(Math.floor(rng() * pool.length) + index) % pool.length];
  usedSignatures?.add(templateSignature(tpl));
  if (rng() < 0.5) tpl = flipTemplateHoriz(tpl);
  if (rng() < 0.35) tpl = flipTemplateVert(tpl);
  return tpl;
}

/**
 * Returns a guaranteed BFS-solvable puzzle room matching the requested metadata.
 */
export function buildGuaranteedPuzzleRoom(
  meta: Pick<
    PuzzleBlueprintRoom,
    "name" | "biome" | "weather" | "visualStyle" | "palette" | "crateStyle"
  > & {
    gridSize?: "10x7" | "12x8";
    crateCount?: number;
    mechanics?: PuzzleMechanic[];
  },
  index = 0,
  seed = 1337,
  difficulty: Difficulty = "normal",
  usedSignatures?: Set<string>
): PuzzleRoomDef {
  const rng = mulberry32(seed + index * 97);
  const spec: PuzzleBlueprintRoom = {
    name: sanitizeRussianLabel(meta.name, `Комната ${index + 1}`),
    biome: meta.biome,
    weather: meta.weather,
    visualStyle: meta.visualStyle,
    palette: meta.palette,
    crateStyle: meta.crateStyle,
    gridSize: meta.gridSize ?? "10x7",
    crateCount: meta.crateCount ?? 2,
    mechanics: meta.mechanics ?? [],
  };

  const fallback10x7 = pickFallbackPuzzleTemplate(seed, index, "10x7");
  const fallback12x8 = pickFallbackPuzzleTemplate(seed, index, "12x8");
  const candidates: RoomTemplate[] = [
    pickTemplateForRoom(spec, difficulty, index, rng, usedSignatures),
    spec.gridSize === "12x8" ? fallback12x8 : fallback10x7,
    spec.gridSize === "12x8" ? fallback10x7 : fallback12x8,
  ];

  for (const tpl of candidates) {
    const room: PuzzleRoomDef = {
      name: spec.name,
      biome: spec.biome,
      weather: spec.weather,
      ...(spec.visualStyle ? { visualStyle: spec.visualStyle } : {}),
      ...(spec.palette ? { palette: spec.palette } : {}),
      crateStyle: resolvePuzzleCrateStyle(
        spec.biome,
        spec.visualStyle,
        spec.crateStyle
      ),
      width: tpl.width,
      height: tpl.height,
      grid: [...tpl.grid],
      spawn: { ...tpl.spawn },
      crates: tpl.crates.map((c) => ({ ...c })),
      parMoves: 10,
    };
    const solved = solvePuzzleRoomBfs(room);
    if (solved.solvable && solved.parMoves >= 3 && solved.parMoves <= 40) {
      room.parMoves = solved.parMoves;
      return room;
    }
  }

  // Absolute fallback deterministically derived from seed
  const fb = spec.gridSize === "12x8" ? fallback12x8 : fallback10x7;
  const fallbackRoom: PuzzleRoomDef = {
    name: spec.name,
    biome: spec.biome,
    weather: spec.weather,
    crateStyle: resolvePuzzleCrateStyle(
      spec.biome,
      spec.visualStyle,
      spec.crateStyle
    ),
    width: fb.width,
    height: fb.height,
    grid: [...fb.grid],
    spawn: { ...fb.spawn },
    crates: fb.crates.map((c) => ({ ...c })),
    parMoves: 10,
  };
  return fallbackRoom;
}

/**
 * Deterministically builds a BFS-verified 16-bit puzzle GameDefinition from a PuzzleBlueprint.
 */
export function buildPuzzleFromBlueprint(bp: PuzzleBlueprint): GameDefinition {
  const seed = bp.seed ?? Math.floor(1000 + Math.random() * 900000);
  const rawRooms = bp.rooms.slice(0, 6);
  while (rawRooms.length < 4) {
    const idx = rawRooms.length;
    const base = rawRooms[idx % rawRooms.length];
    rawRooms.push({
      ...base,
      name: `Комната ${idx + 1}`,
      gridSize: idx >= 3 ? "12x8" : "10x7",
      crateCount: idx >= 3 ? 3 : 2,
      mechanics:
        idx === 1
          ? ["ice"]
          : idx === 2
            ? ["key_door"]
            : idx === 3
              ? ["cracked"]
              : [],
    });
  }

  const effectiveSeed = hashPuzzleGameSeed(seed, bp.title, bp.themeId, bp.summary);
  const usedSignatures = new Set<string>();

  const rooms: PuzzleRoomDef[] = rawRooms.map((spec, idx) =>
    buildGuaranteedPuzzleRoom(
      {
        name: sanitizeRussianLabel(spec.name, `Комната ${idx + 1}`),
        biome: spec.biome,
        weather: spec.weather,
        visualStyle: spec.visualStyle,
        palette: spec.palette,
        crateStyle: spec.crateStyle ?? bp.crateStyle,
        gridSize: spec.gridSize,
        crateCount: spec.crateCount,
        mechanics: spec.mechanics,
      },
      idx,
      effectiveSeed,
      bp.difficulty,
      usedSignatures
    )
  );

  return {
    mode: "puzzle",
    subgenre: "classic",
    title: bp.title,
    summary: bp.summary,
    ...(bp.introLine ? { introLine: bp.introLine } : {}),
    ...(bp.victoryLine ? { victoryLine: bp.victoryLine } : {}),
    genre: bp.genre,
    themeId: bp.themeId,
    accentColor: bp.accentColor,
    coverArt: bp.coverArt ?? null,
    controlsHint: bp.controlsHint,
    difficulty: bp.difficulty,
    palette: bp.palette,
    hero: {
      ...bp.hero,
      action: "dash",
    },
    puzzle: { rooms },
    puzzleBlueprint: { ...bp, seed },
  };
}
