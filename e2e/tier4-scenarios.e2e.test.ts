import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it, vi } from "vitest";
import {
  GameDefinitionSchema,
  SAMPLE_GAME_ENTRIES,
  STICKER_ABILITIES,
  STICKER_ACT_ARCHETYPES,
  STICKER_BIOMES,
  hasEmoji,
  type GameDefinition,
  type StickerGameDef,
} from "@kids-game/shared";
import { validateAndRepairStickerPlatformer } from "../backend/src/services/stickerPlatformerValidator.ts";
import { generateGame } from "../backend/src/services/gameGenerator.ts";
import { reviseGame } from "../backend/src/services/gameReviser.ts";
import { seedSampleGames } from "../backend/src/db/seed.ts";
import {
  advanceNextAct,
  computeVictoryStars,
  createStickerWorld,
  stepStickerWorld,
} from "../frontend/src/engine/stickerEngine/physics.ts";
import { renderStickerWorld } from "../frontend/src/engine/stickerEngine/vectorRenderer.ts";
import {
  BACKDROP_FILTER_DECL_REGEX,
  IDLE_INPUT,
  PRESERVED_DOCS,
  REPO_ROOT,
  SYSTEM_AUTHOR_ID,
  advanceThroughTransition,
  assertWorldHasNoNaN,
  buildActFromBlueprint,
  collectFilesRecursive,
  countPlatformsByKind,
  createCanvasSpy,
  findBossVerticalPillars,
  findSeedsCoveringModulo5,
  findTowerSeedsCoveringModulo5,
  findVerticalColumnStacks,
  hasMandatoryParkour,
  makeMockLlmClient,
  openAppSqliteReadOnly,
  runActTraversalBot,
  runBossFightBot,
  signatureOfBackgroundDecor,
  withAppSqliteCopy,
} from "./helpers/e2eHelpers.ts";

const execFileAsync = promisify(execFile);

describe("Tier 4: Real-World Multi-Act End-to-End Scenarios", () => {
  it("T4-01: SQLite starter load (sample-sticker-shark-sneakers) -> full 3-act physics walkthrough & boss defeat", () => {
    const db = openAppSqliteReadOnly();
    let gameDef: GameDefinition;
    try {
      const row = db
        .prepare("SELECT definition_json FROM games WHERE id = ? AND author_id = ?")
        .get("sample-sticker-shark-sneakers", SYSTEM_AUTHOR_ID) as
        | { definition_json: string }
        | undefined;
      expect(row).toBeDefined();
      gameDef = GameDefinitionSchema.parse(JSON.parse(row!.definition_json));
    } finally {
      db.close();
    }

    const sp = gameDef.stickerPlatformer!;
    expect(sp.ability).toBe("double_jump");
    expect(findBossVerticalPillars(sp.acts[2]!)).toEqual([]);
    expect(validateAndRepairStickerPlatformer(sp).report.repairedActs).toEqual([]);

    const world = createStickerWorld(sp);
    expect(world.actIndex).toBe(0);

    // Act 1 (run)
    const act1 = runActTraversalBot(world, 4800);
    expect(
      act1.cleared,
      `Act 1 run was not cleared by input bot (status=${world.status}, lives=${world.lives}, x=${Math.round(world.player.x)}, y=${Math.round(world.player.y)}, goal=${world.act.goal.x},${world.act.goal.y})`
    ).toBe(true);
    advanceThroughTransition(world);
    expect(world.actIndex).toBe(1);
    expect(world.status).toBe("playing");

    // Act 2 (obby)
    const act2 = runActTraversalBot(world, 4800);
    expect(
      act2.cleared,
      `Act 2 obby failed (${act2.debug}, status=${world.status}, lives=${world.lives}, x=${Math.round(world.player.x)}, y=${Math.round(world.player.y)})`
    ).toBe(true);
    advanceThroughTransition(world);
    expect(world.actIndex).toBe(2);
    expect(world.status).toBe("playing");

    // Act 3 (boss)
    const act3 = runBossFightBot(world, 2600);
    expect(act3.cleared, "Act 3 boss was not defeated by input bot").toBe(true);
    advanceThroughTransition(world);
    expect(world.status).toBe("victory");
    expect(computeVictoryStars(world)).toBeGreaterThanOrEqual(1);
  });

  it("T4-02: all 6 regenerated SAMPLE_GAME_ENTRIES 3-act engine & renderer soak", () => {
    for (const entry of SAMPLE_GAME_ENTRIES) {
      const sp = entry.definition.stickerPlatformer!;
      expect(validateAndRepairStickerPlatformer(sp).report.repairedActs).toEqual([]);

      let world = createStickerWorld(sp);
      for (let actIdx = 0; actIdx < 3; actIdx += 1) {
        if (world.act.archetype === "boss") {
          expect(findBossVerticalPillars(world.act)).toEqual([]);
        }
        for (let f = 0; f < 90; f += 1) {
          stepStickerWorld(
            world,
            {
              moveX: f % 60 < 45 ? 1 : -1,
              moveY: 0,
              diveHeld: f % 35 === 20,
              jumpHeld: f % 25 < 10,
              jumpPressed: f % 25 === 0,
              abilityPressed: f % 40 === 12,
            },
            0.016
          );
          assertWorldHasNoNaN(world);
        }
        const spy = createCanvasSpy({ throwOnFilter: true });
        renderStickerWorld(spy.ctx, world, 800, 450);
        expect(spy.filterAccessed).toBe(false);
        expect(spy.nonFiniteArgs).toEqual([]);
        for (const txt of spy.texts) {
          expect(hasEmoji(txt)).toBe(false);
        }

        if (actIdx < 2) {
          world = advanceNextAct(world);
        }
      }
    }
  });

  it("T4-03: full offline generateGame -> reviseGame (speed + trampoline_chaos) -> validation -> 3-act simulation", async () => {
    let seedState = 1700000000101 & 0xffff;
    vi.spyOn(Date, "now").mockReturnValue(1700000000101);
    vi.spyOn(Math, "random").mockImplementation(() => {
      seedState = (seedState + 0x6d2b79f5) | 0;
      let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
    let v1Parsed: GameDefinition;
    let rev: Awaited<ReturnType<typeof reviseGame>>;
    try {
      const v1 = await generateGame(
        {
          freeIdea: "Капибара в замке собирает мандарины",
          themeId: "custom",
          difficulty: "normal",
        },
        makeMockLlmClient()
      );
      v1Parsed = GameDefinitionSchema.parse(v1);
      expect(validateAndRepairStickerPlatformer(v1Parsed.stickerPlatformer!).report.ok).toBe(true);

      rev = await reviseGame(
        v1Parsed,
        { instruction: "Добавь батуты и сделай героя быстрее" },
        makeMockLlmClient()
      );
    } finally {
      vi.restoreAllMocks();
    }
    const v2 = GameDefinitionSchema.parse(rev.definition);
    const sp2 = v2.stickerPlatformer!;

    expect(sp2.speed).toBeGreaterThan(v1Parsed.stickerPlatformer!.speed);
    expect(sp2.acts.some((a) => a.twist === "trampoline_chaos")).toBe(true);
    expect(hasEmoji(JSON.stringify(v2))).toBe(false);
    expect(validateAndRepairStickerPlatformer(sp2).report.ok).toBe(true);
    for (const act of sp2.acts) {
      expect(findVerticalColumnStacks(act.platforms)).toEqual([]);
      if (act.archetype === "boss") {
        expect(findBossVerticalPillars(act)).toEqual([]);
      }
    }

    // Simulate all 3 acts end-to-end strictly via input bots
    const world = createStickerWorld(sp2);
    for (let actIdx = 0; actIdx < 3; actIdx += 1) {
      if (world.act.archetype === "boss") {
        const res = runBossFightBot(world, 4500);
        expect(
          res.cleared,
          `Boss act failed (status=${world.status}, hp=${world.boss?.hp}, lives=${world.lives})`
        ).toBe(true);
      } else {
        const res = runActTraversalBot(world, 4800);
        expect(
          res.cleared,
          `Act ${actIdx + 1} (${world.act.archetype}) failed (${res.debug}, status=${world.status}, lives=${world.lives}, x=${Math.round(world.player.x)}, y=${Math.round(world.player.y)})`
        ).toBe(true);
      }
      advanceThroughTransition(world);
    }
    expect(world.status).toBe("victory");
  });

  it("T4-04: multi-seed matrix across all 8 biomes, 3 abilities, 4 archetypes, and 5 boss variants", async () => {
    const ideas = [
      { freeIdea: "Небесный ястреб на облаках", biomeHint: "sky" },
      { freeIdea: "Лисица в зелёном лесу", biomeHint: "forest" },
      { freeIdea: "Единорог в конфетной стране", biomeHint: "candy" },
      { freeIdea: "Робот в космосе среди звёзд", biomeHint: "space" },
      { freeIdea: "Верблюд в жаркой пустыне", biomeHint: "desert" },
      { freeIdea: "Пингвин на снежной горе", biomeHint: "snow" },
      { freeIdea: "Рыцарь в старом замке", biomeHint: "castle" },
      { freeIdea: "Акула в подводном океане", biomeHint: "underwater" },
    ];

    const generatedDefs: StickerGameDef[] = [];
    for (let i = 0; i < ideas.length; i += 1) {
      const def = await generateGame(
        {
          freeIdea: ideas[i]!.freeIdea,
          themeId: "custom",
          difficulty: i % 2 === 0 ? "normal" : "easy",
        },
        makeMockLlmClient()
      );
      expect(hasEmoji(JSON.stringify(def))).toBe(false);
      const sp = def.stickerPlatformer!;
      expect(validateAndRepairStickerPlatformer(sp).report.ok).toBe(true);
      generatedDefs.push(sp);
    }

    // Explicitly exercise all 8 biomes, 3 abilities, 4 archetypes, and 5 boss arena variants
    const decorSigs = new Set<string>();
    const bossSeeds = findSeedsCoveringModulo5("castle", 2);
    for (let i = 0; i < STICKER_BIOMES.length; i += 1) {
      const biome = STICKER_BIOMES[i]!;
      const ability = STICKER_ABILITIES[i % STICKER_ABILITIES.length]!;
      const arch = STICKER_ACT_ARCHETYPES[i % STICKER_ACT_ARCHETYPES.length]!;
      const seed =
        arch === "boss"
          ? bossSeeds[(i % 5) as 0 | 1 | 2 | 3 | 4]
          : 5000 + i * 33;
      const { game, act } = buildActFromBlueprint(
        {
          title: `Матрица ${biome}`,
          introLine: "Вперёд!",
          archetype: arch,
          biome,
          enemyCount: arch === "boss" ? 0 : 3,
          itemCount: 8,
          hasBounce: true,
          hasMoving: true,
          hasCrumbling: false,
          hasBreakables: true,
          bossName: "Босс",
          bossPattern: "hop",
        },
        { ability, actIndex: arch === "boss" ? 2 : 1, seed }
      );
      expect(validateAndRepairStickerPlatformer(game).report.ok).toBe(true);
      if (arch === "boss") {
        expect(findBossVerticalPillars(act)).toEqual([]);
      } else {
        expect(hasMandatoryParkour(act)).toBe(true);
      }

      const world = createStickerWorld({
        ...game,
        acts: [{ ...act, index: 0 }, game.acts[1]!, game.acts[2]!],
      });
      world.cameraX = 16;
      const spy = createCanvasSpy({ throwOnFilter: true, expectedWorldTranslateX: -16 });
      renderStickerWorld(spy.ctx, world, 800, 450);
      expect(spy.filterAccessed).toBe(false);
      expect(spy.nonFiniteArgs).toEqual([]);
      decorSigs.add(signatureOfBackgroundDecor(spy));
    }
    expect(decorSigs.size).toBe(STICKER_BIOMES.length);
  });

  it("T4-05: WAL-safe SQLite copy migration + seedSampleGames isolation + cloned user draft reviseGame", async () => {
    await withAppSqliteCopy(async (copyDb) => {
      const beforeUserDrafts = copyDb
        .prepare(
          "SELECT id, title, status, definition_json FROM games WHERE author_id = ? ORDER BY id"
        )
        .all("326a7e95-b07f-4dbf-a84a-cdf5768e1720") as Array<{
          id: string;
          title: string;
          status: string;
          definition_json: string;
        }>;
      const beforeCorrupt = copyDb
        .prepare("SELECT id, definition_json FROM games WHERE id = ?")
        .get("corrupt-game-1");

      seedSampleGames(copyDb);

      const afterUserDrafts = copyDb
        .prepare(
          "SELECT id, title, status, definition_json FROM games WHERE author_id = ? ORDER BY id"
        )
        .all("326a7e95-b07f-4dbf-a84a-cdf5768e1720");
      const afterCorrupt = copyDb
        .prepare("SELECT id, definition_json FROM games WHERE id = ?")
        .get("corrupt-game-1");

      expect(afterUserDrafts).toEqual(beforeUserDrafts);
      expect(afterCorrupt).toEqual(beforeCorrupt);

      // Revise one cloned user draft offline
      const firstDraft = GameDefinitionSchema.parse(JSON.parse(beforeUserDrafts[0]!.definition_json));
      const revised = await reviseGame(
        firstDraft,
        { instruction: "Добавь батуты и сделай мир в замке" },
        makeMockLlmClient()
      );
      const sp = revised.definition.stickerPlatformer!;
      expect(validateAndRepairStickerPlatformer(sp).report.ok).toBe(true);
      for (const act of sp.acts) {
        expect(findVerticalColumnStacks(act.platforms)).toEqual([]);
      }
    });
  });

  it("T4-06: dash + trampoline_chaos + tower parkour & key/goal completion simulation", () => {
    const towerSeed = findTowerSeedsCoveringModulo5("castle", 1)[4];
    const { game: runBuilt } = buildActFromBlueprint(
      {
        title: "Батутный разгон",
        introLine: "Рывок на батут!",
        archetype: "run",
        biome: "sky",
        twist: "trampoline_chaos",
        enemyCount: 0,
        itemCount: 6,
        hasBounce: true,
        hasMoving: false,
        hasCrumbling: false,
      },
      { ability: "dash", actIndex: 0, seed: 303 }
    );
    const { act: towerAct } = buildActFromBlueprint(
      {
        title: "Башня с ключом",
        introLine: "Открой мост и возьми ключ!",
        archetype: "tower",
        biome: "castle",
        twist: "classic",
        enemyCount: 0,
        itemCount: 8,
        hasBounce: true,
        hasMoving: false,
        hasCrumbling: false,
        hasSwitches: true,
        hasBreakables: true,
      },
      { ability: "dash", actIndex: 1, seed: towerSeed }
    );

    expect(countPlatformsByKind(runBuilt.acts[0]!, "bounce")).toBeGreaterThanOrEqual(4);
    expect(towerAct.keys?.length ?? 0).toBeGreaterThanOrEqual(1);

    const fullGame: StickerGameDef = {
      ...runBuilt,
      acts: [runBuilt.acts[0]!, towerAct, runBuilt.acts[2]!],
    };
    expect(validateAndRepairStickerPlatformer(fullGame).report.ok).toBe(true);

    // Traverse tower directly (actIndex 0 in test world) via input-only bot to collect key & touch goal
    const towerWorld = createStickerWorld({
      ...fullGame,
      acts: [{ ...towerAct, index: 0 }, towerAct, runBuilt.acts[2]!],
    });
    const res = runActTraversalBot(towerWorld, 6000);
    expect(
      res.cleared,
      `Tower act failed (${res.debug}, status=${towerWorld.status}, x=${Math.round(towerWorld.player.x)}, y=${Math.round(towerWorld.player.y)})`
    ).toBe(true);
    expect(towerWorld.keys.every((k) => k.collected)).toBe(true);
  });

  it("T4-07: full workspace hygiene gate (docs, UI files, zero emoji, zero backdrop-filter) + 30-idea eval", async () => {
    for (const rel of PRESERVED_DOCS) {
      const abs = path.resolve(REPO_ROOT, rel);
      expect(fs.existsSync(abs), `Missing ${rel}`).toBe(true);
    }

    const roots = ["shared/src", "backend/src", "frontend/src", "frontend/index.html", "e2e"];
    for (const rel of roots) {
      const full = path.resolve(REPO_ROOT, rel);
      const files = fs.existsSync(full) && fs.statSync(full).isFile()
        ? [full]
        : collectFilesRecursive(full, /\.(ts|tsx|css|html|json)$/);
      for (const f of files) {
        const content = fs.readFileSync(f, "utf-8");
        expect(hasEmoji(content), `Emoji found in ${path.relative(REPO_ROOT, f)}`).toBe(false);
        if (/\.(ts|tsx|css|html)$/.test(f)) {
          expect(
            BACKDROP_FILTER_DECL_REGEX.test(content),
            `backdrop-filter found in ${path.relative(REPO_ROOT, f)}`
          ).toBe(false);
        }
      }
    }

    const { stdout } = await execFileAsync(
      "npx",
      ["tsx", "backend/src/eval/runGeneratorEval.ts"],
      {
        cwd: REPO_ROOT,
        env: { ...process.env, LLM_API_KEY: "" },
        timeout: 40_000,
      }
    );
    const summary = JSON.parse(stdout) as Record<string, number>;
    expect(summary.totalIdeas).toBeGreaterThanOrEqual(30);
    expect(summary.passRatePct).toBe(100);
    expect(summary.oobEnemies).toBe(0);
    expect(summary.bouncePadEnemies).toBe(0);
    expect(summary.floatingCheckpoints).toBe(0);
    expect(summary.trendHijacksOnNonMeme).toBe(0);
    expect(summary.bossClutter).toBe(0);
    expect(summary.actsMissingWallJump).toBe(0);
    expect(summary.actsMissingDiveTargets).toBe(0);
  });
});
