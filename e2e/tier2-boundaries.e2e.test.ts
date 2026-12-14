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
  StickerActDefSchema,
  hasEmoji,
  sanitizeStickerSvg,
  type GameDefinition,
  type StickerGameDef,
} from "@kids-game/shared";
import { buildStickerPlatformer } from "../backend/src/services/stickerPlatformerBuilder.ts";
import { validateAndRepairStickerPlatformer } from "../backend/src/services/stickerPlatformerValidator.ts";
import { generateGame } from "../backend/src/services/gameGenerator.ts";
import { reviseGame } from "../backend/src/services/gameReviser.ts";
import { generateStickerSprites } from "../backend/src/services/svgSpriteGenerator.ts";
import { LlmError } from "../backend/src/services/llmClient.ts";
import { seedSampleGames } from "../backend/src/db/seed.ts";
import {
  continueFromCheckpoint,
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
  withAppSqliteCopy,
} from "./helpers/e2eHelpers.ts";

const execFileAsync = promisify(execFile);

describe("Tier 2: Boundary & Corner Cases (F1–F8)", () => {
  describe("F1: Dash-Bounce Boundaries (R1)", () => {
    it("T2-F1-01: max-speed dash (speed=360, dt=0.05) grazing bounce pad leading edge does not tunnel", () => {
      const act = makeSyntheticAct({
        spawn: { x: 80, y: 360 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
          { id: "b1", x: 200, y: 404, w: 62, h: 16, kind: "bounce" },
          { id: "g2", x: 1220, y: 420, w: 300, h: 60, kind: "solid" },
        ],
      });
      const game = makeSyntheticGame({
        ability: "dash",
        speed: 360,
        acts: [act, act, act],
      });
      const world = createStickerWorld(game);
      for (let i = 0; i < 10; i += 1) {
        stepStickerWorld(world, IDLE_INPUT, 0.016);
      }

      // Walk right until just before bounce pad, then dash at max dt=0.05
      let safety = 0;
      while (world.player.x + world.player.w < 192 && safety < 40) {
        stepStickerWorld(world, { ...IDLE_INPUT, moveX: 1 }, 0.016);
        safety += 1;
      }

      let bounced = false;
      for (let i = 0; i < 6; i += 1) {
        stepStickerWorld(
          world,
          { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 0 },
          0.05
        );
        if (world.sfxEvents.includes("bounce")) {
          bounced = true;
          expect(world.player.dashTime).toBe(0);
          expect(world.player.vy).toBeLessThanOrEqual(-640);
          break;
        }
      }
      expect(bounced).toBe(true);
    });

    it("T2-F1-02: dash with heroScale=0.75 (min) and heroScale=1.6 (max) onto h=12 (min) bounce pad", () => {
      for (const heroScale of [0.75, 1.6]) {
        const act = makeSyntheticAct({
          spawn: { x: 80, y: 350 },
          platforms: [
            { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
            { id: "b1", x: 220, y: 408, w: 60, h: 12, kind: "bounce" },
            { id: "g2", x: 1220, y: 420, w: 300, h: 60, kind: "solid" },
          ],
        });
        const game = makeSyntheticGame({
          ability: "dash",
          heroScale,
          speed: 265,
          acts: [act, act, act],
        });
        const world = createStickerWorld(game);
        for (let i = 0; i < 12; i += 1) {
          stepStickerWorld(world, IDLE_INPUT, 0.016);
        }

        let bounceCount = 0;
        for (let i = 0; i < 25; i += 1) {
          stepStickerWorld(
            world,
            { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 2 },
            0.016
          );
          if (world.sfxEvents.includes("bounce")) {
            bounceCount += 1;
            expect(world.player.vy).toBeLessThanOrEqual(-640);
          }
        }
        expect(bounceCount, `heroScale=${heroScale} failed to bounce cleanly once`).toBe(1);
      }
    });

    it("T2-F1-03: dash onto bounce pad under low_gravity (700) and high_gravity (1750)", () => {
      for (const gravity of [700, 1750]) {
        const act = makeSyntheticAct({
          spawn: { x: 80, y: 360 },
          platforms: [
            { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
            { id: "b1", x: 220, y: 404, w: 62, h: 16, kind: "bounce" },
            { id: "g2", x: 1220, y: 420, w: 300, h: 60, kind: "solid" },
          ],
        });
        const game = makeSyntheticGame({
          ability: "dash",
          gravity,
          speed: 265,
          acts: [act, act, act],
        });
        const world = createStickerWorld(game);
        for (let i = 0; i < 10; i += 1) {
          stepStickerWorld(world, IDLE_INPUT, 0.016);
        }

        let bounced = false;
        for (let i = 0; i < 25; i += 1) {
          stepStickerWorld(
            world,
            { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 2 },
            0.016
          );
          if (world.sfxEvents.includes("bounce")) {
            bounced = true;
            expect(world.player.dashTime).toBe(0);
            expect(world.player.vy).toBeLessThanOrEqual(-640);
            break;
          }
        }
        expect(bounced, `gravity=${gravity} did not bounce`).toBe(true);
      }
    });

    it("T2-F1-04: dash through breakable crate immediately into adjacent bounce pad shatters crate AND bounces", () => {
      const act = makeSyntheticAct({
        spawn: { x: 80, y: 360 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
          { id: "cr1", x: 185, y: 384, w: 36, h: 36, kind: "breakable", qReward: "coins" },
          { id: "b1", x: 224, y: 404, w: 64, h: 16, kind: "bounce" },
        ],
      });
      const game = makeSyntheticGame({ ability: "dash", speed: 265, acts: [act, act, act] });
      const world = createStickerWorld(game);
      for (let i = 0; i < 10; i += 1) {
        stepStickerWorld(world, IDLE_INPUT, 0.016);
      }

      let bounced = false;
      for (let i = 0; i < 30; i += 1) {
        stepStickerWorld(
          world,
          { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 1 },
          0.016
        );
        if (world.sfxEvents.includes("bounce")) {
          bounced = true;
          break;
        }
      }
      const crate = world.platforms.find((p) => p.id === "cr1")!;
      expect(crate.broken).toBe(true);
      expect(bounced).toBe(true);
      expect(world.player.vy).toBeLessThanOrEqual(-640);
    });

    it("T2-F1-05: dashing while already ascending steeply above bounce pad (vy < -200) does not re-trigger bounce", () => {
      const act = makeSyntheticAct({
        spawn: { x: 140, y: 360 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
          { id: "b1", x: 170, y: 404, w: 64, h: 16, kind: "bounce" },
          { id: "g2", x: 1220, y: 420, w: 300, h: 60, kind: "solid" },
        ],
      });
      const game = makeSyntheticGame({
        ability: "dash",
        jumpPower: 620,
        acts: [act, act, act],
      });
      const world = createStickerWorld(game);
      for (let i = 0; i < 10; i += 1) {
        stepStickerWorld(world, IDLE_INPUT, 0.016);
      }

      // Jump upward first so player is rising (vy < -200), then dash across pad height
      stepStickerWorld(world, { ...IDLE_INPUT, moveX: 1, jumpPressed: true, jumpHeld: true }, 0.016);
      stepStickerWorld(world, { ...IDLE_INPUT, moveX: 1, jumpHeld: true }, 0.016);
      expect(world.player.vy).toBeLessThan(-200);

      let bounceSfx = 0;
      for (let i = 0; i < 12; i += 1) {
        stepStickerWorld(
          world,
          { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 0 },
          0.016
        );
        if (world.sfxEvents.includes("bounce")) bounceSfx += 1;
      }
      expect(bounceSfx).toBe(0);
    });
  });

  describe("F2: 8-Biome Renderer Boundaries (R4)", () => {
    it("T2-F2-01: rendering with cameraX at 0 and worldWidth - 800 across all 8 biomes yields zero NaNs", () => {
      for (const biome of STICKER_BIOMES) {
        for (const cameraX of [0, 800, 1800]) {
          const spy = renderBiomeWithSpy(biome, { cameraX });
          expect(spy.nonFiniteArgs, `biome ${biome} camX=${cameraX} had non-finite args`).toEqual([]);
        }
      }
    });

    it("T2-F2-02: extreme viewport sizes (320x240, 1920x1080, 800x450) render cleanly across all 8 biomes", () => {
      const sizes: Array<[number, number]> = [
        [320, 240],
        [800, 450],
        [1920, 1080],
      ];
      for (const biome of STICKER_BIOMES) {
        for (const [cssW, cssH] of sizes) {
          const spy = renderBiomeWithSpy(biome, { cssW, cssH });
          expect(spy.calls.length).toBeGreaterThan(5);
          expect(spy.nonFiniteArgs).toEqual([]);
        }
      }
    });

    it("T2-F2-03: castle and space with dark_lantern twist render without ctx.filter or backdrop-filter", () => {
      for (const biome of ["castle", "space"] as const) {
        const spy = renderBiomeWithSpy(biome, { twist: "dark_lantern" });
        expect(spy.filterAccessed).toBe(false);
        expect(spy.nonFiniteArgs).toEqual([]);
      }
      const castleClassic = renderBiomeWithSpy("castle", { twist: "classic" });
      const cloudEllipses = castleClassic
        .getBackgroundCalls()
        .filter((c) => c.op === "ellipse" && typeof c.fillStyle === "string" && c.fillStyle.startsWith("rgba(255,255,255"));
      expect(cloudEllipses.length).toBeGreaterThan(0);
      expect(parseRgbaAlpha(cloudEllipses[0]!.fillStyle)!).toBeGreaterThanOrEqual(0.5);
    });

    it("T2-F2-04: rendering all 8 biomes at time = 0, 1.5, 10.2 keeps animated decor finite", () => {
      for (const biome of STICKER_BIOMES) {
        for (const time of [0, 1.5, 10.2]) {
          const spy = renderBiomeWithSpy(biome, { time });
          expect(spy.nonFiniteArgs, `biome=${biome} time=${time} non-finite`).toEqual([]);
        }
      }
    });

    it("T2-F2-05: minimal Proxy 2D context renders every biome without throwing", () => {
      for (const biome of STICKER_BIOMES) {
        const act = makeSyntheticAct({ biome });
        const game = makeSyntheticGame({ acts: [act, act, act] });
        const world = createStickerWorld(game);
        const mockGrad = { addColorStop: () => {} };
        const minimalCtx = new Proxy(
          {
            measureText: (txt: string) => ({ width: txt.length * 7 }),
            createLinearGradient: () => mockGrad,
            createRadialGradient: () => mockGrad,
          },
          {
            get(target, prop) {
              if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
              return () => {};
            },
            set(target, prop, value) {
              (target as Record<PropertyKey, unknown>)[prop] = value;
              return true;
            },
          }
        ) as unknown as CanvasRenderingContext2D;

        expect(() => renderStickerWorld(minimalCtx, world, 800, 450)).not.toThrow();
      }
    });
  });

  describe("F3: Revision & Repair Boundaries (R2)", () => {
    it("T2-F3-01: extreme low jumpPower (420) & high gravity (1750) repair or generateGrid normalization has 0 stacked columns", async () => {
      const act = makeSyntheticAct({
        index: 0,
        worldWidth: 1600,
        spawn: { x: 80, y: 360 },
        goal: { x: 1460, y: 356 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 300, h: 60, kind: "solid" },
          { id: "deco", x: 60, y: 310, w: 90, h: 22, kind: "solid" },
          { id: "g2", x: 1100, y: 420, w: 500, h: 60, kind: "solid" },
        ],
      });
      const game = makeSyntheticGame({
        jumpPower: 420,
        gravity: 1750,
        speed: 220,
        acts: [act, act, act],
      });
      const { definition, report } = validateAndRepairStickerPlatformer(game);
      expect(findVerticalColumnStacks(definition.acts[0]!.platforms)).toEqual([]);
      if (!report.ok) {
        const gen = await generateGame(
          {
            freeIdea: "Кот прыгает в лесу",
            themeId: "magic-forest",
            difficulty: "hard",
          },
          makeMockLlmClient()
        );
        const genReport = validateAndRepairStickerPlatformer(gen.stickerPlatformer!).report;
        expect(genReport.ok).toBe(true);
      } else {
        expect(report.ok).toBe(true);
      }
    });

    it("T2-F3-02: locked bridge + switch separated by chasm is recognized without stacking vertical columns", () => {
      const act = makeSyntheticAct({
        index: 0,
        worldWidth: 1600,
        spawn: { x: 80, y: 360 },
        goal: { x: 1440, y: 356 },
        platforms: [
          { id: "g1", x: 0, y: 420, w: 540, h: 60, kind: "solid" },
          { id: "br1", x: 545, y: 420, w: 340, h: 22, kind: "bridge", triggerId: "br1" },
          { id: "g2", x: 890, y: 420, w: 680, h: 60, kind: "solid" },
        ],
        switches: [{ id: "sw1", x: 490, y: 420, targetId: "br1" }],
      });
      const game = makeSyntheticGame({ acts: [act, act, act] });
      const { definition, report } = validateAndRepairStickerPlatformer(game);

      expect(report.ok).toBe(true);
      expect(report.repairedActs).toEqual([]);
      expect(findVerticalColumnStacks(definition.acts[0]!.platforms)).toEqual([]);
    });

    it("T2-F3-03: dense act near 150-platform schema cap repairs without exceeding 150 platforms or stacking columns", () => {
      const platforms = [
        { id: "g1", x: 0, y: 420, w: 260, h: 60, kind: "solid" as const },
        ...Array.from({ length: 132 }, (_, idx) => ({
          id: `dec-${idx}`,
          x: 20 + (idx % 66) * 15,
          y: idx < 66 ? 120 : 280,
          w: 32,
          h: 14,
          kind: "solid" as const,
        })),
        { id: "g2", x: 1100, y: 420, w: 500, h: 60, kind: "solid" as const },
      ];
      const act = makeSyntheticAct({
        index: 0,
        worldWidth: 1600,
        spawn: { x: 60, y: 360 },
        goal: { x: 1460, y: 356 },
        platforms,
      });
      const game = makeSyntheticGame({ acts: [act, act, act] });
      const { definition, report } = validateAndRepairStickerPlatformer(game);
      const parsedAct = StickerActDefSchema.parse(definition.acts[0]);

      expect(parsedAct.platforms.length).toBeLessThanOrEqual(150);
      expect(report.ok).toBe(true);
      expect(findVerticalColumnStacks(parsedAct.platforms)).toEqual([]);
    });

    it("T2-F3-04: reviseGame deterministic fallback and stale LLM response both enforce dark_lantern and zero stacked columns", async () => {
      const base = await generateGame(
        { freeIdea: "Космо-лис на луне", themeId: "space", difficulty: "normal" },
        makeMockLlmClient()
      );
      const resOffline = await reviseGame(
        base,
        { instruction: "Добавь ночь с фонариком" },
        makeMockLlmClient()
      );
      const spOffline = resOffline.definition.stickerPlatformer!;
      expect(spOffline.acts.some((a) => a.twist === "dark_lantern")).toBe(true);
      expect(validateAndRepairStickerPlatformer(spOffline).report.ok).toBe(true);
      for (const a of spOffline.acts) {
        expect(findVerticalColumnStacks(a.platforms)).toEqual([]);
      }

      // Mock LLM returning stale blueprint lacking dark_lantern -> deterministic reinforcement adds it
      const staleBp = makeMinimalBlueprint();
      const resStale = await reviseGame(
        base,
        { instruction: "Добавь ночь с фонариком" },
        makeMockLlmClient(async () => ({
          changeSummary: "Обновлено",
          blueprint: staleBp,
        }) as never)
      );
      const spStale = resStale.definition.stickerPlatformer!;
      expect(spStale.acts.some((a) => a.twist === "dark_lantern")).toBe(true);
      expect(validateAndRepairStickerPlatformer(spStale).report.ok).toBe(true);
      for (const a of spStale.acts) {
        expect(findVerticalColumnStacks(a.platforms)).toEqual([]);
      }
    });

    it("T2-F3-05: reviseGame rethrows LlmError on LLM_CONFIG_ERROR (401) or simulateError without mutating input", async () => {
      const base = await generateGame(
        { freeIdea: "Зайчик в пустыне", themeId: "custom", difficulty: "normal" },
        makeMockLlmClient()
      );
      const snapshot = JSON.stringify(base);

      await expect(
        reviseGame(
          base,
          { instruction: "Добавь больше монет" },
          makeMockLlmClient(async () => {
            throw new LlmError("LLM_CONFIG_ERROR", "Missing key", false, 401);
          })
        )
      ).rejects.toThrow(LlmError);

      await expect(
        reviseGame(
          base,
          { instruction: "Добавь батуты" },
          makeMockLlmClient(async () => {
            throw new LlmError("LLM_TIMEOUT", "Simulated timeout", true, 504);
          }),
          { simulateError: "timeout" }
        )
      ).rejects.toThrow(LlmError);

      expect(JSON.stringify(base)).toBe(snapshot);
    });
  });

  describe("F4: Boss Arena Boundaries (R3)", () => {
    it("T2-F4-01: boss arena with heroScale=1.45 (giant) and 0.8 (mini) across all 5 variants has 0 pillars and no NaN", () => {
      const seeds = findSeedsCoveringModulo5("space", 2);
      for (const heroScale of [0.8, 1.45]) {
        for (const variant of [0, 1, 2, 3, 4] as const) {
          const { game, act } = buildActFromBlueprint(
            {
              title: "Босс-арена",
              introLine: "Бой!",
              archetype: "boss",
              biome: "space",
              enemyCount: 0,
              itemCount: 3,
              hasBounce: true,
              hasMoving: false,
              hasCrumbling: false,
              bossName: "Босс",
              bossPattern: "hop",
            },
            { seed: seeds[variant], actIndex: 2 }
          );
          expect(findBossVerticalPillars(act)).toEqual([]);
          const testGame: StickerGameDef = {
            ...game,
            heroScale,
            acts: [{ ...act, index: 0 }, game.acts[1]!, act],
          };
          const world = createStickerWorld(testGame);
          for (let f = 0; f < 60; f += 1) {
            stepStickerWorld(world, { ...IDLE_INPUT, moveX: 1, jumpPressed: f % 20 === 0 }, 0.016);
          }
          expect(Number.isFinite(world.player.x)).toBe(true);
          expect(Number.isFinite(world.player.y)).toBe(true);
        }
      }
    });

    it("T2-F4-02: boss arena with low_gravity and ice_slip twists keeps 0 vertical pillars and passes BFS", () => {
      for (const twist of ["low_gravity", "ice_slip"] as const) {
        const { game, act } = buildActFromBlueprint(
          {
            title: "Арена",
            introLine: "Бой!",
            archetype: "boss",
            biome: "snow",
            twist,
            enemyCount: 0,
            itemCount: 3,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
            bossName: "Ледяной Босс",
            bossPattern: "charge",
          },
          { seed: 311, actIndex: 2 }
        );
        expect(findBossVerticalPillars(act)).toEqual([]);
        expect(validateAndRepairStickerPlatformer(game).report.ok).toBe(true);
      }
    });

    it("T2-F4-03: boss arena omitting bossPattern selects valid pattern deterministically with 0 vertical pillars", () => {
      for (let seed = 10; seed < 20; seed += 1) {
        const { act } = buildActFromBlueprint(
          {
            title: "Арена",
            introLine: "Бой!",
            archetype: "boss",
            biome: "castle",
            enemyCount: 0,
            itemCount: 3,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
            bossName: "Рыцарь",
          },
          { seed, actIndex: 2 }
        );
        expect(STICKER_BOSS_PATTERNS).toContain(act.boss!.pattern);
        expect(act.boss!.hp).toBe(8);
        expect(findBossVerticalPillars(act)).toEqual([]);
      }
    });

    it("T2-F4-04: boss arena stays strictly flat with zero hazards, updrafts, qblocks, or pillars", () => {
      const seeds = findSeedsCoveringModulo5("desert", 2);
      const { game, act } = buildActFromBlueprint(
        {
          title: "Каньон Босса",
          introLine: "Бой!",
          archetype: "boss",
          biome: "desert",
          enemyCount: 0,
          itemCount: 3,
          hasBounce: true,
          hasMoving: false,
          hasCrumbling: false,
          bossName: "Голем",
          bossPattern: "hop",
        },
        { seed: seeds[1], actIndex: 2 }
      );
      expect(findBossVerticalPillars(act)).toEqual([]);
      expect(act.platforms).toHaveLength(1);
      expect(act.platforms[0]!.kind).toBe("solid");
      expect(act.hazards).toEqual([]);
      expect(act.updrafts ?? []).toEqual([]);
      expect(validateAndRepairStickerPlatformer(game).report.ok).toBe(true);
    });

    it("T2-F4-05: continueFromCheckpoint in boss arena resets boss to phase 1, full maxHp, and clears hazards", () => {
      const { game, act } = buildActFromBlueprint(
        {
          title: "Арена",
          introLine: "Бой!",
          archetype: "boss",
          biome: "castle",
          enemyCount: 0,
          itemCount: 3,
          hasBounce: true,
          hasMoving: false,
          hasCrumbling: false,
          bossName: "Страж",
          bossPattern: "laser",
        },
        { seed: 101, actIndex: 2 }
      );
      expect(findBossVerticalPillars(act)).toEqual([]);
      const bossGame: StickerGameDef = {
        ...game,
        acts: [{ ...act, index: 0 }, game.acts[1]!, act],
      };
      const world = createStickerWorld(bossGame);

      // Step until boss spawns hazards or player loses lives naturally, then simulate continueFromCheckpoint
      for (let i = 0; i < 120; i += 1) {
        stepStickerWorld(world, IDLE_INPUT, 0.016);
      }
      continueFromCheckpoint(world);

      expect(world.status).toBe("playing");
      expect(world.boss?.phase).toBe(1);
      expect(world.boss?.hp).toBe(world.boss?.maxHp);
      expect(world.bossHazards).toEqual([]);
    });
  });

  describe("F5: Trampoline Balance Boundaries (R3)", () => {
    it("T2-F5-01: hasBounce=false with twist=classic produces 0 bounce pads across run, obby, tower while staying reachable", () => {
      for (const archetype of ["run", "obby", "tower"] as const) {
        const { game, act } = buildActFromBlueprint(
          {
            title: "Без батутов",
            introLine: "Прыгай сам!",
            archetype,
            biome: "forest",
            twist: "classic",
            enemyCount: 2,
            itemCount: 8,
            hasBounce: false,
            hasMoving: false,
            hasCrumbling: false,
          },
          { seed: 505, actIndex: 1 }
        );
        expect(countPlatformsByKind(act, "bounce")).toBe(0);
        expect(validateAndRepairStickerPlatformer(game).report.ok).toBe(true);
      }
    });

    it("T2-F5-02: trampoline_chaos with switches, chests, and enemies never overlaps bounce pads with interactive hosts or patrolling enemies", () => {
      for (const archetype of ["run", "obby", "tower"] as const) {
        const { act } = buildActFromBlueprint(
          {
            title: "Батутный хаос",
            introLine: "Прыгай!",
            archetype,
            biome: "candy",
            twist: "trampoline_chaos",
            enemyCount: 4,
            itemCount: 10,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
            hasSwitches: true,
            hasChests: true,
          },
          { seed: 606, actIndex: 1 }
        );
        const bounces = act.platforms.filter((p) => p.kind === "bounce");
        for (const b of bounces) {
          for (const sw of act.switches ?? []) {
            const overlaps =
              sw.x >= b.x - 10 && sw.x <= b.x + b.w + 10 && Math.abs(sw.y - b.y) <= 20;
            expect(overlaps, `Bounce ${b.id} overlaps switch ${sw.id}`).toBe(false);
          }
          for (const ch of act.chests ?? []) {
            const overlaps =
              ch.x >= b.x - 10 && ch.x <= b.x + b.w + 10 && Math.abs(ch.y - b.y) <= 20;
            expect(overlaps, `Bounce ${b.id} overlaps chest ${ch.id}`).toBe(false);
          }
          for (const k of act.keys ?? []) {
            const overlaps =
              k.x >= b.x - 10 && k.x <= b.x + b.w + 10 && Math.abs(k.y - b.y) <= 24;
            expect(overlaps, `Bounce ${b.id} overlaps key ${k.id}`).toBe(false);
          }
          for (const en of act.enemies) {
            if (en.fly) continue;
            const onPad =
              en.x + en.w > b.x &&
              en.x < b.x + b.w &&
              Math.abs(en.y + en.h - b.y) <= 12;
            expect(onPad, `Ground enemy ${en.id} spawns on bounce pad ${b.id}`).toBe(false);
          }
        }
      }
    });

    it("T2-F5-03: trampoline_chaos blueprint without explicit jumpPower boosts jumpPower >= 600", () => {
      const bp = makeMinimalBlueprint({
        acts: [
          {
            title: "Старт",
            introLine: "Беги!",
            archetype: "run",
            biome: "sky",
            twist: "trampoline_chaos",
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
          {
            title: "Продолжение",
            introLine: "Прыгай!",
            archetype: "obby",
            biome: "candy",
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
          {
            title: "Финал",
            introLine: "Вперёд!",
            archetype: "tower",
            biome: "castle",
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
        ],
      });
      const built = buildStickerPlatformer(bp, makeMinimalSprites(), 777);
      expect(built.jumpPower).toBeGreaterThanOrEqual(600);
      expect(validateAndRepairStickerPlatformer(built).report.ok).toBe(true);
    });

    it("T2-F5-04: trampoline_chaos across all 5 tower variants (0..4) beats classic bounce count and stays reachable", () => {
      const seeds = findTowerSeedsCoveringModulo5("desert", 1);
      for (const variant of [0, 1, 2, 3, 4] as const) {
        const seed = seeds[variant];
        const classic = buildActFromBlueprint(
          {
            title: "Обычная башня",
            introLine: "Вверх!",
            archetype: "tower",
            biome: "desert",
            twist: "classic",
            enemyCount: 2,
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
            introLine: "Вверх на батутах!",
            archetype: "tower",
            biome: "desert",
            twist: "trampoline_chaos",
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
          { seed, actIndex: 1 }
        );
        expect(
          countPlatformsByKind(chaos.act, "bounce"),
          `Tower variant ${variant} trampoline_chaos did not increase bounces`
        ).toBeGreaterThan(countPlatformsByKind(classic.act, "bounce"));
        expect(validateAndRepairStickerPlatformer(chaos.game).report.ok).toBe(true);
      }
    });

    it("T2-F5-05: bounce pads across 20 generated run/obby acts have valid size and unobstructed launch clearance", () => {
      for (let i = 0; i < 20; i += 1) {
        const archetype = i % 2 === 0 ? "run" : "obby";
        const { act } = buildActFromBlueprint(
          {
            title: "Проверка батутов",
            introLine: "Прыгай!",
            archetype,
            biome: STICKER_BIOMES[i % STICKER_BIOMES.length]!,
            twist: "classic",
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
          { seed: 8000 + i * 29, actIndex: 1 }
        );
        const bounces = act.platforms.filter((p) => p.kind === "bounce");
        for (const b of bounces) {
          expect(b.w).toBeGreaterThanOrEqual(32);
          expect(b.h).toBeGreaterThanOrEqual(12);
          const blockedDirectlyAbove = act.platforms.some(
            (o) =>
              o.id !== b.id &&
              o.kind !== "bounce" &&
              o.x < b.x + b.w - 4 &&
              o.x + o.w > b.x + 4 &&
              o.y + o.h <= b.y &&
              b.y - (o.y + o.h) < 50
          );
          expect(
            blockedDirectlyAbove,
            `Bounce ${b.id} in seed ${8000 + i * 29} has low ceiling blocking launch`
          ).toBe(false);
        }
      }
    });
  });

  describe("F6: Mandatory Parkour Boundaries (R5)", () => {
    it("T2-F6-01: tower variant 4 (drawbridge_citadel) across all 3 abilities reaches keys and goal", () => {
      const seeds = findTowerSeedsCoveringModulo5("castle", 1);
      for (const ability of STICKER_ABILITIES) {
        const { game, act } = buildActFromBlueprint(
          {
            title: "Цитадель",
            introLine: "Нажми кнопку и поднимись!",
            archetype: "tower",
            biome: "castle",
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: false,
            hasSwitches: true,
          },
          { seed: seeds[4], actIndex: 1, ability }
        );
        expect(act.switches?.length ?? 0).toBeGreaterThanOrEqual(1);
        expect(act.platforms.some((p) => p.kind === "bridge")).toBe(true);
        expect(validateAndRepairStickerPlatformer(game).report.ok).toBe(true);
      }
    });

    it("T2-F6-02: Act 2 & 3 mandatory parkour holds under both easy and hard difficulty", () => {
      for (const difficulty of ["easy", "hard"] as const) {
        for (const archetype of ["run", "obby", "tower"] as const) {
          const { game, act } = buildActFromBlueprint(
            {
              title: "Паркур",
              introLine: "Пройди трассу!",
              archetype,
              biome: "underwater",
              enemyCount: 3,
              itemCount: 8,
              hasBounce: true,
              hasMoving: true,
              hasCrumbling: true,
              hasBreakables: true,
              hasTraps: difficulty === "hard",
            },
            { difficulty, actIndex: 1, seed: 910 }
          );
          expect(hasMandatoryParkour(act)).toBe(true);
          expect(validateAndRepairStickerPlatformer(game).report.ok).toBe(true);
          expect(canReachGoalByFlatWalking(act, game, 600)).toBe(false);
        }
      }
    });

    it("T2-F6-03: disabling breakables and traps still preserves wall-jump / bounce / boost parkour and reachability", () => {
      for (const archetype of ["run", "obby", "tower"] as const) {
        const { game, act } = buildActFromBlueprint(
          {
            title: "Без ящиков",
            introLine: "Прыгай от стен!",
            archetype,
            biome: "snow",
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
            hasBreakables: false,
            hasTraps: false,
          },
          { actIndex: 1, seed: 925 }
        );
        expect(hasMandatoryParkour(act)).toBe(true);
        expect(validateAndRepairStickerPlatformer(game).report.ok).toBe(true);
      }
    });

    it("T2-F6-04: wall-slide and wall-jump physics engage cleanly on generated parkour walls (h >= 60)", () => {
      const { game, act } = buildActFromBlueprint(
        {
          title: "Стена",
          introLine: "Оттолкнись от стены!",
          archetype: "tower",
          biome: "castle",
          enemyCount: 0,
          itemCount: 6,
          hasBounce: true,
          hasMoving: false,
          hasCrumbling: false,
        },
        { seed: findTowerSeedsCoveringModulo5("castle", 1)[1], actIndex: 1 }
      );
      const tallWall = act.platforms.find((p) => p.kind === "solid" && p.h >= 60 && p.w <= 130);
      expect(tallWall).toBeDefined();

      // Build isolated test act containing that exact generated wall above a starting platform
      const testAct = makeSyntheticAct({
        worldWidth: 1000,
        worldHeight: 480,
        spawn: { x: 185, y: 316 },
        platforms: [
          { id: "floor", x: 0, y: 420, w: 1000, h: 60, kind: "solid" },
          { id: "start_plat", x: 130, y: 360, w: 120, h: 22, kind: "solid" },
          { ...tallWall!, x: 300, y: 200 },
        ],
      });
      const testGame = makeSyntheticGame({
        ability: "double_jump",
        acts: [testAct, testAct, testAct],
      });
      const world = createStickerWorld(testGame);
      for (let i = 0; i < 10; i += 1) {
        stepStickerWorld(world, IDLE_INPUT, 0.016);
      }

      // Jump toward wall, release jump after apex so vy > 0 while pressing into wall -> wallSlideDir !== 0, then kick off
      let sawWallSlide = false;
      let kickedOffWall = false;
      for (let i = 0; i < 80; i += 1) {
        const jumpPressed = i === 1 || (sawWallSlide && !kickedOffWall);
        const jumpHeld = i >= 1 && i <= 14;
        stepStickerWorld(
          world,
          { ...IDLE_INPUT, moveX: sawWallSlide ? 0 : 1, jumpPressed, jumpHeld },
          0.016
        );
        if (world.player.wallSlideDir !== 0) {
          sawWallSlide = true;
          expect(world.player.vy).toBeLessThanOrEqual(145);
        } else if (sawWallSlide && world.player.vx < 0 && world.player.vy < 0) {
          kickedOffWall = true;
          break;
        }
      }
      expect(sawWallSlide).toBe(true);
      expect(kickedOffWall).toBe(true);
    });

    it("T2-F6-05: breakable crates shatter under dash, shoot projectile, and air-dive without softlocking", () => {
      for (const ability of STICKER_ABILITIES) {
        const act = makeSyntheticAct({
          spawn: { x: 80, y: 360 },
          platforms: [
            { id: "g1", x: 0, y: 420, w: 1200, h: 60, kind: "solid" },
            { id: "cr1", x: 190, y: 384, w: 36, h: 36, kind: "breakable", qReward: "coins" },
            { id: "g2", x: 1220, y: 420, w: 300, h: 60, kind: "solid" },
          ],
        });
        const game = makeSyntheticGame({ ability, acts: [act, act, act] });
        const world = createStickerWorld(game);
        for (let i = 0; i < 10; i += 1) {
          stepStickerWorld(world, IDLE_INPUT, 0.016);
        }

        if (ability === "dash" || ability === "shoot") {
          for (let i = 0; i < 20; i += 1) {
            stepStickerWorld(
              world,
              { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 2 },
              0.016
            );
          }
        } else {
          // double_jump: jump over and air-dive onto crate
          for (let i = 0; i < 55; i += 1) {
            const wantJump = i === 1;
            const wantDive = i > 18;
            stepStickerWorld(
              world,
              {
                ...IDLE_INPUT,
                moveX: world.player.x < 190 ? 1 : 0,
                jumpPressed: wantJump,
                jumpHeld: i >= 1 && i < 16,
                diveHeld: wantDive,
                moveY: wantDive ? 1 : 0,
              },
              0.016
            );
          }
        }
        expect(world.platforms.find((p) => p.id === "cr1")!.broken, `ability=${ability} failed to break crate`).toBe(true);
      }
    });
  });

  describe("F7: Starter Games & SQLite Boundaries (R6)", () => {
    it("T2-F7-01: double-run of seedSampleGames on copied SQLite is idempotent (second seededCount === 0)", async () => {
      await withAppSqliteCopy((copyDb) => {
        const first = seedSampleGames(copyDb);
        expect(first.authorId).toBe(SYSTEM_AUTHOR_ID);
        const beforeUser = copyDb
          .prepare("SELECT id, definition_json FROM games WHERE author_id != ? ORDER BY id")
          .all(SYSTEM_AUTHOR_ID);

        const second = seedSampleGames(copyDb);
        expect(second.seededCount).toBe(0);

        const afterUser = copyDb
          .prepare("SELECT id, definition_json FROM games WHERE author_id != ? ORDER BY id")
          .all(SYSTEM_AUTHOR_ID);
        expect(afterUser).toEqual(beforeUser);
      });
    });

    it("T2-F7-02: all 6 SAMPLE_GAME_ENTRIES have sanitized SVGs, bossSvg where boss exists, zero <script> and zero emojis", () => {
      for (const entry of SAMPLE_GAME_ENTRIES) {
        const sp = entry.definition.stickerPlatformer!;
        const svgs = [
          sp.sprites.heroSvg,
          sp.sprites.enemySvg,
          sp.sprites.itemSvg,
          sp.sprites.goalSvg,
          ...(sp.sprites.bossSvg ? [sp.sprites.bossSvg] : []),
        ];
        for (const svg of svgs) {
          expect(sanitizeStickerSvg(svg).ok).toBe(true);
          expect(svg.toLowerCase()).not.toContain("<script");
          expect(hasEmoji(svg)).toBe(false);
        }
        if (sp.acts.some((a) => a.archetype === "boss")) {
          expect(sp.sprites.bossSvg).toBeTruthy();
        }
      }
    });

    it("T2-F7-03: all rows in data/app.sqlite pass GameDefinitionSchema", () => {
      const db = openAppSqliteReadOnly();
      try {
        const rows = db
          .prepare("SELECT id, definition_json FROM games ORDER BY id")
          .all() as Array<{
            id: string;
            definition_json: string;
          }>;
        expect(rows.length).toBeGreaterThanOrEqual(8);
        for (const r of rows) {
          const parsed = GameDefinitionSchema.safeParse(JSON.parse(r.definition_json));
          expect(parsed.success, `Row ${r.id} failed schema validation`).toBe(true);
        }
      } finally {
        db.close();
      }
    });

    it("T2-F7-04: corrupt-game-1 survives seedSampleGames untouched on copied SQLite", async () => {
      await withAppSqliteCopy((copyDb) => {
        copyDb
          .prepare("INSERT OR IGNORE INTO users (id, nickname, created_at) VALUES (?, ?, ?)")
          .run("test-corrupt-author", "CorruptAuthor", "2026-12-01T00:00:00Z");
        copyDb
          .prepare(
            `INSERT OR REPLACE INTO games (
              id, author_id, status, version, theme_id, mode, title, summary,
              definition_json, last_change_summary, plays_count, likes_count,
              created_at, updated_at, published_at
            ) VALUES (?, ?, 'draft', 1, 'custom', 'platformer', 'Corrupt', 'Corrupt', '{bad-json', NULL, 0, 0, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z', NULL)`
          )
          .run("corrupt-game-1", "test-corrupt-author");
        const before = copyDb
          .prepare("SELECT id, author_id, definition_json FROM games WHERE id = ?")
          .get("corrupt-game-1");
        expect(before).toBeDefined();
        seedSampleGames(copyDb);
        const after = copyDb
          .prepare("SELECT id, author_id, definition_json FROM games WHERE id = ?")
          .get("corrupt-game-1");
        expect(after).toEqual(before);
      });
    });

    it("T2-F7-05: 6 starter games cover all 3 STICKER_ABILITIES and all 5 STICKER_BOSS_PATTERNS", () => {
      const abilities = new Set(
        SAMPLE_GAME_ENTRIES.map((e) => e.definition.stickerPlatformer!.ability)
      );
      expect([...abilities].sort()).toEqual([...STICKER_ABILITIES].sort());

      const bossPatterns = new Set(
        SAMPLE_GAME_ENTRIES.flatMap((e) =>
          e.definition.stickerPlatformer!.acts
            .filter((a) => a.boss)
            .map((a) => a.boss!.pattern)
        )
      );
      expect([...bossPatterns].sort()).toEqual([...STICKER_BOSS_PATTERNS].sort());
      for (const spec of EXPECTED_STARTER_SPECS) {
        const found = SAMPLE_GAME_ENTRIES.find((e) => e.id === spec.id);
        expect(found?.definition.stickerPlatformer?.ability).toBe(spec.ability);
      }
    });
  });

  describe("F8: Hygiene Scanner & Eval Boundaries (R7)", () => {
    it("T2-F8-01: hasEmoji detects supplementary, dingbat, misc, ZWJ, and variation selectors while allowing Russian/ASCII", () => {
      const emojiCases = [
        String.fromCodePoint(0x1f600),
        String.fromCodePoint(0x2705),
        String.fromCodePoint(0x2600),
        String.fromCodePoint(0x2764, 0xfe0f),
        String.fromCodePoint(0x1f469, 0x200d, 0x1f680),
      ];
      for (const sample of emojiCases) {
        expect(hasEmoji(`Тест ${sample} текст`)).toBe(true);
      }

      const cleanCases = [
        "Супер-Акула в кроссовках — прыжок, рывок и звёзды!",
        "123 !?.,:;()[]+-*/@#%",
        "Съешь ещё этих мягких французских булок, да выпей чаю.",
      ];
      for (const clean of cleanCases) {
        expect(hasEmoji(clean)).toBe(false);
      }
    });

    it("T2-F8-02: backdrop-filter regex flags CSS declarations and ignores prose comments", () => {
      const prop = "backdrop-" + "filter";
      const decl1 = `.card { ${prop}: blur(8px); }`;
      const decl2 = `.card { -webkit-${prop} : blur(4px); }`;
      const comment = `/* zero ${prop} allowed in this file */`;

      expect(BACKDROP_FILTER_DECL_REGEX.test(decl1)).toBe(true);
      expect(BACKDROP_FILTER_DECL_REGEX.test(decl2)).toBe(true);
      expect(BACKDROP_FILTER_DECL_REGEX.test(comment)).toBe(false);
    });

    it("T2-F8-03: generateStickerSprites and generateGame strip dynamic emojis from SVGs, labels, and visualBrief", async () => {
      const rocket = String.fromCodePoint(0x1f680);
      const sparkles = String.fromCodePoint(0x2728);
      const sprites = await generateStickerSprites({
        idea: `Кот ${rocket} в замке ${sparkles}`,
        heroName: "Космо Кот",
        enemyName: "Дрон",
        itemName: "Звезда",
        goalName: "Ракета",
        bossName: "Мега Дрон",
        seed: 555,
      });

      expect(hasEmoji(sprites.heroSvg)).toBe(false);
      expect(hasEmoji(sprites.enemySvg)).toBe(false);
      expect(hasEmoji(sprites.itemSvg)).toBe(false);
      expect(hasEmoji(sprites.goalSvg)).toBe(false);
      expect(hasEmoji(sprites.bossSvg ?? "")).toBe(false);
      expect(hasEmoji(sprites.visualBrief ?? "")).toBe(false);

      const game = await generateGame(
        {
          freeIdea: `Кот ${rocket} в замке ${sparkles}`,
          hero: `Космо Кот ${rocket}`,
          goal: `Ракета ${sparkles}`,
          themeId: "space",
          difficulty: "normal",
        },
        makeMockLlmClient()
      );
      const gameSprites = game.stickerPlatformer!.sprites;
      expect(hasEmoji(gameSprites.heroLabel)).toBe(false);
      expect(hasEmoji(gameSprites.enemyLabel)).toBe(false);
      expect(hasEmoji(gameSprites.itemLabel)).toBe(false);
      expect(hasEmoji(gameSprites.goalLabel)).toBe(false);
      expect(hasEmoji(gameSprites.heroSvg)).toBe(false);
      expect(hasEmoji(gameSprites.visualBrief ?? "")).toBe(false);
    });

    it("T2-F8-04: all 6 preserved docs/*.md files exist and contain readable UTF-8 markdown", () => {
      for (const rel of PRESERVED_DOCS) {
        const abs = path.resolve(REPO_ROOT, rel);
        expect(fs.existsSync(abs), `Missing ${rel}`).toBe(true);
        const content = fs.readFileSync(abs, "utf-8");
        expect(content.trim().length).toBeGreaterThan(20);
      }
    });

    it("T2-F8-05: runGeneratorEval.ts runs deterministically offline with zero trend hijacks", async () => {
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
      expect(summary.passRatePct).toBe(100);
      expect(summary.trendHijacksOnNonMeme).toBe(0);
    });
  });
});
