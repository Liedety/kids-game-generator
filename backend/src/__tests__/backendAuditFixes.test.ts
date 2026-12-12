import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import {
  AuthSessionResponseSchema,
  PlatformerBlueprintSchema,
  PuzzleBlueprintSchema,
  SAMPLE_GAME_ENTRIES,
  ShooterBlueprintSchema,
  VoiceParseIdeaResponseSchema,
} from "@kids-game/shared";
import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import { loadConfig } from "../config.js";
import { createDbClient, CURRENT_SCHEMA_VERSION } from "../db/client.js";
import { seedSampleGames, SYSTEM_AUTHOR_ID } from "../db/seed.js";
import { buildPlatformerFromBlueprint } from "../services/builders/platformerBuilder.js";
import { buildPuzzleFromBlueprint } from "../services/builders/puzzleBuilder.js";
import { buildShooterFromBlueprint } from "../services/builders/shooterBuilder.js";
import { generateGame } from "../services/gameGenerator.js";
import { reviseGame } from "../services/gameReviser.js";
import { LlmClient, LlmError } from "../services/llmClient.js";
import { createModerationService } from "../services/moderationService.js";
import { createVoiceService } from "../services/voiceService.js";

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

function makeShooterFixture() {
  const bp = ShooterBlueprintSchema.parse({
    mode: "shooter",
    title: "Звёздный Защитник",
    summary: "Герой отбивает волны дронов в космосе.",
    introLine: "Защити станцию от волн дронов!",
    victoryLine: "Станция спасена!",
    genre: "Шутер",
    themeId: "space",
    accentColor: "#4ADE80",
    coverArt: "tower",
    controlsHint: "Влево/Вправо — манёвр, A — огонь, B — уворот",
    difficulty: "normal",
    seed: 7777,
    palette: {
      sky: "#0E1624",
      ground: "#243447",
      platform: "#3F5F73",
      accent: "#4ADE80",
      hazard: "#EF4444",
    },
    hero: {
      name: "Пилот",
      sprite: "sage",
      hat: "helmet",
      accessory: "cape",
      accessoryColor: "#4ADE80",
      color: "#5FA848",
      speed: 88,
      jumpForce: 150,
      gravity: 320,
      maxJumps: 1,
      dashEnabled: true,
      action: "shoot",
      projectileKind: "laser",
    },
    biome: "space",
    weather: "stars",
    projectileKind: "laser",
    waves: [
      { pattern: "wedge", enemySprite: "ufo", count: 5, speed: 30, fireRate: 0.35, drop: "spread" },
      { pattern: "diamond", enemySprite: "meteor", count: 5, speed: 32, fireRate: 0.3 },
      { pattern: "pincer", enemySprite: "alien", count: 5, speed: 34, fireRate: 0.4, drop: "freeze" },
      { pattern: "wall", enemySprite: "ufo", count: 6, speed: 32, fireRate: 0.45, drop: "heart" },
      { pattern: "dive", enemySprite: "alien", count: 6, speed: 36, fireRate: 0.5 },
    ],
    boss: {
      name: "Командир",
      sprite: "ufo",
      hp: 14,
      speed: 32,
      fireRate: 0.95,
      attackPattern: "spread",
    },
  });
  return buildShooterFromBlueprint(bp);
}

describe("Backend Audit P0/P1/P2 Fixes", () => {
  it("preserves coverArt on shooter blueprint revision and validates shooter fallback definition with shooterValidator", async () => {
    const currentShooter = makeShooterFixture();
    expect(currentShooter.coverArt).toBe("tower");

    // 1. Blueprint revision omits coverArt/introLine/victoryLine/seed -> all preserved
    const bpWithoutCover = structuredClone(currentShooter.shooterBlueprint!);
    delete bpWithoutCover.coverArt;
    delete bpWithoutCover.introLine;
    delete bpWithoutCover.victoryLine;
    delete bpWithoutCover.seed;
    bpWithoutCover.title = "Звёздный Защитник v2";

    const bpClient = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 1,
      fetchImpl: makeMockLlmFetch(() =>
        JSON.stringify({
          blueprint: bpWithoutCover,
          changeSummary: "Обновили название шутера",
        })
      ),
    });

    const bpRevised = await reviseGame(
      currentShooter,
      { instruction: "Переименуй в v2" },
      bpClient
    );
    expect(bpRevised.definition.mode).toBe("shooter");
    expect(bpRevised.definition.coverArt).toBe("tower");
    expect(bpRevised.definition.introLine).toBe("Защити станцию от волн дронов!");
    expect(bpRevised.definition.victoryLine).toBe("Станция спасена!");
    expect(bpRevised.definition.shooterBlueprint?.seed).toBe(7777);

    // 2. Fallback branch: LLM returns { definition, changeSummary } instead of blueprint
    const fallbackDef = structuredClone(currentShooter);
    delete fallbackDef.coverArt;
    fallbackDef.shooter!.boss.hp = 20;
    fallbackDef.shooter!.bulletSpeed = 95;

    const fallbackClient = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 1,
      fetchImpl: makeMockLlmFetch(() =>
        JSON.stringify({
          definition: fallbackDef,
          changeSummary: "Усилили босса",
        })
      ),
    });

    const fallbackRevised = await reviseGame(
      currentShooter,
      { instruction: "Усиль босса" },
      fallbackClient
    );
    expect(fallbackRevised.definition.mode).toBe("shooter");
    expect(fallbackRevised.definition.level).toBeUndefined();
    expect(fallbackRevised.definition.coverArt).toBe("tower");
    expect(fallbackRevised.definition.shooter!.boss.hp).toBe(20);
  });

  it("uses blueprint shape hint on LLM_INVALID_JSON retry in reviseGame", async () => {
    const currentShooter = makeShooterFixture();
    const seenPrompts: string[] = [];

    const client = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 1,
      fetchImpl: makeMockLlmFetch((body, callIdx) => {
        if (callIdx === 1) {
          return "not valid json {{{";
        }
        seenPrompts.push(body.messages[body.messages.length - 1]?.content ?? "");
        return JSON.stringify({
          blueprint: currentShooter.shooterBlueprint,
          changeSummary: "Исправлен ответ",
        });
      }),
    });

    const result = await reviseGame(
      currentShooter,
      { instruction: "Сделай сложнее" },
      client
    );
    expect(result.definition.mode).toBe("shooter");
    expect(seenPrompts).toHaveLength(1);
    expect(seenPrompts[0]).toContain("ShooterBlueprint");
    expect(seenPrompts[0]).not.toContain("<GameDefinition>");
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
      const shooterEntry = SAMPLE_GAME_ENTRIES.find(
        (e) => e.definition.mode === "shooter"
      )!;
      db.prepare("UPDATE games SET mode = 'platformer' WHERE id = ? AND author_id = ?").run(
        shooterEntry.id,
        SYSTEM_AUTHOR_ID
      );

      seedSampleGames(db);

      const row = db
        .prepare<[string], { mode: string }>("SELECT mode FROM games WHERE id = ?")
        .get(shooterEntry.id);
      expect(row?.mode).toBe("shooter");
    } finally {
      db.close();
    }
  });

  it("authenticates token only once per AI request (no double DB query between keyGenerator and requireAuth)", async () => {
    const shooterDef = makeShooterFixture();
    const app = await buildApp({
      config: { databasePath: ":memory:" },
      llmFetch: makeMockLlmFetch(() => JSON.stringify(shooterDef.shooterBlueprint)),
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
          mode: "shooter",
          themeId: "space",
          freeIdea: "Космический шутер с лазером",
        },
      });
      expect(res.statusCode).toBe(201);
      expect(authSpy).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });

  it("auto-detects mode in POST /api/voice/parse-idea (both LLM and local fallback)", async () => {
    const sttFetch = (async () =>
      new Response(
        JSON.stringify({
          text: "Хочу космический шутер про дронов с лазером",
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
      expect(parsed.mode).toBe("shooter");
      expect(parsed.themeId).toBe("space");
    } finally {
      await app.close();
    }
  });

  it("handles blueprint revision without changeSummary and strips stale level field on shooter fallback", async () => {
    const currentShooter = makeShooterFixture();

    const noSummaryClient = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch(() =>
        JSON.stringify({
          blueprint: {
            ...currentShooter.shooterBlueprint,
            title: "Шутер Без Описания",
          },
        })
      ),
    });

    const revised = await reviseGame(
      currentShooter,
      { instruction: "Смени название" },
      noSummaryClient
    );
    expect(revised.definition.title).toBe("Шутер Без Описания");
    expect(revised.changeSummary).toContain("Смени название");

    const legacyShooterWithStub = {
      ...structuredClone(currentShooter),
      level: {
        width: 320,
        height: 144,
        spawn: { x: 16, y: 112 },
        goal: { x: 280, y: 112, sprite: "flag" as const },
        itemSprite: "coin" as const,
        platforms: [{ x: 0, y: 128, w: 320, h: 16, kind: "solid" as const }],
        enemies: [],
        coins: [],
        checkpoints: [],
        teleports: [],
      },
    };

    const legacyFallbackClient = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch(() =>
        JSON.stringify({
          definition: legacyShooterWithStub,
          changeSummary: "Обновили legacy шутер",
        })
      ),
    });

    const cleaned = await reviseGame(
      currentShooter,
      { instruction: "Убери заглушку" },
      legacyFallbackClient
    );
    expect(cleaned.definition.mode).toBe("shooter");
    expect(cleaned.definition.level).toBeUndefined();
    expect(cleaned.definition.levels).toBeUndefined();
  });

  it("normalizes LLM-returned mode and drops invalid_genre in POST /api/voice/parse-idea", async () => {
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
          mode: " SHOOTER ",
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
      expect(VoiceParseIdeaResponseSchema.parse(res1.json()).mode).toBe("shooter");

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
      expect(VoiceParseIdeaResponseSchema.parse(res2.json()).mode).toBeUndefined();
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
    const shooterDef = makeShooterFixture();
    let bumpVersionOnLlm = false;
    let isReviseCall = false;
    let gameIdForHook = "";
    let dbRef: ReturnType<typeof createDbClient> | null = null;

    const app = await buildApp({
      config: { databasePath: ":memory:" },
      llmFetch: makeMockLlmFetch(() => {
        if (!isReviseCall) {
          return JSON.stringify(shooterDef.shooterBlueprint);
        }
        if (bumpVersionOnLlm && dbRef && gameIdForHook) {
          dbRef
            .prepare("UPDATE games SET version = version + 1 WHERE id = ?")
            .run(gameIdForHook);
        }
        return JSON.stringify({
          blueprint: shooterDef.shooterBlueprint,
          changeSummary: "Обновлённый шутер",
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
          mode: "shooter",
          themeId: "space",
          freeIdea: "Космический шутер",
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

  it("N8: voiceService LLM system prompt includes puzzle mode", async () => {
    let seenSystemPrompt = "";
    const sttFetch = (async () =>
      new Response(JSON.stringify({ text: "Хочу головоломку с ящиками" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;

    const llmFetch = makeMockLlmFetch((body) => {
      seenSystemPrompt = body.messages[0]?.content ?? "";
      return JSON.stringify({
        mode: "puzzle",
        themeId: "detectives",
        customTheme: null,
        hero: null,
        goal: "Расставить ящики",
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
        payload: { nickname: "ГолосПазл" },
      });
      const session = AuthSessionResponseSchema.parse(reg.json());
      const boundary = "----VoicePuzzleBoundary";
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
      expect(seenSystemPrompt).toContain('"puzzle"');
      expect(VoiceParseIdeaResponseSchema.parse(res.json()).mode).toBe("puzzle");
    } finally {
      await app.close();
    }
  });

  it("N9: reviseGame preserves retryable: false on non-retryable LlmError", async () => {
    const currentShooter = makeShooterFixture();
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
      reviseGame(currentShooter, { instruction: "Поправь" }, client)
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
      reviseGame(currentShooter, { instruction: "Поправь" }, directClient)
    ).rejects.toMatchObject({
      code: "LLM_CONFIG_ERROR",
      retryable: false,
    });
  });

  it("P0-1 & P1-1: moderation allows puzzle grid row '#..DICK..#', blocks 'DICK' in text and blocks emojis in definition", () => {
    const moderation = createModerationService();
    const puzzleEntry = SAMPLE_GAME_ENTRIES.find((g) => g.definition.mode === "puzzle");
    expect(puzzleEntry).toBeTruthy();

    const cleanDef = structuredClone(puzzleEntry!.definition);
    cleanDef.puzzle!.rooms[0].grid[1] = "#..DICK..#";
    expect(moderation.moderateGameDefinition(cleanDef).ok).toBe(true);

    const badTextDef = structuredClone(puzzleEntry!.definition);
    badTextDef.title = "Тайна DICK";
    expect(moderation.moderateGameDefinition(badTextDef).ok).toBe(false);

    const emojiDef = structuredClone(puzzleEntry!.definition);
    emojiDef.summary = "Супер головоломка 🚀";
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

  it("P0-3: platformerBuilder keeps long final level with 6 middle blocks + boss_goal within 1380px without squishing boss/goal", () => {
    const basePalette = SAMPLE_GAME_ENTRIES[0].definition.palette;
    const bp = PlatformerBlueprintSchema.parse({
      mode: "platformer",
      subgenre: "classic",
      title: "Длинный Замок",
      summary: "Рыцарь проходит длинный путь к боссу.",
      genre: "Платформер",
      themeId: "castle",
      difficulty: "easy",
      accentColor: "#f59e0b",
      palette: basePalette,
      hero: { name: "Рыцарь", sprite: "knight", power: "dash" },
      levels: [
        {
          name: "Финал",
          biome: "castle",
          weather: "none",
          enemySprite: "slime",
          goalSprite: "flag",
          itemSprite: "coin",
          bossSprite: "dragon",
          bossPattern: "hop",
          bossHp: 4,
          blocks: [
            "start",
            "bridge_chasm",
            "split_path",
            "key_high",
            "mystery_boxes",
            "stairs",
            "bridge_chasm",
            "boss_goal",
          ],
        },
      ],
    });
    const game = buildPlatformerFromBlueprint(bp);
    const lvl = game.levels![0];
    expect(lvl.width).toBeLessThanOrEqual(1380);
    expect(lvl.boss).toBeDefined();
    expect(lvl.goal.x).toBeGreaterThan(lvl.boss!.x + 40);
    expect(lvl.goal.x).toBeLessThanOrEqual(lvl.width - 10);
  });

  it("P1-2: puzzle revise regenerates seed on structural change even when LLM echoes old seed", async () => {
    const basePalette = SAMPLE_GAME_ENTRIES[0].definition.palette;
    const initialBp = PuzzleBlueprintSchema.parse({
      mode: "puzzle",
      title: "Библиотека",
      summary: "Двигай книги на места.",
      genre: "Головоломка",
      themeId: "castle",
      difficulty: "easy",
      accentColor: "#f59e0b",
      palette: basePalette,
      hero: { name: "Маг", sprite: "wizard" },
      seed: 123456,
      rooms: [
        {
          name: "Зал 1",
          crateCount: 2,
          iceRatio: 0,
          fragileCount: 0,
          hasKeyDoor: false,
        },
        {
          name: "Зал 2",
          crateCount: 2,
          iceRatio: 0,
          fragileCount: 0,
          hasKeyDoor: false,
        },
        {
          name: "Зал 3",
          crateCount: 2,
          iceRatio: 0,
          fragileCount: 0,
          hasKeyDoor: false,
        },
        {
          name: "Зал 4",
          crateCount: 2,
          iceRatio: 0,
          fragileCount: 0,
          hasKeyDoor: false,
        },
      ],
    });
    const current = buildPuzzleFromBlueprint(initialBp);
    const client = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch(() =>
        JSON.stringify({
          blueprint: {
            ...initialBp,
            seed: 123456,
            rooms: [
              { name: "Зал 1", crateCount: 3, iceRatio: 0.2, fragileCount: 1, hasKeyDoor: false },
              ...initialBp.rooms.slice(1),
            ],
          },
          changeSummary: "Добавил ящик и лёд.",
        })
      ),
    });

    const revised = await reviseGame(current, { instruction: "Добавь ящик и лёд" }, client);
    expect(revised.definition.puzzleBlueprint?.seed).not.toBe(123456);
  });

  it("P1-3: platformer generate removes boss when user explicitly asks 'без босса'", async () => {
    const basePalette = SAMPLE_GAME_ENTRIES[0].definition.palette;
    const bp = {
      mode: "platformer",
      subgenre: "classic",
      title: "Мирный Лес",
      summary: "Прогулка по лесу.",
      genre: "Платформер",
      themeId: "forest",
      difficulty: "easy",
      accentColor: "#22c55e",
      palette: basePalette,
      hero: { name: "Лис", sprite: "fox", power: "double_jump" },
      levels: [
        {
          name: "Тропа",
          biome: "forest",
          weather: "none",
          enemySprite: "slime",
          goalSprite: "flag",
          itemSprite: "coin",
          bossSprite: "dragon",
          bossPattern: "hop",
          bossHp: 4,
          blocks: ["start", "gap", "stairs", "boss_goal"],
        },
      ],
    };
    const client = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch(() => JSON.stringify(bp)),
    });

    const generated = await generateGame(
      { mode: "platformer", freeIdea: "Прогулка по лесу без босса" },
      client
    );
    expect(generated.levels?.[0].boss).toBeUndefined();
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

  it("P2-4: 'пираты на волнах' falls back to platformer instead of shooter", async () => {
    const basePalette = SAMPLE_GAME_ENTRIES[0].definition.palette;
    const client = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch((_body, callIdx) => {
        if (callIdx === 1) return "not-json";
        return JSON.stringify({
          mode: "platformer",
          subgenre: "classic",
          title: "Пираты на волнах",
          summary: "Пират прыгает по кораблям.",
          genre: "Платформер",
          themeId: "underwater",
          difficulty: "easy",
          accentColor: "#38bdf8",
          palette: basePalette,
          hero: { name: "Пират", sprite: "pirate", power: "dash" },
          levels: [
            {
              name: "Палуба",
              biome: "underwater",
              weather: "none",
              enemySprite: "crab",
              goalSprite: "flag",
              itemSprite: "coin",
              blocks: ["start", "gap", "goal"],
            },
          ],
        });
      }),
    });

    const game = await generateGame({ freeIdea: "пираты на волнах" }, client);
    expect(game.mode).toBe("platformer");
  });

  it("genre switch on revise: platformer -> shooter when requested, but keeps platformer on 'Добавь стрельбу герою'", async () => {
    const platformerSample = SAMPLE_GAME_ENTRIES.find(
      (g) => g.definition.mode === "platformer"
    )!.definition;
    const shooterSample = SAMPLE_GAME_ENTRIES.find(
      (g) => g.definition.mode === "shooter"
    )!.definition;

    const switchClient = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch(() => JSON.stringify(shooterSample.shooterBlueprint)),
    });
    const switched = await reviseGame(
      platformerSample,
      { instruction: "Переделай игру в космический шутер" },
      switchClient
    );
    expect(switched.definition.mode).toBe("shooter");
    expect(switched.definition.shooter).toBeDefined();
    expect(switched.definition.level).toBeUndefined();
    expect(switched.definition.levels).toBeUndefined();

    const shootActionClient = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch(() =>
        JSON.stringify({
          blueprint: {
            ...(platformerSample.blueprint ?? {}),
            hero: { ...platformerSample.hero, action: "shoot" },
          },
          changeSummary: "Добавил герою стрельбу.",
        })
      ),
    });
    const stayedPlatformer = await reviseGame(
      platformerSample,
      { instruction: "Добавь стрельбу герою" },
      shootActionClient
    );
    expect(stayedPlatformer.definition.mode).toBe("platformer");
  });

  it("genre switch on revise: shooter -> puzzle switches to BFS-solvable puzzle", async () => {
    const shooterSample = SAMPLE_GAME_ENTRIES.find(
      (g) => g.definition.mode === "shooter"
    )!.definition;
    const puzzleSample = SAMPLE_GAME_ENTRIES.find(
      (g) => g.definition.mode === "puzzle"
    )!.definition;

    const client = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: makeMockLlmFetch(() => JSON.stringify(puzzleSample.puzzleBlueprint)),
    });
    const switched = await reviseGame(
      shooterSample,
      { instruction: "Поменяй жанр на головоломку с ящиками" },
      client
    );
    expect(switched.definition.mode).toBe("puzzle");
    expect(switched.definition.puzzle?.rooms.length).toBeGreaterThanOrEqual(4);
    expect(switched.definition.shooter).toBeUndefined();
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
