import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

export type SqliteDatabase = Database.Database;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveSchemaPath(): string {
  const directPath = path.resolve(__dirname, "schema.sql");
  if (fs.existsSync(directPath)) {
    return directPath;
  }
  const sourceFallback = path.resolve(__dirname, "../../src/db/schema.sql");
  if (fs.existsSync(sourceFallback)) {
    return sourceFallback;
  }
  throw new Error(`SQLite schema.sql not found at ${directPath} or ${sourceFallback}`);
}

export const CURRENT_SCHEMA_VERSION = 2;

export function createDbClient(databasePath: string): SqliteDatabase {
  if (databasePath !== ":memory:" && !databasePath.startsWith("file:")) {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }

  const db = new Database(databasePath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");

  db.function(
    "u_lower",
    { deterministic: true },
    (value: unknown) =>
      typeof value === "string" ? value.trim().toLowerCase() : ""
  );

  const currentVersion = Number(db.pragma("user_version", { simple: true }) ?? 0);

  if (currentVersion < CURRENT_SCHEMA_VERSION) {
    const existingGamesTable = db
      .prepare<[], { sql: string | null }>(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'games'"
      )
      .get();

    if (existingGamesTable?.sql) {
      const hasLegacyPrePlatformer =
        currentVersion === 0 &&
        /CHECK\s*\(\s*mode\s+IN\s*\(/i.test(existingGamesTable.sql) &&
        !existingGamesTable.sql.includes("'platformer'");

      if (hasLegacyPrePlatformer) {
        // Migrate legacy pre-platformer games table while preserving users, sessions, and transfer_codes
        const migrateLegacy = db.transaction(() => {
          db.exec("DROP TABLE IF EXISTS game_likes; DROP TABLE IF EXISTS games;");
        });
        migrateLegacy();
      } else if (/CHECK\s*\(\s*mode\s+IN\s*\(/i.test(existingGamesTable.sql)) {
        // v2: remove hardcoded CHECK(mode IN (...)) so new genres do not require table rebuilds
        db.pragma("foreign_keys = OFF");
        try {
          const migrateDropModeCheck = db.transaction(() => {
            db.exec(`
              CREATE TABLE games_new (
                id TEXT PRIMARY KEY,
                author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                status TEXT NOT NULL CHECK(status IN ('draft', 'published')),
                version INTEGER NOT NULL DEFAULT 1,
                theme_id TEXT NOT NULL,
                mode TEXT NOT NULL,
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
              INSERT INTO games_new (
                id, author_id, status, version, theme_id, mode, title, summary,
                definition_json, last_change_summary, plays_count, likes_count,
                created_at, updated_at, published_at
              )
              SELECT
                id, author_id, status, version, theme_id, mode, title, summary,
                definition_json, last_change_summary, plays_count, likes_count,
                created_at, updated_at, published_at
              FROM games;
              DROP TABLE games;
              ALTER TABLE games_new RENAME TO games;
            `);
          });
          migrateDropModeCheck();
        } finally {
          db.pragma("foreign_keys = ON");
        }
      }
    }
  }

  const schemaSql = fs.readFileSync(resolveSchemaPath(), "utf-8");
  db.exec(schemaSql);

  if (currentVersion < CURRENT_SCHEMA_VERSION) {
    db.pragma(`user_version = ${CURRENT_SCHEMA_VERSION}`);
  }

  const userCols = db
    .prepare<[], { name: string }>("PRAGMA table_info(users)")
    .all()
    .map((c) => c.name);
  if (!userCols.includes("pin_code")) {
    db.exec("ALTER TABLE users ADD COLUMN pin_code TEXT");
  }
  if (!userCols.includes("coins")) {
    db.exec("ALTER TABLE users ADD COLUMN coins INTEGER NOT NULL DEFAULT 0");
  }
  if (!userCols.includes("unlocked_avatars_json")) {
    db.exec(
      `ALTER TABLE users ADD COLUMN unlocked_avatars_json TEXT NOT NULL DEFAULT '["unicorn","pirate","panda"]'`
    );
  }
  if (!userCols.includes("avatar_id")) {
    db.exec(
      "ALTER TABLE users ADD COLUMN avatar_id TEXT NOT NULL DEFAULT 'unicorn'"
    );
  }
  if (!userCols.includes("allow_pin_login")) {
    db.exec(
      "ALTER TABLE users ADD COLUMN allow_pin_login INTEGER NOT NULL DEFAULT 0"
    );
  }
  if (!userCols.includes("xp")) {
    db.exec("ALTER TABLE users ADD COLUMN xp INTEGER NOT NULL DEFAULT 0");
  }
  if (!userCols.includes("progression_json")) {
    db.exec(
      "ALTER TABLE users ADD COLUMN progression_json TEXT NOT NULL DEFAULT '{}'"
    );
  }

  return db;
}
