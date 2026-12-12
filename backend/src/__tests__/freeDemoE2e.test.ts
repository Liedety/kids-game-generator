import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AuthSessionResponseSchema,
  CatalogResponseSchema,
  GameDefinitionSchema,
  GameResponseSchema,
  LikeToggleResponseSchema,
  PlayCounterResponseSchema,
  hasEmoji,
  type FreeBlueprint,
} from "@kids-game/shared";
import { buildApp } from "../app.js";
import { REPO_ROOT } from "../config.js";

function makeOpenAiChatResponse(content: string, status = 200): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
    }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    }
  );
}

function makeFreeBlueprintV1(): FreeBlueprint {
  return {
    mode: "free",
    title: "Лисёнок в Лабиринте Сокровищ",
    summary: "Лисёнок ищет звёздные кристаллы в древнем лабиринте и открывает портал.",
    introLine: "Собери все звёзды и открой выход из лабиринта!",
    victoryLine: "Лабиринт пройден, все сокровища твои!",
    genre: "Лабиринт",
    themeId: "magic-forest",
    accentColor: "#FFE066",
    controlsHint: "Крестовина — движение, A — импульс, B — рывок",
    difficulty: "normal",
    palette: {
      sky: "#14243B",
      ground: "#2F5E4E",
      platform: "#4D826E",
      hazard: "#EF4444",
      accent: "#FFE066",
    },
    hero: {
      name: "Лисёнок",
      sprite: "fox",
      color: "#E07A38",
      speed: 74,
      jumpForce: 150,
      gravity: 320,
      maxJumps: 1,
      dashEnabled: true,
      freeAction: "pulse",
    },
    customSprites: [],
    entities: [
      {
        id: "star_gem",
        name: "Звезда",
        role: "item",
        behavior: "collectible",
        sprite: "star",
        speed: 0.2,
        count: 4,
      },
      {
        id: "forest_ghost",
        name: "Призрак",
        role: "enemy",
        behavior: "patrol",
        sprite: "ghost",
        speed: 0.4,
        count: 2,
        hp: 2,
      },
    ],
    stages: [
      {
        name: "Вход в лабиринт",
        biome: "forest",
        weather: "none",
        layout: "maze",
        layoutParams: { size: "S", density: "low" },
        win: { type: "collect_n", target: "star_gem", n: 3 },
        lose: [{ type: "hp_zero" }],
        triggers: [],
        difficulty: 0.85,
      },
      {
        name: "Зал эха",
        biome: "castle",
        weather: "none",
        layout: "rooms",
        layoutParams: { size: "S", density: "mid" },
        win: { type: "reach_exit" },
        lose: [{ type: "hp_zero" }],
        triggers: [{ when: "collected_all", then: "open_exit", entityId: "star_gem" }],
        difficulty: 1.0,
      },
      {
        name: "Поляна света",
        biome: "forest",
        weather: "clouds",
        layout: "islands",
        layoutParams: { size: "S", density: "mid" },
        win: { type: "survive_seconds", seconds: 12 },
        lose: [{ type: "hp_zero" }],
        triggers: [{ when: "timer", then: "speed_up", value: 6 }],
        difficulty: 1.1,
      },
    ],
  };
}

describe("Phase 6: Free mode demo deployment config & 2-account E2E cycle", () => {
  const openApps: Array<{ close: () => Promise<void> }> = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (openApps.length > 0) {
      const app = openApps.pop();
      if (app) await app.close();
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it("wires FREE_MODE_ENABLED in docker-compose.yml and .env.example", () => {
    const compose = fs.readFileSync(path.join(REPO_ROOT, "docker-compose.yml"), "utf-8");
    const envExample = fs.readFileSync(path.join(REPO_ROOT, ".env.example"), "utf-8");

    expect(compose).toContain("FREE_MODE_ENABLED");
    expect(compose).toMatch(/FREE_MODE_ENABLED:\s*"\$\{FREE_MODE_ENABLED:-false\}"/);
    expect(envExample).toMatch(/^FREE_MODE_ENABLED=false/m);
  });

  it("runs complete 2-account free-mode lifecycle: A generate/revise/publish -> B catalog/play/like/remix/revise/publish -> SQLite persistence -> flag-off guard", async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "kids-free-demo-e2e-"));
    tempDirs.push(workDir);
    const dbPath = path.join(workDir, "data", "app.sqlite");

    const bpV1 = makeFreeBlueprintV1();
    const bpV2 = structuredClone(bpV1);
    bpV2.title = "Лисёнок в Лабиринте: Турбо";
    bpV2.stages[0].win = { type: "collect_n", target: "star_gem", n: 4 };

    const bpRemixV2 = structuredClone(bpV2);
    bpRemixV2.title = "Ремикс Лисёнка на Арене";
    bpRemixV2.stages[2].layout = "arena";

    const llmFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as { messages?: Array<{ content?: string }> }) : {};
      const sys = body.messages?.[0]?.content ?? "";
      const usr = body.messages?.[body.messages.length - 1]?.content ?? "";

      if (sys.includes("Выбери наиболее подходящий жанр")) {
        return makeOpenAiChatResponse(
          JSON.stringify({
            mode: "free",
            confidence: 0.94,
            reason: "Идея описывает лабиринт с видом сверху",
          })
        );
      }

      if (usr.includes("арену")) {
        return makeOpenAiChatResponse(
          JSON.stringify({
            blueprint: bpRemixV2,
            changeSummary: "Этап 3 переделан в арену",
          })
        );
      }

      if (usr.includes("Текущий FreeBlueprint")) {
        return makeOpenAiChatResponse(
          JSON.stringify({
            blueprint: bpV2,
            changeSummary: "Увеличена цель сбора кристаллов на первом этапе",
          })
        );
      }

      return makeOpenAiChatResponse(JSON.stringify(bpV1));
    });

    const app1 = await buildApp({
      config: {
        databasePath: dbPath,
        freeModeEnabled: true,
        llm: {
          baseUrl: "http://localhost:11434/v1",
          apiKey: "",
          model: "mock-free-demo",
          timeoutMs: 5000,
          maxRetries: 1,
        },
      },
      llmFetch: llmFetch as typeof fetch,
    });
    openApps.push(app1);

    // 1. Account A registers and generates free game WITHOUT explicit mode
    const regA = await app1.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "ДемоИгрокА" },
    });
    expect(regA.statusCode).toBe(201);
    const sessionA = AuthSessionResponseSchema.parse(regA.json());

    const genRes = await app1.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${sessionA.token}` },
      payload: {
        freeIdea: "Лисёнок ищет сокровища в лабиринте с видом сверху",
      },
    });
    expect(genRes.statusCode).toBe(201);
    const createdGame = GameResponseSchema.parse(genRes.json()).game;
    expect(createdGame.mode).toBe("free");
    expect(createdGame.status).toBe("draft");
    expect(createdGame.version).toBe(1);
    expect(createdGame.definition.generationMeta?.route?.mode).toBe("free");
    expect(createdGame.definition.free?.stages).toHaveLength(3);
    const v1Stage1Seed = createdGame.definition.free?.stages[1].seed;

    // 2. Account A revises draft (v1 -> v2) with stage seed preserved for unchanged layouts
    const revARes = await app1.inject({
      method: "POST",
      url: `/api/games/${createdGame.id}/revise`,
      headers: { Authorization: `Bearer ${sessionA.token}` },
      payload: { instruction: "Сделай цель 4 звезды на первом этапе" },
    });
    expect(revARes.statusCode).toBe(200);
    const revisedGame = GameResponseSchema.parse(revARes.json()).game;
    expect(revisedGame.version).toBe(2);
    expect(revisedGame.definition.free?.stages[1].seed).toBe(v1Stage1Seed);
    expect(revisedGame.lastChangeSummary).toBeTruthy();

    // 3. Account A publishes game
    const pubARes = await app1.inject({
      method: "POST",
      url: `/api/games/${createdGame.id}/publish`,
      headers: { Authorization: `Bearer ${sessionA.token}` },
    });
    expect(pubARes.statusCode).toBe(200);
    expect(GameResponseSchema.parse(pubARes.json()).game.status).toBe("published");

    // 4. Account B registers, browses catalog & mode=free filter
    const regB = await app1.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "ДемоИгрокБ" },
    });
    expect(regB.statusCode).toBe(201);
    const sessionB = AuthSessionResponseSchema.parse(regB.json());

    const catRes = await app1.inject({
      method: "GET",
      url: "/api/catalog?mode=free",
      headers: { Authorization: `Bearer ${sessionB.token}` },
    });
    expect(catRes.statusCode).toBe(200);
    const cat = CatalogResponseSchema.parse(catRes.json());
    const found = cat.items.find((i) => i.id === createdGame.id);
    expect(found).toBeDefined();
    expect(found?.mode).toBe("free");
    expect(found?.cover?.levelsCount).toBe(3);

    // 5. Account B plays & likes Account A's game
    const playRes = await app1.inject({
      method: "POST",
      url: `/api/catalog/${createdGame.id}/play`,
    });
    expect(playRes.statusCode).toBe(200);
    expect(PlayCounterResponseSchema.parse(playRes.json()).playsCount).toBe(1);

    const likeRes = await app1.inject({
      method: "POST",
      url: `/api/catalog/${createdGame.id}/like`,
      headers: { Authorization: `Bearer ${sessionB.token}` },
    });
    expect(likeRes.statusCode).toBe(200);
    expect(LikeToggleResponseSchema.parse(likeRes.json())).toEqual({
      likedByMe: true,
      likesCount: 1,
    });

    // 6. Account B remixes, revises, and publishes remix
    const remixRes = await app1.inject({
      method: "POST",
      url: `/api/games/${createdGame.id}/remix`,
      headers: { Authorization: `Bearer ${sessionB.token}` },
    });
    expect(remixRes.statusCode).toBe(201);
    const remix = GameResponseSchema.parse(remixRes.json()).game;
    expect(remix.authorId).toBe(sessionB.user.id);
    expect(remix.mode).toBe("free");
    expect(remix.status).toBe("draft");
    expect(GameDefinitionSchema.safeParse(remix.definition).success).toBe(true);

    const revBRes = await app1.inject({
      method: "POST",
      url: `/api/games/${remix.id}/revise`,
      headers: { Authorization: `Bearer ${sessionB.token}` },
      payload: { instruction: "Переделай третий этап в арену" },
    });
    expect(revBRes.statusCode).toBe(200);
    const revisedRemix = GameResponseSchema.parse(revBRes.json()).game;
    expect(revisedRemix.version).toBe(2);
    expect(revisedRemix.definition.free?.stages[2].layout).toBe("arena");

    const pubBRes = await app1.inject({
      method: "POST",
      url: `/api/games/${remix.id}/publish`,
      headers: { Authorization: `Bearer ${sessionB.token}` },
    });
    expect(pubBRes.statusCode).toBe(200);
    expect(GameResponseSchema.parse(pubBRes.json()).game.status).toBe("published");

    await app1.close();
    openApps.pop();

    // 7. Reopen SQLite DB (simulating server restart) with freeModeEnabled=true -> verify persistence & zero emojis
    const app2 = await buildApp({
      config: { databasePath: dbPath, freeModeEnabled: true },
    });
    openApps.push(app2);

    const fetchedA = await app2.inject({
      method: "GET",
      url: `/api/games/${createdGame.id}`,
    });
    expect(fetchedA.statusCode).toBe(200);
    const gameA = GameResponseSchema.parse(fetchedA.json()).game;
    expect(gameA.version).toBe(2);
    expect(gameA.playsCount).toBe(1);
    expect(gameA.likesCount).toBe(1);
    expect(hasEmoji(JSON.stringify(gameA))).toBe(false);

    const fetchedB = await app2.inject({
      method: "GET",
      url: `/api/games/${remix.id}`,
    });
    expect(fetchedB.statusCode).toBe(200);
    const gameB = GameResponseSchema.parse(fetchedB.json()).game;
    expect(gameB.status).toBe("published");
    expect(gameB.version).toBe(2);
    expect(hasEmoji(JSON.stringify(gameB))).toBe(false);

    await app2.close();
    openApps.pop();

    // 8. Reopen SQLite DB with freeModeEnabled=false -> generate/revise free blocked with 403 FREE_MODE_DISABLED
    const appOff = await buildApp({
      config: { databasePath: dbPath, freeModeEnabled: false },
    });
    openApps.push(appOff);

    const blockedGen = await appOff.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${sessionA.token}` },
      payload: { mode: "free", freeIdea: "Лабиринт" },
    });
    expect(blockedGen.statusCode).toBe(403);
    expect((blockedGen.json() as { error: { code: string } }).error.code).toBe(
      "FREE_MODE_DISABLED"
    );

    const blockedRev = await appOff.inject({
      method: "POST",
      url: `/api/games/${createdGame.id}/revise`,
      headers: { Authorization: `Bearer ${sessionA.token}` },
      payload: { instruction: "Добавь врага" },
    });
    expect(blockedRev.statusCode).toBe(403);
    expect((blockedRev.json() as { error: { code: string } }).error.code).toBe(
      "FREE_MODE_DISABLED"
    );
  });
});
