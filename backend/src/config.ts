import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { DEFAULT_LLM_MODEL } from "./services/llmClient.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../..");

let dotenvLoaded = false;

function ensureDotenvLoaded(): void {
  if (dotenvLoaded) {
    return;
  }
  dotenvLoaded = true;

  const candidates = [
    path.join(REPO_ROOT, ".env"),
    path.resolve(process.cwd(), ".env"),
  ];

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
    }
  }
}

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
}

export interface SttConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export interface AppConfig {
  port: number;
  host: string;
  databasePath: string;
  corsOrigins: string[];
  trustProxy: boolean;
  allowTestHeaders: boolean;
  freeModeEnabled: boolean;
  themesDir: string;
  bannedWordsPath: string;
  llm: LlmConfig;
  stt: SttConfig;
}

function parseIntEnv(
  value: string | undefined,
  fallback: number,
  min = 0
): number {
  if (!value || value.trim() === "") {
    return fallback;
  }
  const parsed = Number.parseInt(value.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < min) {
    return fallback;
  }
  return parsed;
}

function resolveDatabasePath(rawPath: string | undefined): string {
  const value = (rawPath ?? "./data/app.sqlite").trim();
  if (value === ":memory:" || value.startsWith("file:")) {
    return value;
  }
  return path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value);
}

function resolveOptionalPath(
  rawPath: string | undefined,
  defaultPath: string
): string {
  if (!rawPath || rawPath.trim() === "") {
    return defaultPath;
  }
  const trimmed = rawPath.trim();
  return path.isAbsolute(trimmed) ? trimmed : path.resolve(REPO_ROOT, trimmed);
}

function parseCorsOrigins(raw: string | undefined): string[] {
  const source =
    raw && raw.trim() !== ""
      ? raw
      : "http://localhost:5173,capacitor://localhost,https://localhost";
  return source
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function loadConfig(env?: NodeJS.ProcessEnv): AppConfig {
  if (!env) {
    ensureDotenvLoaded();
  }
  const source = env ?? process.env;

  return {
    port: parseIntEnv(source.PORT, 3001, 1),
    host: (source.HOST ?? "0.0.0.0").trim() || "0.0.0.0",
    databasePath: resolveDatabasePath(source.DATABASE_PATH),
    corsOrigins: parseCorsOrigins(source.CORS_ORIGINS),
    trustProxy:
      (source.TRUST_PROXY ?? "false").trim().toLowerCase() === "true",
    allowTestHeaders:
      (source.ALLOW_TEST_HEADERS ?? "false").trim().toLowerCase() === "true",
    freeModeEnabled:
      (source.FREE_MODE_ENABLED ?? "false").trim().toLowerCase() === "true",
    themesDir: resolveOptionalPath(
      source.THEMES_DIR,
      path.join(REPO_ROOT, "config", "themes")
    ),
    bannedWordsPath: resolveOptionalPath(
      source.BANNED_WORDS_PATH,
      path.join(REPO_ROOT, "config", "moderation", "banned-words.json")
    ),
    llm: {
      baseUrl: (source.LLM_BASE_URL ?? "https://openrouter.ai/api/v1").trim(),
      apiKey: (source.LLM_API_KEY ?? "").trim(),
      model: source.LLM_MODEL?.trim() || DEFAULT_LLM_MODEL,
      timeoutMs: parseIntEnv(source.LLM_TIMEOUT_MS, 45000, 100),
      maxRetries: parseIntEnv(source.LLM_MAX_RETRIES, 2, 0),
    },
    stt: {
      baseUrl: (source.STT_BASE_URL ?? "https://api.groq.com/openai/v1").trim(),
      apiKey: (source.STT_API_KEY ?? "").trim(),
      model: (source.STT_MODEL ?? "whisper-large-v3-turbo").trim(),
      timeoutMs: parseIntEnv(source.STT_TIMEOUT_MS, 20000, 100),
    },
  };
}
