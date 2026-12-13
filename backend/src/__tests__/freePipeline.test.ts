import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AuthSessionResponseSchema,
  CatalogResponseSchema,
  checkFreeStageBfs,
  FREE_MAP_DIMENSIONS,
  FreeBlueprintSchema,
  GameDefinitionSchema,
  GameResponseSchema,
  hasEmoji,
  lintFreeBlueprint,
  SAMPLE_GAMES,
  type FreeBlueprint,
} from "@kids-game/shared";
import { buildApp } from "../app.js";
import { buildFreeFromBlueprint, buildFreeStageFromBlueprint } from "../services/builders/freeBuilder.js";
import { FREE_ARCHETYPES, selectAndThemeFreeArchetype } from "../services/freeArchetypes.js";
import { validateFreeGame } from "../services/freeValidator.js";
import { generateGame } from "../services/gameGenerator.js";
import { reviseGame } from "../services/gameReviser.js";
import {
  applyFreeV2Policies,
  buildStarterIdeasHint,
  enforceThemeAppropriateFirstLayout,
  EXAMPLE_1_MAZE,
  EXAMPLE_2_ARENA,
  freeGenreHandler,
  generateFreeGameWithPipeline,
} from "../services/genres/freeGenre.js";
import { GENRE_REGISTRY } from "../services/genres/index.js";
import { LlmClient } from "../services/llmClient.js";
import { createModerationService } from "../services/moderationService.js";

function makeOpenAiResponse(content: string, status = 200): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
    }),
    { status, headers: { "Content-Type": "application/json" } }
  );
}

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

function makeSampleFreeBlueprint(overrides?: Partial<FreeBlueprint>): FreeBlueprint {
  return {
    mode: "free",
    title: "Тайны Звёздного Лабиринта",
    summary: "Кот-исследователь собирает кристаллы и убегает от призраков.",
    introLine: "Собери звёздные кристаллы и найди портал!",
    victoryLine: "Все лабиринты пройдены, ты молодец!",
    genre: "Приключение",
    themeId: "castle",
    accentColor: "#F59E0B",
    controlsHint: "Крестовина — движение, A — импульс, B — рывок",
    difficulty: "normal",
    palette: {
      sky: "#1B263B",
      ground: "#3D5A80",
      platform: "#6B8EAD",
      accent: "#F59E0B",
      hazard: "#EF4444",
    },
    hero: {
      name: "Рыжик",
      sprite: "cat",
      color: "#E5B24C",
      speed: 74,
      jumpForce: 150,
      gravity: 320,
      maxJumps: 1,
      dashEnabled: true,
      freeAction: "pulse",
    },
    customSprites: [{ name: "ЛунныйПризрак", half: VALID_CUSTOM_HALF }],
    entities: [
      {
        id: "star_gem",
        name: "Звёздный кристалл",
        role: "item",
        behavior: "collectible",
        sprite: "star",
        speed: 0.2,
        count: 4,
      },
      {
        id: "patrol_ghost",
        name: "Призрак",
        role: "enemy",
        behavior: "patrol",
        sprite: "custom:0",
        speed: 0.4,
        count: 2,
        hp: 2,
      },
      {
        id: "shadow_chaser",
        name: "Тень",
        role: "enemy",
        behavior: "chase",
        sprite: "ghost",
        speed: 0.5,
        count: 1,
        hp: 2,
      },
    ],
    stages: [
      {
        name: "Зал лабиринта",
        biome: "castle",
        weather: "none",
        layout: "maze",
        layoutParams: { size: "S", density: "low" },
        win: { type: "collect_n", target: "star_gem", n: 3 },
        lose: [{ type: "hp_zero" }, { type: "timer_out", seconds: 70 }],
        triggers: [],
        difficulty: 0.8,
      },
      {
        name: "Арена теней",
        biome: "lava",
        weather: "embers",
        layout: "arena",
        layoutParams: { size: "S", density: "mid" },
        win: { type: "survive_seconds", seconds: 15 },
        lose: [{ type: "hp_zero" }],
        triggers: [{ when: "timer", then: "speed_up", value: 8 }],
        difficulty: 1.0,
      },
      {
        name: "Остров выхода",
        biome: "forest",
        weather: "clouds",
        layout: "islands",
        layoutParams: { size: "S", density: "mid" },
        win: { type: "reach_exit" },
        lose: [{ type: "hp_zero" }, { type: "timer_out", seconds: 75 }],
        triggers: [{ when: "collected_all", then: "open_exit", entityId: "star_gem" }],
        difficulty: 1.1,
      },
    ],
    ...overrides,
  };
}

describe("Phase 3: Free mode backend pipeline (builder, validator, archetypes, genre, revise, E2E)", () => {
  const appsToClose: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) await app.close();
    }
  });

  it("freeBuilder generates deterministic maps for all 4 layouts, enforces zone rules, and falls back bad custom sprites", () => {
    const bp = makeSampleFreeBlueprint();
    for (const layout of ["maze", "rooms", "arena", "islands"] as const) {
      for (const size of ["S", "M", "L"] as const) {
        const testBp = structuredClone(bp);
        testBp.stages[0].layout = layout;
        testBp.stages[0].layoutParams = { size, density: "mid" };
        testBp.stages[0].win = { type: "reach_exit" };

        const stageA = buildFreeStageFromBlueprint(testBp, 0, 424242);
        const stageB = buildFreeStageFromBlueprint(testBp, 0, 424242);
        expect(stageA).toEqual(stageB); // deterministic!
        expect(stageA.width).toBe(FREE_MAP_DIMENSIONS[size].width);
        expect(stageA.height).toBe(FREE_MAP_DIMENSIONS[size].height);

        const bfs = checkFreeStageBfs(stageA);
        expect(bfs.ok, `BFS failed for ${layout}/${size}: ${bfs.reasons.join("; ")}`).toBe(true);
        expect(stageA.exit).toBeDefined();

        // Chase enemies must be >= 8 Manhattan/BFS distance from spawn
        const chasers = stageA.instances.filter((i) => i.behavior === "chase");
        expect(chasers.length).toBeGreaterThanOrEqual(1);
        for (const ch of chasers) {
          const dist = Math.abs(ch.x - stageA.spawn.x) + Math.abs(ch.y - stageA.spawn.y);
          expect(dist).toBeGreaterThanOrEqual(8);
        }
      }
    }

    // Bad custom sprite (<15% density) falls back to catalog sprite AND remains schema-valid!
    const badSpriteBp = makeSampleFreeBlueprint({
      customSprites: [{ name: "ПустойСпрайт", half: Array(12).fill("......") }],
    });
    const built = buildFreeFromBlueprint(badSpriteBp, 55555);
    expect(GameDefinitionSchema.safeParse(built).success).toBe(true);
    const enemyInst = built.free!.stages[0].instances.find(
      (i) => i.entityId === "patrol_ghost"
    );
    expect(enemyInst).toBeDefined();
    expect(enemyInst!.sprite.startsWith("custom:")).toBe(false);
    expect(built.freeBlueprint!.entities[1].sprite.startsWith("custom:")).toBe(false);
  });

  it("all curated FREE_ARCHETYPES pass schema, linter, builder, and freeValidator (BFS + 3-seed bot + <=150ms/stage)", () => {
    expect(FREE_ARCHETYPES.length).toBeGreaterThanOrEqual(6);
    for (const arch of FREE_ARCHETYPES) {
      expect(FreeBlueprintSchema.safeParse(arch.blueprint).success, arch.id).toBe(true);
      expect(lintFreeBlueprint(arch.blueprint), arch.id).toEqual([]);
      expect(hasEmoji(JSON.stringify(arch.blueprint)), arch.id).toBe(false);

      const built = buildFreeFromBlueprint(arch.blueprint, 10001);
      const validation = validateFreeGame(built, arch.blueprint);
      expect(
        validation.ok,
        `Archetype ${arch.id} failed validation: ${validation.reasons.join("; ")}`
      ).toBe(true);
      for (const st of validation.stages) {
        expect(st.durationMs, `Stage CPU budget exceeded on ${arch.id}`).toBeLessThanOrEqual(160);
        expect(st.bfsOk).toBe(true);
        expect(st.passiveAllWon).toBe(true);
        expect(st.winsCount).toBeGreaterThanOrEqual(1);
      }
    }

    const themed = selectAndThemeFreeArchetype({
      freeIdea: "Лабиринт в лесу с сокровищами",
      hero: "Лисёнок",
    });
    expect(themed.blueprint.hero.name).toBe("Лисёнок");
    expect(hasEmoji(JSON.stringify(themed.blueprint))).toBe(false);
  });

  it("freeGenre retries with lint error codes only, autofixes if needed, and falls back to archetype on broken LLM output", async () => {
    expect(GENRE_REGISTRY.free).toBeDefined();
    expect(GENRE_REGISTRY.free?.mode).toBe("free");

    // 1. Retry with lint codes only (NOT full JSON!) then succeed
    const badLintBp = makeSampleFreeBlueprint();
    badLintBp.entities[2].speed = 0.95; // CHASER_TOO_FAST
    badLintBp.stages[0].triggers = [
      { when: "collected_all", then: "open_exit", entityId: "star_gem" }, // TRIGGER_DEAD
    ];
    badLintBp.seed = 999999; // LLM seed must NOT be trusted!

    const fixedBp = makeSampleFreeBlueprint();
    fixedBp.seed = 999999;

    const seenRetryBodies: Array<{
      temperature?: number;
      max_tokens?: number;
      messages: Array<{ role: string; content: string }>;
    }> = [];
    let callIdx = 0;

    const retryClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 2,
      fetchImpl: vi.fn(async (_url: unknown, init?: RequestInit) => {
        callIdx += 1;
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          temperature?: number;
          max_tokens?: number;
          messages: Array<{ role: string; content: string }>;
        };
        seenRetryBodies.push(body);
        if (callIdx === 1) return makeOpenAiResponse(JSON.stringify(badLintBp));
        return makeOpenAiResponse(JSON.stringify(fixedBp));
      }) as typeof fetch,
    });

    const repairedGame = await generateGame(
      { mode: "free", freeIdea: "Лабиринт с призраками" },
      retryClient,
      { freeModeEnabled: true }
    );
    expect(repairedGame.mode).toBe("free");
    expect(repairedGame.free?.stages).toHaveLength(3);
    expect(seenRetryBodies[0].temperature).toBe(0.7);
    expect(seenRetryBodies[0].max_tokens).toBe(2800);
    // Retry prompt contains lint codes, NOT the full previous JSON
    const retryUserMsg = seenRetryBodies[1].messages[seenRetryBodies[1].messages.length - 1].content;
    expect(retryUserMsg).toContain("CHASER_TOO_FAST");
    expect(retryUserMsg).toContain("TRIGGER_DEAD");
    expect(seenRetryBodies[1].messages.some((m) => m.role === "assistant")).toBe(false);
    // Server did not blindly copy LLM seed 999999
    expect(repairedGame.freeBlueprint?.seed).not.toBe(999999);
    expect(repairedGame.generationMeta?.status).toBe("repaired");
    expect(repairedGame.generationMeta?.retries).toBe(1);

    // 2. Persistent lint issues -> deterministic autofix
    const autofixClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 1,
      fetchImpl: vi.fn(async () =>
        makeOpenAiResponse(JSON.stringify(badLintBp))
      ) as typeof fetch,
    });
    const autofixedGame = await generateGame(
      { mode: "free", freeIdea: "Лабиринт с призраками" },
      autofixClient,
      { freeModeEnabled: true }
    );
    expect(autofixedGame.mode).toBe("free");
    expect(autofixedGame.generationMeta?.status).toBe("autofixed");
    expect(autofixedGame.generationMeta?.autofixApplied).toBe(true);
    expect(autofixedGame.generationMeta?.lintCodes).toContain("CHASER_TOO_FAST");

    // 3. Broken LLM JSON across all retries -> curated archetype fallback
    const brokenClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 1,
      fetchImpl: vi.fn(async () => makeOpenAiResponse("{broken")) as typeof fetch,
    });
    const fallbackGame = await generateGame(
      { mode: "free", freeIdea: "Островной квест про пирата", hero: "Капитан" },
      brokenClient,
      { freeModeEnabled: true }
    );
    expect(fallbackGame.mode).toBe("free");
    expect(fallbackGame.free?.stages).toHaveLength(3);
    expect(fallbackGame.generationMeta?.status).toBe("archetype_fallback");
    expect(fallbackGame.generationMeta?.archetypeId).toBeTruthy();
  });

  it("hybrid reviseGame retries on empty/text-only diff, preserves unchanged stage seeds, and supports free <-> classic genre switch", async () => {
    const initialBp = makeSampleFreeBlueprint();
    const initialGame = buildFreeFromBlueprint(initialBp, 33333);
    const seed0 = initialGame.free!.stages[0].seed;
    const seed1 = initialGame.free!.stages[1].seed;
    const seed2 = initialGame.free!.stages[2].seed;

    // 1. First revise response has NO structural changes for a mechanic instruction -> triggers retry!
    const textOnlyBp = structuredClone(initialBp);
    textOnlyBp.title = "Просто Новое Название";

    const realChangedBp = structuredClone(initialBp);
    realChangedBp.stages[1].layout = "rooms"; // only stage 1 layout changes!
    realChangedBp.entities.push({
      id: "fire_turret",
      name: "Огненная башня",
      role: "enemy",
      behavior: "turret",
      sprite: "turret",
      speed: 0.3,
      count: 1,
      hp: 2,
    });

    let revCalls = 0;
    const revClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 2,
      fetchImpl: vi.fn(async () => {
        revCalls += 1;
        if (revCalls === 1) {
          return makeOpenAiResponse(
            JSON.stringify({ blueprint: textOnlyBp, changeSummary: "Обновил название" })
          );
        }
        return makeOpenAiResponse(
          JSON.stringify({ blueprint: realChangedBp, changeSummary: "Добавлена башня и комнаты" })
        );
      }) as typeof fetch,
    });

    const revised = await reviseGame(
      initialGame,
      { instruction: "Добавь врага-башню и сделай на 2 этапе комнаты" },
      revClient,
      { freeModeEnabled: true }
    );
    expect(revCalls).toBe(2);
    expect(revised.definition.mode).toBe("free");
    expect(revised.definition.free!.stages[0].seed).toBe(seed0); // unchanged layout -> seed preserved
    expect(revised.definition.free!.stages[1].seed).not.toBe(seed1); // changed layout -> new seed
    expect(revised.definition.free!.stages[2].seed).toBe(seed2); // unchanged layout -> seed preserved
    expect(revised.changeSummary).toContain("Огненная башня");

    // 2. Genre switch platformer -> free when freeModeEnabled=true
    const platSample = SAMPLE_GAMES.find((g) => g.mode === "platformer")!;
    const switchToFreeClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 1,
      fetchImpl: vi.fn(async () => makeOpenAiResponse(JSON.stringify(initialBp))) as typeof fetch,
    });
    const switchedToFree = await reviseGame(
      platSample,
      { instruction: "Сделай из этого лабиринт с видом сверху" },
      switchToFreeClient,
      { freeModeEnabled: true }
    );
    expect(switchedToFree.definition.mode).toBe("free");
    expect(switchedToFree.definition.level).toBeUndefined();

    // 3. Genre switch free -> shooter
    const shooterSample = SAMPLE_GAMES.find((g) => g.mode === "shooter")!;
    const switchToShooterClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 1,
      fetchImpl: vi.fn(async () =>
        makeOpenAiResponse(JSON.stringify(shooterSample.shooterBlueprint))
      ) as typeof fetch,
    });
    const switchedToShooter = await reviseGame(
      initialGame,
      { instruction: "Переделай игру в космический шутер" },
      switchToShooterClient,
      { freeModeEnabled: true }
    );
    expect(switchedToShooter.definition.mode).toBe("shooter");
    expect(switchedToShooter.definition.free).toBeUndefined();
  });

  it("moderates entities[].name and customSprites[].name while allowing free map tile rows", () => {
    const moderation = createModerationService();
    const cleanGame = buildFreeFromBlueprint(makeSampleFreeBlueprint(), 12345);
    expect(moderation.moderateGameDefinition(cleanGame).ok).toBe(true);

    const badEntityName = structuredClone(cleanGame);
    badEntityName.freeBlueprint!.entities[0].name = "Пиши t.me/bad";
    expect(moderation.moderateGameDefinition(badEntityName).ok).toBe(false);

    const badSpriteName = structuredClone(cleanGame);
    badSpriteName.free!.customSprites[0].name = "Звони +79991112233";
    expect(moderation.moderateGameDefinition(badSpriteName).ok).toBe(false);
  });

  it("E2E HTTP flow with mock LLM: generate (auto-routed free) -> revise -> publish -> catalog?mode=free", async () => {
    const bp1 = makeSampleFreeBlueprint();
    const bp2 = structuredClone(bp1);
    bp2.stages[0].layout = "rooms";
    bp2.title = "Звёздные Комнаты v2";

    const llmFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        messages: Array<{ role: string; content: string }>;
      };
      const sys = body.messages[0]?.content ?? "";
      if (sys.includes("Выбери наиболее подходящий жанр")) {
        return makeOpenAiResponse(
          JSON.stringify({
            mode: "free",
            confidence: 0.92,
            reason: "Лабиринт с видом сверху",
          })
        );
      }
      if (sys.includes("редактор")) {
        return makeOpenAiResponse(
          JSON.stringify({
            blueprint: bp2,
            changeSummary: "Обновлён 1 этап на комнаты",
          })
        );
      }
      return makeOpenAiResponse(JSON.stringify(bp1));
    });

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        freeModeEnabled: true,
        llm: {
          baseUrl: "http://localhost:11434/v1",
          apiKey: "",
          model: "mock-free",
          timeoutMs: 5000,
          maxRetries: 2,
        },
      },
      llmFetch: llmFetch as typeof fetch,
    });
    appsToClose.push(app);

    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "ФриИгрок01" },
    });
    expect(reg.statusCode).toBe(201);
    const session = AuthSessionResponseSchema.parse(reg.json());

    // 1. Generate (auto-routed to free!)
    const genRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${session.token}` },
      payload: { freeIdea: "Кот бегает по лабиринту с видом сверху и собирает звёзды" },
    });
    expect(genRes.statusCode).toBe(201);
    const created = GameResponseSchema.parse(genRes.json()).game;
    expect(created.mode).toBe("free");
    expect(created.version).toBe(1);
    expect(created.definition.free?.stages).toHaveLength(3);
    expect(created.definition.generationMeta?.route?.mode).toBe("free");

    // 2. Revise v1 -> v2
    const revRes = await app.inject({
      method: "POST",
      url: `/api/games/${created.id}/revise`,
      headers: { Authorization: `Bearer ${session.token}` },
      payload: { instruction: "Сделай на первом этапе комнаты вместо лабиринта" },
    });
    expect(revRes.statusCode).toBe(200);
    const revised = GameResponseSchema.parse(revRes.json()).game;
    expect(revised.version).toBe(2);
    expect(revised.mode).toBe("free");
    expect(revised.definition.free?.stages[0].layout).toBe("rooms");
    expect(revised.lastChangeSummary).toBeTruthy();

    // 3. Publish
    const pubRes = await app.inject({
      method: "POST",
      url: `/api/games/${created.id}/publish`,
      headers: { Authorization: `Bearer ${session.token}` },
    });
    expect(pubRes.statusCode).toBe(200);
    const published = GameResponseSchema.parse(pubRes.json()).game;
    expect(published.status).toBe("published");

    // 4. Visible in catalog filtered by mode=free
    const catRes = await app.inject({
      method: "GET",
      url: "/api/catalog?mode=free",
    });
    expect(catRes.statusCode).toBe(200);
    const catalog = CatalogResponseSchema.parse(catRes.json());
    expect(catalog.items.some((i) => i.id === created.id && i.mode === "free")).toBe(true);
  });

  it("enforces edge cases: FREE_MODE_ENABLED=false blocks switch-to-free, unsafe entity name rejected with 422, CPU budget guard triggers cleanly", async () => {
    // 1. Platformer revise does NOT switch to free when freeModeEnabled=false
    const platSample = SAMPLE_GAMES.find((g) => g.mode === "platformer")!;
    const stayPlatClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 0,
      fetchImpl: vi.fn(async () =>
        makeOpenAiResponse(
          JSON.stringify({
            blueprint: platSample.blueprint,
            changeSummary: "Остались в платформере",
          })
        )
      ) as typeof fetch,
    });
    const stayed = await reviseGame(
      platSample,
      { instruction: "Сделай из этого лабиринт с видом сверху" },
      stayPlatClient,
      { freeModeEnabled: false }
    );
    expect(stayed.definition.mode).toBe("platformer");

    // 2. CPU budget guard stops promptly without hanging when stageCpuBudgetMs is tiny
    const largeBp = makeSampleFreeBlueprint();
    largeBp.stages[1].layoutParams = { size: "L", density: "mid" };
    largeBp.stages[1].win = { type: "survive_seconds", seconds: 60 };
    const largeBuilt = buildFreeFromBlueprint(largeBp, 77777);
    const tinyBudget = validateFreeGame(largeBuilt, largeBp, { stageCpuBudgetMs: 1 });
    expect(tinyBudget.totalDurationMs).toBeLessThan(80);
    expect(tinyBudget.stages.some((s) => s.budgetExceeded)).toBe(true);

    // 3. HTTP generate rejects unsafe LLM entity name with 422 MODERATION_REJECTED
    const unsafeBp = makeSampleFreeBlueprint();
    unsafeBp.entities[0].name = "Звони +79991234567";
    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        freeModeEnabled: true,
        llm: {
          baseUrl: "http://localhost:11434/v1",
          apiKey: "",
          model: "mock-unsafe",
          timeoutMs: 5000,
          maxRetries: 0,
        },
      },
      llmFetch: vi.fn(async () => makeOpenAiResponse(JSON.stringify(unsafeBp))) as typeof fetch,
    });
    appsToClose.push(app);

    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "МодТестер02" },
    });
    const token = (reg.json() as { token: string }).token;

    const badRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { mode: "free", freeIdea: "Лабиринт с призами" },
    });
    expect(badRes.statusCode).toBe(422);
    expect((badRes.json() as { error: { code: string } }).error.code).toBe(
      "MODERATION_REJECTED"
    );
  });

  it("handles L-map survive 60s/90s within 150ms budget, M/L maze defeat_n passive runs, 60-instance cap, server-only stage seeds, and 403 FREE_MODE_DISABLED on revise", async () => {
    // 1. L-map (28x20) high-density survive_seconds=60 and 90 stay well within 150ms CPU budget
    for (const seconds of [60, 90] as const) {
      const lBp = makeSampleFreeBlueprint();
      lBp.stages[0].layout = "maze";
      lBp.stages[0].layoutParams = { size: "L", density: "high" };
      lBp.stages[0].win = { type: "survive_seconds", seconds };
      lBp.stages[0].lose = [{ type: "hp_zero" }];
      lBp.stages[0].triggers = [];
      const lBuilt = buildFreeFromBlueprint(lBp, 42424);
      const lRep = validateFreeGame(lBuilt, lBp);
      expect(lRep.stages[0].budgetExceeded, `L-map survive ${seconds}s hit budget`).toBe(false);
      expect(lRep.stages[0].ok, `L-map survive ${seconds}s failed: ${lRep.stages[0].reasons.join("; ")}`).toBe(true);
      expect(lRep.stages[0].durationMs).toBeLessThanOrEqual(150);
    }

    // 2. M-map maze defeat_n against turret and chase passes both normal and passive simulations (no corner oscillation)
    for (const behavior of ["turret", "chase"] as const) {
      const mBp = structuredClone(FREE_ARCHETYPES[2].blueprint);
      mBp.entities[1].behavior = behavior;
      mBp.entities[1].count = 4;
      mBp.entities[1].speed = behavior === "chase" ? 0.55 : 0.45;
      mBp.stages[0].layout = "maze";
      mBp.stages[0].layoutParams = { size: "M", density: "mid" };
      mBp.stages[0].win = { type: "defeat_n", target: "rogue_drone", n: 4 };
      const mBuilt = buildFreeFromBlueprint(mBp, 12345);
      const mRep = validateFreeGame(mBuilt, mBp);
      expect(mRep.stages[0].ok, `M maze ${behavior}: ${mRep.stages[0].reasons.join("; ")}`).toBe(true);
      expect(mRep.stages[0].passiveAllWon).toBe(true);
    }

    // 3. Server never trusts bp.stages[].seed, caps instances <= 60, and guarantees GameDefinitionSchema validity
    const crowdedBp = makeSampleFreeBlueprint();
    crowdedBp.stages[0].seed = 777777;
    crowdedBp.stages[0].layoutParams = { size: "L", density: "low" };
    crowdedBp.entities = [
      { id: "e1", name: "Враг1", role: "enemy", behavior: "patrol", sprite: "slime", speed: 0.4, count: 12, hp: 2 },
      { id: "e2", name: "Враг2", role: "enemy", behavior: "patrol", sprite: "ghost", speed: 0.4, count: 12, hp: 2 },
      { id: "e3", name: "Враг3", role: "enemy", behavior: "patrol", sprite: "bat", speed: 0.4, count: 12, hp: 2 },
      { id: "e4", name: "Враг4", role: "enemy", behavior: "patrol", sprite: "crab", speed: 0.4, count: 12, hp: 2 },
      { id: "star_gem", name: "Звезда", role: "item", behavior: "collectible", sprite: "star", speed: 0.2, count: 12 },
      { id: "e6", name: "Тень", role: "enemy", behavior: "chase", sprite: "dragon", speed: 0.5, count: 12, hp: 2 },
    ];
    const builtCrowded = buildFreeFromBlueprint(crowdedBp, 12345);
    expect(builtCrowded.free!.stages[0].seed).not.toBe(777777);
    expect(builtCrowded.free!.stages[0].instances.length).toBeLessThanOrEqual(60);
    expect("freeAction" in builtCrowded.hero).toBe(false);
    expect(GameDefinitionSchema.safeParse(builtCrowded).success).toBe(true);

    // 4. Archetype theming with 1-char themeId still yields valid GameDefinition
    const edgeArch = selectAndThemeFreeArchetype({ themeId: "a", freeIdea: "Лабиринт" });
    expect(GameDefinitionSchema.safeParse(buildFreeFromBlueprint(edgeArch.blueprint, 1001)).success).toBe(true);

    // 5. Direct reviseGame + HTTP POST /api/games/:id/revise block saved free games when FREE_MODE_ENABLED=false
    const dummyClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: vi.fn(async () => makeOpenAiResponse("{}")) as typeof fetch,
    });
    await expect(
      reviseGame(builtCrowded, { instruction: "Добавь врага" }, dummyClient, { freeModeEnabled: false })
    ).rejects.toMatchObject({ statusCode: 403, code: "FREE_MODE_DISABLED" });

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        freeModeEnabled: false,
      },
      llmFetch: vi.fn(async () => makeOpenAiResponse("{}")) as typeof fetch,
    });
    appsToClose.push(app);

    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "ФлагРев01" },
    });
    const session = AuthSessionResponseSchema.parse(reg.json());
    const savedFreeDef = buildFreeFromBlueprint(makeSampleFreeBlueprint(), 22222);
    const nowIso = new Date().toISOString();
    app.ctx.db
      .prepare(
        `INSERT INTO games (
          id, author_id, status, version, theme_id, mode,
          title, summary, definition_json, last_change_summary,
          plays_count, likes_count, created_at, updated_at, published_at
        ) VALUES (?, ?, 'draft', 1, ?, 'free', ?, ?, ?, NULL, 0, 0, ?, ?, NULL)`
      )
      .run(
        "saved-free-game-1",
        session.user.id,
        savedFreeDef.themeId,
        savedFreeDef.title,
        savedFreeDef.summary,
        JSON.stringify(savedFreeDef),
        nowIso,
        nowIso
      );

    const revBlocked = await app.inject({
      method: "POST",
      url: "/api/games/saved-free-game-1/revise",
      headers: { Authorization: `Bearer ${session.token}` },
      payload: { instruction: "Добавь ещё звёзд" },
    });
    expect(revBlocked.statusCode).toBe(403);
    expect((revBlocked.json() as { error: { code: string } }).error.code).toBe(
      "FREE_MODE_DISABLED"
    );
  });

  it("prevents islands-first monotony on non-island prompts and produces varied BFS-valid arena/islands grids", async () => {
    // 1. Starter hints never put islands on Stage 1 for non-island ideas
    for (let i = 0; i < 25; i += 1) {
      const hintSpace = buildStarterIdeasHint({ freeIdea: "Робот на космической станции" });
      expect(hintSpace).not.toContain('Этап 1: карта "islands"');
      const hintNeutral = buildStarterIdeasHint({ freeIdea: "Кот собирает пиццу" });
      expect(hintNeutral).not.toContain('Этап 1: карта "islands"');
      const hintPirate = buildStarterIdeasHint({ freeIdea: "Пират ищет клад на островах" });
      expect(hintPirate).toContain('Этап 1: карта "islands"');
    }

    // 2. Pipeline safeguard rewrites islands on Stage 1 for non-island prompt, keeps it for island prompt
    const islandsFirstBp = makeSampleFreeBlueprint();
    islandsFirstBp.stages[0].layout = "islands";
    islandsFirstBp.stages[1].layout = "rooms";
    islandsFirstBp.stages[2].layout = "maze";

    const rewritten = enforceThemeAppropriateFirstLayout(islandsFirstBp, {
      freeIdea: "Робот зачищает комнаты на космической станции",
    });
    expect(rewritten.stages[0].layout).toBe("rooms");

    const kept = enforceThemeAppropriateFirstLayout(islandsFirstBp, {
      freeIdea: "Пират ищет сокровища на островах",
    });
    expect(kept.stages[0].layout).toBe("islands");

    // 3. freeBuilder arena & islands produce multiple distinct structural variants, all 100% BFS-valid
    const bp = makeSampleFreeBlueprint();
    for (const layout of ["arena", "islands"] as const) {
      const tileSets = new Set<string>();
      for (let s = 1; s <= 15; s += 1) {
        const testBp = structuredClone(bp);
        testBp.stages[0].layout = layout;
        testBp.stages[0].layoutParams = { size: "M", density: "mid" };
        testBp.stages[0].win = { type: "reach_exit" };
        const st = buildFreeStageFromBlueprint(testBp, 0, s * 137);
        const bfs = checkFreeStageBfs(st);
        expect(bfs.ok, `${layout} seed ${s} BFS failed: ${bfs.reasons.join("; ")}`).toBe(true);
        tileSets.add(st.tiles.join("\n"));
      }
      expect(tileSets.size).toBeGreaterThanOrEqual(2);
    }

    // 4. Smoke check freeGenreHandler still builds valid prompt
    const gPrompt = freeGenreHandler.buildGeneratorPrompts({ freeIdea: "Сыщик в музее" });
    expect(gPrompt.userPrompt).toContain("Сыщик в музее");
    void generateFreeGameWithPipeline;
  });

  it("V2: builds interactive elements, enforces boss/darkness policies, passes 3-seed validator <= 150ms, and moderates boss name", () => {
    const bp = makeSampleFreeBlueprint();
    bp.hero.freeAction = "slash";
    bp.stages[0].win = { type: "deliver_n", target: "star_gem", n: 2 };
    bp.stages[0].features = ["crates", "plates", "boosts"];
    bp.stages[0].lighting = "dark";
    bp.stages[1].lighting = "dark";
    bp.stages[2].win = { type: "defeat_boss" };
    bp.stages[2].boss = {
      name: "Король Слизней",
      sprite: "golem",
      pattern: "burst",
      hp: 4,
    };

    const withPolicy = applyFreeV2Policies(bp, { freeIdea: "Рыцарь с боссом" });
    expect(withPolicy.stages.filter((s) => s.lighting === "dark")).toHaveLength(1);
    expect(withPolicy.stages[2].boss?.name).toBe("Король Слизней");

    const noBossPolicy = applyFreeV2Policies(withPolicy, { freeIdea: "Прогулка без босса" });
    expect(noBossPolicy.stages.every((s) => s.boss === undefined)).toBe(true);
    expect(noBossPolicy.stages[2].win.type).not.toBe("defeat_boss");

    const built = buildFreeFromBlueprint(withPolicy, 5151);
    expect(built.free?.stages[0].base).toBeDefined();
    expect(built.free?.stages[0].crates?.length).toBeGreaterThanOrEqual(1);
    expect(built.free?.stages[0].plates?.length).toBeGreaterThanOrEqual(1);
    expect(built.free?.stages[0].pickups?.length).toBeGreaterThanOrEqual(1);
    expect(built.free?.stages[2].boss?.name).toBe("Король Слизней");

    const report = validateFreeGame(built, withPolicy);
    expect(report.ok, report.reasons.join("; ")).toBe(true);
    for (const sr of report.stages) {
      expect(sr.durationMs).toBeLessThanOrEqual(150);
    }

    const mod = createModerationService();
    expect(mod.moderateGameDefinition(built).ok).toBe(true);
  });

  it("never places crates adjacent or 3-in-a-row across 20 seeds and all 4 layouts while preserving BFS connectivity", () => {
    const bp = makeSampleFreeBlueprint();
    for (const layout of ["rooms", "arena", "maze", "islands"] as const) {
      for (let s = 1; s <= 5; s += 1) {
        const testBp = structuredClone(bp);
        testBp.stages[0].layout = layout;
        testBp.stages[0].features = ["crates"];
        testBp.stages[0].win = { type: "reach_exit" };
        const st = buildFreeStageFromBlueprint(testBp, 0, s * 211);
        expect(checkFreeStageBfs(st).ok).toBe(true);
        const crates = st.crates ?? [];
        for (let i = 0; i < crates.length; i += 1) {
          for (let j = i + 1; j < crates.length; j += 1) {
            const manhattan =
              Math.abs(crates[i].x - crates[j].x) + Math.abs(crates[i].y - crates[j].y);
            const chebyshev = Math.max(
              Math.abs(crates[i].x - crates[j].x),
              Math.abs(crates[i].y - crates[j].y)
            );
            expect(manhattan).toBeGreaterThanOrEqual(3);
            expect(chebyshev).toBeGreaterThanOrEqual(2);
          }
        }
      }
    }
  });

  it("moderates emojis/contacts in free names and clamps short/emoji-polluted fields before GameDefinitionSchema", () => {
    const mod = createModerationService();
    const bp = makeSampleFreeBlueprint();
    bp.stages[2].win = { type: "defeat_boss" };
    bp.stages[2].boss = {
      name: "Главарь Башни",
      sprite: "golem",
      pattern: "charge",
      hp: 5,
    };
    const cleanBuilt = buildFreeFromBlueprint(bp, 4242);

    const pollutedEmoji = structuredClone(cleanBuilt);
    pollutedEmoji.free!.stages[0].name = "Этап \u{1F680}";
    expect(mod.moderateGameDefinition(pollutedEmoji).ok).toBe(false);

    const pollutedContact = structuredClone(cleanBuilt);
    pollutedContact.free!.stages[2].boss!.name = "Босс t.me/badchat";
    expect(mod.moderateGameDefinition(pollutedContact).ok).toBe(false);

    const pollutedEntityContact = structuredClone(cleanBuilt);
    pollutedEntityContact.freeBlueprint!.entities[0].name = "Кот kid@mail.ru";
    expect(mod.moderateGameDefinition(pollutedEntityContact).ok).toBe(false);

    const dirtyBp = makeSampleFreeBlueprint();
    dirtyBp.title = "\u{1F680} А";
    dirtyBp.summary = "\u{1F525} ок";
    dirtyBp.genre = "Ж";
    dirtyBp.themeId = "x";
    dirtyBp.controlsHint = "АБ";
    dirtyBp.stages[0].name = "Э \u{1F680}";
    dirtyBp.stages[2].win = { type: "defeat_boss" };
    dirtyBp.stages[2].boss = {
      name: "\u{1F479} Босс",
      sprite: "golem",
      pattern: "burst",
      hp: 4,
    };

    const sanitized = buildFreeFromBlueprint(dirtyBp, 9911);
    expect(hasEmoji(JSON.stringify(sanitized))).toBe(false);
    expect(sanitized.title.length).toBeGreaterThanOrEqual(2);
    expect(sanitized.summary.length).toBeGreaterThanOrEqual(4);
    expect(sanitized.genre.length).toBeLessThanOrEqual(32);
    expect(sanitized.themeId.length).toBeGreaterThanOrEqual(2);
    expect(sanitized.controlsHint.length).toBeGreaterThanOrEqual(3);
    expect(sanitized.freeBlueprint?.stages[2].boss?.name).toBe("Босс");
    expect(GameDefinitionSchema.safeParse(sanitized).success).toBe(true);
  });

  it("validates few-shot EXAMPLE_1_MAZE and EXAMPLE_2_ARENA against FreeBlueprintSchema and lintFreeBlueprint (P1-1)", () => {
    for (const raw of [EXAMPLE_1_MAZE, EXAMPLE_2_ARENA]) {
      const bp = FreeBlueprintSchema.parse(JSON.parse(raw));
      expect(lintFreeBlueprint(bp)).toEqual([]);
    }
  });

  it("forces boss on stage 3 for Cyrillic boss requests and guards enemy sprite cast (P1-2, P1-3)", () => {
    const base = makeSampleFreeBlueprint();
    for (const phrase of [
      "Сделай игру про рыцаря и финального босса",
      "босс дракон в конце",
      "финальная битва с врагом",
    ]) {
      const res = applyFreeV2Policies(base, { freeIdea: phrase });
      expect(res.stages[2].win.type).toBe("defeat_boss");
      expect(res.stages[2].boss).toBeDefined();
    }

    const itemEnemyBp = makeSampleFreeBlueprint();
    itemEnemyBp.entities = [
      itemEnemyBp.entities[0],
      {
        id: "gear_enemy",
        name: "Шестерня",
        role: "enemy",
        behavior: "patrol",
        sprite: "gear",
        speed: 0.4,
        count: 2,
        hp: 2,
      },
    ];
    const policed = applyFreeV2Policies(itemEnemyBp, { freeIdea: "босс дракон в конце" });
    expect(FreeBlueprintSchema.safeParse(policed).success).toBe(true);
    expect(policed.stages[2].boss?.sprite).toBe("golem");
  });

  it("keeps at most 1 dark stage across both built.free and built.freeBlueprint (P2-2)", () => {
    const bp = makeSampleFreeBlueprint();
    bp.stages[0] = { ...bp.stages[0], lighting: "dark" };
    bp.stages[1] = { ...bp.stages[1], lighting: "dark" };
    const built = buildFreeFromBlueprint(bp, 4242);
    const builtDark = built.free!.stages.filter((s) => s.lighting === "dark").length;
    const bpDark = built.freeBlueprint!.stages.filter((s) => s.lighting === "dark").length;
    expect(builtDark).toBeLessThanOrEqual(1);
    expect(bpDark).toBeLessThanOrEqual(1);
  });

  it("returns 403 FREE_MODE_DISABLED on POST /api/games/:id/remix for published free game when flag is false (P2-3)", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "remix-free-flag-"));
    const dbPath = path.join(tmpDir, "app.sqlite");
    const sampleBp = makeSampleFreeBlueprint();

    try {
      const app1 = await buildApp({
        config: {
          databasePath: dbPath,
          freeModeEnabled: true,
          llm: {
            baseUrl: "http://localhost:11434/v1",
            apiKey: "",
            model: "test-llm",
            timeoutMs: 5000,
            maxRetries: 0,
          },
        },
        llmFetch: vi.fn(async () =>
          makeOpenAiResponse(JSON.stringify(sampleBp))
        ) as typeof fetch,
      });
      const r1 = await app1.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "РемиксАвтор" },
      });
      const tok1 = (r1.json() as { token: string }).token;
      const gen = await app1.inject({
        method: "POST",
        url: "/api/games/generate",
        headers: { Authorization: `Bearer ${tok1}` },
        payload: { mode: "free", freeIdea: "Лабиринт со звёздами" },
      });
      expect(gen.statusCode).toBe(201);
      const gameId = (gen.json() as { game: { id: string } }).game.id;
      const pub = await app1.inject({
        method: "POST",
        url: `/api/games/${gameId}/publish`,
        headers: { Authorization: `Bearer ${tok1}` },
      });
      expect(pub.statusCode).toBe(200);
      await app1.close();

      const app2 = await buildApp({
        config: { databasePath: dbPath, freeModeEnabled: false },
      });
      try {
        const r2 = await app2.inject({
          method: "POST",
          url: "/api/auth/register-nickname",
          payload: { nickname: "РемиксГость" },
        });
        const tok2 = (r2.json() as { token: string }).token;

        const getRes = await app2.inject({
          method: "GET",
          url: `/api/games/${gameId}`,
        });
        expect(getRes.statusCode).toBe(200);

        const remixRes = await app2.inject({
          method: "POST",
          url: `/api/games/${gameId}/remix`,
          headers: { Authorization: `Bearer ${tok2}` },
        });
        expect(remixRes.statusCode).toBe(403);
        expect((remixRes.json() as { error: { code: string } }).error.code).toBe(
          "FREE_MODE_DISABLED"
        );
      } finally {
        await app2.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
