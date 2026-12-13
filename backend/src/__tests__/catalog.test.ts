import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  ApiErrorResponseSchema,
  AuthSessionResponseSchema,
  CatalogResponseSchema,
  DeleteGameResponseSchema,
  GameResponseSchema,
  LikeToggleResponseSchema,
  MyGamesResponseSchema,
  PlayCounterResponseSchema,
  SAMPLE_GAMES,
  type GameDefinition,
} from "@kids-game/shared";
import { buildApp } from "../app.js";
import { seedSampleGames, SYSTEM_AUTHOR_NICKNAME } from "../db/seed.js";

function insertDraftGame(
  app: Awaited<ReturnType<typeof buildApp>>,
  authorId: string,
  definition: GameDefinition | Record<string, unknown>,
  overrides: {
    id?: string;
    status?: "draft" | "published";
    title?: string;
    summary?: string;
    themeId?: string;
    mode?: "platformer";
    playsCount?: number;
    likesCount?: number;
    createdAt?: string;
    publishedAt?: string | null;
  } = {}
): string {
  const id = overrides.id ?? crypto.randomUUID();
  const defRecord = definition as Partial<GameDefinition>;
  const nowIso = overrides.createdAt ?? "2026-12-10T18:00:00.000Z";

  app.ctx.db
    .prepare(
      `INSERT INTO games (
        id, author_id, status, version, theme_id, mode, title, summary,
        definition_json, last_change_summary, plays_count, likes_count,
        created_at, updated_at, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      authorId,
      overrides.status ?? "draft",
      1,
      overrides.themeId ?? defRecord.themeId ?? "space",
      overrides.mode ?? defRecord.mode ?? "platformer",
      overrides.title ?? defRecord.title ?? "Тестовая игра",
      overrides.summary ?? defRecord.summary ?? "Описание тестовой игры",
      JSON.stringify(definition),
      null,
      overrides.playsCount ?? 0,
      overrides.likesCount ?? 0,
      nowIso,
      nowIso,
      overrides.publishedAt ?? null
    );

  return id;
}

describe("seed, publish platformer moderation, and catalog API (T4)", () => {
  it("idempotently seeds 6 starter Sticker Platformer SAMPLE_GAMES", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
      seed: false,
    });

    try {
      const first = seedSampleGames(app.ctx.db);
      expect(first.seededCount).toBe(6);

      const second = seedSampleGames(app.ctx.db);
      expect(second.seededCount).toBe(0);

      const res = await app.inject({
        method: "GET",
        url: "/api/catalog",
      });
      expect(res.statusCode).toBe(200);
      const catalog = CatalogResponseSchema.parse(res.json());
      expect(catalog.total).toBe(6);
      expect(catalog.items).toHaveLength(6);
      expect(new Set(catalog.items.map((item) => item.mode))).toEqual(
        new Set(["platformer"])
      );
      expect(
        catalog.items.every((item) => Boolean(item.cover?.stickerCover?.heroSvg))
      ).toBe(true);
      expect(
        catalog.items.every((item) => item.authorNickname === SYSTEM_AUTHOR_NICKNAME)
      ).toBe(true);
    } finally {
      await app.close();
    }
  });

  it("enforces draft visibility on GET /api/games/:id and returns author's games on GET /api/games/mine", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const regA = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "АвторАлиса" },
      });
      const playerA = AuthSessionResponseSchema.parse(regA.json());

      const regB = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ИгрокБорис" },
      });
      const playerB = AuthSessionResponseSchema.parse(regB.json());

      const draftId = insertDraftGame(
        app,
        playerA.user.id,
        structuredClone(SAMPLE_GAMES[0]),
        { id: "draft-alice-1", title: "Секретный черновик Алисы" }
      );
      const pubId = insertDraftGame(
        app,
        playerA.user.id,
        structuredClone(SAMPLE_GAMES[2]),
        {
          id: "pub-alice-2",
          status: "published",
          publishedAt: "2026-12-10T19:00:00.000Z",
        }
      );

      const guestDraft = await app.inject({
        method: "GET",
        url: `/api/games/${draftId}`,
      });
      expect(guestDraft.statusCode).toBe(403);

      const otherDraft = await app.inject({
        method: "GET",
        url: `/api/games/${draftId}`,
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      expect(otherDraft.statusCode).toBe(403);

      const authorDraft = await app.inject({
        method: "GET",
        url: `/api/games/${draftId}`,
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(authorDraft.statusCode).toBe(200);
      expect(GameResponseSchema.parse(authorDraft.json()).game.status).toBe("draft");

      const guestPub = await app.inject({
        method: "GET",
        url: `/api/games/${pubId}`,
      });
      expect(guestPub.statusCode).toBe(200);
      expect(GameResponseSchema.parse(guestPub.json()).game.status).toBe(
        "published"
      );

      const mineA = await app.inject({
        method: "GET",
        url: "/api/games/mine",
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(mineA.statusCode).toBe(200);
      const mineGamesA = MyGamesResponseSchema.parse(mineA.json()).games;
      expect(mineGamesA.map((g) => g.id).sort()).toEqual(
        [draftId, pubId].sort()
      );

      const mineB = await app.inject({
        method: "GET",
        url: "/api/games/mine",
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      expect(mineB.statusCode).toBe(200);
      expect(MyGamesResponseSchema.parse(mineB.json()).games).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it("rejects publishing games with HTML/metadata moderation violations or invalid schema and keeps status as draft", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const regA = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ТворецМакс" },
      });
      const playerA = AuthSessionResponseSchema.parse(regA.json());

      const regB = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ГостьИван" },
      });
      const playerB = AuthSessionResponseSchema.parse(regB.json());

      const unsafeGame = structuredClone(SAMPLE_GAMES[1]);
      unsafeGame.summary = "Открывай https://bad-link.ru и получи приз";
      unsafeGame.hero.name = "t.me/secret_chat";

      const unsafeId = insertDraftGame(app, playerA.user.id, unsafeGame, {
        id: "unsafe-draft-1",
      });

      const forbiddenPublish = await app.inject({
        method: "POST",
        url: `/api/games/${unsafeId}/publish`,
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      expect(forbiddenPublish.statusCode).toBe(403);

      const rejectRes = await app.inject({
        method: "POST",
        url: `/api/games/${unsafeId}/publish`,
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(rejectRes.statusCode).toBe(422);
      const rejectBody = ApiErrorResponseSchema.parse(rejectRes.json());
      expect(rejectBody.error.code).toBe("MODERATION_REJECTED");
      expect(rejectBody.error.violations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "link",
            field: "summary",
          }),
          expect.objectContaining({
            type: "contact",
            field: "hero.name",
          }),
        ])
      );

      const stillDraft = app.ctx.db
        .prepare<[string], { status: string }>(
          "SELECT status FROM games WHERE id = ?"
        )
        .get(unsafeId);
      expect(stillDraft?.status).toBe("draft");

      const badSchemaId = insertDraftGame(
        app,
        playerA.user.id,
        { title: "Сломанная", mode: "platformer", level: { platforms: [] } },
        { id: "bad-schema-draft" }
      );
      const badSchemaRes = await app.inject({
        method: "POST",
        url: `/api/games/${badSchemaId}/publish`,
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(badSchemaRes.statusCode).toBe(422);
      const badBody = ApiErrorResponseSchema.parse(badSchemaRes.json());
      expect(badBody.error.code).toBe("MODERATION_REJECTED");
      expect(badBody.error.violations?.some((v) => v.type === "invalid_schema")).toBe(
        true
      );

      const cleanId = insertDraftGame(
        app,
        playerA.user.id,
        structuredClone(SAMPLE_GAMES[0]),
        { id: "clean-draft-1" }
      );
      const publishOk = await app.inject({
        method: "POST",
        url: `/api/games/${cleanId}/publish`,
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(publishOk.statusCode).toBe(200);
      const published = GameResponseSchema.parse(publishOk.json()).game;
      expect(published.status).toBe("published");
      expect(published.publishedAt).toBeTruthy();

      const catalogRes = await app.inject({
        method: "GET",
        url: "/api/catalog",
      });
      const catalog = CatalogResponseSchema.parse(catalogRes.json());
      expect(catalog.total).toBe(7);
      expect(catalog.items.some((item) => item.id === cleanId)).toBe(true);
    } finally {
      await app.close();
    }
  });

  it("supports catalog sorting, theme filtering, Unicode search, pagination, play counter, and per-user likes", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const regA = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "КатяЗвезда" },
      });
      const playerA = AuthSessionResponseSchema.parse(regA.json());

      const regB = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ПетяКомет" },
      });
      const playerB = AuthSessionResponseSchema.parse(regB.json());

      const unauthLike = await app.inject({
        method: "POST",
        url: "/api/catalog/sample-sticker-shark-sneakers/like",
      });
      expect(unauthLike.statusCode).toBe(401);

      const draftId = insertDraftGame(
        app,
        playerA.user.id,
        structuredClone(SAMPLE_GAMES[0]),
        { id: "draft-hidden" }
      );
      const playDraft = await app.inject({
        method: "POST",
        url: `/api/catalog/${draftId}/play`,
      });
      expect(playDraft.statusCode).toBe(404);

      for (let i = 0; i < 3; i += 1) {
        const playRes = await app.inject({
          method: "POST",
          url: "/api/catalog/sample-sticker-pirate-fox/play",
        });
        expect(playRes.statusCode).toBe(200);
        expect(PlayCounterResponseSchema.parse(playRes.json()).playsCount).toBe(
          i + 1
        );
      }

      const likeA1 = await app.inject({
        method: "POST",
        url: "/api/catalog/sample-sticker-space-cat/like",
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(likeA1.statusCode).toBe(200);
      expect(LikeToggleResponseSchema.parse(likeA1.json())).toEqual({
        likesCount: 1,
        likedByMe: true,
      });

      const likeB1 = await app.inject({
        method: "POST",
        url: "/api/catalog/sample-sticker-space-cat/like",
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      expect(LikeToggleResponseSchema.parse(likeB1.json())).toEqual({
        likesCount: 2,
        likedByMe: true,
      });

      const likeA2 = await app.inject({
        method: "POST",
        url: "/api/catalog/sample-sticker-space-cat/like",
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(LikeToggleResponseSchema.parse(likeA2.json())).toEqual({
        likesCount: 1,
        likedByMe: false,
      });

      const popularRes = await app.inject({
        method: "GET",
        url: "/api/catalog?sort=popular",
      });
      const popular = CatalogResponseSchema.parse(popularRes.json());
      expect(popular.items[0].id).toBe("sample-sticker-pirate-fox");

      const topRatedB = await app.inject({
        method: "GET",
        url: "/api/catalog?sort=top_rated",
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      const topB = CatalogResponseSchema.parse(topRatedB.json());
      expect(topB.items[0].id).toBe("sample-sticker-space-cat");
      expect(topB.items[0].likedByMe).toBe(true);

      const topRatedA = await app.inject({
        method: "GET",
        url: "/api/catalog?sort=top_rated",
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(
        CatalogResponseSchema.parse(topRatedA.json()).items[0].likedByMe
      ).toBe(false);

      const themeRes = await app.inject({
        method: "GET",
        url: "/api/catalog?theme=pirates",
      });
      const themeCatalog = CatalogResponseSchema.parse(themeRes.json());
      expect(themeCatalog.total).toBeGreaterThanOrEqual(1);
      expect(
        themeCatalog.items.some((item) => item.id === "sample-sticker-pirate-fox")
      ).toBe(true);

      const searchRes = await app.inject({
        method: "GET",
        url: `/api/catalog?q=${encodeURIComponent("ПИРАТ")}`,
      });
      const searchCatalog = CatalogResponseSchema.parse(searchRes.json());
      expect(searchCatalog.total).toBe(1);
      expect(searchCatalog.items[0].id).toBe("sample-sticker-pirate-fox");

      const pageRes = await app.inject({
        method: "GET",
        url: "/api/catalog?sort=newest&limit=2&offset=1",
      });
      const pageCatalog = CatalogResponseSchema.parse(pageRes.json());
      expect(pageCatalog.total).toBe(6);
      expect(pageCatalog.items).toHaveLength(2);

      const platformerModeRes = await app.inject({
        method: "GET",
        url: "/api/catalog?mode=platformer",
      });
      expect(platformerModeRes.statusCode).toBe(200);
      const platformerCatalog = CatalogResponseSchema.parse(platformerModeRes.json());
      expect(platformerCatalog.total).toBe(6);
      expect(platformerCatalog.items.every((item) => item.mode === "platformer")).toBe(true);

      const emptyModeRes = await app.inject({
        method: "GET",
        url: "/api/catalog?mode=",
      });
      expect(emptyModeRes.statusCode).toBe(200);
      expect(CatalogResponseSchema.parse(emptyModeRes.json()).total).toBe(6);

      const invalidModeRes = await app.inject({
        method: "GET",
        url: "/api/catalog?mode=unknown",
      });
      expect(invalidModeRes.statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });

  it("deletes a game on DELETE /api/games/:id only for its author and removes it from catalog and mine", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const regA = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "УдалительАня" },
      });
      const playerA = AuthSessionResponseSchema.parse(regA.json());

      const regB = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ЧужойИгрок" },
      });
      const playerB = AuthSessionResponseSchema.parse(regB.json());

      const pubId = insertDraftGame(
        app,
        playerA.user.id,
        structuredClone(SAMPLE_GAMES[0]),
        {
          id: "delete-target-1",
          status: "published",
          publishedAt: "2026-12-10T20:00:00.000Z",
        }
      );

      const unauthDel = await app.inject({
        method: "DELETE",
        url: `/api/games/${pubId}`,
      });
      expect(unauthDel.statusCode).toBe(401);

      const otherDel = await app.inject({
        method: "DELETE",
        url: `/api/games/${pubId}`,
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      expect(otherDel.statusCode).toBe(403);

      const okDel = await app.inject({
        method: "DELETE",
        url: `/api/games/${pubId}`,
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(okDel.statusCode).toBe(200);
      expect(DeleteGameResponseSchema.parse(okDel.json())).toEqual({
        deleted: true,
        id: pubId,
      });

      const getAfter = await app.inject({
        method: "GET",
        url: `/api/games/${pubId}`,
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(getAfter.statusCode).toBe(404);

      const mineAfter = await app.inject({
        method: "GET",
        url: "/api/games/mine",
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(MyGamesResponseSchema.parse(mineAfter.json()).games).toEqual([]);

      const catalogAfter = await app.inject({
        method: "GET",
        url: "/api/catalog",
      });
      expect(
        CatalogResponseSchema.parse(catalogAfter.json()).items.some(
          (i) => i.id === pubId
        )
      ).toBe(false);
    } finally {
      await app.close();
    }
  });

  it("clones a published game into another player's draft via POST /api/games/:id/remix", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const regA = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "АвторОригинал" },
      });
      const playerA = AuthSessionResponseSchema.parse(regA.json());

      const regB = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "РемиксерКостя" },
      });
      const playerB = AuthSessionResponseSchema.parse(regB.json());

      const draftId = insertDraftGame(
        app,
        playerA.user.id,
        structuredClone(SAMPLE_GAMES[0]),
        { id: "remix-secret-draft", status: "draft" }
      );
      const pubId = insertDraftGame(
        app,
        playerA.user.id,
        structuredClone(SAMPLE_GAMES[1]),
        {
          id: "remix-source-pub",
          status: "published",
          publishedAt: "2026-12-10T20:00:00.000Z",
        }
      );

      const unauthRes = await app.inject({
        method: "POST",
        url: `/api/games/${pubId}/remix`,
        payload: {},
      });
      expect(unauthRes.statusCode).toBe(401);

      const missingRes = await app.inject({
        method: "POST",
        url: "/api/games/does-not-exist/remix",
        headers: { authorization: `Bearer ${playerB.token}` },
        payload: {},
      });
      expect(missingRes.statusCode).toBe(404);

      const draftRemixRes = await app.inject({
        method: "POST",
        url: `/api/games/${draftId}/remix`,
        headers: { authorization: `Bearer ${playerB.token}` },
        payload: {},
      });
      expect(draftRemixRes.statusCode).toBe(403);

      const okRes = await app.inject({
        method: "POST",
        url: `/api/games/${pubId}/remix`,
        headers: { authorization: `Bearer ${playerB.token}` },
        payload: {},
      });
      expect(okRes.statusCode).toBe(201);
      const remixed = GameResponseSchema.parse(okRes.json()).game;
      expect(remixed.id).not.toBe(pubId);
      expect(remixed.authorId).toBe(playerB.user.id);
      expect(remixed.status).toBe("draft");
      expect(remixed.version).toBe(1);
      expect(remixed.lastChangeSummary).toContain("АвторОригинал");
      expect(remixed.lastChangeSummary).not.toContain("@");

      const mineB = await app.inject({
        method: "GET",
        url: "/api/games/mine",
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      const gamesB = MyGamesResponseSchema.parse(mineB.json()).games;
      expect(gamesB.some((g) => g.id === remixed.id)).toBe(true);
    } finally {
      await app.close();
    }
  });

  it("rate limits POST /api/catalog/:id/play after 30 requests per minute", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const listRes = await app.inject({
        method: "GET",
        url: "/api/catalog",
      });
      const firstId = CatalogResponseSchema.parse(listRes.json()).items[0]?.id;
      expect(firstId).toBeTruthy();

      for (let i = 0; i < 30; i += 1) {
        const res = await app.inject({
          method: "POST",
          url: `/api/catalog/${firstId}/play`,
        });
        expect(res.statusCode).toBe(200);
      }

      const blocked = await app.inject({
        method: "POST",
        url: `/api/catalog/${firstId}/play`,
      });
      expect(blocked.statusCode).toBe(429);
      const err = ApiErrorResponseSchema.parse(blocked.json());
      expect(err.error.code).toBe("RATE_LIMITED");
    } finally {
      await app.close();
    }
  });

  it("keeps catalog.total equal to catalog.items.length even when a corrupted row exists in DB", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "КаталогТестер" },
      });
      const session = AuthSessionResponseSchema.parse(reg.json());
      const now = new Date().toISOString();

      app.ctx.db
        .prepare(
          `INSERT INTO games (
            id, author_id, status, version, theme_id, mode, title, summary,
            definition_json, last_change_summary, plays_count, likes_count,
            created_at, updated_at, published_at
          ) VALUES (?, ?, 'published', 1, 'space', 'platformer', 'Broken', 'Broken', '{not-json', NULL, 0, 0, ?, ?, ?)`
        )
        .run("corrupt-total-check", session.user.id, now, now, now);

      const res = await app.inject({ method: "GET", url: "/api/catalog" });
      expect(res.statusCode).toBe(200);
      const body = CatalogResponseSchema.parse(res.json());
      expect(body.total).toBe(body.items.length);
    } finally {
      await app.close();
    }
  });

  it("blocks POST /api/games/:id/remix with 422 MODERATION_REJECTED and violations if stored definition or title fails moderation", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
    });

    try {
      const regA = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "РемиксАвтор" },
      });
      const playerA = AuthSessionResponseSchema.parse(regA.json());

      const regB = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "РемиксИгрок" },
      });
      const playerB = AuthSessionResponseSchema.parse(regB.json());

      const now = new Date().toISOString();
      const safeDef = structuredClone(SAMPLE_GAMES[0]);

      // Case 1: Unsafe definition content (masked politics/violence)
      const unsafeDef = structuredClone(SAMPLE_GAMES[0]);
      unsafeDef.summary = "Секретный квест про п*тин и в*йну";
      app.ctx.db
        .prepare(
          `INSERT INTO games (
            id, author_id, status, version, theme_id, mode, title, summary,
            definition_json, last_change_summary, plays_count, likes_count,
            created_at, updated_at, published_at
          ) VALUES (?, ?, 'published', 1, 'space', 'platformer', ?, ?, ?, NULL, 0, 0, ?, ?, ?)`
        )
        .run("unsafe-remix-def", playerA.user.id, unsafeDef.title, unsafeDef.summary, JSON.stringify(unsafeDef), now, now, now);

      const res1 = await app.inject({
        method: "POST",
        url: "/api/games/unsafe-remix-def/remix",
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      expect(res1.statusCode).toBe(422);
      const err1 = ApiErrorResponseSchema.parse(res1.json());
      expect(err1.error.code).toBe("MODERATION_REJECTED");
      expect(err1.error.violations && err1.error.violations.length).toBeGreaterThan(0);

      // Case 2: Clean definition JSON, but drifted unsafe row.title in SQLite
      app.ctx.db
        .prepare(
          `INSERT INTO games (
            id, author_id, status, version, theme_id, mode, title, summary,
            definition_json, last_change_summary, plays_count, likes_count,
            created_at, updated_at, published_at
          ) VALUES (?, ?, 'published', 1, 'space', 'platformer', ?, ?, ?, NULL, 0, 0, ?, ?, ?)`
        )
        .run("unsafe-remix-title", playerA.user.id, "Игра b*mb the school", safeDef.summary, JSON.stringify(safeDef), now, now, now);

      const res2 = await app.inject({
        method: "POST",
        url: "/api/games/unsafe-remix-title/remix",
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      expect(res2.statusCode).toBe(422);
      const err2 = ApiErrorResponseSchema.parse(res2.json());
      expect(err2.error.code).toBe("MODERATION_REJECTED");
      expect(err2.error.violations?.[0]?.field).toBe("title");
    } finally {
      await app.close();
    }
  });
});
