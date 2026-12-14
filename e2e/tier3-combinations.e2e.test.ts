import { describe, expect, it } from "vitest";
import {
  GameDefinitionSchema,
  SAMPLE_GAME_ENTRIES,
  STICKER_ABILITIES,
  STICKER_BIOMES,
  hasEmoji,
} from "@kids-game/shared";
import { buildStickerPlatformer } from "../backend/src/services/stickerPlatformerBuilder.ts";
import { validateAndRepairStickerPlatformer } from "../backend/src/services/stickerPlatformerValidator.ts";
import { generateGame } from "../backend/src/services/gameGenerator.ts";
import { reviseGame } from "../backend/src/services/gameReviser.ts";
import {
  advanceNextAct,
  createStickerWorld,
  stepStickerWorld,
} from "../frontend/src/engine/stickerEngine/physics.ts";
import { renderStickerWorld } from "../frontend/src/engine/stickerEngine/vectorRenderer.ts";
import {
  BACKDROP_FILTER_DECL_REGEX,
  IDLE_INPUT,
  SYSTEM_AUTHOR_ID,
  assertWorldHasNoNaN,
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
} from "./helpers/e2eHelpers.ts";

describe("Tier 3: Pairwise Cross-Feature Integration Tests", () => {
  it("T3-01 (F1 x F6): dash-bounce and Star Spin Dash inside generated Act 2/3 run/obby parkour", () => {
    for (const ability of ["dash", "double_jump"] as const) {
      let chosenAct = null;
      for (let s = 1; s < 40; s += 1) {
        const { act } = buildActFromBlueprint(
          {
            title: "Паркур с батутом",
            introLine: "Рывок на батут!",
            archetype: "run",
            biome: "sky",
            twist: "classic",
            enemyCount: 0,
            itemCount: 6,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
          { ability, actIndex: 1, seed: s * 31 }
        );
        if (act.platforms.some((p) => p.kind === "bounce")) {
          chosenAct = act;
          break;
        }
      }
      expect(chosenAct).not.toBeNull();

      // Test the real generated bounce pad geometry on a clean approach runway
      const pad = chosenAct!.platforms.find((p) => p.kind === "bounce")!;
      const sliceAct = makeSyntheticAct({
        ...chosenAct!,
        spawn: { x: 80, y: 360 },
        platforms: [
          { id: "approach", x: 0, y: 420, w: 230, h: 60, kind: "solid" },
          { ...pad, x: 240, y: 420 - pad.h },
          { id: "anchor", x: 420, y: 420, w: 220, h: 60, kind: "solid" },
        ],
      });
      const world = createStickerWorld(makeSyntheticGame({ ability, acts: [sliceAct, sliceAct, sliceAct] }));

      for (let i = 0; i < 10; i += 1) {
        stepStickerWorld(world, IDLE_INPUT, 0.016);
      }
      let bounceCount = 0;
      let bouncedVy = 0;
      for (let i = 0; i < 35; i += 1) {
        stepStickerWorld(
          world,
          { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 6 },
          0.016
        );
        if (world.sfxEvents.includes("bounce")) {
          bounceCount += 1;
          bouncedVy = world.player.vy;
        }
      }
      expect(bounceCount).toBe(1);
      expect(bouncedVy).toBeLessThanOrEqual(-640);
    }
  });

  it("T3-02 (F1 x F5): dash-bounce inside trampoline_chaos across run, obby, tower achieves chaos bounce height", () => {
    for (const archetype of ["run", "obby", "tower"] as const) {
      const { game, act } = buildActFromBlueprint(
        {
          title: "Батутный хаос",
          introLine: "Прыгай высоко!",
          archetype,
          biome: "candy",
          twist: "trampoline_chaos",
          enemyCount: 0,
          itemCount: 6,
          hasBounce: true,
          hasMoving: false,
          hasCrumbling: false,
        },
        { ability: "dash", actIndex: 1, seed: 444 }
      );
      const chaosBounce = act.platforms.find((p) => p.kind === "bounce");
      expect(chaosBounce).toBeDefined();

      const sliceAct = makeSyntheticAct({
        twist: "trampoline_chaos",
        spawn: { x: 80, y: 360 },
        platforms: [
          {
            id: "base",
            x: 0,
            y: 420,
            w: 230,
            h: 60,
            kind: "solid",
          },
          { ...chaosBounce!, x: 240, y: 420 - Math.min(22, chaosBounce!.h) },
          {
            id: "anchor",
            x: 460,
            y: 420,
            w: 220,
            h: 60,
            kind: "solid",
          },
        ],
      });
      const world = createStickerWorld(
        makeSyntheticGame({
          ability: "dash",
          jumpPower: game.jumpPower,
          gravity: game.gravity,
          acts: [sliceAct, sliceAct, sliceAct],
        })
      );
      for (let i = 0; i < 10; i += 1) {
        stepStickerWorld(world, IDLE_INPUT, 0.016);
      }

      let bounceCount = 0;
      let peakUpwardVy = 0;
      for (let i = 0; i < 35; i += 1) {
        stepStickerWorld(
          world,
          { ...IDLE_INPUT, moveX: 1, abilityPressed: i === 5 },
          0.016
        );
        if (world.sfxEvents.includes("bounce")) {
          bounceCount += 1;
          peakUpwardVy = Math.min(peakUpwardVy, world.player.vy);
        }
      }
      expect(bounceCount).toBe(1);
      // trampoline_chaos desires 260px rise -> sqrt(2 * 1280 * 260) ~ 815 px/s
      expect(peakUpwardVy).toBeLessThanOrEqual(-720);
    }
  });

  it("T3-03 (F2 x F4): 8-biome rendering of all 5 boss arena variants (0..4) throws 0 errors and has 0 vertical pillars", () => {
    const biomes = STICKER_BIOMES;
    for (let v = 0; v < 5; v += 1) {
      const biome = biomes[v]!;
      const seeds = findSeedsCoveringModulo5(biome, 2);
      const { game, act } = buildActFromBlueprint(
        {
          title: `Босс ${biome}`,
          introLine: "Бой!",
          archetype: "boss",
          biome,
          enemyCount: 0,
          itemCount: 3,
          hasBounce: true,
          hasMoving: false,
          hasCrumbling: false,
          bossName: "Босс",
          bossPattern: "hop",
        },
        { seed: seeds[v as 0 | 1 | 2 | 3 | 4], actIndex: 2 }
      );
      expect(findBossVerticalPillars(act)).toEqual([]);

      const bossWorld = createStickerWorld({
        ...game,
        acts: [{ ...act, index: 0 }, game.acts[1]!, act],
      });
      const spy = createCanvasSpy({ throwOnFilter: true });
      expect(() => renderStickerWorld(spy.ctx, bossWorld, 800, 450)).not.toThrow();
      expect(spy.filterAccessed).toBe(false);
      expect(spy.nonFiniteArgs).toEqual([]);
    }
  });

  it("T3-04 (F2 x F7): 8-biome rendering of all 6 SAMPLE_GAME_ENTRIES across all 3 acts", () => {
    for (const entry of SAMPLE_GAME_ENTRIES) {
      const sp = entry.definition.stickerPlatformer!;
      let world = createStickerWorld(sp);
      for (let actIdx = 0; actIdx < 3; actIdx += 1) {
        for (const camX of [0, Math.max(0, world.act.worldWidth - 800)]) {
          world.cameraX = camX;
          const spy = createCanvasSpy({ throwOnFilter: true });
          expect(() => renderStickerWorld(spy.ctx, world, 800, 450)).not.toThrow();
          expect(spy.filterAccessed).toBe(false);
          expect(spy.nonFiniteArgs).toEqual([]);
          for (const txt of spy.texts) {
            expect(hasEmoji(txt), `Rendered emoji text "${txt}" in ${entry.id}`).toBe(false);
          }
        }
        if (actIdx < 2) {
          world = advanceNextAct(world);
        }
      }
    }
  });

  it("T3-05 (F3 x F6): generate -> reviseGame (tower + dash + candy) preserves mandatory parkour and zero stacked columns", async () => {
    const v1 = await generateGame(
      { freeIdea: "Пингвин на льду", themeId: "custom", difficulty: "normal" },
      makeMockLlmClient()
    );
    const rev = await reviseGame(
      v1,
      { instruction: "Добавь башню, рывок и конфетный мир" },
      makeMockLlmClient()
    );
    const sp = rev.definition.stickerPlatformer!;
    const { report } = validateAndRepairStickerPlatformer(sp);
    expect(report.ok).toBe(true);
    for (const act of sp.acts) {
      expect(findVerticalColumnStacks(act.platforms)).toEqual([]);
      if (act.index >= 1 && act.archetype !== "boss") {
        expect(hasMandatoryParkour(act)).toBe(true);
        expect(canReachGoalByFlatWalking(act, sp, 500)).toBe(false);
      }
    }
  });

  it("T3-06 (F3 x F4): reviseGame targeting boss act keeps 0 vertical pillars and valid reachability", async () => {
    const v1 = await generateGame(
      { freeIdea: "Рыцарь в каменном замке", themeId: "pirates", difficulty: "normal" },
      makeMockLlmClient()
    );
    const rev = await reviseGame(
      v1,
      { instruction: "Сделай стреляющего босса в космосе" },
      makeMockLlmClient()
    );
    const sp = rev.definition.stickerPlatformer!;
    const { report } = validateAndRepairStickerPlatformer(sp);
    expect(report.ok).toBe(true);
    for (const act of sp.acts) {
      expect(findVerticalColumnStacks(act.platforms)).toEqual([]);
      if (act.archetype === "boss") {
        expect(findBossVerticalPillars(act)).toEqual([]);
        expect(act.boss?.hp).toBe(8);
      }
    }
  });

  it("T3-07 (F4 x F6): 3-act progression pairs Act 2 mandatory parkour with Act 3 no-pillar boss arena across all 3 abilities", () => {
    for (const ability of STICKER_ABILITIES) {
      const bp = makeMinimalBlueprint({
        ability,
        acts: [
          {
            title: "Разминка",
            introLine: "Старт!",
            archetype: "run",
            biome: "sky",
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
          },
          {
            title: "Испытание",
            introLine: "Паркур!",
            archetype: "obby",
            biome: "forest",
            enemyCount: 3,
            itemCount: 8,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: true,
            hasBreakables: true,
          },
          {
            title: "Босс",
            introLine: "Финальный бой!",
            archetype: "boss",
            biome: "castle",
            enemyCount: 0,
            itemCount: 3,
            hasBounce: true,
            hasMoving: false,
            hasCrumbling: false,
            bossName: "Страж",
            bossPattern: "charge",
          },
        ],
      });
      const built = buildStickerPlatformer(bp, makeMinimalSprites(), 1234);
      const { report } = validateAndRepairStickerPlatformer(built);
      expect(report.ok).toBe(true);
      expect(hasMandatoryParkour(built.acts[1]!)).toBe(true);
      expect(canReachGoalByFlatWalking(built.acts[1]!, built, 600)).toBe(false);
      expect(findBossVerticalPillars(built.acts[2]!)).toEqual([]);
    }
  });

  it("T3-08 (F5 x F6): both normal and trampoline_chaos Acts 2-3 preserve mandatory parkour while balancing bounce counts", () => {
    let normalBounces = 0;
    let chaosBounces = 0;
    for (let i = 0; i < 6; i += 1) {
      const seed = 7000 + i * 17;
      const normal = buildActFromBlueprint(
        {
          title: "Обычный паркур",
          introLine: "Прыгай!",
          archetype: "obby",
          biome: "desert",
          twist: "classic",
          enemyCount: 2,
          itemCount: 8,
          hasBounce: true,
          hasMoving: true,
          hasCrumbling: false,
          hasBreakables: true,
        },
        { seed, actIndex: 1 }
      );
      const chaos = buildActFromBlueprint(
        {
          title: "Батутный паркур",
          introLine: "Прыгай высоко!",
          archetype: "obby",
          biome: "desert",
          twist: "trampoline_chaos",
          enemyCount: 2,
          itemCount: 8,
          hasBounce: true,
          hasMoving: true,
          hasCrumbling: false,
          hasBreakables: true,
        },
        { seed, actIndex: 1 }
      );
      expect(hasMandatoryParkour(normal.act)).toBe(true);
      expect(hasMandatoryParkour(chaos.act)).toBe(true);
      expect(validateAndRepairStickerPlatformer(normal.game).report.ok).toBe(true);
      expect(validateAndRepairStickerPlatformer(chaos.game).report.ok).toBe(true);
      normalBounces += countPlatformsByKind(normal.act, "bounce");
      chaosBounces += countPlatformsByKind(chaos.act, "bounce");
    }
    expect(normalBounces / 6).toBeLessThanOrEqual(2.2);
    expect(chaosBounces / 6).toBeGreaterThan(normalBounces / 6 + 1.5);
  });

  it("T3-09 (F7 x F8): starter fixtures and SQLite starter rows pass zero-emoji, zero-backdrop-filter, zero-bridge, and zero-pillar audit", () => {
    for (const entry of SAMPLE_GAME_ENTRIES) {
      const json = JSON.stringify(entry.definition);
      expect(hasEmoji(json)).toBe(false);
      expect(BACKDROP_FILTER_DECL_REGEX.test(json)).toBe(false);
      const sp = entry.definition.stickerPlatformer!;
      for (const act of sp.acts) {
        expect(act.platforms.some((p) => p.id.includes("-bridge-"))).toBe(false);
        if (act.archetype === "boss") {
          expect(findBossVerticalPillars(act)).toEqual([]);
        }
      }
    }

    const db = openAppSqliteReadOnly();
    try {
      const rows = db
        .prepare("SELECT id, definition_json FROM games WHERE author_id = ?")
        .all(SYSTEM_AUTHOR_ID) as Array<{ id: string; definition_json: string }>;
      expect(rows).toHaveLength(6);
      for (const row of rows) {
        expect(hasEmoji(row.definition_json)).toBe(false);
        expect(BACKDROP_FILTER_DECL_REGEX.test(row.definition_json)).toBe(false);
        const def = GameDefinitionSchema.parse(JSON.parse(row.definition_json));
        for (const act of def.stickerPlatformer!.acts) {
          expect(act.platforms.some((p) => p.id.includes("-bridge-"))).toBe(false);
          if (act.archetype === "boss") {
            expect(findBossVerticalPillars(act)).toEqual([]);
          }
        }
      }
    } finally {
      db.close();
    }
  });

  it("T3-10 (F3 x F5): reviseGame toggling add-trampolines then remove-trampolines preserves reachability and 0 stacked columns", async () => {
    const v1 = await generateGame(
      { freeIdea: "Лисичка в волшебном лесу", themeId: "magic-forest", difficulty: "normal" },
      makeMockLlmClient()
    );
    const v2 = await reviseGame(
      v1,
      { instruction: "Добавь много батутов" },
      makeMockLlmClient()
    );
    const v2Bounces = v2.definition.stickerPlatformer!.acts.reduce(
      (sum, a) => sum + countPlatformsByKind(a, "bounce"),
      0
    );
    expect(v2Bounces).toBeGreaterThanOrEqual(4);
    expect(validateAndRepairStickerPlatformer(v2.definition.stickerPlatformer!).report.ok).toBe(true);
    for (const a of v2.definition.stickerPlatformer!.acts) {
      expect(findVerticalColumnStacks(a.platforms)).toEqual([]);
    }

    const v3 = await reviseGame(
      v2.definition,
      { instruction: "Убери батуты" },
      makeMockLlmClient()
    );
    const v3NonBossBounces = v3.definition.stickerPlatformer!.acts
      .filter((a) => a.archetype !== "boss")
      .reduce((sum, a) => sum + countPlatformsByKind(a, "bounce"), 0);
    const v3TotalBounces = v3.definition.stickerPlatformer!.acts.reduce(
      (sum, a) => sum + countPlatformsByKind(a, "bounce"),
      0
    );
    expect(v3NonBossBounces).toBe(0);
    expect(v3TotalBounces).toBeLessThan(v2Bounces);
    expect(validateAndRepairStickerPlatformer(v3.definition.stickerPlatformer!).report.ok).toBe(true);
    for (const a of v3.definition.stickerPlatformer!.acts) {
      expect(findVerticalColumnStacks(a.platforms)).toEqual([]);
    }
  });
});
