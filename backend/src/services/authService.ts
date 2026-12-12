import crypto from "node:crypto";
import {
  EMOJI_REGEX,
  RedeemTransferRequestSchema,
  RegisterNicknameRequestSchema,
  type AuthSessionResponse,
  type TransferCodeResponse,
  type UserProfile,
} from "@kids-game/shared";
import type { SqliteDatabase } from "../db/client.js";
import { AppError } from "../errors.js";
import type { ModerationService } from "./moderationService.js";

export const TRANSFER_CODE_TTL_SECONDS = 300;
export const MAX_TRANSFER_ATTEMPTS = 5;

const TRANSFER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const NICKNAME_PREFIXES = [
  "Космо",
  "Быстрый",
  "Смелый",
  "Звёздный",
  "Лунный",
  "Храбрый",
  "Умный",
  "Добрый",
  "Весёлый",
  "Юный",
  "Шустрый",
  "Супер",
];

const NICKNAME_ANIMALS = [
  "Кот",
  "Лис",
  "Робот",
  "Дино",
  "Пират",
  "Маг",
  "Енот",
  "Краб",
  "Рыцарь",
  "Сокол",
  "Тигр",
  "Дракон",
];

interface UserRow {
  id: string;
  nickname: string;
  created_at: string;
}

interface TransferCodeRow {
  code_hash: string;
  user_id: string;
  expires_at: string;
  used_at: string | null;
  attempts: number;
}

export interface AuthServiceOptions {
  now?: () => Date;
  transferCodeTtlSeconds?: number;
  maxTransferAttempts?: number;
}

export interface AuthService {
  registerNickname(rawNickname: string): AuthSessionResponse;
  suggestNickname(): string;
  suggestAvailableNicknames(count?: number): string[];
  authenticateToken(rawToken: string): UserProfile | null;
  createTransferCode(userId: string): TransferCodeResponse;
  redeemTransferCode(rawCode: string): AuthSessionResponse;
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

function normalizeTransferCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]+/g, "");
}

function generateHumanTransferCode(): string {
  const bytes = crypto.randomBytes(8);
  let chars = "";
  for (let i = 0; i < 8; i += 1) {
    chars += TRANSFER_CODE_ALPHABET[bytes[i] % TRANSFER_CODE_ALPHABET.length];
  }
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

function toUserProfile(row: UserRow): UserProfile {
  return {
    id: row.id,
    nickname: row.nickname,
    createdAt: row.created_at,
  };
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    String((err as { code?: unknown }).code).startsWith("SQLITE_CONSTRAINT")
  );
}

export function createAuthService(
  db: SqliteDatabase,
  moderationService: ModerationService,
  options: AuthServiceOptions = {}
): AuthService {
  const now = options.now ?? (() => new Date());
  const transferCodeTtlSeconds =
    options.transferCodeTtlSeconds ?? TRANSFER_CODE_TTL_SECONDS;
  const maxTransferAttempts =
    options.maxTransferAttempts ?? MAX_TRANSFER_ATTEMPTS;

  db.function(
    "u_lower",
    { deterministic: true },
    (value: unknown) =>
      typeof value === "string" ? value.trim().toLowerCase() : ""
  );

  const findUserByNicknameStmt = db.prepare<[string], UserRow>(
    "SELECT id, nickname, created_at FROM users WHERE u_lower(nickname) = ?"
  );
  const findUserByIdStmt = db.prepare<[string], UserRow>(
    "SELECT id, nickname, created_at FROM users WHERE id = ?"
  );
  const insertUserStmt = db.prepare<[string, string, string]>(
    "INSERT INTO users (id, nickname, created_at) VALUES (?, ?, ?)"
  );
  const insertSessionStmt = db.prepare<[string, string, string, string, string]>(
    "INSERT INTO sessions (id, user_id, token_hash, created_at, last_used_at) VALUES (?, ?, ?, ?, ?)"
  );
  const findSessionUserStmt = db.prepare<[string], UserRow & { session_id: string }>(
    `SELECT s.id AS session_id, u.id, u.nickname, u.created_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  );
  const touchSessionStmt = db.prepare<[string, string]>(
    "UPDATE sessions SET last_used_at = ? WHERE id = ?"
  );
  const deleteExpiredTransferCodesStmt = db.prepare<[string]>(
    "DELETE FROM transfer_codes WHERE expires_at <= ?"
  );
  const insertTransferCodeStmt = db.prepare<[string, string, string]>(
    "INSERT INTO transfer_codes (code_hash, user_id, expires_at, used_at, attempts) VALUES (?, ?, ?, NULL, 0)"
  );
  const findTransferCodeStmt = db.prepare<[string], TransferCodeRow>(
    "SELECT code_hash, user_id, expires_at, used_at, attempts FROM transfer_codes WHERE code_hash = ?"
  );
  const incrementTransferAttemptStmt = db.prepare<[string]>(
    "UPDATE transfer_codes SET attempts = attempts + 1 WHERE code_hash = ?"
  );
  const markTransferUsedStmt = db.prepare<[string, string]>(
    "UPDATE transfer_codes SET used_at = ?, attempts = attempts + 1 WHERE code_hash = ? AND used_at IS NULL"
  );

  function createSessionForUser(user: UserRow, timestampIso: string): AuthSessionResponse {
    const token = generateSessionToken();
    const tokenHash = sha256Hex(token);
    const sessionId = crypto.randomUUID();
    insertSessionStmt.run(
      sessionId,
      user.id,
      tokenHash,
      timestampIso,
      timestampIso
    );
    return {
      token,
      user: toUserProfile(user),
    };
  }

  function buildCandidateNickname(): string {
    const prefix =
      NICKNAME_PREFIXES[crypto.randomInt(0, NICKNAME_PREFIXES.length)];
    const animal =
      NICKNAME_ANIMALS[crypto.randomInt(0, NICKNAME_ANIMALS.length)];
    const suffix = String(crypto.randomInt(10, 100));
    return `${prefix}${animal}${suffix}`.slice(0, 20);
  }

  function suggestAvailableNicknames(count = 3): string[] {
    const suggestions: string[] = [];
    const picked = new Set<string>();

    for (let attempt = 0; attempt < count * 15 && suggestions.length < count; attempt += 1) {
      const candidate = buildCandidateNickname();
      const lower = candidate.toLowerCase();
      if (picked.has(lower)) {
        continue;
      }
      const existing = findUserByNicknameStmt.get(lower);
      if (!existing && moderationService.moderateText(candidate, "nickname").ok) {
        picked.add(lower);
        suggestions.push(candidate);
      }
    }

    let fallbackAttempts = 0;
    while (suggestions.length < count && fallbackAttempts < 100) {
      fallbackAttempts += 1;
      const fallback = `Игрок${crypto.randomInt(1000, 99999)}`;
      if (
        !picked.has(fallback.toLowerCase()) &&
        !findUserByNicknameStmt.get(fallback.toLowerCase())
      ) {
        picked.add(fallback.toLowerCase());
        suggestions.push(fallback);
      }
    }

    return suggestions;
  }

  function suggestNickname(): string {
    return suggestAvailableNicknames(1)[0];
  }

  function registerNickname(rawNickname: string): AuthSessionResponse {
    const parsed = RegisterNicknameRequestSchema.safeParse({
      nickname: rawNickname,
    });
    if (!parsed.success) {
      throw new AppError({
        statusCode: 400,
        code: "INVALID_NICKNAME",
        message: "Никнейм должен содержать от 3 до 20 символов.",
      });
    }

    const nickname = parsed.data.nickname;

    if (EMOJI_REGEX.test(nickname)) {
      throw new AppError({
        statusCode: 422,
        code: "MODERATION_REJECTED",
        message: "Пожалуйста, используй только буквы и цифры без эмодзи.",
        violations: [
          {
            type: "profanity",
            field: "nickname",
            reason: "Эмодзи в никнейме запрещены",
          },
        ],
      });
    }

    const moderation = moderationService.moderateText(nickname, "nickname");
    if (!moderation.ok) {
      throw new AppError({
        statusCode: 422,
        code: "MODERATION_REJECTED",
        message:
          "Этот никнейм не прошёл проверку безопасности. Выбери другой игровой ник без личных данных и плохих слов.",
        violations: moderation.violations,
      });
    }

    const normalizedLower = nickname.toLowerCase();
    const timestampIso = now().toISOString();
    const user: UserRow = {
      id: crypto.randomUUID(),
      nickname,
      created_at: timestampIso,
    };

    try {
      const registerTx = db.transaction(() => {
        const existing = findUserByNicknameStmt.get(normalizedLower);
        if (existing) {
          throw new AppError({
            statusCode: 409,
            code: "NICKNAME_TAKEN",
            message:
              "Этот никнейм уже занят. Попробуй один из свободных вариантов!",
            suggestedNicknames: suggestAvailableNicknames(3),
          });
        }
        insertUserStmt.run(user.id, user.nickname, user.created_at);
        return createSessionForUser(user, timestampIso);
      });
      return registerTx.immediate();
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      if (isUniqueConstraintError(err)) {
        throw new AppError({
          statusCode: 409,
          code: "NICKNAME_TAKEN",
          message:
            "Этот никнейм уже занят. Попробуй один из свободных вариантов!",
          suggestedNicknames: suggestAvailableNicknames(3),
          cause: err,
        });
      }
      throw err;
    }
  }

  function authenticateToken(rawToken: string): UserProfile | null {
    const trimmed = rawToken.trim();
    if (!trimmed) {
      return null;
    }
    const tokenHash = sha256Hex(trimmed);
    const row = findSessionUserStmt.get(tokenHash);
    if (!row) {
      return null;
    }
    touchSessionStmt.run(now().toISOString(), row.session_id);
    return toUserProfile(row);
  }

  function createTransferCode(userId: string): TransferCodeResponse {
    const user = findUserByIdStmt.get(userId);
    if (!user) {
      throw new AppError({
        statusCode: 404,
        code: "USER_NOT_FOUND",
        message: "Профиль игрока не найден.",
      });
    }

    const current = now();
    deleteExpiredTransferCodesStmt.run(current.toISOString());
    const expiresAt = new Date(
      current.getTime() + transferCodeTtlSeconds * 1000
    ).toISOString();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateHumanTransferCode();
      const codeHash = sha256Hex(normalizeTransferCode(code));
      try {
        insertTransferCodeStmt.run(codeHash, user.id, expiresAt);
        return {
          code,
          expiresAt,
          ttlSeconds: transferCodeTtlSeconds,
        };
      } catch (err) {
        if (!isUniqueConstraintError(err)) {
          throw err;
        }
      }
    }

    throw new AppError({
      statusCode: 500,
      code: "TRANSFER_CODE_GENERATION_FAILED",
      message: "Не удалось создать код переноса. Попробуй ещё раз.",
      retryable: true,
    });
  }

  function redeemTransferCode(rawCode: string): AuthSessionResponse {
    const parsed = RedeemTransferRequestSchema.safeParse({ code: rawCode });
    if (!parsed.success) {
      throw new AppError({
        statusCode: 400,
        code: "TRANSFER_CODE_INVALID",
        message: "Проверь формат кода переноса и попробуй снова.",
      });
    }

    const normalized = normalizeTransferCode(parsed.data.code);
    if (normalized.length < 4) {
      throw new AppError({
        statusCode: 400,
        code: "TRANSFER_CODE_INVALID",
        message: "Проверь формат кода переноса и попробуй снова.",
      });
    }

    const codeHash = sha256Hex(normalized);
    const row = findTransferCodeStmt.get(codeHash);
    if (!row) {
      throw new AppError({
        statusCode: 400,
        code: "TRANSFER_CODE_INVALID",
        message: "Код переноса не найден или введён с ошибкой.",
      });
    }

    if (row.attempts >= maxTransferAttempts) {
      throw new AppError({
        statusCode: 429,
        code: "TRANSFER_CODE_LIMIT_EXCEEDED",
        message:
          "Превышено количество попыток для этого кода. Создай новый QR-код в профиле.",
      });
    }

    if (row.used_at !== null) {
      incrementTransferAttemptStmt.run(codeHash);
      throw new AppError({
        statusCode: 400,
        code: "TRANSFER_CODE_USED",
        message: "Этот код переноса уже использован.",
      });
    }

    const current = now();
    if (Date.parse(row.expires_at) <= current.getTime()) {
      incrementTransferAttemptStmt.run(codeHash);
      throw new AppError({
        statusCode: 400,
        code: "TRANSFER_CODE_EXPIRED",
        message: "Срок действия кода переноса истёк (5 минут). Создай новый код.",
      });
    }

    const timestampIso = current.toISOString();
    const redeemTx = db.transaction(() => {
      const updateResult = markTransferUsedStmt.run(timestampIso, codeHash);
      if (updateResult.changes !== 1) {
        throw new AppError({
          statusCode: 400,
          code: "TRANSFER_CODE_USED",
          message: "Этот код переноса уже использован.",
        });
      }
      const user = findUserByIdStmt.get(row.user_id);
      if (!user) {
        throw new AppError({
          statusCode: 404,
          code: "USER_NOT_FOUND",
          message: "Профиль игрока не найден.",
        });
      }
      return createSessionForUser(user, timestampIso);
    });

    return redeemTx();
  }

  return {
    registerNickname,
    suggestNickname,
    suggestAvailableNicknames,
    authenticateToken,
    createTransferCode,
    redeemTransferCode,
  };
}
