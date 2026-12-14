import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import {
  AuthSessionResponseSchema,
  SAMPLE_GAME_ENTRIES,
  StickerPlatformerBlueprintSchema,
  VoiceParseIdeaResponseSchema,
} from "@kids-game/shared";
import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import { loadConfig } from "../config.js";
import { createDbClient, CURRENT_SCHEMA_VERSION } from "../db/client.js";
import { seedSampleGames, SYSTEM_AUTHOR_ID } from "../db/seed.js";
import { buildStickerPlatformer } from "../services/stickerPlatformerBuilder.js";
import { generateGame } from "../services/gameGenerator.js";
import { reviseGame } from "../services/gameReviser.js";
import { LlmClient, LlmError } from "../services/llmClient.js";
import { createModerationService } from "../services/moderationService.js";
import { createVoiceService } from "../services/voiceService.js";

const TEST_AUDIT_SVG =
  '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#FF5A36" stroke="#111827" stroke-width="3"/><circle cx="26" cy="28" r="3" fill="#FFFFFF"/></svg>';

function makeMockLlmFetch(
  responder: (body: { messages: Array<{ role: string; content: string }> }, callIdx: number) => string
): typeof fetch {
  let calls = 0;
  return (async (_input: RequestInfo | URL, init?: RequestInit) => {
    calls += 1;
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      messages: Array<{ role: string; content: string }>;
    };
    const content = responder(body, calls);
    return new Response(
      JSON.stringify({
        choices: [{ message: { content } }],
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  }) as typeof fetch;
}

function makeStickerFixture() {
  return structuredClone(SAMPLE_GAME_ENTRIES[0]!.definition);
}

function makeStickerBpFixture(overrides: Record<string, unknown> = {}) {
  return StickerPlatformerBlueprintSchema.parse({
    title: "Звёздный Бегун",
    summary: "Герой прыгает по звёздным островам и побеждает дрона.",
    victoryLine: "Станция спасена!",
    heroName: "Пилот Бип",
    enemyName: "Дрон",
    itemName: "Звезда",
    goalName: "Портал",
    themeId: "space",
    ability: "shoot",
    difficulty: "normal",
    acts: [
      { title: "Старт", introLine: "Поехали!", archetype: "run", biome: "space", enemyCount: 2, itemCount: 5, hasBounce: true, hasMoving: false, hasCrumbling: false },
      { title: "Башня", introLine: "Выше!", archetype: "tower", biome: "sky", enemyCount: 3, itemCount: 5, hasBounce: true, hasMoving: true, hasCrumbling: false },
      { title: "Финал", introLine: "Босс!", archetype: "boss", biome: "castle", enemyCount: 2, itemCount: 4, hasBounce: true, hasMoving: false, hasCrumbling: false, bossName: "Командир", bossPattern: "shoot" },
    ],
    ...overrides,
  });
}

describe("Backend Audit P0/P1/P2 Fixes", () => {
  it("preserves coverArt and hero sprites on StickerPlatformer blueprint revision when labels do not change", async () => {
    const current = makeStickerFixture();
    expect(current.coverArt).toBe("tower");

    const bp = makeStickerBpFixture({
      title: "Звёздный Защитник v2",
      heroName: current.stickerPlatformer!.heroName,
      enemyName: current.stickerPlatformer!.sprites.enemyLabel,
      itemName: current.stickerPlatformer!.sprites.itemLabel,
      goalName: current.stickerPlatformer!.sprites.goalLabel,
    });

    const bpClient = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 1,
      fetchImpl: makeMockLlmFetch(() =>
        JSON.stringify({
          blueprint: bp,
          changeSummary: "Обновили название",
        })
      ),
    });

    const bpRevised = await reviseGame(
      current,
      { instruction: "Переименуй в v2" },
      bpClient
    );
    expect(bpRevised.definition.mode).toBe("platformer");
    expect(bpRevised.definition.coverArt).toBe("tower");
    expect(bpRevised.definition.title).toBe("Звёздный Защитник v2");
    expect(bpRevised.definition.stickerPlatformer?.sprites.heroSvg).toBe(
      current.stickerPlatformer!.sprites.heroSvg
    );
  });

  it("retries broken JSON in reviseGame and applies StickerPlatformerBlueprintSchema", async () => {
    const current = makeStickerFixture();
    let calls = 0;

    const client = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 1,
      fetchImpl: makeMockLlmFetch((_body, callIdx) => {
        calls = callIdx;
        if (callIdx === 1) {
          return "not valid json {{{";
        }
        return JSON.stringify({
          blueprint: makeStickerBpFixture({
            heroName: current.stickerPlatformer!.heroName,
            enemyName: current.stickerPlatformer!.sprites.enemyLabel,
            itemName: current.stickerPlatformer!.sprites.itemLabel,
            goalName: current.stickerPlatformer!.sprites.goalLabel,
          }),
          changeSummary: "Исправлен ответ",
        });
      }),
    });

    const result = await reviseGame(
      current,
      { instruction: "Сделай сложнее" },
      client
    );
    expect(result.definition.mode).toBe("platformer");
    expect(calls).toBe(2);
  });

  it("migrates legacy CHECK(mode IN ...) SQLite DB via PRAGMA user_version while preserving games and likes", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kids-game-mig-"));
    const dbPath = path.join(tmpDir, "legacy.sqlite");

    try {
      // Create legacy v0 database with hardcoded CHECK(mode IN ('platformer', 'shooter'))
      const legacyDb = new Database(dbPath);
      legacyDb.exec(`
        CREATE TABLE users (
          id TEXT PRIMARY KEY,
          nickname TEXT NOT NULL UNIQUE COLLATE NOCASE,
          created_at TEXT NOT NULL
        );
        CREATE TABLE games (
          id TEXT PRIMARY KEY,
          author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          status TEXT NOT NULL CHECK(status IN ('draft', 'published')),
          version INTEGER NOT NULL DEFAULT 1,
          theme_id TEXT NOT NULL,
          mode TEXT NOT NULL CHECK(mode IN ('platformer', 'shooter')),
          title TEXT NOT NULL,
          summary TEXT NOT NULL,
          definition_json TEXT NOT NULL,
          last_change_summary TEXT,
          plays_count INTEGER NOT NULL DEFAULT 0,
          likes_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          published_at TEXT
        );
        CREATE TABLE game_likes (
          game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          PRIMARY KEY (game_id, user_id)
        );
      `);
      legacyDb
        .prepare("INSERT INTO users (id, nickname, created_at) VALUES (?, ?, ?)")
        .run("u1", "ТестерМиграции", "2026-12-01T00:00:00.000Z");
      legacyDb
        .prepare(
          `INSERT INTO games (
            id, author_id, status, version, theme_id, mode, title, summary,
            definition_json, last_change_summary, plays_count, likes_count,
            created_at, updated_at, published_at
          ) VALUES (?, ?, 'published', 1, 'space', 'shooter', 'Старый шутер', 'Описание', '{}', NULL, 5, 1, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`
        )
        .run("g1", "u1");
      legacyDb
        .prepare("INSERT INTO game_likes (game_id, user_id, created_at) VALUES (?, ?, ?)")
        .run("g1", "u1", "2026-12-01T00:00:00.000Z");
      legacyDb.close();

      // Run createDbClient migration
      const migrated = createDbClient(dbPath);
      try {
        expect(migrated.pragma("user_version", { simple: true })).toBe(
          CURRENT_SCHEMA_VERSION
        );

        const tableSql = migrated
          .prepare<[], { sql: string }>(
            "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'games'"
          )
          .get()?.sql;
        expect(tableSql).toBeTruthy();
        expect(tableSql).not.toMatch(/CHECK\s*\(\s*mode/i);

        const indexRow = migrated
          .prepare<[], { name: string }>(
            "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_games_status_mode_published'"
          )
          .get();
        expect(indexRow?.name).toBe("idx_games_status_mode_published");

        // Preserved game & like
        const preservedGame = migrated
          .prepare<[], { id: string; plays_count: number; likes_count: number }>(
            "SELECT id, plays_count, likes_count FROM games WHERE id = 'g1'"
          )
          .get();
        expect(preservedGame).toEqual({ id: "g1", plays_count: 5, likes_count: 1 });

        const preservedLike = migrated
          .prepare<[], { count: number }>(
            "SELECT COUNT(*) AS count FROM game_likes WHERE game_id = 'g1' AND user_id = 'u1'"
          )
          .get();
        expect(preservedLike?.count).toBe(1);

        // Future 3rd genre mode can be inserted without CHECK failure
        expect(() =>
          migrated
            .prepare(
              `INSERT INTO games (
                id, author_id, status, version, theme_id, mode, title, summary,
                definition_json, last_change_summary, plays_count, likes_count,
                created_at, updated_at, published_at
              ) VALUES ('g-topdown', 'u1', 'draft', 1, 'custom', 'topdown', 'Лабиринт', 'Описание', '{}', NULL, 0, 0, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', NULL)`
            )
            .run()
        ).not.toThrow();
      } finally {
        migrated.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("updates mode column in seedSampleGames when starter game mode drifted", () => {
    const db = createDbClient(":memory:");
    try {
      seedSampleGames(db);
      const entry = SAMPLE_GAME_ENTRIES[0]!;
      db.prepare("UPDATE games SET mode = 'shooter' WHERE id = ? AND author_id = ?").run(
        entry.id,
        SYSTEM_AUTHOR_ID
      );

      seedSampleGames(db);

      const row = db
        .prepare<[string], { mode: string }>("SELECT mode FROM games WHERE id = ?")
        .get(entry.id);
      expect(row?.mode).toBe("platformer");
    } finally {
      db.close();
    }
  });

  it("authenticates token only once per AI request (no double DB query between keyGenerator and requireAuth)", async () => {
    const bp = makeStickerBpFixture();
    const app = await buildApp({
      config: { databasePath: ":memory:" },
      llmFetch: makeMockLlmFetch((body) => {
        if (body.messages[0]?.content.includes("viewBox")) {
          return JSON.stringify({
            visualBrief: "Пилот",
            heroSvg: TEST_AUDIT_SVG,
            enemySvg: TEST_AUDIT_SVG,
            itemSvg: TEST_AUDIT_SVG,
            goalSvg: TEST_AUDIT_SVG,
          });
        }
        return JSON.stringify(bp);
      }),
    });

    try {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "КэшЮзер" },
      });
      const session = AuthSessionResponseSchema.parse(reg.json());

      const authSpy = vi.spyOn(app.ctx.authService, "authenticateToken");

      const res = await app.inject({
        method: "POST",
        url: "/api/games/generate",
        headers: { authorization: `Bearer ${session.token}` },
        payload: {
          mode: "platformer",
          themeId: "space",
          freeIdea: "Космический платформер с лазером",
        },
      });
      expect(res.statusCode).toBe(201);
      expect(authSpy).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });

  it("routes voice parse-idea to unified platformer in local fallback", async () => {
    const sttFetch = (async () =>
      new Response(
        JSON.stringify({
          text: "Хочу космический платформер про дронов",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )) as typeof fetch;

    const failingLlmFetch = (async () =>
      new Response("upstream error", { status: 503 })) as typeof fetch;

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        stt: {
          baseUrl: "http://mock-stt.local/v1",
          apiKey: "test-key",
          model: "whisper-1",
          timeoutMs: 5000,
        },
      },
      sttFetch,
      llmFetch: failingLlmFetch,
    });

    try {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ГолосШутер" },
      });
      const session = AuthSessionResponseSchema.parse(reg.json());

      const boundary = "----VoiceTestBoundary";
      const body = [
        `--${boundary}`,
        'Content-Disposition: form-data; name="audio"; filename="idea.webm"',
        "Content-Type: audio/webm",
        "",
        "fake-audio-bytes",
        `--${boundary}--`,
        "",
      ].join("\r\n");

      const res = await app.inject({
        method: "POST",
        url: "/api/voice/parse-idea",
        headers: {
          authorization: `Bearer ${session.token}`,
          "content-type": `multipart/form-data; boundary=${boundary}`,
        },
        payload: body,
      });

      expect(res.statusCode).toBe(200);
      const parsed = VoiceParseIdeaResponseSchema.parse(res.json());
      expect(parsed.mode).toBe("platformer");
      expect(parsed.themeId).toBe("space");
    } finally {
      await app.close();
    }
  });

  it("applies deterministic fallback adjustments on invalid blueprint shape in reviseGame", async () => {
    const current = makeStickerFixture();

    const noSummaryClient = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch((body) => {
        if (body.messages[0]?.content.includes("viewBox")) {
          return JSON.stringify({
            heroSvg: TEST_AUDIT_SVG,
            enemySvg: TEST_AUDIT_SVG,
            itemSvg: TEST_AUDIT_SVG,
            goalSvg: TEST_AUDIT_SVG,
          });
        }
        return JSON.stringify({
          blueprint: makeStickerBpFixture({
            title: "Платформер Без Описания",
            heroName: current.stickerPlatformer!.heroName,
            enemyName: current.stickerPlatformer!.sprites.enemyLabel,
            itemName: current.stickerPlatformer!.sprites.itemLabel,
            goalName: current.stickerPlatformer!.sprites.goalLabel,
          }),
          changeSummary: "Смени название",
        });
      }),
    });

    const revised = await reviseGame(
      current,
      { instruction: "Смени название" },
      noSummaryClient
    );
    expect(revised.definition.title).toBe("Платформер Без Описания");
    expect(revised.changeSummary).toContain("Смени название");
  });

  it("normalizes LLM-returned mode to unified platformer in POST /api/voice/parse-idea", async () => {
    let llmCall = 0;
    const sttFetch = (async () =>
      new Response(
        JSON.stringify({ text: "Хочу космическую игру про пилота" }),
        { status: 200, headers: { "content-type": "application/json" } }
      )) as typeof fetch;

    const llmFetch = makeMockLlmFetch(() => {
      llmCall += 1;
      if (llmCall === 1) {
        return JSON.stringify({
          mode: " PLATFORMER ",
          themeId: "space",
          customTheme: null,
          hero: "Пилот",
          goal: "Победить дронов",
        });
      }
      return JSON.stringify({
        mode: "invalid_genre",
        themeId: "space",
        customTheme: null,
        hero: "Пилот",
        goal: "Победить дронов",
      });
    });

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        stt: {
          baseUrl: "http://mock-stt.local/v1",
          apiKey: "test-key",
          model: "whisper-1",
          timeoutMs: 5000,
        },
      },
      sttFetch,
      llmFetch,
    });

    try {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ГолосЛлм" },
      });
      const session = AuthSessionResponseSchema.parse(reg.json());

      const makeBody = () => {
        const boundary = "----VoiceLlmBoundary";
        return {
          boundary,
          body: [
            `--${boundary}`,
            'Content-Disposition: form-data; name="audio"; filename="idea.webm"',
            "Content-Type: audio/webm",
            "",
            "fake-audio-bytes",
            `--${boundary}--`,
            "",
          ].join("\r\n"),
        };
      };

      const req1 = makeBody();
      const res1 = await app.inject({
        method: "POST",
        url: "/api/voice/parse-idea",
        headers: {
          authorization: `Bearer ${session.token}`,
          "content-type": `multipart/form-data; boundary=${req1.boundary}`,
        },
        payload: req1.body,
      });
      expect(res1.statusCode).toBe(200);
      expect(VoiceParseIdeaResponseSchema.parse(res1.json()).mode).toBe("platformer");

      const req2 = makeBody();
      const res2 = await app.inject({
        method: "POST",
        url: "/api/voice/parse-idea",
        headers: {
          authorization: `Bearer ${session.token}`,
          "content-type": `multipart/form-data; boundary=${req2.boundary}`,
        },
        payload: req2.body,
      });
      expect(res2.statusCode).toBe(200);
      expect(VoiceParseIdeaResponseSchema.parse(res2.json()).mode).toBe("platformer");
    } finally {
      await app.close();
    }
  });

  it("migrates legacy pre-shooter CHECK(mode IN ('platformer')) and pre-platformer CHECK(mode IN ('html5')) DBs", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kids-game-mig-legacy-"));
    try {
      // 1. Pre-shooter DB: CHECK(mode IN ('platformer')) -> preserves games & likes
      const preShooterPath = path.join(tmpDir, "pre-shooter.sqlite");
      const db1 = new Database(preShooterPath);
      db1.exec(`
        CREATE TABLE users (id TEXT PRIMARY KEY, nickname TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at TEXT NOT NULL);
        CREATE TABLE games (
          id TEXT PRIMARY KEY,
          author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          status TEXT NOT NULL CHECK(status IN ('draft', 'published')),
          version INTEGER NOT NULL DEFAULT 1,
          theme_id TEXT NOT NULL,
          mode TEXT NOT NULL CHECK(mode IN ('platformer')),
          title TEXT NOT NULL,
          summary TEXT NOT NULL,
          definition_json TEXT NOT NULL,
          last_change_summary TEXT,
          plays_count INTEGER NOT NULL DEFAULT 0,
          likes_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          published_at TEXT
        );
        CREATE TABLE game_likes (
          game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          PRIMARY KEY (game_id, user_id)
        );
        INSERT INTO users VALUES ('u1', 'Игрок1', '2026-12-01T00:00:00.000Z');
        INSERT INTO games VALUES ('g-plat', 'u1', 'published', 1, 'space', 'platformer', 'Платформер', 'Описание', '{}', NULL, 2, 1, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');
        INSERT INTO game_likes VALUES ('g-plat', 'u1', '2026-12-01T00:00:00.000Z');
      `);
      db1.close();

      const migrated1 = createDbClient(preShooterPath);
      try {
        expect(migrated1.pragma("user_version", { simple: true })).toBe(CURRENT_SCHEMA_VERSION);
        const keptGame = migrated1
          .prepare<[], { id: string }>("SELECT id FROM games WHERE id = 'g-plat'")
          .get();
        expect(keptGame?.id).toBe("g-plat");
        const keptLike = migrated1
          .prepare<[], { count: number }>("SELECT COUNT(*) AS count FROM game_likes WHERE game_id = 'g-plat'")
          .get();
        expect(keptLike?.count).toBe(1);
      } finally {
        migrated1.close();
      }

      // 2. Pre-platformer DB: CHECK(mode IN ('html5')) -> drops legacy games, keeps users
      const prePlatPath = path.join(tmpDir, "pre-platformer.sqlite");
      const db2 = new Database(prePlatPath);
      db2.exec(`
        CREATE TABLE users (id TEXT PRIMARY KEY, nickname TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at TEXT NOT NULL);
        CREATE TABLE games (
          id TEXT PRIMARY KEY,
          author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          status TEXT NOT NULL CHECK(status IN ('draft', 'published')),
          version INTEGER NOT NULL DEFAULT 1,
          theme_id TEXT NOT NULL,
          mode TEXT NOT NULL CHECK(mode IN ('html5')),
          title TEXT NOT NULL,
          summary TEXT NOT NULL,
          definition_json TEXT NOT NULL,
          last_change_summary TEXT,
          plays_count INTEGER NOT NULL DEFAULT 0,
          likes_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          published_at TEXT
        );
        CREATE TABLE game_likes (
          game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          PRIMARY KEY (game_id, user_id)
        );
        INSERT INTO users VALUES ('u2', 'СтарыйЮзер', '2026-12-01T00:00:00.000Z');
        INSERT INTO games VALUES ('g-html5', 'u2', 'published', 1, 'space', 'html5', 'Старая', 'Описание', '{}', NULL, 0, 0, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');
      `);
      db2.close();

      const migrated2 = createDbClient(prePlatPath);
      try {
        expect(migrated2.pragma("user_version", { simple: true })).toBe(CURRENT_SCHEMA_VERSION);
        const keptUser = migrated2
          .prepare<[], { nickname: string }>("SELECT nickname FROM users WHERE id = 'u2'")
          .get();
        expect(keptUser?.nickname).toBe("СтарыйЮзер");
        const remainingGames = migrated2
          .prepare<[], { count: number }>("SELECT COUNT(*) AS count FROM games")
          .get();
        expect(remainingGames?.count).toBe(0);
      } finally {
        migrated2.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("N1: loads TRUST_PROXY config and honors x-forwarded-for when enabled", async () => {
    expect(loadConfig({ TRUST_PROXY: "false" }).trustProxy).toBe(false);
    expect(loadConfig({ TRUST_PROXY: "true" }).trustProxy).toBe(true);

    const app = await buildApp({
      config: { databasePath: ":memory:", trustProxy: true },
    });
    try {
      app.get("/__test-ip", async (req) => ({ ip: req.ip }));
      const res = await app.inject({
        method: "GET",
        url: "/__test-ip",
        headers: { "x-forwarded-for": "203.0.113.42" },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().ip).toBe("203.0.113.42");
    } finally {
      await app.close();
    }
  });

  it("N2: rate limits POST /api/auth/register-nickname after 25 requests from same IP", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });
    try {
      let lastStatus = 0;
      for (let i = 0; i < 25; i += 1) {
        const res = await app.inject({
          method: "POST",
          url: "/api/auth/register-nickname",
          payload: { nickname: `ТестЛимит${i}` },
        });
        lastStatus = res.statusCode;
      }
      expect(lastStatus).toBe(201);

      const blocked = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ЛишнийЮзер" },
      });
      expect(blocked.statusCode).toBe(429);
    } finally {
      await app.close();
    }
  });

  it("N3 & N7: revise returns 422 on corrupted stored definition and 409 on version conflict", async () => {
    const bp = makeStickerBpFixture();
    let bumpVersionOnLlm = false;
    let isReviseCall = false;
    let gameIdForHook = "";
    let dbRef: ReturnType<typeof createDbClient> | null = null;

    const app = await buildApp({
      config: { databasePath: ":memory:" },
      llmFetch: makeMockLlmFetch((body) => {
        if (body.messages[0]?.content.includes("viewBox")) {
          return JSON.stringify({
            heroSvg: TEST_AUDIT_SVG,
            enemySvg: TEST_AUDIT_SVG,
            itemSvg: TEST_AUDIT_SVG,
            goalSvg: TEST_AUDIT_SVG,
          });
        }
        if (!isReviseCall) {
          return JSON.stringify(bp);
        }
        if (bumpVersionOnLlm && dbRef && gameIdForHook) {
          dbRef
            .prepare("UPDATE games SET version = version + 1 WHERE id = ?")
            .run(gameIdForHook);
        }
        return JSON.stringify({
          blueprint: bp,
          changeSummary: "Обновлённый стикер-платформер",
        });
      }),
    });
    dbRef = app.ctx.db;

    try {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "РевизорТест" },
      });
      const session = AuthSessionResponseSchema.parse(reg.json());

      const created = await app.inject({
        method: "POST",
        url: "/api/games/generate",
        headers: { authorization: `Bearer ${session.token}` },
        payload: {
          mode: "platformer",
          themeId: "space",
          freeIdea: "Космический стикер-платформер",
        },
      });
      expect(created.statusCode).toBe(201);
      const gameId = created.json().game.id as string;
      gameIdForHook = gameId;

      // N3: Optimistic locking -> 409
      isReviseCall = true;
      bumpVersionOnLlm = true;
      const conflictRes = await app.inject({
        method: "POST",
        url: `/api/games/${gameId}/revise`,
        headers: { authorization: `Bearer ${session.token}` },
        payload: { instruction: "Сделай быстрее" },
      });
      expect(conflictRes.statusCode).toBe(409);
      expect(conflictRes.json().error.code).toBe("VERSION_CONFLICT");

      // N7: Corrupted stored definition_json -> 422 instead of 500
      bumpVersionOnLlm = false;
      app.ctx.db
        .prepare("UPDATE games SET definition_json = ? WHERE id = ?")
        .run("{not-valid-json", gameId);
      const corruptRes = await app.inject({
        method: "POST",
        url: `/api/games/${gameId}/revise`,
        headers: { authorization: `Bearer ${session.token}` },
        payload: { instruction: "Сделай быстрее" },
      });
      expect(corruptRes.statusCode).toBe(422);
      expect(corruptRes.json().error.code).toBe("INVALID_GAME_DEFINITION");
    } finally {
      await app.close();
    }
  });

  it("N8: voiceService LLM system prompt includes unified platformer mode", async () => {
    let seenSystemPrompt = "";
    const sttFetch = (async () =>
      new Response(JSON.stringify({ text: "Хочу платформер с прыжками" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;

    const llmFetch = makeMockLlmFetch((body) => {
      seenSystemPrompt = body.messages[0]?.content ?? "";
      return JSON.stringify({
        mode: "platformer",
        themeId: "detectives",
        customTheme: null,
        hero: null,
        goal: "Пройти башню",
      });
    });

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        stt: {
          baseUrl: "http://mock-stt.local/v1",
          apiKey: "test-key",
          model: "whisper-1",
          timeoutMs: 5000,
        },
      },
      sttFetch,
      llmFetch,
    });

    try {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ГолосПлат" },
      });
      const session = AuthSessionResponseSchema.parse(reg.json());
      const boundary = "----VoicePlatformerBoundary";
      const body = [
        `--${boundary}`,
        'Content-Disposition: form-data; name="audio"; filename="idea.webm"',
        "Content-Type: audio/webm",
        "",
        "fake-audio-bytes",
        `--${boundary}--`,
        "",
      ].join("\r\n");

      const res = await app.inject({
        method: "POST",
        url: "/api/voice/parse-idea",
        headers: {
          authorization: `Bearer ${session.token}`,
          "content-type": `multipart/form-data; boundary=${boundary}`,
        },
        payload: body,
      });
      expect(res.statusCode).toBe(200);
      expect(seenSystemPrompt).toContain('"platformer"');
      expect(VoiceParseIdeaResponseSchema.parse(res.json()).mode).toBe("platformer");
    } finally {
      await app.close();
    }
  });

  it("N9: reviseGame preserves retryable: false on non-retryable LlmError", async () => {
    const current = makeStickerFixture();
    const client = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: (async () =>
        new Response("unauthorized", { status: 401 })) as typeof fetch,
    });

    await expect(
      reviseGame(current, { instruction: "Поправь" }, client)
    ).rejects.toMatchObject({
      retryable: false,
    });

    const directClient = {
      config: client.config,
      chatJson: async () => {
        throw new LlmError("LLM_CONFIG_ERROR", "Нет ключа", false, 502);
      },
    } as unknown as LlmClient;

    await expect(
      reviseGame(current, { instruction: "Поправь" }, directClient)
    ).rejects.toMatchObject({
      code: "LLM_CONFIG_ERROR",
      retryable: false,
    });
  });

  it("P0-1 & P1-1: moderation blocks profanity and emojis in StickerPlatformer definition", () => {
    const moderation = createModerationService();
    const entry = SAMPLE_GAME_ENTRIES[0]!;

    const badTextDef = structuredClone(entry.definition);
    badTextDef.title = "Тайна DICK";
    expect(moderation.moderateGameDefinition(badTextDef).ok).toBe(false);

    const emojiDef = structuredClone(entry.definition);
    emojiDef.summary = "Супер платформер " + String.fromCodePoint(0x1F680);
    const emojiRes = moderation.moderateGameDefinition(emojiDef);
    expect(emojiRes.ok).toBe(false);
    expect(emojiRes.violations.some((v) => v.type === "invalid_schema")).toBe(true);
  });

  it("P0-2: corrupted DB definition_json skips in catalog/mine lists and returns 422 on GET /api/games/:id", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });
    try {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "TesterCorrupt" },
      });
      const session = AuthSessionResponseSchema.parse(reg.json());
      const now = new Date().toISOString();
      app.ctx.db
        .prepare(
          `INSERT INTO games (
            id, author_id, status, version, theme_id, mode, title, summary,
            definition_json, last_change_summary, plays_count, likes_count, created_at, updated_at, published_at
          ) VALUES (?, ?, 'published', 1, 'space', 'platformer', 'Broken', 'Broken', '{not-json', NULL, 0, 0, ?, ?, ?)`
        )
        .run("corrupt-game-1", session.user.id, now, now, now);

      const catRes = await app.inject({ method: "GET", url: "/api/catalog" });
      expect(catRes.statusCode).toBe(200);
      expect(catRes.json().items.some((i: { id: string }) => i.id === "corrupt-game-1")).toBe(false);

      const mineRes = await app.inject({
        method: "GET",
        url: "/api/games/mine",
        headers: { authorization: `Bearer ${session.token}` },
      });
      expect(mineRes.statusCode).toBe(200);
      expect(mineRes.json().games).toHaveLength(0);

      const singleRes = await app.inject({
        method: "GET",
        url: "/api/games/corrupt-game-1",
      });
      expect(singleRes.statusCode).toBe(422);
      expect(singleRes.json().error.code).toBe("INVALID_GAME_DEFINITION");
    } finally {
      await app.close();
    }
  });

  it("P0-3: buildStickerPlatformer creates 3 acts with boss act portal past spawn", () => {
    const bp = makeStickerBpFixture();
    const sprites = {
      heroSvg: TEST_AUDIT_SVG,
      enemySvg: TEST_AUDIT_SVG,
      itemSvg: TEST_AUDIT_SVG,
      goalSvg: TEST_AUDIT_SVG,
      heroLabel: bp.heroName,
      enemyLabel: bp.enemyName,
      itemLabel: bp.itemName,
      goalLabel: bp.goalName,
    };
    const built = buildStickerPlatformer(bp, sprites, 4242);
    expect(built.acts).toHaveLength(3);
    const bossAct = built.acts[2]!;
    expect(bossAct.boss).toBeDefined();
    expect(bossAct.goal.x).toBeGreaterThan(bossAct.spawn.x + 200);
    expect(bossAct.goal.x).toBeLessThanOrEqual(bossAct.worldWidth);
  });

  it("P1-4: voiceService returns 502 STT_UNAVAILABLE retryable on malformed JSON from STT", async () => {
    const client = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch(() => "{}"),
    });
    const voice = createVoiceService({
      sttConfig: {
        baseUrl: "http://mock-stt.local/v1",
        apiKey: "test-key",
        model: "whisper-1",
        language: "ru",
      },
      llmClient: client,
      fetchImpl: (async () =>
        new Response("{broken-json", {
          status: 200,
          headers: { "content-type": "application/json" },
        })) as typeof fetch,
    });

    await expect(
      voice.transcribeAudio({
        buffer: Buffer.from("audio"),
        filename: "voice.webm",
        mimeType: "audio/webm",
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: "STT_UNAVAILABLE",
      retryable: true,
    });
  });

  it("P2-4: 'пираты на волнах' routes to unified platformer", async () => {
    const client = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch((body) => {
        if (body.messages[0]?.content.includes("viewBox")) {
          return JSON.stringify({
            heroSvg: TEST_AUDIT_SVG,
            enemySvg: TEST_AUDIT_SVG,
            itemSvg: TEST_AUDIT_SVG,
            goalSvg: TEST_AUDIT_SVG,
          });
        }
        return JSON.stringify(makeStickerBpFixture({ title: "Пираты на волнах" }));
      }),
    });

    const game = await generateGame({ freeIdea: "пираты на волнах" }, client);
    expect(game.mode).toBe("platformer");
    expect(game.stickerPlatformer?.acts).toHaveLength(3);
  });

  it("revise stays in unified platformer mode even when adding shoot ability", async () => {
    const sample = makeStickerFixture();
    const shootClient = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch(() =>
        JSON.stringify({
          blueprint: makeStickerBpFixture({
            ability: "shoot",
            heroName: sample.stickerPlatformer!.heroName,
            enemyName: sample.stickerPlatformer!.sprites.enemyLabel,
            itemName: sample.stickerPlatformer!.sprites.itemLabel,
            goalName: sample.stickerPlatformer!.sprites.goalLabel,
          }),
          changeSummary: "Добавил герою стрельбу.",
        })
      ),
    });
    const revised = await reviseGame(
      sample,
      { instruction: "Добавь стрельбу герою" },
      shootClient
    );
    expect(revised.definition.mode).toBe("platformer");
    expect(revised.definition.stickerPlatformer?.ability).toBe("shoot");
  });

  it("P0 remix: returns 422 INVALID_GAME_DEFINITION on corrupted definition_json without inserting a broken row", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });
    try {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "RemixTester" },
      });
      const session = AuthSessionResponseSchema.parse(reg.json());
      const now = new Date().toISOString();
      app.ctx.db
        .prepare(
          `INSERT INTO games (
            id, author_id, status, version, theme_id, mode, title, summary,
            definition_json, last_change_summary, plays_count, likes_count, created_at, updated_at, published_at
          ) VALUES (?, ?, 'published', 1, 'space', 'platformer', 'Corrupt', 'Corrupt', '{broken', NULL, 0, 0, ?, ?, ?)`
        )
        .run("corrupt-remix-1", session.user.id, now, now, now);

      const beforeRow = app.ctx.db
        .prepare("SELECT COUNT(*) AS cnt FROM games")
        .get() as { cnt: number };

      const remixRes = await app.inject({
        method: "POST",
        url: "/api/games/corrupt-remix-1/remix",
        headers: { authorization: `Bearer ${session.token}` },
      });
      expect(remixRes.statusCode).toBe(422);
      expect(remixRes.json().error.code).toBe("INVALID_GAME_DEFINITION");

      const afterRow = app.ctx.db
        .prepare("SELECT COUNT(*) AS cnt FROM games")
        .get() as { cnt: number };
      expect(afterRow.cnt).toBe(beforeRow.cnt);
    } finally {
      await app.close();
    }
  });
});
