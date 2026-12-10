import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  ApiErrorResponseSchema,
  AuthSessionResponseSchema,
  CatalogResponseSchema,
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
    mode?: "platformer" | "topdown" | "arcade";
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

describe("seed, publish deep moderation, and Roblox catalog API (T4)", () => {
  it("idempotently seeds 3 starter SAMPLE_GAMES (platformer, topdown, arcade)", async () => {
    const app = await buildApp({
      config: { databasePath: ":memory:" },
      seed: false,
    });

    try {
      const first = seedSampleGames(app.ctx.db);
      expect(first.seededCount).toBe(3);

      const second = seedSampleGames(app.ctx.db);
      expect(second.seededCount).toBe(0);

      const res = await app.inject({
        method: "GET",
        url: "/api/catalog",
      });
      expect(res.statusCode).toBe(200);
      const catalog = CatalogResponseSchema.parse(res.json());
      expect(catalog.total).toBe(3);
      expect(catalog.items).toHaveLength(3);
      expect(new Set(catalog.items.map((item) => item.mode))).toEqual(
        new Set(["platformer", "topdown", "arcade"])
      );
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

      // Guest & other player cannot read draft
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

      // Author can read own draft
      const authorDraft = await app.inject({
        method: "GET",
        url: `/api/games/${draftId}`,
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(authorDraft.statusCode).toBe(200);
      expect(GameResponseSchema.parse(authorDraft.json()).game.status).toBe("draft");

      // Anyone can read published game
      const guestPub = await app.inject({
        method: "GET",
        url: `/api/games/${pubId}`,
      });
      expect(guestPub.statusCode).toBe(200);
      expect(GameResponseSchema.parse(guestPub.json()).game.status).toBe(
        "published"
      );

      // GET /api/games/mine returns only playerA's draft + published games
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

  it("rejects publishing games with nested moderation violations or invalid schema and keeps status as draft", async () => {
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

      // Nested NPC hint has phone & link; endings has banned word
      const unsafeGame = structuredClone(SAMPLE_GAMES[1]);
      if (unsafeGame.mode !== "topdown" || !unsafeGame.levels[0].npc) {
        throw new Error("Expected topdown sample with NPC");
      }
      unsafeGame.levels[0].npc.hintText =
        "Пиши на t.me/secret_chat или +7 999 123-45-67!";
      unsafeGame.endings.winText = "Открывай https://bad-link.ru и получи приз";

      const unsafeId = insertDraftGame(app, playerA.user.id, unsafeGame, {
        id: "unsafe-draft-1",
      });

      // Non-author cannot publish
      const forbiddenPublish = await app.inject({
        method: "POST",
        url: `/api/games/${unsafeId}/publish`,
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      expect(forbiddenPublish.statusCode).toBe(403);

      // Author publishing unsafe game gets 422 MODERATION_REJECTED and stays draft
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
            type: "contact",
            field: "levels[0].npc.hintText",
          }),
          expect.objectContaining({
            type: "link",
            field: "endings.winText",
          }),
        ])
      );

      const stillDraft = app.ctx.db
        .prepare<[string], { status: string }>(
          "SELECT status FROM games WHERE id = ?"
        )
        .get(unsafeId);
      expect(stillDraft?.status).toBe("draft");

      // Invalid schema cannot be published
      const badSchemaId = insertDraftGame(
        app,
        playerA.user.id,
        { title: "Сломанная", mode: "platformer", levels: [] },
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

      // Clean game publishes cleanly and enters catalog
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
      expect(catalog.total).toBe(4);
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

      // Seeded games: sample-game-1-platformer (space), sample-game-2-topdown (magic-forest), sample-game-3-arcade (pirates)
      // Unauthenticated like must fail with 401
      const unauthLike = await app.inject({
        method: "POST",
        url: "/api/catalog/sample-game-1-platformer/like",
      });
      expect(unauthLike.statusCode).toBe(401);

      // Play counter on draft must 404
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

      // Play counter increments on published game
      for (let i = 0; i < 3; i += 1) {
        const playRes = await app.inject({
          method: "POST",
          url: "/api/catalog/sample-game-2-topdown/play",
        });
        expect(playRes.statusCode).toBe(200);
        expect(PlayCounterResponseSchema.parse(playRes.json()).playsCount).toBe(
          i + 1
        );
      }

      // Honest 1-like-per-user toggle across two players
      const likeA1 = await app.inject({
        method: "POST",
        url: "/api/catalog/sample-game-3-arcade/like",
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(likeA1.statusCode).toBe(200);
      expect(LikeToggleResponseSchema.parse(likeA1.json())).toEqual({
        likesCount: 1,
        likedByMe: true,
      });

      const likeB1 = await app.inject({
        method: "POST",
        url: "/api/catalog/sample-game-3-arcade/like",
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      expect(LikeToggleResponseSchema.parse(likeB1.json())).toEqual({
        likesCount: 2,
        likedByMe: true,
      });

      // PlayerA toggles off
      const likeA2 = await app.inject({
        method: "POST",
        url: "/api/catalog/sample-game-3-arcade/like",
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(LikeToggleResponseSchema.parse(likeA2.json())).toEqual({
        likesCount: 1,
        likedByMe: false,
      });

      // Verify sort=popular (topdown has 3 plays)
      const popularRes = await app.inject({
        method: "GET",
        url: "/api/catalog?sort=popular",
      });
      const popular = CatalogResponseSchema.parse(popularRes.json());
      expect(popular.items[0].id).toBe("sample-game-2-topdown");

      // Verify sort=top_rated (arcade has 1 like) + likedByMe for playerB vs playerA
      const topRatedB = await app.inject({
        method: "GET",
        url: "/api/catalog?sort=top_rated",
        headers: { authorization: `Bearer ${playerB.token}` },
      });
      const topB = CatalogResponseSchema.parse(topRatedB.json());
      expect(topB.items[0].id).toBe("sample-game-3-arcade");
      expect(topB.items[0].likedByMe).toBe(true);

      const topRatedA = await app.inject({
        method: "GET",
        url: "/api/catalog?sort=top_rated",
        headers: { authorization: `Bearer ${playerA.token}` },
      });
      expect(
        CatalogResponseSchema.parse(topRatedA.json()).items[0].likedByMe
      ).toBe(false);

      // Filter by theme & Unicode case-insensitive search q
      const themeRes = await app.inject({
        method: "GET",
        url: "/api/catalog?theme=pirates",
      });
      const themeCatalog = CatalogResponseSchema.parse(themeRes.json());
      expect(themeCatalog.total).toBe(1);
      expect(themeCatalog.items[0].id).toBe("sample-game-3-arcade");

      const searchRes = await app.inject({
        method: "GET",
        url: `/api/catalog?q=${encodeURIComponent("ЛЕСНЫХ")}`,
      });
      const searchCatalog = CatalogResponseSchema.parse(searchRes.json());
      expect(searchCatalog.total).toBe(1);
      expect(searchCatalog.items[0].id).toBe("sample-game-2-topdown");

      // Pagination limit & offset preserve accurate total
      const pageRes = await app.inject({
        method: "GET",
        url: "/api/catalog?sort=newest&limit=2&offset=1",
      });
      const pageCatalog = CatalogResponseSchema.parse(pageRes.json());
      expect(pageCatalog.total).toBe(3);
      expect(pageCatalog.items).toHaveLength(2);
    } finally {
      await app.close();
    }
  });
});
