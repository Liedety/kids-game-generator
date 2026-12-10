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

  const schemaSql = fs.readFileSync(resolveSchemaPath(), "utf-8");
  db.exec(schemaSql);

  return db;
}
