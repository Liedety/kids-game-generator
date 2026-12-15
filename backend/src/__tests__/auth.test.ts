import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ApiErrorResponseSchema,
  AuthSessionResponseSchema,
  CheckNicknameResponseSchema,
  SuggestNicknameResponseSchema,
  TransferCodeResponseSchema,
  UserPinResponseSchema,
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

  it("supports 4-digit PIN registration, nickname check, PIN login, and PIN read/update", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      // 1) Register with explicit 4-digit PIN
      const regRes = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ЛунныйТигр74", pin: "4827" },
      });
      expect(regRes.statusCode).toBe(201);
      const created = AuthSessionResponseSchema.parse(regRes.json());

      const pinRes = await app.inject({
        method: "GET",
        url: "/api/auth/pin",
        headers: { authorization: `Bearer ${created.token}` },
      });
      expect(pinRes.statusCode).toBe(200);
      expect(UserPinResponseSchema.parse(pinRes.json())).toEqual({ pin: "4827" });

      // 2) Check nickname endpoint (existing, free, invalid, moderated)
      const checkExisting = await app.inject({
        method: "GET",
        url: `/api/auth/check-nickname?nickname=${encodeURIComponent("лунныйтигр74")}`,
      });
      expect(checkExisting.statusCode).toBe(200);
      expect(CheckNicknameResponseSchema.parse(checkExisting.json())).toMatchObject({
        valid: true,
        exists: true,
        hasPin: true,
        nickname: "ЛунныйТигр74",
      });

      const checkFree = await app.inject({
        method: "GET",
        url: `/api/auth/check-nickname?nickname=${encodeURIComponent("НовыйНик99")}`,
      });
      expect(checkFree.statusCode).toBe(200);
      expect(CheckNicknameResponseSchema.parse(checkFree.json())).toMatchObject({
        valid: true,
        exists: false,
        hasPin: false,
      });

      const checkShort = await app.inject({
        method: "GET",
        url: "/api/auth/check-nickname?nickname=ab",
      });
      expect(CheckNicknameResponseSchema.parse(checkShort.json()).valid).toBe(false);

      // 3) Remote PIN login is blocked by default until user enables allowPinLogin
      const blockedByDefault = await app.inject({
        method: "POST",
        url: "/api/auth/login-pin",
        payload: { nickname: "ЛунныйТигр74", pin: "4827" },
      });
      expect(blockedByDefault.statusCode).toBe(403);
      expect(blockedByDefault.json().error.code).toBe("PIN_LOGIN_DISABLED");

      const enablePinRes = await app.inject({
        method: "PUT",
        url: "/api/auth/security",
        headers: { authorization: `Bearer ${created.token}` },
        payload: { allowPinLogin: true },
      });
      expect(enablePinRes.statusCode).toBe(200);
      expect(enablePinRes.json()).toEqual({ allowPinLogin: true });

      // Wrong PIN rejected, correct PIN creates new session for same user
      const badPinRes = await app.inject({
        method: "POST",
        url: "/api/auth/login-pin",
        payload: { nickname: "ЛунныйТигр74", pin: "0000" },
      });
      expect(badPinRes.statusCode).toBe(401);
      expect(badPinRes.json().error.code).toBe("INVALID_PIN");

      const loginOkRes = await app.inject({
        method: "POST",
        url: "/api/auth/login-pin",
        payload: { nickname: "лунныйтигр74", pin: "4827" },
      });
      expect(loginOkRes.statusCode).toBe(200);
      const loggedIn = AuthSessionResponseSchema.parse(loginOkRes.json());
      expect(loggedIn.user.id).toBe(created.user.id);
      expect(loggedIn.token).not.toBe(created.token);

      // 4) Update PIN and verify old PIN rejected / new PIN accepted
      const updateRes = await app.inject({
        method: "PUT",
        url: "/api/auth/pin",
        headers: { authorization: `Bearer ${created.token}` },
        payload: { pin: "9135" },
      });
      expect(updateRes.statusCode).toBe(200);
      expect(UserPinResponseSchema.parse(updateRes.json())).toEqual({ pin: "9135" });

      const oldPinAfterUpdate = await app.inject({
        method: "POST",
        url: "/api/auth/login-pin",
        payload: { nickname: "ЛунныйТигр74", pin: "4827" },
      });
      expect(oldPinAfterUpdate.statusCode).toBe(401);

      const newPinOk = await app.inject({
        method: "POST",
        url: "/api/auth/login-pin",
        payload: { nickname: "ЛунныйТигр74", pin: "9135" },
      });
      expect(newPinOk.statusCode).toBe(200);

      // 5) Legacy user without explicit PIN still gets auto-generated 4-digit PIN
      const legacyReg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "СтарыйИгрок1" },
      });
      expect(legacyReg.statusCode).toBe(201);
      const legacySession = AuthSessionResponseSchema.parse(legacyReg.json());
      const legacyPinRes = await app.inject({
        method: "GET",
        url: "/api/auth/pin",
        headers: { authorization: `Bearer ${legacySession.token}` },
      });
      expect(legacyPinRes.statusCode).toBe(200);
      expect(UserPinResponseSchema.parse(legacyPinRes.json()).pin).toMatch(/^\d{4}$/);
    } finally {
      await app.close();
    }
  });

  it("rate limits failed POST /api/auth/login-pin attempts per nickname across IPs and resets on success or after 10 min (P1-6)", async () => {
    let nowMs = new Date("2026-12-13T00:00:00.000Z").getTime();
    const app = await buildApp({
      now: () => new Date(nowMs),
      config: { databasePath: ":memory:", trustProxy: true },
    });

    try {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        headers: { "x-forwarded-for": "192.0.2.1" },
        payload: { nickname: "ПинЗащита7", pin: "2468" },
      });
      expect(reg.statusCode).toBe(201);
      await app.inject({
        method: "PUT",
        url: "/api/auth/security",
        headers: { authorization: `Bearer ${reg.json().token}` },
        payload: { allowPinLogin: true },
      });

      for (let i = 0; i < 5; i += 1) {
        const wrong = await app.inject({
          method: "POST",
          url: "/api/auth/login-pin",
          headers: { "x-forwarded-for": `192.0.2.${i + 10}` },
          payload: { nickname: i % 2 === 0 ? "ПинЗащита7" : "пинзащита7", pin: "0000" },
        });
        expect(wrong.statusCode).toBe(401);
      }

      // 6th attempt from yet another IP is blocked for the same nickname
      const blocked = await app.inject({
        method: "POST",
        url: "/api/auth/login-pin",
        headers: { "x-forwarded-for": "192.0.2.99" },
        payload: { nickname: "ПинЗащита7", pin: "2468" },
      });
      expect(blocked.statusCode).toBe(429);
      expect(ApiErrorResponseSchema.parse(blocked.json()).error.code).toBe("RATE_LIMITED");

      // Advance clock past 10-minute window -> allowed again and resets on success
      nowMs += 10 * 60 * 1000 + 1000;

      const okRes = await app.inject({
        method: "POST",
        url: "/api/auth/login-pin",
        headers: { "x-forwarded-for": "192.0.2.100" },
        payload: { nickname: "ПинЗащита7", pin: "2468" },
      });
      expect(okRes.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });

  it("persists PIN brute-force lockout across app restarts in SQLite", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kids-pin-persist-"));
    const dbPath = path.join(tmpDir, "pin-lockout.sqlite");

    try {
      const app1 = await buildApp({ config: { databasePath: dbPath } });
      const reg1 = await app1.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "СтойкийНик", pin: "1357" },
      });
      await app1.inject({
        method: "PUT",
        url: "/api/auth/security",
        headers: { authorization: `Bearer ${reg1.json().token}` },
        payload: { allowPinLogin: true },
      });
      for (let i = 0; i < 5; i += 1) {
        const wrong = await app1.inject({
          method: "POST",
          url: "/api/auth/login-pin",
          headers: { "x-forwarded-for": `198.51.100.${i + 10}` },
          payload: { nickname: "СтойкийНик", pin: "9999" },
        });
        expect(wrong.statusCode).toBe(401);
      }
      await app1.close();

      // New app instance reading same SQLite file must still enforce lockout
      const app2 = await buildApp({ config: { databasePath: dbPath } });
      try {
        const blocked = await app2.inject({
          method: "POST",
          url: "/api/auth/login-pin",
          headers: { "x-forwarded-for": "198.51.100.99" },
          payload: { nickname: "СтойкийНик", pin: "1357" },
        });
        expect(blocked.statusCode).toBe(429);
        expect(ApiErrorResponseSchema.parse(blocked.json()).error.code).toBe("RATE_LIMITED");
      } finally {
        await app2.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("requires valid 4-digit PIN to delete account and cascades deletion", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const regRes = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "УдаляемыйГерой", pin: "2580" },
      });
      expect(regRes.statusCode).toBe(201);
      const created = AuthSessionResponseSchema.parse(regRes.json());

      // Wrong PIN -> 401 INVALID_PIN, user remains intact
      const wrongRes = await app.inject({
        method: "POST",
        url: "/api/auth/delete-account",
        headers: { authorization: `Bearer ${created.token}` },
        payload: { pin: "9999" },
      });
      expect(wrongRes.statusCode).toBe(401);
      expect(ApiErrorResponseSchema.parse(wrongRes.json()).error.code).toBe("INVALID_PIN");

      const stillMeRes = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: { authorization: `Bearer ${created.token}` },
      });
      expect(stillMeRes.statusCode).toBe(200);

      // Valid PIN -> 200 deleted, user + session removed
      const okRes = await app.inject({
        method: "POST",
        url: "/api/auth/delete-account",
        headers: { authorization: `Bearer ${created.token}` },
        payload: { pin: "2580" },
      });
      expect(okRes.statusCode).toBe(200);
      expect(okRes.json()).toEqual({ deleted: true, userId: created.user.id });

      const goneMeRes = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: { authorization: `Bearer ${created.token}` },
      });
      expect(goneMeRes.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it("awards collected coins on public game completion and unlocks paid avatars including verity", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const regRes = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ЛовецМонет99", pin: "1122" },
      });
      expect(regRes.statusCode).toBe(201);
      const created = AuthSessionResponseSchema.parse(regRes.json());
      expect(created.user.coins).toBe(0);
      expect(created.user.unlockedAvatars).toEqual(["unicorn", "pirate", "panda"]);

      // Find a seeded published game
      const catalogRes = await app.inject({
        method: "GET",
        url: "/api/catalog",
      });
      expect(catalogRes.statusCode).toBe(200);
      const publishedId = catalogRes.json().items[0].id as string;

      // Attempting to buy locked avatar before earning coins fails with 400
      const poorBuyRes = await app.inject({
        method: "POST",
        url: "/api/auth/avatars/purchase",
        headers: { authorization: `Bearer ${created.token}` },
        payload: { avatarId: "shark" },
      });
      expect(poorBuyRes.statusCode).toBe(400);
      expect(ApiErrorResponseSchema.parse(poorBuyRes.json()).error.code).toBe(
        "INSUFFICIENT_COINS"
      );

      // Complete public game 3 times (50 coins total within ceiling)
      for (let i = 0; i < 2; i += 1) {
        const compRes = await app.inject({
          method: "POST",
          url: `/api/catalog/${publishedId}/complete`,
          headers: { authorization: `Bearer ${created.token}` },
          payload: { coinsCollected: 25 },
        });
        expect(compRes.statusCode).toBe(200);
      }

      const meAfterCoins = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: { authorization: `Bearer ${created.token}` },
      });
      expect(meAfterCoins.statusCode).toBe(200);
      expect(meAfterCoins.json().user.coins).toBe(50);

      // Non-existent or draft game completion fails with 404
      const missingRes = await app.inject({
        method: "POST",
        url: "/api/catalog/non-existent-draft/complete",
        headers: { authorization: `Bearer ${created.token}` },
        payload: { coinsCollected: 10 },
      });
      expect(missingRes.statusCode).toBe(404);

      // Buy shark (50 coins) -> 0 coins left, shark unlocked
      const buyShark = await app.inject({
        method: "POST",
        url: "/api/auth/avatars/purchase",
        headers: { authorization: `Bearer ${created.token}` },
        payload: { avatarId: "shark" },
      });
      expect(buyShark.statusCode).toBe(200);
      expect(buyShark.json().coins).toBe(0);
      expect(buyShark.json().unlockedAvatars).toContain("shark");

      // Credit 500 coins to unlock Verity (within route rate-limit)
      app.ctx.authService.awardCoins(created.user.id, 250);
      app.ctx.authService.awardCoins(created.user.id, 250);

      const buyVerity = await app.inject({
        method: "POST",
        url: "/api/auth/avatars/purchase",
        headers: { authorization: `Bearer ${created.token}` },
        payload: { avatarId: "verity" },
      });
      expect(buyVerity.statusCode).toBe(200);
      expect(buyVerity.json().coins).toBe(0);
      expect(buyVerity.json().unlockedAvatars).toContain("verity");
    } finally {
      await app.close();
    }
  });

  it("persists active avatarId and serves public player profiles via GET /api/players/:nickname", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const register = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ПубличныйГерой5" },
      });
      expect(register.statusCode).toBe(201);
      const { token, user } = register.json();
      expect(user.avatarId).toBe("unicorn");

      // Cannot equip a locked shop avatar
      const lockedAttempt = await app.inject({
        method: "PUT",
        url: "/api/auth/avatar",
        headers: { authorization: `Bearer ${token}` },
        payload: { avatarId: "verity" },
      });
      expect(lockedAttempt.statusCode).toBe(403);
      expect(lockedAttempt.json().error.code).toBe("AVATAR_LOCKED");

      // Unlock shark and equip it
      app.ctx.authService.awardCoins(user.id, 50);
      await app.inject({
        method: "POST",
        url: "/api/auth/avatars/purchase",
        headers: { authorization: `Bearer ${token}` },
        payload: { avatarId: "shark" },
      });

      const equipShark = await app.inject({
        method: "PUT",
        url: "/api/auth/avatar",
        headers: { authorization: `Bearer ${token}` },
        payload: { avatarId: "shark" },
      });
      expect(equipShark.statusCode).toBe(200);
      expect(equipShark.json().avatarId).toBe("shark");

      // Case-insensitive Cyrillic lookup returns equipped avatarId & unlocked count
      const playerProfile = await app.inject({
        method: "GET",
        url: `/api/players/${encodeURIComponent("публичныйгерой5")}`,
      });
      expect(playerProfile.statusCode).toBe(200);
      expect(playerProfile.json().player.nickname).toBe("ПубличныйГерой5");
      expect(playerProfile.json().player.avatarId).toBe("shark");
      expect(playerProfile.json().player.unlockedCount).toBe(4);
      expect(playerProfile.json().games).toEqual([]);

      // Starter studio author profile returns seeded published games
      const studioProfile = await app.inject({
        method: "GET",
        url: `/api/players/${encodeURIComponent("СтудияИгр")}`,
      });
      expect(studioProfile.statusCode).toBe(200);
      expect(studioProfile.json().player.nickname).toBe("СтудияИгр");
      expect(studioProfile.json().games.length).toBeGreaterThan(0);
      expect(studioProfile.json().player.gamesCount).toBe(
        studioProfile.json().games.length
      );

      // Unknown player -> 404
      const missingProfile = await app.inject({
        method: "GET",
        url: "/api/players/NoSuchPlayerXYZ999",
      });
      expect(missingProfile.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });

  it("applies equipped avatar coin multiplier on public game completion", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const register = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "МножительГерой7" },
      });
      expect(register.statusCode).toBe(201);
      const { token, user } = register.json();

      const studioProfile = await app.inject({
        method: "GET",
        url: `/api/players/${encodeURIComponent("СтудияИгр")}`,
      });
      const publishedId = studioProfile.json().games[0].id as string;

      // Starter unicorn -> x1
      const baseRun = await app.inject({
        method: "POST",
        url: `/api/catalog/${publishedId}/complete`,
        headers: { authorization: `Bearer ${token}` },
        payload: { coinsCollected: 20 },
      });
      expect(baseRun.statusCode).toBe(200);
      expect(baseRun.json().awardedCoins).toBe(20);
      expect(baseRun.json().baseCoins).toBe(20);
      expect(baseRun.json().multiplier).toBe(1);

      // Unlock and equip Verity -> x2
      app.ctx.authService.awardCoins(user.id, 250);
      app.ctx.authService.awardCoins(user.id, 250);
      const buyVerity = await app.inject({
        method: "POST",
        url: "/api/auth/avatars/purchase",
        headers: { authorization: `Bearer ${token}` },
        payload: { avatarId: "verity" },
      });
      expect(buyVerity.statusCode).toBe(200);

      const equipVerity = await app.inject({
        method: "PUT",
        url: "/api/auth/avatar",
        headers: { authorization: `Bearer ${token}` },
        payload: { avatarId: "verity" },
      });
      expect(equipVerity.statusCode).toBe(200);

      const coinsBeforeBoost = buyVerity.json().coins as number;
      const boostedRun = await app.inject({
        method: "POST",
        url: `/api/catalog/${publishedId}/complete`,
        headers: { authorization: `Bearer ${token}` },
        payload: { coinsCollected: 20 },
      });
      expect(boostedRun.statusCode).toBe(200);
      expect(boostedRun.json().awardedCoins).toBe(40);
      expect(boostedRun.json().baseCoins).toBe(20);
      expect(boostedRun.json().multiplier).toBe(2);
      expect(boostedRun.json().totalCoins).toBe(coinsBeforeBoost + 40);
    } finally {
      await app.close();
    }
  });

  it("rejects weak PINs, defaults remote PIN login off, and revokes other sessions on logout-others", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const weakReg1 = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ТестПинОдин", pin: "1234" },
      });
      expect(weakReg1.statusCode).toBe(400);
      expect(ApiErrorResponseSchema.parse(weakReg1.json()).error.code).toBe("WEAK_PIN");

      const weakReg2 = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ТестПинДва", pin: "0000" },
      });
      expect(weakReg2.statusCode).toBe(400);
      expect(ApiErrorResponseSchema.parse(weakReg2.json()).error.code).toBe("WEAK_PIN");

      const okReg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "НадёжныйКот9", pin: "4729" },
      });
      expect(okReg.statusCode).toBe(201);
      const dev1 = AuthSessionResponseSchema.parse(okReg.json());
      expect(dev1.user.allowPinLogin).toBe(false);

      const weakUpdate = await app.inject({
        method: "PUT",
        url: "/api/auth/pin",
        headers: { authorization: `Bearer ${dev1.token}` },
        payload: { pin: "7777" },
      });
      expect(weakUpdate.statusCode).toBe(400);
      expect(ApiErrorResponseSchema.parse(weakUpdate.json()).error.code).toBe("WEAK_PIN");

      const chk = await app.inject({
        method: "GET",
        url: `/api/auth/check-nickname?nickname=${encodeURIComponent("НадёжныйКот9")}`,
      });
      expect(chk.statusCode).toBe(200);
      expect(chk.json().allowPinLogin).toBe(false);

      // Device 2 joins using one-time transfer code
      const codeRes = await app.inject({
        method: "POST",
        url: "/api/auth/transfer-code",
        headers: { authorization: `Bearer ${dev1.token}` },
      });
      expect(codeRes.statusCode).toBe(201);
      const redeemRes = await app.inject({
        method: "POST",
        url: "/api/auth/redeem-transfer",
        payload: { code: codeRes.json().code },
      });
      expect(redeemRes.statusCode).toBe(200);
      const dev2 = AuthSessionResponseSchema.parse(redeemRes.json());
      expect(dev2.token).not.toBe(dev1.token);

      // Both devices can access /api/auth/me before revocation
      expect(
        (
          await app.inject({
            method: "GET",
            url: "/api/auth/me",
            headers: { authorization: `Bearer ${dev2.token}` },
          })
        ).statusCode
      ).toBe(200);

      // Device 1 revokes all other sessions
      const revokeRes = await app.inject({
        method: "POST",
        url: "/api/auth/logout-others",
        headers: { authorization: `Bearer ${dev1.token}` },
        payload: {},
      });
      expect(revokeRes.statusCode).toBe(200);
      expect(revokeRes.json()).toEqual({ revokedCount: 1 });

      // Device 2 is now unauthorized while Device 1 remains active
      expect(
        (
          await app.inject({
            method: "GET",
            url: "/api/auth/me",
            headers: { authorization: `Bearer ${dev2.token}` },
          })
        ).statusCode
      ).toBe(401);
      expect(
        (
          await app.inject({
            method: "GET",
            url: "/api/auth/me",
            headers: { authorization: `Bearer ${dev1.token}` },
          })
        ).statusCode
      ).toBe(200);
    } finally {
      await app.close();
    }
  });
});
