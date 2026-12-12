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

  // Migrate legacy pre-platformer games table while preserving users, sessions, and transfer_codes
  const existingGamesTable = db
    .prepare<[], { sql: string | null }>(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'games'"
    )
    .get();

  if (existingGamesTable?.sql && !existingGamesTable.sql.includes("'platformer'")) {
    const migrateLegacy = db.transaction(() => {
      db.exec("DROP TABLE IF EXISTS game_likes; DROP TABLE IF EXISTS games;");
    });
    migrateLegacy();
  } else if (
    existingGamesTable?.sql &&
    existingGamesTable.sql.includes("'platformer'") &&
    !existingGamesTable.sql.includes("'shooter'")
  ) {
    db.pragma("foreign_keys = OFF");
    try {
      const migrateShooter = db.transaction(() => {
        db.exec(`
          CREATE TABLE games_new (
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
          INSERT INTO games_new SELECT * FROM games;
          DROP TABLE games;
          ALTER TABLE games_new RENAME TO games;
          CREATE INDEX IF NOT EXISTS idx_games_author_id ON games(author_id);
          CREATE INDEX IF NOT EXISTS idx_games_status_published ON games(status, published_at DESC);
          CREATE INDEX IF NOT EXISTS idx_games_theme_id ON games(theme_id);
        `);
      });
      migrateShooter();
    } finally {
      db.pragma("foreign_keys = ON");
    }
  }

  const schemaSql = fs.readFileSync(resolveSchemaPath(), "utf-8");
  db.exec(schemaSql);

  return db;
}
