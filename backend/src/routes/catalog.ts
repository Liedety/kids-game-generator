import type { FastifyPluginAsync } from "fastify";
import {
  CatalogQuerySchema,
  CompleteGameRequestSchema,
  DEFAULT_UNLOCKED_AVATARS,
  getAvatarCoinMultiplier,
  getRankInfo,
  HeroSpriteSchema,
  type CatalogResponse,
  type CatalogSort,
  type CompleteGameResponse,
  type HeroSpriteId,
  type LikeToggleResponse,
  type PlayCounterResponse,
  type PublicProfileResponse,
} from "@kids-game/shared";
import { AppError } from "../errors.js";
import { safeMapGameRowToCatalogItem, type GameJoinRow } from "../db/gameMapper.js";

function escapeSqlLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function getOrderByClause(sort: CatalogSort): string {
  switch (sort) {
    case "popular":
      return "g.plays_count DESC, g.likes_count DESC, g.published_at DESC";
    case "top_rated":
      return "g.likes_count DESC, g.plays_count DESC, g.published_at DESC";
    case "newest":
    default:
      return "g.published_at DESC, g.created_at DESC";
  }
}

export const catalogRoutes: FastifyPluginAsync = async (app) => {
  const incrementPlayStmt = app.ctx.db.prepare<[string]>(
    `UPDATE games
     SET plays_count = plays_count + 1
     WHERE id = ? AND status = 'published'`
  );

  const getPlaysCountStmt = app.ctx.db.prepare<[string], { plays_count: number }>(
    `SELECT plays_count FROM games WHERE id = ? AND status = 'published'`
  );

  const findPublishedGameStmt = app.ctx.db.prepare<[string], { id: string }>(
    `SELECT id FROM games WHERE id = ? AND status = 'published'`
  );

  const findPublishedGameDefStmt = app.ctx.db.prepare<
    [string],
    { id: string; definition_json: string }
  >(`SELECT id, definition_json FROM games WHERE id = ? AND status = 'published'`);

  const findLikeStmt = app.ctx.db.prepare<[string, string], { game_id: string }>(
    `SELECT game_id FROM game_likes WHERE game_id = ? AND user_id = ?`
  );

  const insertLikeStmt = app.ctx.db.prepare<[string, string, string]>(
    `INSERT INTO game_likes (game_id, user_id, created_at) VALUES (?, ?, ?)`
  );

  const deleteLikeStmt = app.ctx.db.prepare<[string, string]>(
    `DELETE FROM game_likes WHERE game_id = ? AND user_id = ?`
  );

  const syncLikesCountStmt = app.ctx.db.prepare<[string, string]>(
    `UPDATE games
     SET likes_count = (SELECT COUNT(*) FROM game_likes WHERE game_id = ?)
     WHERE id = ?`
  );

  const getLikesCountStmt = app.ctx.db.prepare<[string], { likes_count: number }>(
    `SELECT likes_count FROM games WHERE id = ?`
  );

  app.get(
    "/api/catalog",
    { preHandler: [app.ctx.optionalAuth] },
    async (request): Promise<CatalogResponse> => {
      const query = CatalogQuerySchema.parse(request.query ?? {});
      const viewerId = request.user?.id ?? "";

      const whereClauses: string[] = [
        "g.status = 'published'",
        "json_valid(g.definition_json) = 1 AND json_extract(g.definition_json, '$.stickerPlatformer') IS NOT NULL",
      ];
      const filterParams: unknown[] = [];

      if (query.theme && query.theme.length > 0) {
        whereClauses.push("g.theme_id = ?");
        filterParams.push(query.theme);
      }

      if (query.mode) {
        whereClauses.push("g.mode = ?");
        filterParams.push(query.mode);
      }

      if (query.q && query.q.length > 0) {
        const pattern = `%${escapeSqlLikePattern(query.q.trim().toLowerCase())}%`;
        whereClauses.push(
          `(
            u_lower(g.title) LIKE ? ESCAPE '\\'
            OR u_lower(g.summary) LIKE ? ESCAPE '\\'
            OR u_lower(u.nickname) LIKE ? ESCAPE '\\'
            OR u_lower(COALESCE(json_extract(g.definition_json, '$.genre'), '')) LIKE ? ESCAPE '\\'
          )`
        );
        filterParams.push(pattern, pattern, pattern, pattern);
      }

      const whereSql = whereClauses.join(" AND ");
      const orderBySql = getOrderByClause(query.sort);

      const countRow = app.ctx.db
        .prepare<unknown[], { total: number }>(
          `SELECT COUNT(*) AS total
           FROM games g
           JOIN users u ON u.id = g.author_id
           WHERE ${whereSql}`
        )
        .get(...filterParams);

      const rows = app.ctx.db
        .prepare<unknown[], GameJoinRow>(
          `SELECT
             g.id,
             g.author_id,
             u.nickname AS author_nickname,
             g.status,
             g.version,
             g.theme_id,
             g.mode,
             g.title,
             g.summary,
             g.definition_json,
             g.last_change_summary,
             g.plays_count,
             g.likes_count,
             EXISTS (
               SELECT 1 FROM game_likes gl
               WHERE gl.game_id = g.id AND gl.user_id = ?
             ) AS liked_by_me,
             g.created_at,
             g.updated_at,
             g.published_at
           FROM games g
           JOIN users u ON u.id = g.author_id
           WHERE ${whereSql}
           ORDER BY ${orderBySql}
           LIMIT ? OFFSET ?`
        )
        .all(viewerId, ...filterParams, query.limit, query.offset);

      const items = rows.flatMap((row) => {
        const mapped = safeMapGameRowToCatalogItem(row);
        if (!mapped) {
          request.log.warn({ gameId: row.id }, "Skipping corrupted game in catalog");
          return [];
        }
        return [mapped];
      });

      return {
        items,
        total: countRow?.total ?? 0,
      };
    }
  );

  app.post<{ Params: { id: string } }>(
    "/api/catalog/:id/play",
    {
      config: {
        rateLimit: {
          max: 30,
          timeWindow: "1 minute",
        },
      },
    },
    async (request): Promise<PlayCounterResponse> => {
      const updateResult = incrementPlayStmt.run(request.params.id);
      if (updateResult.changes === 0) {
        throw new AppError({
          statusCode: 404,
          code: "GAME_NOT_FOUND",
          message: "Опубликованная игра не найдена.",
        });
      }

      const row = getPlaysCountStmt.get(request.params.id);
      if (!row) {
        throw new AppError({
          statusCode: 404,
          code: "GAME_NOT_FOUND",
          message: "Опубликованная игра не найдена.",
        });
      }

      return {
        playsCount: row.plays_count,
      };
    }
  );

  app.post<{ Params: { id: string } }>(
    "/api/catalog/:id/like",
    { preHandler: [app.ctx.requireAuth] },
    async (request): Promise<LikeToggleResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы поставить лайк игре.",
        });
      }

      const userId = request.user.id;
      const gameId = request.params.id;
      const nowIso = app.ctx.now().toISOString();

      const toggleTx = app.ctx.db.transaction((): LikeToggleResponse => {
        const game = findPublishedGameStmt.get(gameId);
        if (!game) {
          throw new AppError({
            statusCode: 404,
            code: "GAME_NOT_FOUND",
            message: "Опубликованная игра не найдена.",
          });
        }

        const existingLike = findLikeStmt.get(gameId, userId);
        let likedByMe: boolean;
        if (existingLike) {
          deleteLikeStmt.run(gameId, userId);
          likedByMe = false;
        } else {
          insertLikeStmt.run(gameId, userId, nowIso);
          likedByMe = true;
        }

        syncLikesCountStmt.run(gameId, gameId);
        const updated = getLikesCountStmt.get(gameId);

        return {
          likesCount: updated?.likes_count ?? 0,
          likedByMe,
        };
      });

      const toggleResult = toggleTx();
      const progressionEvent = toggleResult.likedByMe
        ? (app.ctx.progressionService.recordAction(userId, "like_game") ?? undefined)
        : undefined;

      return {
        ...toggleResult,
        progressionEvent,
      };
    }
  );

  app.post<{ Params: { id: string } }>(
    "/api/catalog/:id/complete",
    {
      preHandler: [app.ctx.requireAuth],
      config: {
        rateLimit: {
          max: 20,
          timeWindow: "1 minute",
        },
      },
    },
    async (request): Promise<CompleteGameResponse> => {
      if (!request.user) {
        throw new AppError({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Войди по никнейму, чтобы забирать монеты за прохождение.",
        });
      }

      const parsed = CompleteGameRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new AppError({
          statusCode: 400,
          code: "INVALID_PAYLOAD",
          message: "Некорректное количество монет.",
        });
      }

      const gameRow = findPublishedGameDefStmt.get(request.params.id);
      if (!gameRow) {
        throw new AppError({
          statusCode: 404,
          code: "GAME_NOT_FOUND",
          message: "Опубликованная игра не найдена.",
        });
      }

      let maxAwardable = 60;
      try {
        const def = JSON.parse(gameRow.definition_json) as {
          stickerPlatformer?: {
            acts?: Array<{
              items?: unknown[];
              chests?: unknown[];
              qblocks?: unknown[];
            }>;
          };
        };
        const acts = def?.stickerPlatformer?.acts ?? [];
        const totalCollectibles = acts.reduce((sum, act) => {
          const items = Array.isArray(act.items) ? act.items.length : 0;
          const chests = Array.isArray(act.chests) ? act.chests.length * 4 : 0;
          const qblocks = Array.isArray(act.qblocks) ? act.qblocks.length * 3 : 0;
          return sum + items + chests + qblocks;
        }, 0);
        maxAwardable = Math.max(30, Math.min(250, totalCollectibles + 20));
      } catch {
        maxAwardable = 60;
      }

      const baseAward = Math.min(parsed.data.coinsCollected, maxAwardable);
      const multiplier = getAvatarCoinMultiplier(request.user.avatarId);
      const finalAward =
        baseAward > 0 ? Math.max(baseAward, Math.round(baseAward * multiplier)) : 0;
      const awarded = app.ctx.authService.awardCoins(request.user.id, finalAward);
      const progressionEvent =
        app.ctx.progressionService.recordAction(
          request.user.id,
          "complete_game"
        ) ?? undefined;
      return {
        awardedCoins: awarded.awardedCoins,
        totalCoins: progressionEvent?.totalCoins ?? awarded.totalCoins,
        baseCoins: baseAward,
        multiplier,
        progressionEvent,
      };
    }
  );

  const findPublicPlayerStmt = app.ctx.db.prepare<
    [string],
    {
      id: string;
      nickname: string;
      created_at: string;
      unlocked_avatars_json: string | null;
      avatar_id: string | null;
      xp: number | null;
    }
  >(
    `SELECT id, nickname, created_at, unlocked_avatars_json, avatar_id, xp
     FROM users
     WHERE u_lower(nickname) = ?`
  );

  const findPlayerPublishedGamesStmt = app.ctx.db.prepare<
    [string, string],
    GameJoinRow
  >(
    `SELECT
       g.id,
       g.author_id,
       u.nickname AS author_nickname,
       g.status,
       g.version,
       g.theme_id,
       g.mode,
       g.title,
       g.summary,
       g.definition_json,
       g.last_change_summary,
       g.plays_count,
       g.likes_count,
       EXISTS (
         SELECT 1 FROM game_likes gl
         WHERE gl.game_id = g.id AND gl.user_id = ?
       ) AS liked_by_me,
       g.created_at,
       g.updated_at,
       g.published_at
     FROM games g
     JOIN users u ON u.id = g.author_id
     WHERE g.author_id = ?
       AND g.status = 'published'
       AND json_valid(g.definition_json) = 1
       AND json_extract(g.definition_json, '$.stickerPlatformer') IS NOT NULL
     ORDER BY g.published_at DESC, g.created_at DESC
     LIMIT 60`
  );

  app.get<{ Params: { nickname: string } }>(
    "/api/players/:nickname",
    { preHandler: [app.ctx.optionalAuth] },
    async (request): Promise<PublicProfileResponse> => {
      const normalized = String(request.params.nickname ?? "")
        .trim()
        .toLowerCase();
      if (!normalized) {
        throw new AppError({
          statusCode: 404,
          code: "PLAYER_NOT_FOUND",
          message: "Профиль игрока не найден.",
        });
      }

      const playerRow = findPublicPlayerStmt.get(normalized);
      if (!playerRow) {
        throw new AppError({
          statusCode: 404,
          code: "PLAYER_NOT_FOUND",
          message: "Профиль игрока не найден.",
        });
      }

      const unlockedSet = new Set<HeroSpriteId>(DEFAULT_UNLOCKED_AVATARS);
      if (playerRow.unlocked_avatars_json) {
        try {
          const parsed = JSON.parse(playerRow.unlocked_avatars_json);
          if (Array.isArray(parsed)) {
            for (const entry of parsed) {
              const check = HeroSpriteSchema.safeParse(entry);
              if (check.success) {
                unlockedSet.add(check.data);
              }
            }
          }
        } catch {
          // Ignore malformed unlocked avatars list
        }
      }

      const parsedAvatar = HeroSpriteSchema.safeParse(playerRow.avatar_id);
      const avatarId: HeroSpriteId =
        parsedAvatar.success && unlockedSet.has(parsedAvatar.data)
          ? parsedAvatar.data
          : "unicorn";

      const viewerId = request.user?.id ?? "";
      const rows = findPlayerPublishedGamesStmt.all(viewerId, playerRow.id);
      const games = rows
        .map((row) => safeMapGameRowToCatalogItem(row))
        .filter((item): item is NonNullable<typeof item> => item !== null);

      const totalLikes = games.reduce((sum, game) => sum + game.likesCount, 0);
      const totalPlays = games.reduce((sum, game) => sum + game.playsCount, 0);
      const rank = getRankInfo(Math.max(0, Number(playerRow.xp ?? 0)));

      return {
        player: {
          id: playerRow.id,
          nickname: playerRow.nickname,
          avatarId,
          createdAt: playerRow.created_at,
          gamesCount: games.length,
          totalLikes,
          totalPlays,
          unlockedCount: unlockedSet.size,
          xp: rank.xp,
          level: rank.level,
          rankTitle: rank.title,
        },
        games,
      };
    }
  );
};
