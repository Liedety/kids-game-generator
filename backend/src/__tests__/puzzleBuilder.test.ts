import { describe, expect, it, vi } from "vitest";
import {
  PuzzleRoomDefSchema,
  SAMPLE_GAMES,
  solvePuzzleRoomBfs,
  type PuzzleBlueprint,
} from "@kids-game/shared";
import {
  buildPuzzleFromBlueprint,
  pickFallbackPuzzleTemplate,
  sanitizeRussianLabel,
  sanitizeRussianStoryLine,
} from "../services/builders/index.js";
import { generateGame } from "../services/gameGenerator.js";
import { GENRE_REGISTRY } from "../services/genres/index.js";
import { LlmClient } from "../services/llmClient.js";
import { validateAndSanitizePuzzleGame } from "../services/puzzleValidator.js";
import { validateAndSanitizePlatformerGame } from "../services/platformerValidator.js";
import { validateAndSanitizeShooterGame } from "../services/shooterValidator.js";
import { SAMPLE_GAMES } from "@kids-game/shared";

const BASE_PUZZLE_BP: PuzzleBlueprint = {
  mode: "puzzle",
  title: "Тайна Архива",
  summary: "Собери книги и кристаллы на светящиеся плиты.",
  introLine: "Расставь все книги по местам в древнем замке!",
  victoryLine: "Молодец! Тайный архив снова сияет!",
  genre: "Головоломка",
  themeId: "detectives",
  accentColor: "#E5B24C",
  controlsHint: "Крестовина — шаг, A — подсказка, B — отмена",
  difficulty: "normal",
  seed: 4242,
  palette: {
    sky: "#3B2E26",
    ground: "#6B4E38",
    platform: "#8C684C",
    accent: "#E5B24C",
    hazard: "#C9483B",
  },
  hero: {
    name: "Лисёнок",
    sprite: "fox",
    hat: "none",
    accessory: "glasses",
    accessoryColor: "#E5B24C",
    color: "#E07A38",
    speed: 76,
    jumpForce: 150,
    gravity: 320,
    maxJumps: 1,
    dashEnabled: false,
    action: "dash",
  },
  rooms: [
    { name: "Зал 1", biome: "castle", weather: "none", gridSize: "10x7", crateCount: 2, mechanics: [] },
    { name: "Ледяной зал", biome: "snow", weather: "snow", gridSize: "10x7", crateCount: 2, mechanics: ["ice"] },
    { name: "Ключевой зал", biome: "castle", weather: "none", gridSize: "10x7", crateCount: 2, mechanics: ["key_door"] },
    { name: "Финальный зал", biome: "castle", weather: "none", gridSize: "12x8", crateCount: 3, mechanics: ["cracked"] },
  ],
};

describe("Puzzle builder, validator, genre registry & Russian-only text sanitizer", () => {
  it("builds 100% BFS-solvable puzzle rooms across difficulties and seeds", () => {
    for (const difficulty of ["easy", "normal", "hard"] as const) {
      for (const seed of [101, 2026, 9999]) {
        const built = buildPuzzleFromBlueprint({
          ...BASE_PUZZLE_BP,
          difficulty,
          seed,
        });
        expect(built.mode).toBe("puzzle");
        expect(built.level).toBeUndefined();
        expect(built.puzzle?.rooms.length).toBe(4);
        for (const room of built.puzzle!.rooms) {
          const solved = solvePuzzleRoomBfs(room);
          expect(solved.solvable).toBe(true);
          expect(solved.parMoves).toBe(room.parMoves);
        }
      }
    }
  });

  it("repairs unsolvable rooms and cleans English/emojis in puzzleValidator", () => {
    const built = buildPuzzleFromBlueprint(BASE_PUZZLE_BP);
    built.introLine = "Спаси crystal lab и найди key!";
    built.victoryLine = "Victory! Наш quest завершён!";
    built.puzzle!.rooms[0] = {
      ...built.puzzle!.rooms[0],
      name: "Room Start",
      grid: [
        "##########",
        "#...##...#",
        "#..#T.#..#",
        "#...##...#",
        "#........#",
        "#........#",
        "##########",
      ],
      spawn: { x: 1, y: 1 },
      crates: [{ x: 1, y: 2 }],
      parMoves: 5,
    };

    const clean = validateAndSanitizePuzzleGame(built);
    expect(clean.introLine).not.toMatch(/[A-Za-z]/);
    expect(clean.victoryLine).not.toMatch(/[A-Za-z]/);
    expect(clean.puzzle!.rooms[0].name).not.toMatch(/[A-Za-z]/);
    expect(solvePuzzleRoomBfs(clean.puzzle!.rooms[0]).solvable).toBe(true);
    expect(clean.level).toBeUndefined();
    expect(clean.shooter).toBeUndefined();
  });

  it("registers puzzle handler in GENRE_REGISTRY", () => {
    expect(GENRE_REGISTRY.puzzle.mode).toBe("puzzle");
    const prompts = GENRE_REGISTRY.puzzle.buildGeneratorPrompts({
      mode: "puzzle",
      freeIdea: "Лисёнок в библиотеке расставляет книги",
    });
    expect(prompts.systemPrompt).toContain("СТРОГО НА РУССКОМ ЯЗЫКЕ");
    expect(prompts.systemPrompt).toContain("PuzzleBlueprint");
  });

  it("strips leaked English words in introLine across platformer and shooter validators", () => {
    expect(sanitizeRussianStoryLine("Исследуй secret space lab!")).toBe(
      "Исследуй космос лаборатория!"
    );
    expect(sanitizeRussianStoryLine("Only English words here")).toBeUndefined();
    expect(sanitizeRussianLabel("Boss Room", "Комната 1")).toBe("босс комната");

    const platSample = structuredClone(SAMPLE_GAMES[0]);
    platSample.introLine = "Спаси forest и победи boss!";
    platSample.level!.name = "Level One";
    const cleanPlat = validateAndSanitizePlatformerGame(platSample);
    expect(cleanPlat.introLine).toBe("Спаси лес и победи босс!");
    expect(cleanPlat.introLine).not.toMatch(/[A-Za-z]/);

    const shooterSample = structuredClone(SAMPLE_GAMES.find((g) => g.mode === "shooter")!);
    shooterSample.introLine = "Защити space от врагов!";
    const cleanShooter = validateAndSanitizeShooterGame(shooterSample);
    expect(cleanShooter.introLine).toBe("Защити космос от врагов!");
    expect(cleanShooter.introLine).not.toMatch(/[A-Za-z]/);
  });

  it("auto-selects puzzle genre via LLM classifier when mode is omitted", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        messages?: Array<{ role: string; content: string }>;
      };
      const sys = body.messages?.[0]?.content ?? "";
      const content = sys.includes("Выбери наиболее подходящий жанр")
        ? JSON.stringify({ mode: "puzzle" })
        : JSON.stringify(BASE_PUZZLE_BP);
      return new Response(
        JSON.stringify({
          choices: [{ message: { content } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 1,
      fetchImpl: fetchMock as typeof fetch,
    });

    const game = await generateGame(
      { freeIdea: "Лисёнок двигает книги на полки в библиотеке" },
      client
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(game.mode).toBe("puzzle");
    expect(game.puzzle?.rooms.length).toBe(4);
    for (const room of game.puzzle!.rooms) {
      expect(solvePuzzleRoomBfs(room).solvable).toBe(true);
    }
  });

  it("N6: does not treat locked door D as a permanent wall in corner deadlock detection", () => {
    const room = PuzzleRoomDefSchema.parse({
      name: "Дверь и ящик",
      biome: "castle",
      weather: "none",
      width: 10,
      height: 7,
      grid: [
        "##########",
        "#..K.T...#",
        "#...#D.#.#",
        "#...#..#.#",
        "#........#",
        "#........#",
        "##########",
      ],
      spawn: { x: 1, y: 1 },
      // Crate at (5,3) sits right under locked door D(5,2) and next to wall #(4,3)
      crates: [{ x: 5, y: 3 }],
      parMoves: 10,
    });

    const solved = solvePuzzleRoomBfs(room);
    expect(solved.solvable).toBe(true);
    expect(solved.moves.length).toBeGreaterThan(0);
  });

  it("N5: PuzzleRoomDefSchema validates grid dimensions, charset, spawn, crates, and targets", () => {
    const valid = {
      name: "Тест",
      biome: "castle",
      weather: "none",
      width: 10,
      height: 7,
      grid: [
        "##########",
        "#...T.T..#",
        "#........#",
        "#........#",
        "#........#",
        "#........#",
        "##########",
      ],
      spawn: { x: 1, y: 1 },
      crates: [{ x: 4, y: 3 }, { x: 6, y: 3 }],
      parMoves: 10,
    };
    expect(PuzzleRoomDefSchema.safeParse(valid).success).toBe(true);

    // Bad tile charset
    expect(
      PuzzleRoomDefSchema.safeParse({
        ...valid,
        grid: valid.grid.map((r, i) => (i === 2 ? "#...Z....#" : r)),
      }).success
    ).toBe(false);

    // Mismatched row length
    expect(
      PuzzleRoomDefSchema.safeParse({
        ...valid,
        grid: valid.grid.map((r, i) => (i === 2 ? "#.........." : r)),
      }).success
    ).toBe(false);

    // Crate on wall
    expect(
      PuzzleRoomDefSchema.safeParse({
        ...valid,
        crates: [{ x: 0, y: 0 }, { x: 6, y: 3 }],
      }).success
    ).toBe(false);

    // Duplicate crates
    expect(
      PuzzleRoomDefSchema.safeParse({
        ...valid,
        crates: [{ x: 4, y: 3 }, { x: 4, y: 3 }],
      }).success
    ).toBe(false);

    // Fewer T targets than crates
    expect(
      PuzzleRoomDefSchema.safeParse({
        ...valid,
        grid: valid.grid.map((r, i) => (i === 1 ? "#...T....#" : r)),
      }).success
    ).toBe(false);
  });

  it("N4: puzzleBuilder respects difficulty, crateCount, title seed hash, and revise refreshes seed on structural change", () => {
    const hardBp: PuzzleBlueprint = {
      ...BASE_PUZZLE_BP,
      difficulty: "hard",
      rooms: [
        { name: "Зал 1", biome: "castle", weather: "none", gridSize: "10x7", crateCount: 3, mechanics: [] },
        { name: "Зал 2", biome: "castle", weather: "none", gridSize: "10x7", crateCount: 2, mechanics: [] },
        { name: "Зал 3", biome: "castle", weather: "none", gridSize: "10x7", crateCount: 2, mechanics: [] },
        { name: "Зал 4", biome: "castle", weather: "none", gridSize: "10x7", crateCount: 3, mechanics: [] },
      ],
    };
    const builtA = buildPuzzleFromBlueprint(hardBp);
    expect(builtA.puzzle!.rooms[0].crates.length).toBe(3);
    expect(builtA.puzzle!.rooms[2].width).toBe(12); // hard && index >= 2 -> 12x8

    const builtB = buildPuzzleFromBlueprint({
      ...hardBp,
      title: "Совсем Другая Головоломка",
    });
    expect(JSON.stringify(builtA.puzzle!.rooms)).not.toBe(
      JSON.stringify(builtB.puzzle!.rooms)
    );

    const sameSeedRes = GENRE_REGISTRY.puzzle.parseAndBuildReviseBlueprint(
      { ...hardBp, seed: undefined, title: "Новое Название" },
      builtA
    );
    expect(sameSeedRes.ok).toBe(true);
    if (sameSeedRes.ok) {
      expect(sameSeedRes.definition.puzzleBlueprint?.seed).toBe(hardBp.seed);
    }

    const diffChangedRes = GENRE_REGISTRY.puzzle.parseAndBuildReviseBlueprint(
      { ...hardBp, seed: undefined, difficulty: "easy" },
      builtA
    );
    expect(diffChangedRes.ok).toBe(true);
    if (diffChangedRes.ok) {
      expect(diffChangedRes.definition.puzzleBlueprint?.seed).not.toBe(hardBp.seed);
    }
  });

  it("strips Latin+digit/underscore identifiers in sanitizeRussianStoryLine", () => {
    const cleaned = sanitizeRussianStoryLine("Пройди level2 и Boss_1 в замке!");
    expect(cleaned).not.toContain("level2");
    expect(cleaned).not.toContain("Boss_1");
    expect(cleaned).toContain("замке");
  });

  it("avoids repeating identical room layouts across 4 base rooms in one game", () => {
    const bp = {
      mode: "puzzle" as const,
      title: "Уникальные Залы",
      summary: "Четыре разные комнаты.",
      genre: "Головоломка",
      themeId: "castle",
      accentColor: "#f59e0b",
      difficulty: "normal" as const,
      crateStyle: "book" as const,
      palette: {
        sky: "#1b263b",
        ground: "#415a77",
        platform: "#778da9",
        accent: "#f59e0b",
        hazard: "#ef4444",
      },
      hero: { name: "Лис", sprite: "fox" as const },
      seed: 424242,
      rooms: [
        { name: "Зал 1", biome: "castle" as const, weather: "none" as const, gridSize: "10x7" as const, crateCount: 2, mechanics: [] },
        { name: "Зал 2", biome: "castle" as const, weather: "none" as const, gridSize: "10x7" as const, crateCount: 2, mechanics: [] },
        { name: "Зал 3", biome: "snow" as const, weather: "snow" as const, gridSize: "10x7" as const, crateCount: 2, mechanics: ["ice" as const] },
        { name: "Зал 4", biome: "snow" as const, weather: "snow" as const, gridSize: "10x7" as const, crateCount: 2, mechanics: ["ice" as const] },
      ],
    };
    const built = buildPuzzleFromBlueprint(bp);
    const grids = built.puzzle!.rooms.map((r) => r.grid.join("\n"));
    expect(new Set(grids).size).toBe(4);
  });

  it("Phase 0: chooses deterministic fallback puzzle rooms from game seed instead of hardcoded TEMPLATES_10X7_BASE[0]", () => {
    // 1. Direct fallback template selector is deterministic and varies with seed
    const t1 = pickFallbackPuzzleTemplate(101, 0, "10x7");
    const t1Repeat = pickFallbackPuzzleTemplate(101, 0, "10x7");
    expect(t1).toEqual(t1Repeat);

    const grids10x7 = new Set(
      [101, 202, 303, 404, 505, 606, 707, 808].map((s) =>
        pickFallbackPuzzleTemplate(s, 0, "10x7").grid.join("|")
      )
    );
    expect(grids10x7.size).toBeGreaterThanOrEqual(3);

    const grids12x8 = new Set(
      [101, 202, 303, 404, 505, 606, 707, 808].map((s) =>
        pickFallbackPuzzleTemplate(s, 0, "12x8").grid.join("|")
      )
    );
    expect(grids12x8.size).toBeGreaterThanOrEqual(3);

    // 2. Validator repairs unsolvable rooms deterministically from game seed, varying across seeds
    const repairedGrids = new Set<string>();
    for (const seed of [111, 222, 333, 444, 555, 666, 777, 888]) {
      const built = buildPuzzleFromBlueprint({ ...BASE_PUZZLE_BP, seed });
      built.puzzle!.rooms[0] = {
        ...built.puzzle!.rooms[0],
        grid: [
          "##########",
          "#...##...#",
          "#..#T.#..#",
          "#...##...#",
          "#........#",
          "#........#",
          "##########",
        ],
        spawn: { x: 1, y: 1 },
        crates: [{ x: 1, y: 2 }],
        parMoves: 5,
      };
      const fixedA = validateAndSanitizePuzzleGame(structuredClone(built));
      const fixedB = validateAndSanitizePuzzleGame(structuredClone(built));
      expect(fixedA.puzzle!.rooms[0]).toEqual(fixedB.puzzle!.rooms[0]);
      expect(solvePuzzleRoomBfs(fixedA.puzzle!.rooms[0]).solvable).toBe(true);
      repairedGrids.add(fixedA.puzzle!.rooms[0].grid.join("|"));
    }
    expect(repairedGrids.size).toBeGreaterThanOrEqual(3);
  });

  it("replaces puzzle rooms whose parMoves exceed 40 in validateAndSanitizePuzzleGame (P2-2)", () => {
    const built = buildPuzzleFromBlueprint(BASE_PUZZLE_BP);
    const tooLongGrid = [
      "############",
      "#K.........#",
      "#.##########",
      "#.........T#",
      "#.##D#######",
      "#..........#",
      "#..........#",
      "############",
    ];
    const invalidDef = structuredClone(built);
    invalidDef.puzzle!.rooms[0] = {
      ...invalidDef.puzzle!.rooms[0],
      width: 12,
      height: 8,
      grid: tooLongGrid,
      spawn: { x: 10, y: 1 },
      crates: [{ x: 8, y: 5 }],
      parMoves: 10,
    };
    const beforeBfs = solvePuzzleRoomBfs(invalidDef.puzzle!.rooms[0]);
    expect(beforeBfs.solvable).toBe(true);
    expect(beforeBfs.parMoves).toBeGreaterThan(40);

    const sanitized = validateAndSanitizePuzzleGame(invalidDef);
    expect(sanitized.puzzle!.rooms[0].grid).not.toEqual(tooLongGrid);
    for (const room of sanitized.puzzle!.rooms) {
      expect(room.parMoves).toBeGreaterThanOrEqual(3);
      expect(room.parMoves).toBeLessThanOrEqual(40);
    }
  });
});
