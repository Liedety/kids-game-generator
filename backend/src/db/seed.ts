import { GameDefinitionSchema, SAMPLE_GAME_ENTRIES } from "@kids-game/shared";
import type { SqliteDatabase } from "./client.js";

export const SYSTEM_AUTHOR_ID = "system-author-kids-studio";
export const SYSTEM_AUTHOR_NICKNAME = "СтудияИгр";

export interface SeedResult {
  seededCount: number;
  authorId: string;
}

const SYSTEM_CREATED_AT = "2026-12-01T09:00:00.000Z";
const SEED_BASE_TIME_MS = Date.parse("2026-12-01T10:00:00.000Z");

export function seedSampleGames(db: SqliteDatabase): SeedResult {
  const insertAuthorStmt = db.prepare<[string, string, string]>(
    "INSERT OR IGNORE INTO users (id, nickname, created_at) VALUES (?, ?, ?)"
  );

  const insertGameStmt = db.prepare<
    [
      string,
      string,
      string,
      number,
      string,
      string,
      string,
      string,
      string,
      string | null,
      number,
      number,
      string,
      string,
      string,
    ]
  >(
    `INSERT OR IGNORE INTO games (
      id, author_id, status, version, theme_id, mode, title, summary,
      definition_json, last_change_summary, plays_count, likes_count,
      created_at, updated_at, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const selectExistingStmt = db.prepare<[string, string]>(
    "SELECT mode, definition_json FROM games WHERE id = ? AND author_id = ?"
  );

  const updateGameStmt = db.prepare<
    [string, string, string, string, string, string, string]
  >(
    `UPDATE games
     SET theme_id = ?, mode = ?, title = ?, summary = ?, definition_json = ?
     WHERE id = ? AND author_id = ?`
  );

  const runSeed = db.transaction((): SeedResult => {
    insertAuthorStmt.run(
      SYSTEM_AUTHOR_ID,
      SYSTEM_AUTHOR_NICKNAME,
      SYSTEM_CREATED_AT
    );

    let seededCount = 0;

    for (let i = 0; i < SAMPLE_GAME_ENTRIES.length; i += 1) {
      const entry = SAMPLE_GAME_ENTRIES[i];
      const def = GameDefinitionSchema.parse(entry.definition);
      const gameId = entry.id;
      const serialized = JSON.stringify(def);
      const publishedAt = new Date(
        SEED_BASE_TIME_MS + i * 60 * 60 * 1000
      ).toISOString();

      const info = insertGameStmt.run(
        gameId,
        SYSTEM_AUTHOR_ID,
        "published",
        1,
        def.themeId,
        def.mode,
        def.title,
        def.summary,
        serialized,
        null,
        0,
        0,
        publishedAt,
        publishedAt,
        publishedAt
      );

      if (info.changes > 0) {
        seededCount += info.changes;
      } else {
        const existing = selectExistingStmt.get(gameId, SYSTEM_AUTHOR_ID) as
          | { mode: string; definition_json: string }
          | undefined;
        if (
          existing &&
          (existing.definition_json !== serialized || existing.mode !== def.mode)
        ) {
          updateGameStmt.run(
            def.themeId,
            def.mode,
            def.title,
            def.summary,
            serialized,
            gameId,
            SYSTEM_AUTHOR_ID
          );
        }
      }
    }

    const activeIds = SAMPLE_GAME_ENTRIES.map((e) => e.id);
    if (activeIds.length > 0) {
      const placeholders = activeIds.map(() => "?").join(", ");
      db.prepare(
        `DELETE FROM games WHERE author_id = ? AND id NOT IN (${placeholders})`
      ).run(SYSTEM_AUTHOR_ID, ...activeIds);
    }

    // Purge legacy pixel games without stickerPlatformer so only Sticker Studio games remain
    db.prepare(
      "DELETE FROM games WHERE json_valid(definition_json) = 1 AND json_extract(definition_json, '$.stickerPlatformer') IS NULL"
    ).run();
    db.prepare(
      "DELETE FROM games WHERE json_valid(definition_json) = 1 AND json_extract(definition_json, '$.stickerPlatformer.sprites.visualBrief') LIKE '%мальчик-воин%'"
    ).run();
    db.prepare(
      "DELETE FROM games WHERE json_valid(definition_json) = 1 AND (title LIKE '%Барабанчик%' OR json_extract(definition_json, '$.stickerPlatformer.sprites.heroSvg') LIKE '%#92400E%' AND json_extract(definition_json, '$.stickerPlatformer.sprites.visualBrief') LIKE '%деревянный цилиндр%')"
    ).run();
    db.prepare(
      "DELETE FROM svg_sprites_cache WHERE cache_key = 'hero:смелый_герой' OR cache_key LIKE 'hero:тралале%' OR cache_key LIKE '%балерин%' OR cache_key LIKE '%капучин%' OR cache_key LIKE '%сахур%' OR cache_key LIKE '%барабан%'"
    ).run();

    return {
      seededCount,
      authorId: SYSTEM_AUTHOR_ID,
    };
  });

  return runSeed();
}
