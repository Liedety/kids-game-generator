import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ApiErrorResponseSchema,
  AuthSessionResponseSchema,
  SuggestNicknameResponseSchema,
  TransferCodeResponseSchema,
} from "@kids-game/shared";
import { buildApp } from "../app.js";
import { createDbClient } from "../db/client.js";
import { sha256Hex } from "../services/authService.js";

describe("health, SQLite, CORS, and auth (ФТ-1)", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("initializes file-backed SQLite in WAL mode with foreign_keys=ON and all tables", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kids-db-"));
    tempDirs.push(dir);
    const dbPath = path.join(dir, "nested", "app.sqlite");

    const db = createDbClient(dbPath);
    try {
      const journalMode = db.pragma("journal_mode", { simple: true });
      const foreignKeys = db.pragma("foreign_keys", { simple: true });
      const tables = db
        .prepare<[], { name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table'"
        )
        .all()
        .map((r) => r.name);

      expect(String(journalMode).toLowerCase()).toBe("wal");
      expect(foreignKeys).toBe(1);
      expect(tables).toEqual(
        expect.arrayContaining([
          "users",
          "sessions",
          "transfer_codes",
          "games",
          "game_likes",
        ])
      );
    } finally {
      db.close();
    }
  });

  it("responds on GET /api/health and handles CORS for PWA and Capacitor origins", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      for (const origin of [
        "http://localhost:5173",
        "capacitor://localhost",
        "https://localhost",
      ]) {
        const res = await app.inject({
          method: "GET",
          url: "/api/health",
          headers: { origin },
        });
        expect(res.statusCode).toBe(200);
        expect(res.headers["access-control-allow-origin"]).toBe(origin);
        expect(res.json()).toEqual({
          ok: true,
          service: "kids-game-generator-backend",
        });
      }

      const disallowedRes = await app.inject({
        method: "GET",
        url: "/api/health",
        headers: { origin: "https://evil.example.com" },
      });
      expect(disallowedRes.statusCode).toBe(200);
      expect(disallowedRes.headers["access-control-allow-origin"]).toBeUndefined();
    } finally {
      await app.close();
    }
  });

  it("registers nickname, stores SHA-256 token hash only, rejects duplicates with suggestions, and enforces moderation", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const suggestRes = await app.inject({
        method: "GET",
        url: "/api/auth/suggest-nickname",
      });
      expect(suggestRes.statusCode).toBe(200);
      const suggested = SuggestNicknameResponseSchema.parse(suggestRes.json());
      expect(suggested.nickname.length).toBeGreaterThanOrEqual(3);
      expect(suggested.nickname.length).toBeLessThanOrEqual(20);

      const regRes = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "КосмоКот42" },
      });
      expect(regRes.statusCode).toBe(201);
      const session = AuthSessionResponseSchema.parse(regRes.json());
      expect(session.user.nickname).toBe("КосмоКот42");
      expect(session.token).toHaveLength(64); // 256-bit hex token

      const storedSession = app.ctx.db
        .prepare<[], { token_hash: string }>(
          "SELECT token_hash FROM sessions LIMIT 1"
        )
        .get();
      expect(storedSession?.token_hash).toBe(sha256Hex(session.token));
      expect(storedSession?.token_hash).not.toBe(session.token);

      // Duplicate check (case-insensitive)
      const dupRes = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "космокот42" },
      });
      expect(dupRes.statusCode).toBe(409);
      const dupBody = ApiErrorResponseSchema.parse(dupRes.json());
      expect(dupBody.error.code).toBe("NICKNAME_TAKEN");
      expect(dupBody.error.suggestedNicknames?.length).toBeGreaterThanOrEqual(1);

      // Unsafe nickname rejected by moderation
      const unsafeRes = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "t.me/my_nick" },
      });
      expect(unsafeRes.statusCode).toBe(422);
      const unsafeBody = ApiErrorResponseSchema.parse(unsafeRes.json());
      expect(unsafeBody.error.code).toBe("MODERATION_REJECTED");
      expect(unsafeBody.error.violations?.length).toBeGreaterThanOrEqual(1);

      // Too short nickname
      const shortRes = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ab" },
      });
      expect(shortRes.statusCode).toBe(400);

      // GET /api/auth/me without & with token
      const unauthMe = await app.inject({
        method: "GET",
        url: "/api/auth/me",
      });
      expect(unauthMe.statusCode).toBe(401);

      const authMe = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: {
          authorization: `Bearer ${session.token}`,
        },
      });
      expect(authMe.statusCode).toBe(200);
      expect(authMe.json()).toEqual({ user: session.user });
    } finally {
      await app.close();
    }
  });

  it("creates 5-min one-time transfer code, redeems once, blocks reuse, and respects expiry + rate limit", async () => {
    let currentTime = new Date("2026-12-10T20:00:00.000Z");
    const app = await buildApp({
      config: { databasePath: ":memory:" },
      now: () => currentTime,
    });

    try {
      const regRes = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ПиратБим" },
      });
      const player = AuthSessionResponseSchema.parse(regRes.json());

      // 1) Create transfer code & verify SHA-256 hash storage + one-time redemption
      const codeRes = await app.inject({
        method: "POST",
        url: "/api/auth/transfer-code",
        headers: { authorization: `Bearer ${player.token}` },
      });
      expect(codeRes.statusCode).toBe(201);
      const codeData = TransferCodeResponseSchema.parse(codeRes.json());
      expect(codeData.ttlSeconds).toBe(300);

      const expectedCodeHash = sha256Hex(
        codeData.code.toUpperCase().replace(/[\s-]+/g, "")
      );
      const storedCode = app.ctx.db
        .prepare<[string], { code_hash: string }>(
          "SELECT code_hash FROM transfer_codes WHERE code_hash = ?"
        )
        .get(expectedCodeHash);
      expect(storedCode?.code_hash).toBe(expectedCodeHash);

      const redeemOk = await app.inject({
        method: "POST",
        url: "/api/auth/redeem-transfer",
        payload: { code: codeData.code.toLowerCase().replace("-", " ") },
      });
      expect(redeemOk.statusCode).toBe(200);
      const transferred = AuthSessionResponseSchema.parse(redeemOk.json());
      expect(transferred.user.id).toBe(player.user.id);
      expect(transferred.user.nickname).toBe("ПиратБим");
      expect(transferred.token).not.toBe(player.token);

      // Reusing same code must fail
      const redeemAgain = await app.inject({
        method: "POST",
        url: "/api/auth/redeem-transfer",
        payload: { code: codeData.code },
      });
      expect(redeemAgain.statusCode).toBe(400);
      expect(redeemAgain.json().error.code).toBe("TRANSFER_CODE_USED");

      // 2) Expiry check after +5 minutes
      const secondCodeRes = await app.inject({
        method: "POST",
        url: "/api/auth/transfer-code",
        headers: { authorization: `Bearer ${player.token}` },
      });
      const secondCode = TransferCodeResponseSchema.parse(secondCodeRes.json());

      currentTime = new Date(currentTime.getTime() + 5 * 60 * 1000 + 1000);
      const expiredRes = await app.inject({
        method: "POST",
        url: "/api/auth/redeem-transfer",
        payload: { code: secondCode.code },
      });
      expect(expiredRes.statusCode).toBe(400);
      expect(expiredRes.json().error.code).toBe("TRANSFER_CODE_EXPIRED");

      // 3) Strict rate-limit on /api/auth/redeem-transfer (5 / 10 min) -> 6th request gets 429
      // Already made 3 requests above; 2 more succeed (4th, 5th), 6th must return 429
      for (let i = 0; i < 2; i += 1) {
        const res = await app.inject({
          method: "POST",
          url: "/api/auth/redeem-transfer",
          payload: { code: "BADCODE1" },
        });
        expect(res.statusCode).toBe(400);
      }

      const rateLimitedRes = await app.inject({
        method: "POST",
        url: "/api/auth/redeem-transfer",
        payload: { code: "BADCODE2" },
      });
      expect(rateLimitedRes.statusCode).toBe(429);
      const rlBody = ApiErrorResponseSchema.parse(rateLimitedRes.json());
      expect(rlBody.error.code).toBe("RATE_LIMITED");

      // 4) Transfer code attempt limit enforcement inside authService
      for (let i = 0; i < 4; i += 1) {
        expect(() => app.ctx.authService.redeemTransferCode(secondCode.code)).toThrow();
      }
      try {
        app.ctx.authService.redeemTransferCode(secondCode.code);
        expect.unreachable("Expected TRANSFER_CODE_LIMIT_EXCEEDED");
      } catch (err) {
        expect(err).toMatchObject({
          statusCode: 429,
          code: "TRANSFER_CODE_LIMIT_EXCEEDED",
        });
      }
    } finally {
      await app.close();
    }
  });
});
