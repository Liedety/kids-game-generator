import crypto from "node:crypto";
import {
  DEFAULT_UNLOCKED_AVATARS,
  EMOJI_REGEX,
  getAvatarShopItem,
  getRankInfo,
  HeroSpriteSchema,
  LoginPinRequestSchema,
  PinCodeSchema,
  RedeemTransferRequestSchema,
  RegisterNicknameRequestSchema,
  type AuthSessionResponse,
  type CheckNicknameResponse,
  type CompleteGameResponse,
  type DeleteAccountResponse,
  type HeroSpriteId,
  type PurchaseAvatarResponse,
  type RevokeOtherSessionsResponse,
  type TransferCodeResponse,
  type UpdateAvatarResponse,
  type UpdateSecuritySettingsResponse,
  type UserPinResponse,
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
  pin_code: string | null;
  coins?: number;
  unlocked_avatars_json?: string | null;
  avatar_id?: string | null;
  allow_pin_login?: number;
  xp?: number;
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
  registerNickname(rawNickname: string, rawPin?: string): AuthSessionResponse;
  checkNickname(rawNickname: string): CheckNicknameResponse;
  loginWithPin(rawNickname: string, rawPin: string): AuthSessionResponse;
  getOrCreateUserPin(userId: string): UserPinResponse;
  updateUserPin(userId: string, rawPin: string): UserPinResponse;
  deleteAccountWithPin(userId: string, rawPin: string): DeleteAccountResponse;
  suggestNickname(): string;
  suggestAvailableNicknames(count?: number): string[];
  authenticateToken(rawToken: string): UserProfile | null;
  createTransferCode(userId: string): TransferCodeResponse;
  redeemTransferCode(rawCode: string): AuthSessionResponse;
  awardCoins(userId: string, amount: number): CompleteGameResponse;
  purchaseAvatar(userId: string, avatarId: HeroSpriteId): PurchaseAvatarResponse;
  updateUserAvatar(userId: string, avatarId: HeroSpriteId): UpdateAvatarResponse;
  updateSecuritySettings(
    userId: string,
    allowPinLogin: boolean
  ): UpdateSecuritySettingsResponse;
  revokeOtherSessions(
    userId: string,
    currentRawToken: string
  ): RevokeOtherSessionsResponse;
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

const WEAK_PIN_SET = new Set(["1234", "4321", "0123", "3210"]);

function isWeakPin(pin: string): boolean {
  return /^(\d)\1{3}$/.test(pin) || WEAK_PIN_SET.has(pin);
}

function generatePinCode(): string {
  for (let i = 0; i < 50; i += 1) {
    const candidate = String(crypto.randomInt(1000, 10000));
    if (!isWeakPin(candidate)) {
      return candidate;
    }
  }
  return "4827";
}

function safeComparePin(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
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

function parseUnlockedAvatars(raw?: string | null): HeroSpriteId[] {
  const result: HeroSpriteId[] = [...DEFAULT_UNLOCKED_AVATARS];
  if (!raw) return result;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        const check = HeroSpriteSchema.safeParse(item);
        if (check.success && !result.includes(check.data)) {
          result.push(check.data);
        }
      }
    }
  } catch {
    // Ignore malformed JSON and keep starter defaults
  }
  return result;
}

function toUserProfile(row: UserRow): UserProfile {
  const unlockedAvatars = parseUnlockedAvatars(row.unlocked_avatars_json);
  const avatarParsed = HeroSpriteSchema.safeParse(row.avatar_id);
  const avatarId: HeroSpriteId =
    avatarParsed.success && unlockedAvatars.includes(avatarParsed.data)
      ? avatarParsed.data
      : "unicorn";
  const rank = getRankInfo(Math.max(0, Number(row.xp ?? 0)));

  return {
    id: row.id,
    nickname: row.nickname,
    createdAt: row.created_at,
    coins: Math.max(0, Number(row.coins ?? 0)),
    unlockedAvatars,
    avatarId,
    allowPinLogin: Boolean(row.allow_pin_login),
    xp: rank.xp,
    level: rank.level,
    rankTitle: rank.title,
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
    "SELECT id, nickname, created_at, pin_code, coins, unlocked_avatars_json, avatar_id, allow_pin_login, xp FROM users WHERE u_lower(nickname) = ?"
  );
  const findUserByIdStmt = db.prepare<[string], UserRow>(
    "SELECT id, nickname, created_at, pin_code, coins, unlocked_avatars_json, avatar_id, allow_pin_login, xp FROM users WHERE id = ?"
  );
  const insertUserStmt = db.prepare<[string, string, string, string, number, string, string, number]>(
    "INSERT INTO users (id, nickname, created_at, pin_code, coins, unlocked_avatars_json, avatar_id, allow_pin_login) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  );
  const updateUserPinStmt = db.prepare<[string, string]>(
    "UPDATE users SET pin_code = ? WHERE id = ?"
  );
  const updateUserAvatarStmt = db.prepare<[string, string]>(
    "UPDATE users SET avatar_id = ? WHERE id = ?"
  );
  const updateAllowPinLoginStmt = db.prepare<[number, string]>(
    "UPDATE users SET allow_pin_login = ? WHERE id = ?"
  );
  const deleteOtherSessionsStmt = db.prepare<[string, string]>(
    "DELETE FROM sessions WHERE user_id = ? AND token_hash != ?"
  );
  const addUserCoinsStmt = db.prepare<[number, string]>(
    "UPDATE users SET coins = coins + ? WHERE id = ?"
  );
  const updateCoinsAndAvatarsStmt = db.prepare<[number, string, string]>(
    "UPDATE users SET coins = ?, unlocked_avatars_json = ? WHERE id = ?"
  );
  const selectUserLikedGameIdsStmt = db.prepare<[string], { game_id: string }>(
    "SELECT DISTINCT game_id FROM game_likes WHERE user_id = ?"
  );
  const deleteUserStmt = db.prepare<[string]>(
    "DELETE FROM users WHERE id = ?"
  );
  const deletePinLockoutStmt = db.prepare<[string]>(
    "DELETE FROM pin_login_attempts WHERE nick_key = ?"
  );
  const syncGameLikesStmt = db.prepare<[string, string]>(
    `UPDATE games
     SET likes_count = (SELECT COUNT(*) FROM game_likes WHERE game_id = ?)
     WHERE id = ?`
  );
  const insertSessionStmt = db.prepare<[string, string, string, string, string]>(
    "INSERT INTO sessions (id, user_id, token_hash, created_at, last_used_at) VALUES (?, ?, ?, ?, ?)"
  );
  const findSessionUserStmt = db.prepare<[string], UserRow & { session_id: string }>(
    `SELECT s.id AS session_id, u.id, u.nickname, u.created_at, u.pin_code, u.coins, u.unlocked_avatars_json, u.avatar_id, u.allow_pin_login, u.xp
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

  function registerNickname(rawNickname: string, rawPin?: string): AuthSessionResponse {
    let resolvedPin: string;
    if (rawPin !== undefined) {
      const parsedPin = PinCodeSchema.safeParse(rawPin);
      if (!parsedPin.success) {
        throw new AppError({
          statusCode: 400,
          code: "INVALID_PIN",
          message: "PIN должен состоять из 4 цифр.",
        });
      }
      if (isWeakPin(parsedPin.data)) {
        throw new AppError({
          statusCode: 400,
          code: "WEAK_PIN",
          message: "Выбери более надёжный PIN (не 0000, 1111 или 1234).",
        });
      }
      resolvedPin = parsedPin.data;
    } else {
      resolvedPin = generatePinCode();
    }

    const parsed = RegisterNicknameRequestSchema.safeParse({
      nickname: rawNickname,
      pin: resolvedPin,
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
    const defaultAvatarsJson = JSON.stringify(DEFAULT_UNLOCKED_AVATARS);
    const user: UserRow = {
      id: crypto.randomUUID(),
      nickname,
      created_at: timestampIso,
      pin_code: resolvedPin,
      coins: 0,
      unlocked_avatars_json: defaultAvatarsJson,
      avatar_id: "unicorn",
      allow_pin_login: 0,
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
        insertUserStmt.run(
          user.id,
          user.nickname,
          user.created_at,
          resolvedPin,
          0,
          defaultAvatarsJson,
          "unicorn",
          0
        );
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

  function checkNickname(rawNickname: string): CheckNicknameResponse {
    const trimmed = rawNickname.trim();
    if (trimmed.length < 3 || trimmed.length > 20) {
      return {
        valid: false,
        exists: false,
        hasPin: false,
        nickname: trimmed,
        message: "Никнейм должен содержать от 3 до 20 символов.",
      };
    }

    if (EMOJI_REGEX.test(trimmed)) {
      return {
        valid: false,
        exists: false,
        hasPin: false,
        nickname: trimmed,
        message: "Используй только буквы и цифры без эмодзи.",
        violations: [
          {
            type: "profanity",
            field: "nickname",
            reason: "Эмодзи в никнейме запрещены",
          },
        ],
      };
    }

    const moderation = moderationService.moderateText(trimmed, "nickname");
    if (!moderation.ok) {
      return {
        valid: false,
        exists: false,
        hasPin: false,
        nickname: trimmed,
        message: "Выбери другой игровой ник без личных данных и плохих слов.",
        violations: moderation.violations,
      };
    }

    const existing = findUserByNicknameStmt.get(trimmed.toLowerCase());
    return {
      valid: true,
      exists: Boolean(existing),
      hasPin: Boolean(existing?.pin_code),
      allowPinLogin: Boolean(existing?.allow_pin_login),
      nickname: existing ? existing.nickname : trimmed,
    };
  }

  function loginWithPin(rawNickname: string, rawPin: string): AuthSessionResponse {
    const parsed = LoginPinRequestSchema.safeParse({
      nickname: rawNickname,
      pin: rawPin,
    });
    if (!parsed.success) {
      throw new AppError({
        statusCode: 400,
        code: "INVALID_PIN",
        message: "Введи корректный ник и 4-значный PIN.",
      });
    }

    const existing = findUserByNicknameStmt.get(
      parsed.data.nickname.toLowerCase()
    );
    if (!existing) {
      throw new AppError({
        statusCode: 404,
        code: "USER_NOT_FOUND",
        message: "Игрок с таким ником не найден.",
      });
    }
    if (!existing.pin_code) {
      throw new AppError({
        statusCode: 400,
        code: "PIN_NOT_SET",
        message: "Для этого профиля ещё не задан PIN.",
      });
    }
    if (!existing.allow_pin_login) {
      throw new AppError({
        statusCode: 403,
        code: "PIN_LOGIN_DISABLED",
        message:
          "Вход по PIN с других устройств отключён. Войди по одноразовому коду переноса или включи вход по PIN в Профиле.",
      });
    }
    if (!safeComparePin(existing.pin_code, parsed.data.pin)) {
      throw new AppError({
        statusCode: 401,
        code: "INVALID_PIN",
        message: "Неверный PIN-код. Попробуй ещё раз.",
      });
    }

    return createSessionForUser(existing, now().toISOString());
  }

  function getOrCreateUserPin(userId: string): UserPinResponse {
    const user = findUserByIdStmt.get(userId);
    if (!user) {
      throw new AppError({
        statusCode: 404,
        code: "USER_NOT_FOUND",
        message: "Профиль игрока не найден.",
      });
    }
    if (user.pin_code && PinCodeSchema.safeParse(user.pin_code).success) {
      return { pin: user.pin_code };
    }
    const generated = generatePinCode();
    updateUserPinStmt.run(generated, user.id);
    return { pin: generated };
  }

  function updateUserPin(userId: string, rawPin: string): UserPinResponse {
    const user = findUserByIdStmt.get(userId);
    if (!user) {
      throw new AppError({
        statusCode: 404,
        code: "USER_NOT_FOUND",
        message: "Профиль игрока не найден.",
      });
    }
    const parsed = PinCodeSchema.safeParse(rawPin);
    if (!parsed.success) {
      throw new AppError({
        statusCode: 400,
        code: "INVALID_PIN",
        message: "PIN должен состоять из 4 цифр.",
      });
    }
    if (isWeakPin(parsed.data)) {
      throw new AppError({
        statusCode: 400,
        code: "WEAK_PIN",
        message: "Выбери более надёжный PIN (не 0000, 1111 или 1234).",
      });
    }
    updateUserPinStmt.run(parsed.data, user.id);
    return { pin: parsed.data };
  }

  function deleteAccountWithPin(userId: string, rawPin: string): DeleteAccountResponse {
    const parsed = PinCodeSchema.safeParse(rawPin);
    if (!parsed.success) {
      throw new AppError({
        statusCode: 400,
        code: "INVALID_PIN",
        message: "Код профиля должен состоять из 4 цифр.",
      });
    }

    const user = findUserByIdStmt.get(userId);
    if (!user) {
      throw new AppError({
        statusCode: 404,
        code: "USER_NOT_FOUND",
        message: "Профиль игрока не найден.",
      });
    }

    if (user.id === "system-author-kids-studio") {
      throw new AppError({
        statusCode: 403,
        code: "FORBIDDEN",
        message: "Системный профиль удалить нельзя.",
      });
    }

    if (!user.pin_code) {
      throw new AppError({
        statusCode: 400,
        code: "PIN_NOT_SET",
        message: "Для этого профиля ещё не задан код.",
      });
    }

    if (!safeComparePin(user.pin_code, parsed.data)) {
      throw new AppError({
        statusCode: 401,
        code: "INVALID_PIN",
        message: "Неверный код профиля. Проверь 4 цифры и попробуй снова.",
      });
    }

    const deleteTx = db.transaction(() => {
      const likedGames = selectUserLikedGameIdsStmt.all(user.id);
      deleteUserStmt.run(user.id);
      deletePinLockoutStmt.run(user.nickname.trim().toLowerCase());
      for (const row of likedGames) {
        syncGameLikesStmt.run(row.game_id, row.game_id);
      }
    });

    deleteTx();

    return {
      deleted: true,
      userId: user.id,
    };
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

  function awardCoins(userId: string, amount: number): CompleteGameResponse {
    const awarded = Math.max(0, Math.min(500, Math.floor(amount)));
    const tx = db.transaction(() => {
      const existing = findUserByIdStmt.get(userId);
      if (!existing) {
        throw new AppError({
          statusCode: 404,
          code: "USER_NOT_FOUND",
          message: "Профиль игрока не найден.",
        });
      }
      if (awarded > 0) {
        addUserCoinsStmt.run(awarded, userId);
      }
      const updated = findUserByIdStmt.get(userId);
      return {
        awardedCoins: awarded,
        totalCoins: Math.max(0, Number(updated?.coins ?? existing.coins ?? 0)),
      };
    });
    return tx.immediate();
  }

  function purchaseAvatar(
    userId: string,
    avatarId: HeroSpriteId
  ): PurchaseAvatarResponse {
    const shopItem = getAvatarShopItem(avatarId);
    if (!shopItem) {
      throw new AppError({
        statusCode: 404,
        code: "AVATAR_NOT_FOUND",
        message: "Такой персонаж не найден в магазине.",
      });
    }

    const tx = db.transaction(() => {
      const user = findUserByIdStmt.get(userId);
      if (!user) {
        throw new AppError({
          statusCode: 404,
          code: "USER_NOT_FOUND",
          message: "Профиль игрока не найден.",
        });
      }

      const currentCoins = Math.max(0, Number(user.coins ?? 0));
      const currentUnlocked = parseUnlockedAvatars(user.unlocked_avatars_json);

      if (shopItem.price === 0 || currentUnlocked.includes(avatarId)) {
        return {
          avatarId,
          coins: currentCoins,
          unlockedAvatars: currentUnlocked,
        };
      }

      if (currentCoins < shopItem.price) {
        throw new AppError({
          statusCode: 400,
          code: "INSUFFICIENT_COINS",
          message: "Недостаточно монет. Проходи игры из ленты, чтобы заработать монеты!",
        });
      }

      const nextCoins = currentCoins - shopItem.price;
      const nextUnlocked = [...currentUnlocked, avatarId];
      updateCoinsAndAvatarsStmt.run(
        nextCoins,
        JSON.stringify(nextUnlocked),
        userId
      );

      return {
        avatarId,
        coins: nextCoins,
        unlockedAvatars: nextUnlocked,
      };
    });

    return tx.immediate();
  }

  function updateUserAvatar(
    userId: string,
    avatarId: HeroSpriteId
  ): UpdateAvatarResponse {
    const user = findUserByIdStmt.get(userId);
    if (!user) {
      throw new AppError({
        statusCode: 404,
        code: "USER_NOT_FOUND",
        message: "Профиль игрока не найден.",
      });
    }

    const shopItem = getAvatarShopItem(avatarId);
    if (!shopItem) {
      throw new AppError({
        statusCode: 404,
        code: "AVATAR_NOT_FOUND",
        message: "Такой персонаж не найден.",
      });
    }

    const unlocked = parseUnlockedAvatars(user.unlocked_avatars_json);
    if (shopItem.price > 0 && !unlocked.includes(avatarId)) {
      throw new AppError({
        statusCode: 403,
        code: "AVATAR_LOCKED",
        message: "Сначала открой этого персонажа в профиле за монеты.",
      });
    }

    updateUserAvatarStmt.run(avatarId, userId);
    return { avatarId };
  }

  function updateSecuritySettings(
    userId: string,
    allowPinLogin: boolean
  ): UpdateSecuritySettingsResponse {
    const user = findUserByIdStmt.get(userId);
    if (!user) {
      throw new AppError({
        statusCode: 404,
        code: "USER_NOT_FOUND",
        message: "Профиль игрока не найден.",
      });
    }
    updateAllowPinLoginStmt.run(allowPinLogin ? 1 : 0, userId);
    return { allowPinLogin };
  }

  function revokeOtherSessions(
    userId: string,
    currentRawToken: string
  ): RevokeOtherSessionsResponse {
    const trimmed = currentRawToken.trim();
    if (!trimmed) {
      throw new AppError({
        statusCode: 401,
        code: "UNAUTHORIZED",
        message: "Сессия не найдена.",
      });
    }
    const currentHash = sha256Hex(trimmed);
    const res = deleteOtherSessionsStmt.run(userId, currentHash);
    return { revokedCount: res.changes };
  }

  return {
    registerNickname,
    checkNickname,
    loginWithPin,
    getOrCreateUserPin,
    updateUserPin,
    deleteAccountWithPin,
    suggestNickname,
    suggestAvailableNicknames,
    authenticateToken,
    createTransferCode,
    redeemTransferCode,
    awardCoins,
    purchaseAvatar,
    updateUserAvatar,
    updateSecuritySettings,
    revokeOtherSessions,
  };
}
