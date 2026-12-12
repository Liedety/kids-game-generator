import { GameDefinitionSchema, SAMPLE_GAMES } from "@kids-game/shared";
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
    "SELECT definition_json FROM games WHERE id = ? AND author_id = ?"
  );

  const updateGameStmt = db.prepare<
    [string, string, string, string, string, string]
  >(
    `UPDATE games
     SET theme_id = ?, title = ?, summary = ?, definition_json = ?
     WHERE id = ? AND author_id = ?`
  );

  const runSeed = db.transaction((): SeedResult => {
    insertAuthorStmt.run(
      SYSTEM_AUTHOR_ID,
      SYSTEM_AUTHOR_NICKNAME,
      SYSTEM_CREATED_AT
    );

    let seededCount = 0;

    for (let i = 0; i < SAMPLE_GAMES.length; i += 1) {
      const def = GameDefinitionSchema.parse(SAMPLE_GAMES[i]);
      const gameId = `sample-game-${i + 1}-${def.coverArt ?? (def.mode === "shooter" ? `shooter-${i + 1}` : def.subgenre)}`;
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
          | { definition_json: string }
          | undefined;
        if (existing && existing.definition_json !== serialized) {
          updateGameStmt.run(
            def.themeId,
            def.title,
            def.summary,
            serialized,
            gameId,
            SYSTEM_AUTHOR_ID
          );
        }
      }
    }

    return {
      seededCount,
      authorId: SYSTEM_AUTHOR_ID,
    };
  });

  return runSeed();
}
