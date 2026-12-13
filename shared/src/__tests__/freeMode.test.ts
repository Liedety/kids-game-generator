import { describe, expect, it } from "vitest";
import {
  autofixFreeBlueprint,
  checkFreeStageBfs,
  createFreeStageState,
  diffFreeBlueprints,
  FREE_TILE_SIZE,
  FreeBlueprintSchema,
  FreeDefSchema,
  FreeStageDefSchema,
  GameDefinitionSchema,
  instructionRequestsMechanicChange,
  lintFreeBlueprint,
  normalizeFreeCustomSpriteHalf,
  runFreeBotSimulation,
  stepFreeStage,
  type FreeBlueprint,
  type FreeStageDef,
} from "../index.js";

const BASE_PALETTE = {
  sky: "#1B263B",
  ground: "#3D5A80",
  platform: "#6B8EAD",
  accent: "#F59E0B",
  hazard: "#EF4444",
};

const VALID_CUSTOM_HALF = [
  "..1111",
  ".12221",
  ".12341",
  ".11111",
  "..1221",
  ".11111",
  ".12221",
  "..1111",
  "..1..1",
  "..1..1",
  ".11..1",
  "......",
];

function makeValidBlueprint(overrides?: Partial<FreeBlueprint>): FreeBlueprint {
  return {
    mode: "free",
    title: "Тайны Лабиринта",
    summary: "Отважный кот ищет сокровища в древнем лабиринте.",
    introLine: "Собери звёзды и выберись из лабиринта!",
    victoryLine: "Все тайны раскрыты, ура!",
    genre: "Приключение",
    themeId: "castle",
    accentColor: "#F59E0B",
    controlsHint: "Крестовина — движение, A — огонь, B — рывок",
    difficulty: "normal",
    palette: BASE_PALETTE,
    hero: {
      name: "Рыжик",
      sprite: "cat",
      color: "#E5B24C",
      speed: 74,
      jumpForce: 150,
      gravity: 320,
      maxJumps: 1,
      dashEnabled: true,
      freeAction: "shoot",
    },
    customSprites: [{ name: "СуперСлизь", half: VALID_CUSTOM_HALF }],
    entities: [
      {
        id: "gem_star",
        name: "Звёздный камень",
        role: "item",
        behavior: "collectible",
        sprite: "star",
        speed: 0.2,
        count: 5,
      },
      {
        id: "ghost_guard",
        name: "Призрак",
        role: "enemy",
        behavior: "patrol",
        sprite: "ghost",
        speed: 0.45,
        count: 3,
        hp: 2,
      },
      {
        id: "shadow_chaser",
        name: "Тень",
        role: "enemy",
        behavior: "chase",
        sprite: "custom:0",
        speed: 0.55,
        count: 2,
        hp: 2,
      },
    ],
    stages: [
      {
        name: "Зал сокровищ",
        biome: "castle",
        weather: "none",
        layout: "maze",
        layoutParams: { size: "M", density: "low" },
        win: { type: "collect_n", target: "gem_star", n: 4 },
        lose: [{ type: "hp_zero" }],
        triggers: [],
        difficulty: 0.8,
      },
      {
        name: "Арена теней",
        biome: "lava",
        weather: "embers",
        layout: "arena",
        layoutParams: { size: "M", density: "mid" },
        win: { type: "survive_seconds", seconds: 20 },
        lose: [{ type: "hp_zero" }],
        triggers: [{ when: "timer", then: "speed_up", value: 10 }],
        difficulty: 1.0,
      },
      {
        name: "Остров выхода",
        biome: "forest",
        weather: "clouds",
        layout: "islands",
        layoutParams: { size: "M", density: "mid" },
        win: { type: "reach_exit" },
        lose: [{ type: "hp_zero" }, { type: "timer_out", seconds: 75 }],
        triggers: [
          { when: "collected_all", then: "open_exit", entityId: "gem_star" },
        ],
        difficulty: 1.2,
      },
    ],
    ...overrides,
  };
}

function makeStage(partial: Partial<FreeStageDef> & Pick<FreeStageDef, "tiles" | "spawn" | "win">): FreeStageDef {
  return {
    name: partial.name ?? "Тест-этап",
    biome: partial.biome ?? "castle",
    weather: partial.weather ?? "none",
    layout: partial.layout ?? "arena",
    width: partial.tiles[0].length,
    height: partial.tiles.length,
    tiles: partial.tiles,
    spawn: partial.spawn,
    ...(partial.exit ? { exit: partial.exit } : {}),
    instances: partial.instances ?? [],
    win: partial.win,
    lose: partial.lose ?? [{ type: "hp_zero" }],
    triggers: partial.triggers ?? [],
    difficulty: partial.difficulty ?? 1.0,
    seed: partial.seed ?? 12345,
  };
}

describe("Phase 2: Free mode schemas, linter, core, diff, BFS, and headless bot", () => {
  describe("FreeBlueprintSchema, FreeDefSchema & GameDefinitionSchema", () => {
    it("accepts valid FreeBlueprint and enforces reference integrity in superRefine", () => {
      const valid = makeValidBlueprint();
      expect(FreeBlueprintSchema.safeParse(valid).success).toBe(true);

      // Duplicate entity ids
      const dupIds = makeValidBlueprint({
        entities: [valid.entities[0], { ...valid.entities[0], name: "Копия" }],
      });
      expect(FreeBlueprintSchema.safeParse(dupIds).success).toBe(false);

      // Dangling win.target
      const badTarget = makeValidBlueprint();
      badTarget.stages[0].win = { type: "collect_n", target: "missing_id", n: 2 };
      expect(FreeBlueprintSchema.safeParse(badTarget).success).toBe(false);

      // Dangling trigger entityId
      const badTriggerRef = makeValidBlueprint();
      badTriggerRef.stages[0].triggers = [
        { when: "collected_n", then: "speed_up", entityId: "missing_id", value: 2 },
      ];
      expect(FreeBlueprintSchema.safeParse(badTriggerRef).success).toBe(false);

      // Missing customSprite index
      const badCustomIdx = makeValidBlueprint();
      badCustomIdx.entities[2].sprite = "custom:1"; // only custom:0 exists
      expect(FreeBlueprintSchema.safeParse(badCustomIdx).success).toBe(false);

      // collect_n targeting non-collectible
      const collectEnemy = makeValidBlueprint();
      collectEnemy.stages[0].win = { type: "collect_n", target: "ghost_guard", n: 2 };
      expect(FreeBlueprintSchema.safeParse(collectEnemy).success).toBe(false);

      // defeat_n targeting collectible
      const defeatItem = makeValidBlueprint();
      defeatItem.stages[0].win = { type: "defeat_n", target: "gem_star", n: 2 };
      expect(FreeBlueprintSchema.safeParse(defeatItem).success).toBe(false);

      // All 3 stages having completely identical win object
      const identicalWins = makeValidBlueprint();
      identicalWins.stages[1].win = { ...identicalWins.stages[0].win };
      identicalWins.stages[2].win = { ...identicalWins.stages[0].win };
      expect(FreeBlueprintSchema.safeParse(identicalWins).success).toBe(false);
    });

    it("validates normalizeFreeCustomSpriteHalf density 15%..90% and FreeDefSchema tile bounds", () => {
      expect(normalizeFreeCustomSpriteHalf(VALID_CUSTOM_HALF)).toEqual(VALID_CUSTOM_HALF);
      expect(normalizeFreeCustomSpriteHalf(Array(12).fill("......"))).toBeUndefined();
      expect(normalizeFreeCustomSpriteHalf(Array(12).fill("111111"))).toBeUndefined();
      expect(normalizeFreeCustomSpriteHalf(["12345X", ...VALID_CUSTOM_HALF.slice(1)])).toBeUndefined();

      const stage = makeStage({
        tiles: [
          "##########",
          "#S.......#",
          "#........#",
          "#........#",
          "#........#",
          "#........#",
          "#.......E#",
          "##########",
        ],
        spawn: { x: 1, y: 1 },
        exit: { x: 8, y: 6, locked: false },
        win: { type: "reach_exit" },
      });

      const freeDef = {
        heroAction: "pulse" as const,
        customSprites: [],
        stages: [stage, stage, stage],
      };
      expect(FreeDefSchema.safeParse(freeDef).success).toBe(true);

      // Spawn on wall fails
      const badSpawn = {
        ...freeDef,
        stages: [{ ...stage, spawn: { x: 0, y: 0 } }, stage, stage],
      };
      expect(FreeDefSchema.safeParse(badSpawn).success).toBe(false);

      // Invalid tile char fails
      const badChar = {
        ...freeDef,
        stages: [
          {
            ...stage,
            tiles: stage.tiles.map((r, i) => (i === 2 ? "#..Z.....#" : r)),
          },
          stage,
          stage,
        ],
      };
      expect(FreeDefSchema.safeParse(badChar).success).toBe(false);

      // GameDefinitionSchema requires free section when mode === "free"
      const gameWithFree = GameDefinitionSchema.safeParse({
        mode: "free",
        title: "Свободный мир",
        summary: "Исследуй три этапа с видом сверху.",
        palette: BASE_PALETTE,
        hero: { name: "Герой", sprite: "cat", color: "#E5B24C" },
        free: freeDef,
      });
      expect(gameWithFree.success).toBe(true);
      if (gameWithFree.success) {
        expect(gameWithFree.data.level).toBeUndefined();
      }

      const gameMissingFree = GameDefinitionSchema.safeParse({
        mode: "free",
        title: "Свободный мир",
        summary: "Исследуй три этапа с видом сверху.",
        palette: BASE_PALETTE,
        hero: { name: "Герой", sprite: "cat", color: "#E5B24C" },
      });
      expect(gameMissingFree.success).toBe(false);
    });
  });

  describe("freeLint & deterministic autofix", () => {
    it("detects all 10 lint rules and autofix resolves them into a valid clean blueprint", () => {
      const broken = makeValidBlueprint({
        hero: {
          name: "Рыжик",
          sprite: "cat",
          color: "#E5B24C",
          speed: 74,
          jumpForce: 150,
          gravity: 320,
          maxJumps: 1,
          dashEnabled: true,
          freeAction: "pulse", // triggers WIN_NEEDS_SHOOT for defeat_n
        },
        entities: [
          {
            id: "gem_star",
            name: "Звезда",
            role: "item",
            behavior: "collectible",
            sprite: "star",
            speed: 0.2,
            count: 2, // too few for collect_n=5
          },
          {
            id: "fast_chaser",
            name: "Гонщик",
            role: "enemy",
            behavior: "chase",
            sprite: "ghost",
            speed: 0.95, // triggers CHASER_TOO_FAST
            count: 5, // triggers CAUGHT_NO_ESCAPE on size S
            hp: 1,
          },
        ],
        stages: [
          {
            name: "Этап 1",
            biome: "castle",
            weather: "none",
            layout: "arena",
            layoutParams: { size: "S", density: "low" },
            win: { type: "collect_n", target: "gem_star", n: 5 }, // COLLECT_NOT_ENOUGH
            lose: [{ type: "caught" }, { type: "timer_out", seconds: 6 }], // CAUGHT_NO_ESCAPE + TIMER_CONFLICT
            triggers: [{ when: "collected_all", then: "open_exit", entityId: "gem_star" }], // TRIGGER_DEAD
            difficulty: 1.0,
          },
          {
            name: "Этап 2",
            biome: "lava",
            weather: "embers",
            layout: "rooms",
            layoutParams: { size: "M", density: "mid" },
            win: { type: "defeat_n", target: "fast_chaser", n: 8 }, // WIN_NEEDS_SHOOT + DEFEAT_NOT_ENOUGH
            lose: [{ type: "hp_zero" }],
            triggers: [],
            difficulty: 1.0,
          },
          {
            name: "Этап 3",
            biome: "snow",
            weather: "snow",
            layout: "islands",
            layoutParams: { size: "M", density: "mid" },
            win: { type: "survive_seconds", seconds: 120 }, // SURVIVE_TOO_LONG
            lose: [{ type: "hp_zero" }],
            triggers: [],
            difficulty: 1.0,
          },
        ],
      });

      const issues = lintFreeBlueprint(broken, { stageMinTimesSec: [12, 15, 20] });
      const codes = new Set(issues.map((i) => i.code));
      expect(codes.has("WIN_NEEDS_SHOOT")).toBe(true);
      expect(codes.has("COLLECT_NOT_ENOUGH")).toBe(true);
      expect(codes.has("DEFEAT_NOT_ENOUGH")).toBe(true);
      expect(codes.has("CHASER_TOO_FAST")).toBe(true);
      expect(codes.has("CAUGHT_NO_ESCAPE")).toBe(true);
      expect(codes.has("SURVIVE_TOO_LONG")).toBe(true);
      expect(codes.has("TIMER_CONFLICT")).toBe(true);
      expect(codes.has("TRIGGER_DEAD")).toBe(true);

      const fixed = autofixFreeBlueprint(broken, { stageMinTimesSec: [12, 15, 20] });
      expect(fixed.remainingIssues).toEqual([]);
      expect(FreeBlueprintSchema.safeParse(fixed.blueprint).success).toBe(true);
      expect(fixed.blueprint.hero.freeAction).toBe("shoot");
      expect(fixed.blueprint.stages[2].win.seconds).toBeLessThanOrEqual(60);

      // Test MISSING_TARGET_ENTITY and SAME_WIN_ALL specifically
      const sameAndMissing = makeValidBlueprint({
        entities: [
          {
            id: "patrol_bot",
            name: "Робот",
            role: "enemy",
            behavior: "patrol",
            sprite: "drone",
            speed: 0.4,
            count: 3,
            hp: 1,
          },
        ],
        stages: [
          {
            name: "Этап 1",
            biome: "forest",
            weather: "none",
            layout: "maze",
            layoutParams: { size: "M", density: "low" },
            win: { type: "collect_n", n: 3 }, // missing target entity!
            lose: [{ type: "hp_zero" }],
            triggers: [],
            difficulty: 0.8,
          },
          {
            name: "Этап 2",
            biome: "castle",
            weather: "none",
            layout: "rooms",
            layoutParams: { size: "M", density: "mid" },
            win: { type: "collect_n", n: 4 },
            lose: [{ type: "hp_zero" }],
            triggers: [],
            difficulty: 1.0,
          },
          {
            name: "Этап 3",
            biome: "lava",
            weather: "none",
            layout: "arena",
            layoutParams: { size: "M", density: "mid" },
            win: { type: "collect_n", n: 5 },
            lose: [{ type: "hp_zero" }],
            triggers: [],
            difficulty: 1.2,
          },
        ],
      });

      const issues2 = lintFreeBlueprint(sameAndMissing);
      const codes2 = new Set(issues2.map((i) => i.code));
      expect(codes2.has("MISSING_TARGET_ENTITY")).toBe(true);
      expect(codes2.has("SAME_WIN_ALL")).toBe(true);

      const fixed2 = autofixFreeBlueprint(sameAndMissing);
      expect(fixed2.remainingIssues).toEqual([]);
      expect(FreeBlueprintSchema.safeParse(fixed2.blueprint).success).toBe(true);
      const winTypes = new Set(fixed2.blueprint.stages.map((s) => s.win.type));
      expect(winTypes.size).toBeGreaterThanOrEqual(2);
    });
  });

  describe("freeCore physics, corner sliding, actions & triggers", () => {
    it("is deterministic for the same seed and implements corner sliding within <= 5px", () => {
      // Corridor opening at y=2 (pixels 32..48), wall above (y=1) and below (y=3) at x=3
      const stage = makeStage({
        tiles: [
          "##########",
          "#..#.....#",
          "#S.......#",
          "#..#.....#",
          "#........#",
          "#........#",
          "#.......E#",
          "##########",
        ],
        spawn: { x: 1, y: 2 },
        exit: { x: 8, y: 6, locked: false },
        win: { type: "reach_exit" },
      });

      // Hero starts shifted 4px up (slightly overlapping wall at y=1 when moving right) -> slides into corridor!
      const sSlide = createFreeStageState(stage, 42);
      sSlide.hero.y -= 4;
      for (let i = 0; i < 60; i += 1) {
        stepFreeStage(sSlide, { dx: 1, dy: 0, actionA: false, actionB: false });
      }
      expect(sSlide.hero.x).toBeGreaterThan(3 * FREE_TILE_SIZE + 8);

      // Determinism check
      const sSlide2 = createFreeStageState(stage, 42);
      sSlide2.hero.y -= 4;
      for (let i = 0; i < 60; i += 1) {
        stepFreeStage(sSlide2, { dx: 1, dy: 0, actionA: false, actionB: false });
      }
      expect(sSlide2.hero.x).toBe(sSlide.hero.x);
      expect(sSlide2.hero.y).toBe(sSlide.hero.y);
    });

    it("supports shoot with ~35 deg auto-aim, pulse stun + projectile clear, dash invulnerability, and triggers", () => {
      const shootStage = makeStage({
        tiles: [
          "############",
          "#..........#",
          "#S.........#",
          "#..........#",
          "#..........#",
          "#..........#",
          "#..........#",
          "############",
        ],
        spawn: { x: 1, y: 2 },
        instances: [
          {
            id: "enemy_0",
            entityId: "slime",
            name: "Слизень",
            x: 5,
            y: 3, // ~14 degrees below horizontal facing (within 35 deg cone!)
            role: "enemy",
            behavior: "turret",
            sprite: "slime",
            speed: 0.3,
            hp: 1,
          },
        ],
        win: { type: "defeat_n", target: "slime", n: 1 },
      });

      // Shoot facing strictly right (1, 0) -> auto-aim hits enemy at (5, 3)
      const st = createFreeStageState(shootStage, 7, { heroAction: "shoot" });
      stepFreeStage(st, { dx: 1, dy: 0, actionA: true, actionB: false });
      expect(st.projectiles.length).toBeGreaterThanOrEqual(1);
      for (let i = 0; i < 90 && st.status === "playing"; i += 1) {
        stepFreeStage(st, { dx: 0, dy: 0, actionA: false, actionB: false });
      }
      expect(st.status).toBe("won");

      // Pulse stuns nearby enemy for 1.2s and clears enemy projectile
      const pulseState = createFreeStageState(shootStage, 7, { heroAction: "pulse" });
      pulseState.entities[0].x = pulseState.hero.x + 22;
      pulseState.entities[0].y = pulseState.hero.y;
      pulseState.projectiles.push({
        id: 99,
        fromHero: false,
        x: pulseState.hero.x + 18,
        y: pulseState.hero.y,
        vx: -90,
        vy: 0,
        ttl: 1,
      });
      stepFreeStage(pulseState, { dx: 0, dy: 0, actionA: true, actionB: false });
      expect(pulseState.entities[0].stunTimer).toBeGreaterThanOrEqual(1.1);
      expect(pulseState.projectiles.filter((p) => !p.fromHero)).toHaveLength(0);

      // Dash (action B) grants dashTimer & invulnerability
      const dashState = createFreeStageState(shootStage, 7, { heroAction: "pulse" });
      stepFreeStage(dashState, { dx: 1, dy: 0, actionA: false, actionB: true });
      expect(dashState.hero.dashTimer).toBeGreaterThan(0);
      expect(dashState.hero.invulnTimer).toBeGreaterThan(0);
    });

    it("unlocks exit via collected_all -> open_exit trigger and wins on reach_exit", () => {
      const trigStage = makeStage({
        tiles: [
          "##########",
          "#S....E..#",
          "#........#",
          "#........#",
          "#........#",
          "#........#",
          "#........#",
          "##########",
        ],
        spawn: { x: 1, y: 1 },
        exit: { x: 6, y: 1, locked: true },
        instances: [
          {
            id: "key_0",
            entityId: "key_item",
            name: "Ключ",
            x: 3,
            y: 1,
            role: "item",
            behavior: "collectible",
            sprite: "key",
            speed: 0.2,
            hp: 1,
          },
        ],
        win: { type: "reach_exit" },
        triggers: [{ when: "collected_all", then: "open_exit", entityId: "key_item" }],
      });

      const st = createFreeStageState(trigStage, 99);
      expect(st.exitLocked).toBe(true);
      for (let i = 0; i < 180 && st.status === "playing"; i += 1) {
        stepFreeStage(st, { dx: 1, dy: 0, actionA: false, actionB: false });
      }
      expect(st.exitLocked).toBe(false);
      expect(st.status).toBe("won");
    });
  });

  describe("blueprintDiff", () => {
    it("distinguishes no-change, text-only change, and structural layout/entity changes", () => {
      const bp = makeValidBlueprint();

      const same = diffFreeBlueprints(bp, structuredClone(bp));
      expect(same.hasAnyChange).toBe(false);
      expect(same.hasStructuralChange).toBe(false);

      const textOnlyBp = structuredClone(bp);
      textOnlyBp.title = "Новое Название";
      textOnlyBp.summary = "Новое описание приключения.";
      const textDiff = diffFreeBlueprints(bp, textOnlyBp);
      expect(textDiff.hasAnyChange).toBe(true);
      expect(textDiff.onlyTextChanged).toBe(true);
      expect(textDiff.hasStructuralChange).toBe(false);
      expect(textDiff.stageLayoutChanged).toEqual([false, false, false]);

      const structuralBp = structuredClone(bp);
      structuralBp.entities.push({
        id: "fire_turret",
        name: "Огненная башня",
        role: "enemy",
        behavior: "turret",
        sprite: "turret",
        speed: 0.3,
        count: 2,
        hp: 2,
      });
      structuralBp.stages[1].layout = "maze";
      const structDiff = diffFreeBlueprints(bp, structuralBp);
      expect(structDiff.hasStructuralChange).toBe(true);
      expect(structDiff.onlyTextChanged).toBe(false);
      expect(structDiff.stageLayoutChanged).toEqual([false, true, false]);
      expect(structDiff.summary).toContain("Огненная башня");
      expect(structDiff.summary).toContain("этап 2");

      expect(instructionRequestsMechanicChange("Добавь врага-дракона и сделай лабиринт")).toBe(true);
      expect(instructionRequestsMechanicChange("Переименуй героя в Барсик")).toBe(false);
    });
  });

  describe("BFS & headless bot across 8 archetypes", () => {
    const archetypes: Array<{ name: string; heroAction: "shoot" | "pulse"; stage: FreeStageDef }> = [
      {
        name: "1. Maze Treasure Hunt (collect_n + patrol)",
        heroAction: "pulse",
        stage: makeStage({
          layout: "maze",
          tiles: [
            "################",
            "#S....#........#",
            "#.###.#.######.#",
            "#...#.#.#....#.#",
            "###.#...#.##.#.#",
            "#...#####..#...#",
            "#.#......#.###.#",
            "#.#.####.#.....#",
            "#...#..#...###.#",
            "#.###..###...#.#",
            "#..........#...#",
            "################",
          ],
          spawn: { x: 1, y: 1 },
          instances: [
            { id: "c1", entityId: "gem", name: "Кристалл", x: 5, y: 1, role: "item", behavior: "collectible", sprite: "gem", speed: 0.2, hp: 1 },
            { id: "c2", entityId: "gem", name: "Кристалл", x: 14, y: 1, role: "item", behavior: "collectible", sprite: "gem", speed: 0.2, hp: 1 },
            { id: "c3", entityId: "gem", name: "Кристалл", x: 1, y: 10, role: "item", behavior: "collectible", sprite: "gem", speed: 0.2, hp: 1 },
            { id: "e1", entityId: "slime", name: "Слизень", x: 10, y: 10, role: "enemy", behavior: "patrol", sprite: "slime", speed: 0.4, hp: 1 },
          ],
          win: { type: "collect_n", target: "gem", n: 3 },
          lose: [{ type: "hp_zero" }, { type: "timer_out", seconds: 60 }],
        }),
      },
      {
        name: "2. Arena Tag Survival (survive_seconds + chase + caught)",
        heroAction: "pulse",
        stage: makeStage({
          layout: "arena",
          tiles: [
            "################",
            "#S.............#",
            "#..............#",
            "#...##....##...#",
            "#...##....##...#",
            "#..............#",
            "#..............#",
            "#...##....##...#",
            "#...##....##...#",
            "#..............#",
            "#..............#",
            "################",
          ],
          spawn: { x: 1, y: 1 },
          instances: [
            { id: "ch1", entityId: "ghost", name: "Призрак", x: 14, y: 10, role: "enemy", behavior: "chase", sprite: "ghost", speed: 0.55, hp: 1 },
            { id: "ch2", entityId: "ghost", name: "Призрак", x: 14, y: 1, role: "enemy", behavior: "chase", sprite: "ghost", speed: 0.5, hp: 1 },
          ],
          win: { type: "survive_seconds", seconds: 15 },
          lose: [{ type: "caught" }],
        }),
      },
      {
        name: "3. Room Blaster Clear (defeat_n + patrol + turret + shoot)",
        heroAction: "shoot",
        stage: makeStage({
          layout: "rooms",
          tiles: [
            "################",
            "#S....#........#",
            "#.....#........#",
            "#..............#",
            "#..............#",
            "#.....#........#",
            "###..####..#####",
            "#..............#",
            "#..............#",
            "#.....#........#",
            "#.....#........#",
            "################",
          ],
          spawn: { x: 1, y: 1 },
          instances: [
            { id: "en1", entityId: "drone", name: "Дрон", x: 11, y: 2, role: "enemy", behavior: "patrol", sprite: "drone", speed: 0.35, hp: 2 },
            { id: "en2", entityId: "drone", name: "Дрон", x: 12, y: 8, role: "enemy", behavior: "turret", sprite: "turret", speed: 0.3, hp: 2 },
            { id: "en3", entityId: "drone", name: "Дрон", x: 3, y: 9, role: "enemy", behavior: "patrol", sprite: "drone", speed: 0.35, hp: 1 },
          ],
          win: { type: "defeat_n", target: "drone", n: 3 },
          lose: [{ type: "hp_zero" }],
        }),
      },
      {
        name: "4. Island Key-Exit Quest (islands + locked reach_exit + open_exit + timed_hazard)",
        heroAction: "pulse",
        stage: makeStage({
          layout: "islands",
          tiles: [
            "################",
            "#S....~~~~.....#",
            "#.....~~~~.....#",
            "#.....====.....#",
            "#.....~~~~.....#",
            "#~~=~~~~~~~=~~~#",
            "#~~=~~~~~~~=~~~#",
            "#.....~~~~.....#",
            "#.....====.....#",
            "#.....~~~~....E#",
            "#.....~~~~.....#",
            "################",
          ],
          spawn: { x: 1, y: 1 },
          exit: { x: 14, y: 9, locked: true },
          instances: [
            { id: "k1", entityId: "key_gem", name: "Ключ", x: 12, y: 2, role: "item", behavior: "collectible", sprite: "key", speed: 0.2, hp: 1 },
            { id: "k2", entityId: "key_gem", name: "Ключ", x: 2, y: 9, role: "item", behavior: "collectible", sprite: "key", speed: 0.2, hp: 1 },
            { id: "h1", entityId: "lava_vent", name: "Гейзер", x: 8, y: 3, role: "hazard", behavior: "timed_hazard", sprite: "fire_imp", speed: 0.4, hp: 1 },
          ],
          win: { type: "reach_exit" },
          lose: [{ type: "hp_zero" }, { type: "timer_out", seconds: 65 }],
          triggers: [{ when: "collected_all", then: "open_exit", entityId: "key_gem" }],
        }),
      },
      {
        name: "5. Maze Escape (maze + reach_exit + chase)",
        heroAction: "pulse",
        stage: makeStage({
          layout: "maze",
          tiles: [
            "################",
            "#S.............#",
            "#.####.#######.#",
            "#.#....#.......#",
            "#.#.##.#.#####.#",
            "#...##...#...#.#",
            "###.######.#.#.#",
            "#..........#...#",
            "#.########.###.#",
            "#..............#",
            "#.............E#",
            "################",
          ],
          spawn: { x: 1, y: 1 },
          exit: { x: 14, y: 10, locked: false },
          instances: [
            { id: "ch1", entityId: "bat", name: "Летучая мышь", x: 13, y: 3, role: "enemy", behavior: "chase", sprite: "bat", speed: 0.5, hp: 1 },
          ],
          win: { type: "reach_exit" },
          lose: [{ type: "hp_zero" }],
        }),
      },
      {
        name: "6. Arena Fleeing Targets (arena + defeat_n + flee + shoot)",
        heroAction: "shoot",
        stage: makeStage({
          layout: "arena",
          tiles: [
            "################",
            "#S.............#",
            "#..............#",
            "#....#....#....#",
            "#..............#",
            "#..............#",
            "#..............#",
            "#....#....#....#",
            "#..............#",
            "#..............#",
            "#..............#",
            "################",
          ],
          spawn: { x: 1, y: 1 },
          instances: [
            { id: "f1", entityId: "imp", name: "Беглец", x: 10, y: 4, role: "enemy", behavior: "flee", sprite: "bee", speed: 0.45, hp: 1 },
            { id: "f2", entityId: "imp", name: "Беглец", x: 12, y: 9, role: "enemy", behavior: "flee", sprite: "bee", speed: 0.45, hp: 1 },
          ],
          win: { type: "defeat_n", target: "imp", n: 2 },
          lose: [{ type: "hp_zero" }, { type: "timer_out", seconds: 60 }],
        }),
      },
      {
        name: "7. Rooms Timed Hazard Collector (rooms + collect_n + timed_hazard + turret)",
        heroAction: "pulse",
        stage: makeStage({
          layout: "rooms",
          tiles: [
            "################",
            "#S......#......#",
            "#.......#......#",
            "#..............#",
            "#..............#",
            "#.......#......#",
            "####..#####..###",
            "#..............#",
            "#..............#",
            "#.......#......#",
            "#.......#......#",
            "################",
          ],
          spawn: { x: 1, y: 1 },
          instances: [
            { id: "it1", entityId: "coin", name: "Монета", x: 13, y: 2, role: "item", behavior: "collectible", sprite: "coin", speed: 0.2, hp: 1 },
            { id: "it2", entityId: "coin", name: "Монета", x: 13, y: 9, role: "item", behavior: "collectible", sprite: "coin", speed: 0.2, hp: 1 },
            { id: "it3", entityId: "coin", name: "Монета", x: 2, y: 9, role: "item", behavior: "collectible", sprite: "coin", speed: 0.2, hp: 1 },
            { id: "hz1", entityId: "trap", name: "Ловушка", x: 6, y: 4, role: "hazard", behavior: "timed_hazard", sprite: "spider", speed: 0.5, hp: 1 },
            { id: "tr1", entityId: "bot", name: "Турель", x: 11, y: 5, role: "enemy", behavior: "turret", sprite: "turret", speed: 0.3, hp: 2 },
          ],
          win: { type: "collect_n", target: "coin", n: 3 },
          lose: [{ type: "hp_zero" }],
        }),
      },
      {
        name: "8. Islands Survival (islands + survive_seconds + patrol + turret)",
        heroAction: "pulse",
        stage: makeStage({
          layout: "islands",
          tiles: [
            "################",
            "#S.....~~~.....#",
            "#......~~~.....#",
            "#......===.....#",
            "#......~~~.....#",
            "#......~~~.....#",
            "#~~==~~~~~~~==~#",
            "#......~~~.....#",
            "#......===.....#",
            "#......~~~.....#",
            "#......~~~.....#",
            "################",
          ],
          spawn: { x: 1, y: 1 },
          instances: [
            { id: "p1", entityId: "crab", name: "Краб", x: 12, y: 2, role: "enemy", behavior: "patrol", sprite: "crab", speed: 0.45, hp: 1 },
            { id: "t1", entityId: "tur", name: "Башня", x: 12, y: 9, role: "enemy", behavior: "turret", sprite: "turret", speed: 0.3, hp: 2 },
          ],
          win: { type: "survive_seconds", seconds: 15 },
          lose: [{ type: "hp_zero" }],
        }),
      },
    ];

    it("passes BFS and wins all 8 diverse archetypes within CPU budget (< 150ms per stage)", () => {
      for (const arch of archetypes) {
        const bfs = checkFreeStageBfs(arch.stage);
        expect(bfs.ok, `BFS failed for ${arch.name}: ${bfs.reasons.join("; ")}`).toBe(true);

        // Normal simulation
        const res = runFreeBotSimulation(arch.stage, 1001, {
          heroAction: arch.heroAction,
          maxGameSeconds: 90,
          cpuBudgetMs: 150,
        });
        expect(res.survivedFirst3Sec, `Died in <3s on ${arch.name}`).toBe(true);
        expect(res.status, `Bot did not win ${arch.name} (${res.status}, ${res.loseReason ?? ""})`).toBe("won");
        expect(res.durationMs, `Bot exceeded 150ms on ${arch.name}: ${res.durationMs}ms`).toBeLessThan(150);

        // Passive-threats simulation (100% solvable check)
        const passive = runFreeBotSimulation(arch.stage, 2002, {
          heroAction: arch.heroAction,
          maxGameSeconds: 90,
          cpuBudgetMs: 150,
          passiveThreats: true,
        });
        expect(passive.status, `Passive sim failed on ${arch.name}`).toBe("won");
      }
    });

    it("rejects unreachable exits and unreachable collectibles in BFS", () => {
      const walledOff = makeStage({
        tiles: [
          "##########",
          "#S..#....#",
          "#...#....#",
          "#...#....#",
          "#...#....#",
          "#...#...E#",
          "#...#....#",
          "##########",
        ],
        spawn: { x: 1, y: 1 },
        exit: { x: 8, y: 5, locked: false },
        win: { type: "reach_exit" },
      });
      const bfs = checkFreeStageBfs(walledOff);
      expect(bfs.ok).toBe(false);
      expect(bfs.reasons.length).toBeGreaterThan(0);
    });

    it("handles trigger entityId disambiguation, fixed enemies_flee duration + patrol flee, diagonal dash speed, non-accelerating timer penalty, safe item contact, 90s float boundary, and safe 6-entity autofix", () => {
      const openTiles = [
        "##########",
        "#S.......#",
        "#........#",
        "#........#",
        "#........#",
        "#........#",
        "#........#",
        "##########",
      ];

      // 1. collected_all -> spawn with enemy entityId actually fires
      const spawnStage = makeStage({
        tiles: openTiles,
        spawn: { x: 1, y: 1 },
        instances: [
          { id: "gem_0", entityId: "gem", name: "Звезда", x: 1, y: 1, role: "item", behavior: "collectible", sprite: "star", speed: 0.2, hp: 1 },
          { id: "foe_0", entityId: "foe", name: "Слизень", x: 7, y: 5, role: "enemy", behavior: "patrol", sprite: "slime", speed: 0.4, hp: 2 },
        ],
        win: { type: "survive_seconds", seconds: 10 },
        lose: [{ type: "hp_zero" }],
        triggers: [{ when: "collected_all", then: "spawn", entityId: "foe" }],
      });
      const spawnState = createFreeStageState(spawnStage, 10, { passiveThreats: true });
      const spawnEv = stepFreeStage(spawnState, { dx: 0, dy: 0, actionA: false, actionB: false });
      expect(spawnEv.triggersFired).toEqual([0]);
      expect(spawnState.entities.length).toBe(3);

      // 2. collected_n -> enemies_flee uses fixed 8s duration (not value=1) and makes patrol enemies flee
      const fleeStage = makeStage({
        tiles: openTiles,
        spawn: { x: 1, y: 1 },
        instances: [
          { id: "gem_0", entityId: "gem", name: "Звезда", x: 1, y: 1, role: "item", behavior: "collectible", sprite: "star", speed: 0.2, hp: 1 },
          { id: "foe_0", entityId: "foe", name: "Слизень", x: 3, y: 1, role: "enemy", behavior: "patrol", sprite: "slime", speed: 0.5, hp: 2 },
        ],
        win: { type: "survive_seconds", seconds: 10 },
        lose: [{ type: "hp_zero" }],
        triggers: [{ when: "collected_n", then: "enemies_flee", entityId: "gem", value: 1 }],
      });
      const fleeState = createFreeStageState(fleeStage, 11);
      stepFreeStage(fleeState, { dx: 0, dy: 0, actionA: false, actionB: false });
      expect(fleeState.enemiesFleeTimer).toBe(8);
      const foeStartX = fleeState.entities[1].x;
      for (let i = 0; i < 15; i += 1) {
        stepFreeStage(fleeState, { dx: 0, dy: 0, actionA: false, actionB: false });
      }
      expect(fleeState.entities[1].x).toBeGreaterThan(foeStartX);

      // 3. timer_out-only hit applies timePenaltySec without speeding up survive_seconds elapsed
      const timerStage = makeStage({
        tiles: openTiles,
        spawn: { x: 1, y: 1 },
        instances: [
          { id: "foe_0", entityId: "foe", name: "Слизень", x: 1, y: 1, role: "enemy", behavior: "patrol", sprite: "slime", speed: 0.4, hp: 2 },
        ],
        win: { type: "survive_seconds", seconds: 10 },
        lose: [{ type: "timer_out", seconds: 60 }],
      });
      const timerState = createFreeStageState(timerStage, 12);
      const timerEv = stepFreeStage(timerState, { dx: 0, dy: 0, actionA: false, actionB: false });
      expect(timerEv.heroDamaged).toBe(true);
      expect(timerState.elapsed).toBeLessThan(0.1);
      expect(timerState.timePenaltySec).toBe(2);

      // 4. role="item" with non-collectible behavior does not hurt hero
      const itemStage = makeStage({
        tiles: openTiles,
        spawn: { x: 1, y: 1 },
        instances: [
          { id: "shy_0", entityId: "shy", name: "Зайка", x: 1, y: 1, role: "item", behavior: "flee", sprite: "gem", speed: 0.3, hp: 1 },
        ],
        win: { type: "survive_seconds", seconds: 10 },
        lose: [{ type: "hp_zero" }],
      });
      const itemState = createFreeStageState(itemStage, 13);
      const itemEv = stepFreeStage(itemState, { dx: 0, dy: 0, actionA: false, actionB: false });
      expect(itemEv.heroDamaged).toBe(false);
      expect(itemState.hero.hp).toBe(3);

      // 5. Diagonal dash uses exact unit length (1.0), not 1/sqrt(2)
      const dashStage = makeStage({
        tiles: openTiles,
        spawn: { x: 1, y: 1 },
        win: { type: "survive_seconds", seconds: 10 },
        lose: [{ type: "hp_zero" }],
      });
      const dashState = createFreeStageState(dashStage, 14, { passiveThreats: true });
      stepFreeStage(dashState, { dx: 1, dy: 1, actionA: false, actionB: true });
      expect(Math.hypot(dashState.hero.dashDirX, dashState.hero.dashDirY)).toBeCloseTo(1, 5);

      // 6. Exact survive_seconds=90 wins within maxGameSeconds=90 (no IEEE-754 drift timeout)
      const s90Stage = makeStage({
        tiles: openTiles,
        spawn: { x: 1, y: 1 },
        win: { type: "survive_seconds", seconds: 90 },
        lose: [{ type: "hp_zero" }],
      });
      const s90Res = runFreeBotSimulation(s90Stage, 15, {
        maxGameSeconds: 90,
        cpuBudgetMs: 150,
        passiveThreats: true,
      });
      expect(s90Res.status).toBe("won");

      // 7. autofix with 6 entities never clobbers another stage's win.target, and enforces WIN_NEEDS_SHOOT on defeated_n->open_exit
      const bp6 = makeValidBlueprint();
      bp6.entities = [
        { id: "e1", name: "Враг1", role: "enemy", behavior: "patrol", sprite: "slime", speed: 0.4, count: 2, hp: 2 },
        { id: "e2", name: "Враг2", role: "enemy", behavior: "patrol", sprite: "ghost", speed: 0.4, count: 2, hp: 2 },
        { id: "e3", name: "Враг3", role: "enemy", behavior: "patrol", sprite: "bat", speed: 0.4, count: 2, hp: 2 },
        { id: "e4", name: "Враг4", role: "enemy", behavior: "patrol", sprite: "crab", speed: 0.4, count: 2, hp: 2 },
        { id: "e5", name: "Враг5", role: "enemy", behavior: "patrol", sprite: "bee", speed: 0.4, count: 2, hp: 2 },
        { id: "e6", name: "Босс", role: "enemy", behavior: "patrol", sprite: "dragon", speed: 0.4, count: 2, hp: 2 },
      ];
      bp6.hero.freeAction = "pulse";
      bp6.stages[0].win = { type: "defeat_n", target: "e6", n: 2 };
      bp6.stages[1].win = { type: "collect_n", target: "e1", n: 2 };
      bp6.stages[1].triggers = [];
      bp6.stages[2].win = { type: "reach_exit" };
      bp6.stages[2].triggers = [{ when: "defeated_n", then: "open_exit", entityId: "e6", value: 4 }];
      const fixed6 = autofixFreeBlueprint(bp6);
      expect(fixed6.remainingIssues).toEqual([]);
      expect(FreeBlueprintSchema.safeParse(fixed6.blueprint).success).toBe(true);
      expect(fixed6.blueprint.entities.some((e) => e.id === "e6")).toBe(true);
      expect(fixed6.blueprint.hero.freeAction).toBe("shoot");
      expect(fixed6.blueprint.stages[2].triggers[0].value).toBe(2);
    });

    it("V2: supports slash combat, bullet deflection, crates, plates, boosts, ice, 4 power-ups, deliver_n, and defeat_boss", () => {
      // 1. V2 schema & lint/autofix: slash satisfies WIN_NEEDS_SHOOT, MISSING_BOSS & TOO_MANY_DARK_STAGES autofix
      const v2Bp = makeValidBlueprint();
      v2Bp.hero.freeAction = "slash";
      v2Bp.stages[0].win = { type: "deliver_n", target: "gem_star", n: 2 };
      v2Bp.stages[0].lighting = "dark";
      v2Bp.stages[1].lighting = "dark";
      v2Bp.stages[2].win = { type: "defeat_boss" };
      delete v2Bp.stages[2].boss;
      expect(FreeBlueprintSchema.safeParse(v2Bp).success).toBe(true);

      const lintIssues = lintFreeBlueprint(v2Bp);
      expect(lintIssues.some((i) => i.code === "MISSING_BOSS")).toBe(true);
      expect(lintIssues.some((i) => i.code === "TOO_MANY_DARK_STAGES")).toBe(true);
      expect(lintIssues.some((i) => i.code === "WIN_NEEDS_SHOOT")).toBe(false);

      const fixedV2 = autofixFreeBlueprint(v2Bp);
      expect(fixedV2.remainingIssues).toEqual([]);
      expect(fixedV2.blueprint.stages[2].boss).toBeDefined();
      expect(fixedV2.blueprint.stages.filter((s) => s.lighting === "dark").length).toBe(1);

      // 2. freeCore: slash damages enemy, smashes crate, deflects enemy projectile
      const slashTiles = [
        "##########",
        "#S.......#",
        "#.I+P....#",
        "#........#",
        "#........#",
        "#........#",
        "#........#",
        "##########",
      ];
      const slashStage = FreeDefSchema.shape.stages.element.parse({
        name: "Тест V2",
        biome: "forest",
        weather: "none",
        layout: "arena",
        width: 10,
        height: 8,
        tiles: slashTiles,
        spawn: { x: 1, y: 1 },
        crates: [{ id: "c0", x: 2, y: 1, drop: "shield" }],
        plates: [{ id: "p0", x: 4, y: 2, effect: "speed_up" }],
        pickups: [{ id: "pk0", x: 5, y: 1, kind: "heart" }],
        instances: [
          { id: "foe0", entityId: "foe", name: "Слизень", x: 2, y: 2, role: "enemy", behavior: "patrol", sprite: "slime", speed: 0.2, hp: 1 },
        ],
        win: { type: "survive_seconds", seconds: 30 },
        lose: [{ type: "hp_zero" }],
        triggers: [],
        difficulty: 1,
        seed: 77,
      });
      const st = createFreeStageState(slashStage, 77, { heroAction: "slash" });
      st.projectiles.push({ id: 99, fromHero: false, x: st.hero.x + 14, y: st.hero.y + 5, vx: -60, vy: 0, ttl: 1.5 });
      const evSlash = stepFreeStage(st, { dx: 1, dy: 0, actionA: true, actionB: false });
      expect(evSlash.slashFired).toBe(true);
      expect(evSlash.defeated).toBe(1);
      expect(evSlash.crateBroken.length).toBe(1);
      expect(evSlash.deflectedBullets).toBe(1);
      expect(st.projectiles.some((p) => p.fromHero)).toBe(true);

      // Stepping onto '+' boost pad & 'P' plate triggers boost & plate effect
      st.hero.x = 3 * FREE_TILE_SIZE + 3;
      st.hero.y = 2 * FREE_TILE_SIZE + 3;
      const evBoost = stepFreeStage(st, { dx: 1, dy: 0, actionA: false, actionB: false });
      expect(evBoost.boostTriggered).toBe(true);
      st.hero.x = 4 * FREE_TILE_SIZE + 3;
      st.hero.y = 2 * FREE_TILE_SIZE + 3;
      const evPlate = stepFreeStage(st, { dx: 0, dy: 0, actionA: false, actionB: false });
      expect(evPlate.plateActivated).toEqual(["speed_up"]);

      // Heart pickup heals hero
      st.hero.hp = 2;
      st.hero.x = 5 * FREE_TILE_SIZE + 3;
      st.hero.y = 1 * FREE_TILE_SIZE + 3;
      const evHeart = stepFreeStage(st, { dx: 0, dy: 0, actionA: false, actionB: false });
      expect(evHeart.pickupTaken.some((p) => p.kind === "heart")).toBe(true);
      expect(st.hero.hp).toBe(3);

      // 3. Shield absorbs 1 hit without losing HP
      st.hero.shieldActive = true;
      st.hero.invulnTimer = 0;
      const prevHp = st.hero.hp;
      st.projectiles.push({ id: 100, fromHero: false, x: st.hero.x + 5, y: st.hero.y + 5, vx: 0, vy: 0, ttl: 1 });
      const evShield = stepFreeStage(st, { dx: 0, dy: 0, actionA: false, actionB: false });
      expect(evShield.shieldBroken).toBe(true);
      expect(evShield.heroDamaged).toBe(false);
      expect(st.hero.hp).toBe(prevHp);
      expect(st.hero.shieldActive).toBe(false);

      // 4. Bot wins deliver_n stage within CPU budget
      const deliverTiles = [
        "############",
        "#SB........#",
        "#..........#",
        "#..........#",
        "#..........#",
        "#..........#",
        "############",
      ];
      const deliverStage: FreeStageDef = {
        name: "Доставка",
        biome: "forest",
        weather: "none",
        layout: "arena",
        width: 12,
        height: 7,
        tiles: deliverTiles,
        spawn: { x: 1, y: 1 },
        base: { x: 2, y: 1 },
        instances: [
          { id: "g0", entityId: "gem", name: "Кристалл", x: 9, y: 2, role: "item", behavior: "collectible", sprite: "gem", speed: 0.2, hp: 1 },
          { id: "g1", entityId: "gem", name: "Кристалл", x: 9, y: 4, role: "item", behavior: "collectible", sprite: "gem", speed: 0.2, hp: 1 },
        ],
        win: { type: "deliver_n", target: "gem", n: 2 },
        lose: [{ type: "hp_zero" }],
        triggers: [],
        difficulty: 1,
        seed: 88,
      };
      const deliverRes = runFreeBotSimulation(deliverStage, 88, {
        heroAction: "pulse",
        cpuBudgetMs: 150,
      });
      expect(deliverRes.status).toBe("won");

      // 5. Bot wins defeat_boss with both shoot and slash within CPU budget
      const bossStage: FreeStageDef = {
        name: "Босс-арена",
        biome: "lava",
        weather: "embers",
        layout: "arena",
        width: 14,
        height: 10,
        tiles: Array.from({ length: 10 }, (_, y) =>
          y === 0 || y === 9
            ? "#".repeat(14)
            : y === 1
              ? `#S${".".repeat(11)}#`
              : `#${".".repeat(12)}#`
        ),
        spawn: { x: 1, y: 1 },
        boss: {
          name: "Магма-Голем",
          sprite: "golem",
          x: 10,
          y: 6,
          hp: 4,
          pattern: "burst",
          speed: 0.45,
        },
        instances: [],
        win: { type: "defeat_boss" },
        lose: [{ type: "hp_zero" }],
        triggers: [],
        difficulty: 1,
        seed: 99,
      };
      expect(checkFreeStageBfs(bossStage).ok).toBe(true);
      expect(
        runFreeBotSimulation(bossStage, 99, { heroAction: "shoot", cpuBudgetMs: 150 }).status
      ).toBe("won");
      expect(
        runFreeBotSimulation(bossStage, 99, { heroAction: "slash", cpuBudgetMs: 150 }).status
      ).toBe("won");

      // 6. Patrol enemy collides with unbroken crate and reverses instead of overlapping inside it
      const enemyCrateStage = FreeDefSchema.shape.stages.element.parse({
        name: "Враг и ящик",
        biome: "forest",
        weather: "none",
        layout: "arena",
        width: 10,
        height: 8,
        tiles: Array.from({ length: 8 }, (_, y) =>
          y === 0 || y === 7 ? "##########" : y === 1 ? "#S.......#" : "#........#"
        ),
        spawn: { x: 1, y: 1 },
        crates: [{ id: "c0", x: 5, y: 4, drop: "coin" }],
        instances: [
          {
            id: "pat0",
            entityId: "pat",
            name: "Патруль",
            x: 4,
            y: 4,
            role: "enemy",
            behavior: "patrol",
            sprite: "slime",
            speed: 0.6,
            hp: 2,
          },
        ],
        win: { type: "survive_seconds", seconds: 20 },
        lose: [{ type: "hp_zero" }],
        triggers: [],
        difficulty: 1,
        seed: 101,
      });
      const ecState = createFreeStageState(enemyCrateStage, 101, { passiveThreats: true });
      const pat = ecState.entities[0];
      const crate = ecState.crates[0];
      pat.dirX = 1;
      pat.dirY = 0;
      pat.aiTimer = 5;
      for (let t = 0; t < 40; t += 1) {
        stepFreeStage(ecState, { dx: 0, dy: 0, actionA: false, actionB: false });
        const overlapX = Math.min(pat.x + pat.w, crate.x + crate.w) - Math.max(pat.x, crate.x);
        const overlapY = Math.min(pat.y + pat.h, crate.y + crate.h) - Math.max(pat.y, crate.y);
        expect(overlapX > 0.01 && overlapY > 0.01).toBe(false);
      }
      expect(pat.dirX).toBe(-1);
    });

    it("autofixFreeBlueprint falls back to golem when enemy sprite is from ITEM_SPRITES (P1-3)", () => {
      const bp = FreeBlueprintSchema.parse({
        mode: "free",
        title: "Тест босса",
        summary: "Проверяем безопасный фолбэк спрайта босса.",
        genre: "Арена",
        themeId: "space",
        accentColor: "#38BDF8",
        controlsHint: "Крестовина — движение, A — огонь, B — рывок",
        difficulty: "normal",
        palette: {
          sky: "#0F1E36",
          ground: "#2A4763",
          platform: "#4C7596",
          accent: "#38BDF8",
          hazard: "#EF4444",
        },
        hero: {
          name: "Бип",
          sprite: "robot",
          hat: "none",
          accessory: "none",
          color: "#60A5FA",
          speed: 74,
          jumpForce: 150,
          gravity: 320,
          maxJumps: 1,
          dashEnabled: true,
          freeAction: "shoot",
        },
        customSprites: [],
        entities: [
          {
            id: "star_item",
            name: "Звезда",
            role: "item",
            behavior: "collectible",
            sprite: "star",
            speed: 0.2,
            count: 3,
          },
          {
            id: "gear_bot",
            name: "Шестерня",
            role: "enemy",
            behavior: "patrol",
            sprite: "gear",
            speed: 0.4,
            count: 2,
            hp: 2,
          },
        ],
        stages: [
          {
            name: "Этап 1",
            biome: "space",
            weather: "none",
            layout: "arena",
            layoutParams: { size: "S", density: "low" },
            win: { type: "collect_n", target: "star_item", n: 2 },
            lose: [{ type: "hp_zero" }],
            triggers: [],
            difficulty: 0.8,
          },
          {
            name: "Этап 2",
            biome: "space",
            weather: "none",
            layout: "rooms",
            layoutParams: { size: "S", density: "low" },
            win: { type: "survive_seconds", seconds: 15 },
            lose: [{ type: "hp_zero" }],
            triggers: [],
            difficulty: 1.0,
          },
          {
            name: "Этап 3",
            biome: "space",
            weather: "none",
            layout: "arena",
            layoutParams: { size: "S", density: "low" },
            win: { type: "defeat_boss" },
            lose: [{ type: "hp_zero" }],
            triggers: [],
            difficulty: 1.1,
          },
        ],
      });

      const { blueprint: fixed } = autofixFreeBlueprint(bp);
      expect(FreeBlueprintSchema.safeParse(fixed).success).toBe(true);
      expect(fixed.stages[2].boss?.sprite).toBe("golem");
    });

    it("instructionRequestsMechanicChange treats Cyrillic title/hero renames as text-only (P1-2)", () => {
      expect(instructionRequestsMechanicChange("смени название игры")).toBe(false);
      expect(instructionRequestsMechanicChange("поменяй имя героя")).toBe(false);
    });

    it("FreeStageDefSchema rejects crates, plates, and pickups on non-walkable tiles (P2-2)", () => {
      const baseStage = {
        name: "Проверка тайлов",
        biome: "forest",
        weather: "none",
        layout: "arena",
        width: 8,
        height: 8,
        tiles: [
          "########",
          "#......#",
          "#.S....#",
          "#..~~..#",
          "#......#",
          "#......#",
          "#....E.#",
          "########",
        ],
        spawn: { x: 2, y: 2 },
        exit: { x: 5, y: 6, locked: false },
        instances: [],
        win: { type: "reach_exit" },
        lose: [{ type: "hp_zero" }],
        triggers: [],
        difficulty: 1,
        seed: 101,
      };

      expect(
        FreeStageDefSchema.safeParse({
          ...baseStage,
          crates: [{ id: "c0", x: 0, y: 0, drop: "coin" }],
        }).success
      ).toBe(false);
      expect(
        FreeStageDefSchema.safeParse({
          ...baseStage,
          plates: [{ id: "p0", x: 3, y: 3, effect: "spawn_bonus" }],
        }).success
      ).toBe(false);
      expect(
        FreeStageDefSchema.safeParse({
          ...baseStage,
          pickups: [{ id: "k0", x: 4, y: 3, kind: "shield" }],
        }).success
      ).toBe(false);
    });
  });
});
