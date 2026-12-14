import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import {
  GameDefinitionSchema,
  SAMPLE_GAME_ENTRIES,
  STICKER_ABILITIES,
  STICKER_BIOMES,
  STICKER_BOSS_PATTERNS,
  hasEmoji,
  type GameDefinition,
  type StickerGameDef,
} from "@kids-game/shared";
import {
  STICKER_BIOME_PALETTES,
  buildStickerPlatformer,
} from "../backend/src/services/stickerPlatformerBuilder.ts";
import { validateAndRepairStickerPlatformer } from "../backend/src/services/stickerPlatformerValidator.ts";
import { reviseGame } from "../backend/src/services/gameReviser.ts";
import { seedSampleGames } from "../backend/src/db/seed.ts";
import {
  createStickerWorld,
  stepStickerWorld,
} from "../frontend/src/engine/stickerEngine/physics.ts";
import { renderStickerWorld } from "../frontend/src/engine/stickerEngine/vectorRenderer.ts";
import {
  BACKDROP_FILTER_DECL_REGEX,
  EXPECTED_STARTER_SPECS,
  IDLE_INPUT,
  PRESERVED_DOCS,
  REPO_ROOT,
  SYSTEM_AUTHOR_ID,
  buildActFromBlueprint,
  canReachGoalByFlatWalking,
  collectFilesRecursive,
  countPlatformsByKind,
  createCanvasSpy,
  findBossVerticalPillars,
  findSeedsCoveringModulo5,
  findTowerSeedsCoveringModulo5,
  findVerticalColumnStacks,
  hasMandatoryParkour,
  makeMinimalBlueprint,
  makeMinimalSprites,
  makeMockLlmClient,
  makeSyntheticAct,
  makeSyntheticGame,
  openAppSqliteReadOnly,
  parseRgbaAlpha,
  renderBiomeWithSpy,
  runBossFightBot,
  signatureOfBackgroundDecor,
  withAppSqliteCopy,
} from "./helpers/e2eHelpers.ts";

const execFileAsync = promisify(execFile);

describe("Tier 1: Isolated Single-Feature Tests (F1–F8)", () => {
  describe("F1: Dash-Bounce Swept Collision (R1)", () => {
    it("T1-F1-01: horizontal dash into bounce pad triggers bounce on first contact", () => {
      const act = makeSyntheticAct({
        spawn: { x: 80, y: 360 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
          { id: "b1", x: 260, y: 404, w: 62, h: 16, kind: "bounce" },
          { id: "g2", x: 1220, y: 420, w: 300, h: 60, kind: "solid" },
        ],
      });
      const game = makeSyntheticGame({ ability: "dash", speed: 265, acts: [act, act, act] });
      const world = createStickerWorld(game);

      // Settle onto ground
      for (let i = 0; i < 10; i += 1) {
        stepStickerWorld(world, IDLE_INPUT, 0.016);
      }
      expect(world.player.onGround).toBe(true);

      // Walk right briefly, then trigger dash toward bounce pad
      for (let i = 0; i < 12; i += 1) {
        stepStickerWorld(world, { ...IDLE_INPUT, moveX: 1 }, 0.016);
      }

      let bounceFrame = -1;
      let triggeredPadTimer = 0;
      for (let i = 0; i < 20; i += 1) {
        stepStickerWorld(
          world,
          { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 0 },
          0.016
        );
        if (world.sfxEvents.includes("bounce")) {
          bounceFrame = i;
          triggeredPadTimer = world.platforms.find((p) => p.id === "b1")!.bounceAnimTimer;
          break;
        }
      }

      expect(bounceFrame).toBeGreaterThanOrEqual(0);
      expect(world.player.dashTime).toBe(0);
      expect(world.player.vy).toBeLessThanOrEqual(-640);
      expect(triggeredPadTimer).toBeGreaterThan(0);
    });

    it("T1-F1-02: Star Spin Dash (double_jump ability) into bounce pad triggers immediate bounce", () => {
      const act = makeSyntheticAct({
        spawn: { x: 80, y: 360 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
          { id: "b1", x: 240, y: 404, w: 62, h: 16, kind: "bounce" },
          { id: "g2", x: 1220, y: 420, w: 300, h: 60, kind: "solid" },
        ],
      });
      const game = makeSyntheticGame({
        ability: "double_jump",
        speed: 255,
        acts: [act, act, act],
      });
      const world = createStickerWorld(game);
      for (let i = 0; i < 10; i += 1) {
        stepStickerWorld(world, IDLE_INPUT, 0.016);
      }
      for (let i = 0; i < 8; i += 1) {
        stepStickerWorld(world, { ...IDLE_INPUT, moveX: 1 }, 0.016);
      }

      let bounceSfxCount = 0;
      let dashClearedOnBounce = false;
      for (let i = 0; i < 18; i += 1) {
        stepStickerWorld(
          world,
          { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 0 },
          0.016
        );
        if (world.sfxEvents.includes("bounce")) {
          bounceSfxCount += 1;
          dashClearedOnBounce = world.player.dashTime === 0;
          break;
        }
      }

      expect(bounceSfxCount).toBe(1);
      expect(dashClearedOnBounce).toBe(true);
      expect(world.player.vy).toBeLessThanOrEqual(-640);
    });

    it("T1-F1-03: angled/descending dash into bounce pad bounces cleanly without passing through", () => {
      const act = makeSyntheticAct({
        spawn: { x: 110, y: 256 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
          { id: "ledge", x: 60, y: 300, w: 120, h: 22, kind: "solid" },
          { id: "b1_base", x: 295, y: 356, w: 120, h: 64, kind: "solid" },
          { id: "b1", x: 300, y: 340, w: 66, h: 16, kind: "bounce" },
        ],
      });
      const game = makeSyntheticGame({ ability: "dash", speed: 265, acts: [act, act, act] });
      const world = createStickerWorld(game);

      // Step off ledge and descend to bounce-pad height (vy > 140), then dash into bounce pad
      for (let i = 0; i < 35; i += 1) {
        stepStickerWorld(world, { ...IDLE_INPUT, moveX: 1 }, 0.016);
        if (!world.player.onGround && world.player.vy > 140 && world.player.y + world.player.h >= 340) {
          break;
        }
      }
      expect(world.player.vy).toBeGreaterThan(100);
      expect(world.player.x + world.player.w).toBeLessThan(300);

      let bounced = false;
      for (let i = 0; i < 22; i += 1) {
        stepStickerWorld(
          world,
          { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 0 },
          0.016
        );
        if (world.sfxEvents.includes("bounce")) {
          bounced = true;
          expect(world.player.vy).toBeLessThanOrEqual(-640);
          expect(world.player.y + world.player.h).toBeLessThanOrEqual(346);
          break;
        }
      }
      expect(bounced).toBe(true);
    });

    it("T1-F1-04: air-dive onto bounce pad seated on solid floor triggers super-bounce", () => {
      const act = makeSyntheticAct({
        spawn: { x: 230, y: 200 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
          { id: "b1", x: 215, y: 404, w: 62, h: 16, kind: "bounce" },
          { id: "g2", x: 1220, y: 420, w: 300, h: 60, kind: "solid" },
        ],
      });
      const game = makeSyntheticGame({ ability: "double_jump", acts: [act, act, act] });
      const world = createStickerWorld(game);

      let superBounced = false;
      for (let i = 0; i < 35; i += 1) {
        stepStickerWorld(world, { ...IDLE_INPUT, diveHeld: true, moveY: 1 }, 0.016);
        if (world.sfxEvents.includes("bounce")) {
          superBounced = true;
          expect(world.player.vy).toBeLessThanOrEqual(-720);
          expect(world.player.diving).toBe(false);
          expect(world.popups.some((pp) => pp.text.includes("СУПЕР"))).toBe(true);
          break;
        }
      }
      expect(superBounced).toBe(true);
    });

    it("T1-F1-05: dash-bounce emits exactly 1 bounce SFX across 15 frames of contact and ascent", () => {
      const act = makeSyntheticAct({
        spawn: { x: 100, y: 360 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
          { id: "b1", x: 220, y: 404, w: 64, h: 16, kind: "bounce" },
          { id: "g2", x: 1220, y: 420, w: 300, h: 60, kind: "solid" },
        ],
      });
      const game = makeSyntheticGame({ ability: "dash", speed: 265, acts: [act, act, act] });
      const world = createStickerWorld(game);
      for (let i = 0; i < 10; i += 1) {
        stepStickerWorld(world, IDLE_INPUT, 0.016);
      }

      let bounceCount = 0;
      let hitBounce = false;
      let framesAfterBounce = 0;
      for (let i = 0; i < 40; i += 1) {
        stepStickerWorld(
          world,
          { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 2 },
          0.016
        );
        if (world.sfxEvents.includes("bounce")) {
          bounceCount += world.sfxEvents.filter((e) => e === "bounce").length;
          hitBounce = true;
        }
        if (hitBounce) {
          framesAfterBounce += 1;
          if (framesAfterBounce >= 15) break;
        }
      }

      expect(hitBounce).toBe(true);
      expect(bounceCount).toBe(1);
    });
  });

  describe("F2: 8-Biome Background Enrichment (R4)", () => {
    it("T1-F2-01: all 8 STICKER_BIOMES render cleanly without throwing", () => {
      for (const biome of STICKER_BIOMES) {
        const spy = renderBiomeWithSpy(biome);
        expect(spy.calls.length, `biome ${biome} emitted no draw calls`).toBeGreaterThan(5);
        expect(spy.nonFiniteArgs, `biome ${biome} had non-finite draw args`).toEqual([]);
      }
    });

    it("T1-F2-02: each of the 8 biomes draws distinct thematic decor beyond bare clouds and hills", () => {
      const signatures = new Map<string, string>();
      for (const biome of STICKER_BIOMES) {
        const spy = renderBiomeWithSpy(biome);
        const decor = spy.getBackgroundDecorCalls();
        // Post-hills drawBiomeDecor alone adds thematic layers (treelines, stars, kelp, dunes, towers, etc.)
        expect(decor.length, `biome ${biome} lacks post-hills background decor`).toBeGreaterThan(20);
        const hasThematicPrimitive = decor.some(
          (c) =>
            c.op === "arc" ||
            c.op === "stroke" ||
            c.op === "fillRect" ||
            c.op === "quadraticCurveTo"
        );
        expect(
          hasThematicPrimitive,
          `biome ${biome} emitted no thematic decor primitives beyond clouds/hills`
        ).toBe(true);
        const excludeGround = new Set<string>([STICKER_BIOME_PALETTES[biome].groundBody]);
        signatures.set(biome, signatureOfBackgroundDecor(spy, excludeGround));
      }
      const uniqueSignatures = new Set(signatures.values());
      expect(uniqueSignatures.size).toBe(STICKER_BIOMES.length);
    });

    it("T1-F2-03: castle biome light sky renders visible clouds (not dim dark-sky alpha)", () => {
      const spy = renderBiomeWithSpy("castle");
      const cloudEllipses = spy
        .getBackgroundCalls()
        .filter((c) => c.op === "ellipse" && typeof c.fillStyle === "string" && c.fillStyle.startsWith("rgba(255,255,255"));
      expect(cloudEllipses.length).toBeGreaterThan(0);
      for (const call of cloudEllipses) {
        const alpha = parseRgbaAlpha(call.fillStyle);
        expect(alpha, `castle cloud fillStyle ${String(call.fillStyle)} is too dim for light sky`).not.toBeNull();
        expect(alpha!).toBeGreaterThanOrEqual(0.5);
      }
    });

    it("T1-F2-04: background decor maintains moderate contrast without heavy full-alpha dark-ink outlines", () => {
      for (const biome of STICKER_BIOMES) {
        const spy = renderBiomeWithSpy(biome);
        const decorStrokes = spy
          .getBackgroundCalls()
          .filter((c) => c.op === "stroke");
        for (const s of decorStrokes) {
          const isHeavyDarkInk =
            s.strokeStyle === "#1F2329" && s.lineWidth >= 2.2 && s.globalAlpha >= 0.9;
          expect(
            isHeavyDarkInk,
            `biome ${biome} draws heavy full-opacity #1F2329 ink outline (lineWidth=${s.lineWidth}) in background`
          ).toBe(false);
        }
      }
    });

    it("T1-F2-05: renderer never accesses ctx.filter and contains zero backdrop-filter declarations", () => {
      for (const biome of STICKER_BIOMES) {
        const spy = renderBiomeWithSpy(biome);
        expect(spy.filterAccessed).toBe(false);
      }
      const rendererSrc = fs.readFileSync(
        path.resolve(REPO_ROOT, "frontend/src/engine/stickerEngine/vectorRenderer.ts"),
        "utf-8"
      );
      expect(BACKDROP_FILTER_DECL_REGEX.test(rendererSrc)).toBe(false);
    });
  });

  describe("F3: Revision & Repair No-Stacked-Columns (R2)", () => {
    it("T1-F3-01: validateAndRepairStickerPlatformer repairs 1000px horizontal chasm without vertical columns", () => {
      const act = makeSyntheticAct({
        index: 0,
        worldWidth: 2000,
        spawn: { x: 80, y: 360 },
        goal: { x: 1840, y: 356 },
        platforms: [
          { id: "start", x: 0, y: 420, w: 300, h: 60, kind: "solid" },
          { id: "deco", x: 60, y: 300, w: 90, h: 22, kind: "solid" },
          { id: "end", x: 1400, y: 420, w: 500, h: 60, kind: "solid" },
        ],
      });
      const game = makeSyntheticGame({ acts: [act, act, act] });
      const { definition, report } = validateAndRepairStickerPlatformer(game);

      expect(report.ok).toBe(true);
      expect(report.actReachable).toEqual([true, true, true]);
      expect(findVerticalColumnStacks(definition.acts[0]!.platforms)).toEqual([]);
    });

    it("T1-F3-02: validateAndRepairStickerPlatformer repairs 350px tower gap without vertical stacked column", () => {
      const act = makeSyntheticAct({
        index: 1,
        archetype: "tower",
        worldWidth: 1120,
        worldHeight: 1600,
        spawn: { x: 120, y: 1460 },
        goal: { x: 760, y: 800 },
        platforms: [
          { id: "base", x: 0, y: 1520, w: 1120, h: 80, kind: "solid" },
          { id: "mid", x: 460, y: 1240, w: 180, h: 22, kind: "solid" },
          { id: "top", x: 640, y: 880, w: 280, h: 26, kind: "solid" },
        ],
      });
      const game = makeSyntheticGame({ acts: [act, act, act] });
      const { definition, report } = validateAndRepairStickerPlatformer(game);

      expect(report.ok).toBe(true);
      expect(findVerticalColumnStacks(definition.acts[1]!.platforms)).toEqual([]);
    });

    it("T1-F3-03: repair maintains reachability and zero stacked columns under jumpPower=450, gravity=1650", () => {
      const act = makeSyntheticAct({
        index: 0,
        worldWidth: 1800,
        spawn: { x: 80, y: 360 },
        goal: { x: 1650, y: 356 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 280, h: 60, kind: "solid" },
          { id: "deco", x: 50, y: 310, w: 90, h: 22, kind: "solid" },
          { id: "g2", x: 1300, y: 420, w: 480, h: 60, kind: "solid" },
        ],
      });
      const game = makeSyntheticGame({
        jumpPower: 450,
        gravity: 1650,
        speed: 250,
        acts: [act, act, act],
      });
      const { definition, report } = validateAndRepairStickerPlatformer(game);

      expect(report.ok).toBe(true);
      expect(report.actReachable).toEqual([true, true, true]);
      expect(findVerticalColumnStacks(definition.acts[0]!.platforms)).toEqual([]);
    });

    it("T1-F3-04: reviseGame deterministic fallback produces valid schema and zero stacked columns", async () => {
      const baseSp = buildStickerPlatformer(makeMinimalBlueprint(), makeMinimalSprites(), 42);
      const baseDef: GameDefinition = GameDefinitionSchema.parse({
        mode: "platformer",
        subgenre: "classic",
        title: "Синий Кот: Старт",
        summary: "Синий кот собирает звёзды и прыгает по замку.",
        introLine: baseSp.acts[0]!.introLine,
        victoryLine: baseSp.victoryLine,
        genre: "Платформер",
        themeId: "custom",
        accentColor: "#FF5A36",
        difficulty: "normal",
        palette: {
          sky: "#7DD3FC",
          ground: "#22C55E",
          platform: "#F59E0B",
          accent: "#FF5A36",
          hazard: "#EF4444",
        },
        hero: {
          name: "Синий Кот",
          sprite: "cat",
          color: "#00A896",
          speed: 82,
          jumpForce: 160,
          gravity: 320,
          maxJumps: 2,
          dashEnabled: false,
          action: "dash",
          hat: "none",
          accessory: "none",
        },
        stickerPlatformer: baseSp,
      });

      const res = await reviseGame(
        baseDef,
        { instruction: "Сделай ночь с фонариком и добавь батуты" },
        makeMockLlmClient()
      );
      const parsed = GameDefinitionSchema.parse(res.definition);
      const val = validateAndRepairStickerPlatformer(parsed.stickerPlatformer!);

      expect(val.report.ok).toBe(true);
      for (const act of parsed.stickerPlatformer!.acts) {
        expect(findVerticalColumnStacks(act.platforms)).toEqual([]);
      }
    });

    it("T1-F3-05: reviseGame preserves reachability, zero stacked columns, and immutability of input", async () => {
      const baseSp = buildStickerPlatformer(makeMinimalBlueprint(), makeMinimalSprites(), 77);
      const baseDef: GameDefinition = GameDefinitionSchema.parse({
        mode: "platformer",
        subgenre: "classic",
        title: "Приключение в Башне",
        summary: "Прыгай вверх по башне и доберись до портала.",
        introLine: baseSp.acts[0]!.introLine,
        victoryLine: baseSp.victoryLine,
        genre: "Платформер",
        themeId: "custom",
        accentColor: "#FF5A36",
        difficulty: "normal",
        palette: {
          sky: "#7DD3FC",
          ground: "#22C55E",
          platform: "#F59E0B",
          accent: "#FF5A36",
          hazard: "#EF4444",
        },
        hero: {
          name: "Синий Кот",
          sprite: "cat",
          color: "#00A896",
          speed: 82,
          jumpForce: 160,
          gravity: 320,
          maxJumps: 2,
          dashEnabled: false,
          action: "dash",
          hat: "none",
          accessory: "none",
        },
        stickerPlatformer: baseSp,
      });
      const beforeJson = JSON.stringify(baseDef);

      const res = await reviseGame(
        baseDef,
        { instruction: "Добавь батуты и сделай уровень в замке" },
        makeMockLlmClient()
      );

      expect(JSON.stringify(baseDef)).toBe(beforeJson);
      const sp = res.definition.stickerPlatformer!;
      const val = validateAndRepairStickerPlatformer(sp);
      expect(val.report.ok).toBe(true);
      expect(val.report.actReachable).toEqual([true, true, true]);
      for (const act of sp.acts) {
        expect(findVerticalColumnStacks(act.platforms)).toEqual([]);
      }
    });
  });

  describe("F4: Boss Arena No-Vertical-Pillars & Playability (R3)", () => {
    it("T1-F4-01: all 5 boss arena variants (0..4) contain zero vertical wall-jump pillars", () => {
      const seeds = findSeedsCoveringModulo5("castle", 2);
      for (const variant of [0, 1, 2, 3, 4] as const) {
        const { act } = buildActFromBlueprint(
          {
            title: "Арена Босса",
            introLine: "Победи босса!",
            archetype: "boss",
            biome: "castle",
            enemyCount: 0,
            itemCount: 3,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
            bossName: "Мега-Босс",
            bossPattern: "hop",
          },
          { seed: seeds[variant], actIndex: 2 }
        );
        expect(act.archetype).toBe("boss");
        expect(
          findBossVerticalPillars(act),
          `Boss variant ${variant} (seed=${seeds[variant]}) still contains vertical pillar(s)`
        ).toEqual([]);
      }
    });

    it("T1-F4-02: boss HP scales accurately across easy (6), normal (8), hard (10)", () => {
      const expected: Array<["easy" | "normal" | "hard", number]> = [
        ["easy", 6],
        ["normal", 8],
        ["hard", 10],
      ];
      for (const [difficulty, hp] of expected) {
        const { act } = buildActFromBlueprint(
          {
            title: "Арена",
            introLine: "Вперёд!",
            archetype: "boss",
            biome: "space",
            enemyCount: 0,
            itemCount: 3,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
            bossName: "Босс",
            bossPattern: "laser",
          },
          { difficulty, actIndex: 2, seed: 101 }
        );
        expect(act.boss?.hp).toBe(hp);
      }
    });

    it("T1-F4-03: boss arenas across all 5 variants obey clutter-free invariant", () => {
      const seeds = findSeedsCoveringModulo5("desert", 2);
      for (const variant of [0, 1, 2, 3, 4] as const) {
        const { act } = buildActFromBlueprint(
          {
            title: "Арена",
            introLine: "Бой!",
            archetype: "boss",
            biome: "desert",
            enemyCount: 4,
            itemCount: 8,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: true,
            hasSwitches: true,
            hasBreakables: true,
            hasTraps: true,
            bossName: "Голем",
            bossPattern: "charge",
          },
          { seed: seeds[variant], actIndex: 2 }
        );
        expect(act.enemies).toEqual([]);
        expect(act.items).toEqual([]);
        expect(act.switches ?? []).toEqual([]);
        expect(act.traps ?? []).toEqual([]);
        expect(act.platforms.some((p) => p.kind === "breakable" || p.kind === "bridge")).toBe(false);
      }
    });

    it("T1-F4-04: all 5 boss arena variants pass BFS reachability with zero repair bridges", () => {
      const seeds = findSeedsCoveringModulo5("forest", 2);
      for (const variant of [0, 1, 2, 3, 4] as const) {
        const { game } = buildActFromBlueprint(
          {
            title: "Арена",
            introLine: "Бой!",
            archetype: "boss",
            biome: "forest",
            enemyCount: 0,
            itemCount: 3,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
            bossName: "Королева",
            bossPattern: "swoop",
          },
          { seed: seeds[variant], actIndex: 2 }
        );
        const { report } = validateAndRepairStickerPlatformer(game);
        expect(report.ok).toBe(true);
        expect(report.repairedActs).not.toContain(2);
      }
    });

    it("T1-F4-05: boss fights across all 5 STICKER_BOSS_PATTERNS can be defeated via input-only bot", () => {
      for (const pattern of STICKER_BOSS_PATTERNS) {
        const { game } = buildActFromBlueprint(
          {
            title: `Босс ${pattern}`,
            introLine: "Победи босса!",
            archetype: "boss",
            biome: "sky",
            enemyCount: 0,
            itemCount: 3,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
            bossName: `Босс-${pattern}`,
            bossPattern: pattern,
          },
          { actIndex: 2, seed: 202, difficulty: "easy", ability: "double_jump" }
        );
        // Put boss act directly at actIndex 0 for isolated boss simulation
        const bossGame: StickerGameDef = {
          ...game,
          acts: [{ ...game.acts[2]!, index: 0 }, game.acts[1]!, game.acts[2]!],
        };
        const world = createStickerWorld(bossGame);
        const result = runBossFightBot(world, 2200);
        expect(result.cleared, `Boss pattern ${pattern} was not defeated`).toBe(true);
        expect(world.boss?.alive).toBe(false);
      }
    });
  });

  describe("F5: Trampoline Frequency Balance (R3)", () => {
    it("T1-F5-01: normal run acts reduce average bounce pad frequency (<= 2.2 avg)", () => {
      let totalBounce = 0;
      const sampleCount = 15;
      for (let i = 0; i < sampleCount; i += 1) {
        const { act } = buildActFromBlueprint(
          {
            title: "Забег",
            introLine: "Вперёд!",
            archetype: "run",
            biome: STICKER_BIOMES[i % STICKER_BIOMES.length]!,
            twist: "classic",
            enemyCount: 3,
            itemCount: 8,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: false,
          },
          { seed: 1000 + i * 37, actIndex: 1 }
        );
        totalBounce += countPlatformsByKind(act, "bounce");
      }
      const avg = totalBounce / sampleCount;
      expect(avg).toBeLessThanOrEqual(2.2);
      expect(avg).toBeGreaterThanOrEqual(0.8);
    });

    it("T1-F5-02: normal obby acts reduce average bounce pad frequency while retaining bounce targets", () => {
      let totalBounce = 0;
      let actsWithBounce = 0;
      const sampleCount = 15;
      for (let i = 0; i < sampleCount; i += 1) {
        const { act } = buildActFromBlueprint(
          {
            title: "Обби",
            introLine: "Прыгай!",
            archetype: "obby",
            biome: STICKER_BIOMES[i % STICKER_BIOMES.length]!,
            twist: "classic",
            enemyCount: 3,
            itemCount: 8,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: true,
          },
          { seed: 2000 + i * 41, actIndex: 1 }
        );
        const c = countPlatformsByKind(act, "bounce");
        totalBounce += c;
        if (c >= 1) actsWithBounce += 1;
      }
      expect(totalBounce / sampleCount).toBeLessThanOrEqual(2.2);
      expect(actsWithBounce / sampleCount).toBeGreaterThanOrEqual(0.8);
    });

    it("T1-F5-03: trampoline_chaos increases bounce pads noticeably in run acts", () => {
      let normalSum = 0;
      let chaosSum = 0;
      for (let i = 0; i < 10; i += 1) {
        const seed = 3000 + i * 19;
        const normal = buildActFromBlueprint(
          {
            title: "Забег",
            introLine: "Беги!",
            archetype: "run",
            biome: "sky",
            twist: "classic",
            enemyCount: 3,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
          { seed, actIndex: 1 }
        );
        const chaos = buildActFromBlueprint(
          {
            title: "Батутный забег",
            introLine: "Прыгай!",
            archetype: "run",
            biome: "sky",
            twist: "trampoline_chaos",
            enemyCount: 3,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
          { seed, actIndex: 1 }
        );
        normalSum += countPlatformsByKind(normal.act, "bounce");
        chaosSum += countPlatformsByKind(chaos.act, "bounce");
      }
      expect(chaosSum / 10).toBeGreaterThanOrEqual(normalSum / 10 + 2);
    });

    it("T1-F5-04: trampoline_chaos increases bounce pads in obby acts", () => {
      let normalSum = 0;
      let chaosSum = 0;
      for (let i = 0; i < 10; i += 1) {
        const seed = 4000 + i * 23;
        const normal = buildActFromBlueprint(
          {
            title: "Обби",
            introLine: "Прыгай!",
            archetype: "obby",
            biome: "candy",
            twist: "classic",
            enemyCount: 3,
            itemCount: 8,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: true,
          },
          { seed, actIndex: 1 }
        );
        const chaos = buildActFromBlueprint(
          {
            title: "Батутное обби",
            introLine: "Прыгай высоко!",
            archetype: "obby",
            biome: "candy",
            twist: "trampoline_chaos",
            enemyCount: 3,
            itemCount: 8,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: true,
          },
          { seed, actIndex: 1 }
        );
        normalSum += countPlatformsByKind(normal.act, "bounce");
        chaosSum += countPlatformsByKind(chaos.act, "bounce");
      }
      expect(chaosSum / 10).toBeGreaterThan(normalSum / 10 + 1.5);
    });

    it("T1-F5-05: trampoline_chaos increases bounce pads in tower acts across all 5 variants and stays reachable", () => {
      const seeds = findTowerSeedsCoveringModulo5("castle", 1);
      let normalSum = 0;
      let chaosSum = 0;
      for (const variant of [0, 1, 2, 3, 4] as const) {
        const seed = seeds[variant];
        const normal = buildActFromBlueprint(
          {
            title: "Башня",
            introLine: "Наверх!",
            archetype: "tower",
            biome: "castle",
            twist: "classic",
            enemyCount: 3,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
          { seed, actIndex: 1 }
        );
        const chaos = buildActFromBlueprint(
          {
            title: "Батутная башня",
            introLine: "Вверх по батутам!",
            archetype: "tower",
            biome: "castle",
            twist: "trampoline_chaos",
            enemyCount: 3,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
          { seed, actIndex: 1 }
        );
        normalSum += countPlatformsByKind(normal.act, "bounce");
        chaosSum += countPlatformsByKind(chaos.act, "bounce");
        const val = validateAndRepairStickerPlatformer(chaos.game);
        expect(val.report.ok).toBe(true);
      }
      expect(chaosSum / 5).toBeGreaterThan(normalSum / 5);
    });
  });

  describe("F6: Mandatory Parkour in Acts 2–3 & Reachability (R5)", () => {
    it("T1-F6-01: Act 2 & 3 run acts include mandatory parkour and pass reachability across all 3 abilities", () => {
      // Negative control: flat synthetic act with wide ground slabs (h >= 60, w > 130) must NOT satisfy hasMandatoryParkour
      expect(hasMandatoryParkour(makeSyntheticAct())).toBe(false);

      for (const ability of STICKER_ABILITIES) {
        for (const actIndex of [1, 2] as const) {
          const { game, act } = buildActFromBlueprint(
            {
              title: "Паркур-трасса",
              introLine: "Преодолей препятствия!",
              archetype: "run",
              biome: "forest",
              twist: "classic",
              enemyCount: 3,
              itemCount: 8,
              hasBounce: true,
              hasMoving: true,
              hasCrumbling: false,
              hasBreakables: true,
            },
            { ability, actIndex, seed: 510 + actIndex }
          );
          expect(hasMandatoryParkour(act)).toBe(true);
          const { report } = validateAndRepairStickerPlatformer(game);
          expect(report.ok).toBe(true);
          expect(canReachGoalByFlatWalking(act, game, 600)).toBe(false);
        }
      }
    });

    it("T1-F6-02: Act 2 & 3 obby acts include mandatory parkour and cannot be walked flat", () => {
      for (const ability of STICKER_ABILITIES) {
        for (const actIndex of [1, 2] as const) {
          const { game, act } = buildActFromBlueprint(
            {
              title: "Паркур-обби",
              introLine: "Прыгай и отталкивайся!",
              archetype: "obby",
              biome: "sky",
              twist: "classic",
              enemyCount: 3,
              itemCount: 8,
              hasBounce: true,
              hasMoving: true,
              hasCrumbling: true,
              hasBreakables: true,
            },
            { ability, actIndex, seed: 620 + actIndex }
          );
          expect(hasMandatoryParkour(act)).toBe(true);
          expect(validateAndRepairStickerPlatformer(game).report.ok).toBe(true);
          expect(canReachGoalByFlatWalking(act, game, 600)).toBe(false);
        }
      }
    });

    it("T1-F6-03: Act 2 & 3 tower acts include tall walls/parkour and keep keys + goal reachable", () => {
      for (const ability of STICKER_ABILITIES) {
        for (const actIndex of [1, 2] as const) {
          const { game, act } = buildActFromBlueprint(
            {
              title: "Паркур-башня",
              introLine: "Поднимись наверх!",
              archetype: "tower",
              biome: "castle",
              twist: "classic",
              enemyCount: 3,
              itemCount: 8,
              hasBounce: true,
              hasMoving: true,
              hasCrumbling: false,
              hasBreakables: true,
              hasSwitches: true,
            },
            { ability, actIndex, seed: 730 + actIndex }
          );
          expect(hasMandatoryParkour(act)).toBe(true);
          const { report } = validateAndRepairStickerPlatformer(game);
          expect(report.ok).toBe(true);
          expect(report.actReachable[actIndex]).toBe(true);
          expect(canReachGoalByFlatWalking(act, game, 600)).toBe(false);
        }
      }
    });

    it("T1-F6-04: mandatory parkour in generated Acts 2 & 3 cannot be bypassed by flat walking", () => {
      for (const archetype of ["run", "obby", "tower"] as const) {
        const { game, act } = buildActFromBlueprint(
          {
            title: `Проверка ${archetype}`,
            introLine: "Вперёд!",
            archetype,
            biome: "desert",
            twist: "classic",
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
            hasBreakables: true,
          },
          { ability: "dash", actIndex: 1, seed: 840 }
        );
        expect(canReachGoalByFlatWalking(act, game, 600)).toBe(false);
      }
    });

    it("T1-F6-05: shoot ability (no B-dash) builds 10/10 BFS-reachable games across run, obby, tower", () => {
      const archetypes: Array<"run" | "obby" | "tower"> = ["run", "obby", "tower"];
      for (let i = 0; i < 10; i += 1) {
        const bp = makeMinimalBlueprint({
          ability: "shoot",
          acts: [
            {
              title: "Акт 1",
              introLine: "Старт!",
              archetype: archetypes[i % 3]!,
              biome: STICKER_BIOMES[i % STICKER_BIOMES.length]!,
              enemyCount: 3,
              itemCount: 8,
              hasBounce: true,
              hasMoving: i % 2 === 0,
              hasCrumbling: false,
              hasBreakables: true,
            },
            {
              title: "Акт 2",
              introLine: "Паркур!",
              archetype: archetypes[(i + 1) % 3]!,
              biome: STICKER_BIOMES[(i + 2) % STICKER_BIOMES.length]!,
              enemyCount: 3,
              itemCount: 8,
              hasBounce: true,
              hasMoving: true,
              hasCrumbling: i % 2 === 1,
              hasBreakables: true,
            },
            {
              title: "Акт 3",
              introLine: "Финал!",
              archetype: archetypes[(i + 2) % 3]!,
              biome: STICKER_BIOMES[(i + 4) % STICKER_BIOMES.length]!,
              enemyCount: 3,
              itemCount: 8,
              hasBounce: true,
              hasMoving: false,
              hasCrumbling: false,
              hasBreakables: true,
            },
          ],
        });
        const built = buildStickerPlatformer(bp, makeMinimalSprites(), 9000 + i * 13);
        const { report } = validateAndRepairStickerPlatformer(built);
        expect(report.ok, `shoot seed ${9000 + i * 13} failed validation`).toBe(true);
      }
    });
  });

  describe("F7: Starter Games Regen & SQLite User Isolation (R6)", () => {
    it("T1-F7-01: all 6 SAMPLE_GAME_ENTRIES preserve exact identity metadata and valid schemas", () => {
      expect(SAMPLE_GAME_ENTRIES).toHaveLength(EXPECTED_STARTER_SPECS.length);
      for (const spec of EXPECTED_STARTER_SPECS) {
        const entry = SAMPLE_GAME_ENTRIES.find((e) => e.id === spec.id);
        expect(entry, `Missing starter entry ${spec.id}`).toBeDefined();
        const def = GameDefinitionSchema.parse(entry!.definition);
        const sp = def.stickerPlatformer!;
        expect(def.title).toBe(spec.title);
        expect(def.themeId).toBe(spec.themeId);
        expect(def.difficulty).toBe(spec.difficulty);
        expect(sp.heroName).toBe(spec.heroName);
        expect(sp.sprites.enemyLabel).toBe(spec.enemyLabel);
        expect(sp.sprites.itemLabel).toBe(spec.itemLabel);
        expect(sp.sprites.goalLabel).toBe(spec.goalLabel);
        expect(sp.ability).toBe(spec.ability);
        expect(sp.acts.map((a) => a.archetype)).toEqual([...spec.archetypes]);
        expect(sp.acts.map((a) => a.biome)).toEqual([...spec.biomes]);
        if (spec.bossName) {
          const bossAct = sp.acts.find((a) => a.archetype === "boss");
          expect(bossAct?.boss?.name).toBe(spec.bossName);
          expect(bossAct?.boss?.pattern).toBe(spec.bossPattern);
          expect(bossAct?.boss?.hp).toBe(8);
        }
      }
    });

    it("T1-F7-02: all 6 SAMPLE_GAME_ENTRIES have regenerated layouts, bossSvg, 0 repair bridges, 0 boss pillars", () => {
      for (const entry of SAMPLE_GAME_ENTRIES) {
        const sp = entry.definition.stickerPlatformer!;
        const hasBossAct = sp.acts.some((a) => a.archetype === "boss");
        if (hasBossAct) {
          expect(sp.sprites.bossSvg, `${entry.id} missing regenerated bossSvg`).toBeTruthy();
        }
        const { report } = validateAndRepairStickerPlatformer(sp);
        expect(report.ok, `${entry.id} not reachable`).toBe(true);
        expect(report.repairedActs, `${entry.id} required repair bridges`).toEqual([]);
        for (const act of sp.acts) {
          expect(
            act.platforms.some((p) => p.id.includes("-bridge-")),
            `${entry.id} act ${act.index} contains validator repair bridge`
          ).toBe(false);
          if (act.archetype === "boss") {
            expect(
              findBossVerticalPillars(act),
              `${entry.id} boss act still has vertical pillars`
            ).toEqual([]);
          }
        }
      }
    });

    it("T1-F7-03: data/app.sqlite starter rows match regenerated SAMPLE_GAME_ENTRIES cleanly", () => {
      const db = openAppSqliteReadOnly();
      try {
        const rows = db
          .prepare("SELECT id, title, definition_json FROM games WHERE author_id = ? ORDER BY id")
          .all(SYSTEM_AUTHOR_ID) as Array<{ id: string; title: string; definition_json: string }>;

        expect(rows).toHaveLength(6);
        const expectedIds = EXPECTED_STARTER_SPECS.map((s) => s.id).sort();
        expect(rows.map((r) => r.id)).toEqual(expectedIds);

        for (const row of rows) {
          const rawJson = JSON.parse(row.definition_json);
          const parsed = GameDefinitionSchema.parse(rawJson);
          const fixture = SAMPLE_GAME_ENTRIES.find((e) => e.id === row.id);
          expect(fixture, `Missing SAMPLE_GAME_ENTRIES fixture for ${row.id}`).toBeDefined();
          expect(row.title).toBe(fixture!.definition.title);
          expect(rawJson).toEqual(GameDefinitionSchema.parse(fixture!.definition));

          const sp = parsed.stickerPlatformer!;
          const hasBossAct = sp.acts.some((a) => a.archetype === "boss");
          if (hasBossAct) {
            expect(sp.sprites.bossSvg, `DB row ${row.id} missing bossSvg`).toBeTruthy();
          }
          const { report } = validateAndRepairStickerPlatformer(sp);
          expect(report.ok).toBe(true);
          expect(report.repairedActs, `DB row ${row.id} needed repair`).toEqual([]);
          for (const act of sp.acts) {
            if (act.archetype === "boss") {
              expect(
                findBossVerticalPillars(act),
                `DB row ${row.id} boss act still has vertical pillars`
              ).toEqual([]);
            }
          }
        }
      } finally {
        db.close();
      }
    });

    it("T1-F7-04: data/app.sqlite preserves all 13 user drafts and corrupt-game-1", () => {
      const db = openAppSqliteReadOnly();
      try {
        const drafts = db
          .prepare(
            "SELECT id, status, json_valid(definition_json) AS jv FROM games WHERE author_id = ? ORDER BY id"
          )
          .all("326a7e95-b07f-4dbf-a84a-cdf5768e1720") as Array<{
            id: string;
            status: string;
            jv: number;
          }>;
        expect(drafts).toHaveLength(13);
        expect(drafts.every((d) => d.status === "draft" && d.jv === 1)).toBe(true);

        const corrupt = db
          .prepare("SELECT id, author_id, json_valid(definition_json) AS jv FROM games WHERE id = ?")
          .get("corrupt-game-1") as { id: string; author_id: string; jv: number } | undefined;
        expect(corrupt).toBeDefined();
        expect(corrupt!.jv).toBe(0);
      } finally {
        db.close();
      }
    });

    it("T1-F7-05: seedSampleGames on WAL-safe SQLite snapshot updates only system rows and leaves user rows byte-for-byte intact", async () => {
      await withAppSqliteCopy((copyDb) => {
        const beforeUserRows = copyDb
          .prepare(
            "SELECT id, author_id, title, summary, status, definition_json FROM games WHERE author_id != ? ORDER BY id"
          )
          .all(SYSTEM_AUTHOR_ID);

        seedSampleGames(copyDb);

        const afterUserRows = copyDb
          .prepare(
            "SELECT id, author_id, title, summary, status, definition_json FROM games WHERE author_id != ? ORDER BY id"
          )
          .all(SYSTEM_AUTHOR_ID);

        expect(afterUserRows).toEqual(beforeUserRows);

        const afterStarters = copyDb
          .prepare("SELECT id, definition_json FROM games WHERE author_id = ? ORDER BY id")
          .all(SYSTEM_AUTHOR_ID) as Array<{ id: string; definition_json: string }>;
        expect(afterStarters).toHaveLength(6);
      });
    });
  });

  describe("F8: Zero Emoji, Zero backdrop-filter, Preserved Docs & Eval (R7)", () => {
    it("T1-F8-01: zero Unicode emojis across shared/, backend/, frontend/, and e2e/", () => {
      const roots = ["shared/src", "backend/src", "backend/config", "frontend/src", "e2e"];
      const offenders: string[] = [];
      for (const rel of roots) {
        const files = collectFilesRecursive(
          path.resolve(REPO_ROOT, rel),
          /\.(ts|tsx|css|html|json)$/
        );
        for (const f of files) {
          const content = fs.readFileSync(f, "utf-8");
          if (hasEmoji(content)) {
            offenders.push(path.relative(REPO_ROOT, f));
          }
        }
      }
      expect(offenders).toEqual([]);
    });

    it("T1-F8-02: zero Unicode emojis in data/app.sqlite starter rows", () => {
      const db = openAppSqliteReadOnly();
      try {
        const rows = db
          .prepare("SELECT id, title, summary, definition_json FROM games WHERE author_id = ?")
          .all(SYSTEM_AUTHOR_ID) as Array<{
            id: string;
            title: string;
            summary: string;
            definition_json: string;
          }>;
        for (const r of rows) {
          expect(hasEmoji(r.title), `Emoji in title of ${r.id}`).toBe(false);
          expect(hasEmoji(r.summary), `Emoji in summary of ${r.id}`).toBe(false);
          expect(hasEmoji(r.definition_json), `Emoji in definition_json of ${r.id}`).toBe(false);
        }
      } finally {
        db.close();
      }
    });

    it("T1-F8-03: zero backdrop-filter CSS declarations across shared/, backend/, frontend/, and e2e/", () => {
      const roots = ["shared/src", "backend/src", "frontend/src", "frontend/index.html", "e2e"];
      const offenders: string[] = [];
      for (const rel of roots) {
        const full = path.resolve(REPO_ROOT, rel);
        const files = fs.existsSync(full) && fs.statSync(full).isFile()
          ? [full]
          : collectFilesRecursive(full, /\.(ts|tsx|css|html)$/);
        for (const f of files) {
          const content = fs.readFileSync(f, "utf-8");
          if (BACKDROP_FILTER_DECL_REGEX.test(content)) {
            offenders.push(path.relative(REPO_ROOT, f));
          }
        }
      }
      expect(offenders).toEqual([]);
    });

    it("T1-F8-04: all 6 preserved docs/*.md files and teammate UI files exist and are non-empty", () => {
      const targets = [
        ...PRESERVED_DOCS,
        "frontend/src/features/catalog/PlayPage.tsx",
        "frontend/src/styles/theme.css",
        "frontend/src/features/__tests__/t9.test.ts",
      ];
      for (const rel of targets) {
        const abs = path.resolve(REPO_ROOT, rel);
        expect(fs.existsSync(abs), `Missing preserved file ${rel}`).toBe(true);
        expect(fs.statSync(abs).size, `Empty preserved file ${rel}`).toBeGreaterThan(0);
      }
    });

    it("T1-F8-05: runGeneratorEval.ts 30-idea offline benchmark passes 100% with 0 conflicts", async () => {
      const { stdout } = await execFileAsync(
        "npx",
        ["tsx", "backend/src/eval/runGeneratorEval.ts"],
        {
          cwd: REPO_ROOT,
          env: {
            ...process.env,
            LLM_API_KEY: "",
          },
          timeout: 35_000,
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
});
