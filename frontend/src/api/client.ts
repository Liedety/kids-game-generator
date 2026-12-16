import type {
  ApiErrorResponse,
  AuthSessionResponse,
  CatalogQuery,
  CatalogResponse,
  CheckNicknameResponse,
  ClaimQuestResponse,
  CompleteGameResponse,
  DeleteAccountResponse,
  DeleteGameResponse,
  GameResponse,
  GenerateGameRequest,
  HeroSpriteId,
  LikeToggleResponse,
  ModerationViolation,
  MyGamesResponse,
  PlayCounterResponse,
  ProgressionSummary,
  PublicProfileResponse,
  PurchaseAvatarResponse,
  ReviseGameRequest,
  RevokeOtherSessionsResponse,
  SuggestNicknameResponse,
  ThemesResponse,
  TransferCodeResponse,
  UpdateAvatarResponse,
  UpdateSecuritySettingsResponse,
  UserPinResponse,
  UserProfile,
  VoiceParseIdeaResponse,
  VoiceRefineTextRequest,
  VoiceRefineTextResponse,
} from "@kids-game/shared";

const TOKEN_STORAGE_KEY = "kg_auth_token";
const API_BASE_STORAGE_KEY = "kg_api_base_url";

function safeStorageGet(key: string): string | null {
  try {
    if (typeof globalThis.localStorage === "undefined") return null;
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string | null): void {
  try {
    if (typeof globalThis.localStorage === "undefined") return;
    if (value === null || value === "") {
      globalThis.localStorage.removeItem(key);
    } else {
      globalThis.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getApiBaseUrl(): string {
  const override = safeStorageGet(API_BASE_STORAGE_KEY);
  if (override !== null && override.trim() !== "") {
    return override.trim().replace(/\/+$/, "");
  }
  const envBase =
    typeof import.meta !== "undefined" &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === "string"
      ? import.meta.env.VITE_API_BASE_URL.trim()
      : "";
  return envBase.replace(/\/+$/, "");
}

export function setApiBaseUrl(url: string | null): void {
  const cleaned = url ? url.trim().replace(/\/+$/, "") : null;
  safeStorageSet(API_BASE_STORAGE_KEY, cleaned);
}

export function getAuthToken(): string | null {
  return safeStorageGet(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string | null): void {
  safeStorageSet(TOKEN_STORAGE_KEY, token);
}

export function buildTransferUrl(code: string, origin?: string): string {
  const baseOrigin =
    origin ??
    (typeof window !== "undefined" && window.location ? window.location.origin : "");
  return `${baseOrigin}/auth?transfer=${encodeURIComponent(code.trim())}`;
}

export function parseTransferCodeFromSearch(search: string): string | null {
  const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
  const raw = params.get("transfer");
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly retryable: boolean;
  public readonly violations?: ModerationViolation[];
  public readonly suggestedNicknames?: string[];

  constructor(opts: {
    status: number;
    code: string;
    message: string;
    retryable?: boolean;
    violations?: ModerationViolation[];
    suggestedNicknames?: string[];
  }) {
    super(opts.message);
    this.name = "ApiClientError";
    this.status = opts.status;
    this.code = opts.code;
    this.retryable = Boolean(opts.retryable);
    this.violations = opts.violations;
    this.suggestedNicknames = opts.suggestedNicknames;
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit & { auth?: boolean; timeoutMs?: number } = {}
): Promise<T> {
  const { auth = true, timeoutMs = 15000, headers: customHeaders, signal: externalSignal, ...rest } = init;
  const headers = new Headers(customHeaders);

  if (auth) {
    const token = getAuthToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  if (rest.body && !(rest.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const url = `${getApiBaseUrl()}${path}`;
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  let onExternalAbort: (() => void) | null = null;
  if (controller && externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      onExternalAbort = () => controller.abort();
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timeoutId =
    controller && timeoutMs > 0
      ? globalThis.setTimeout(() => controller.abort(), timeoutMs)
      : null;

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      headers,
      ...(controller ? { signal: controller.signal } : {}),
    });
  } catch {
    throw new ApiClientError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "Сервер не отвечает. Проверь подключение к интернету и попробуй снова.",
      retryable: true,
    });
  } finally {
    if (timeoutId !== null) {
      globalThis.clearTimeout(timeoutId);
    }
    if (externalSignal && onExternalAbort) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }

  let data: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errPayload =
      data && typeof data === "object" && "error" in data
        ? (data as ApiErrorResponse).error
        : null;

    throw new ApiClientError({
      status: response.status,
      code: errPayload?.code ?? `HTTP_${response.status}`,
      message:
        errPayload?.message ??
        (response.status >= 500
          ? "Сервер временно не отвечает. Попробуй повторить запрос."
          : "Не удалось выполнить запрос."),
      retryable: errPayload?.retryable ?? response.status >= 500,
      violations: errPayload?.violations,
      suggestedNicknames: errPayload?.suggestedNicknames,
    });
  }

  return data as T;
}

export const apiClient = {
  getHealth(): Promise<{ ok: boolean; service: string }> {
    return requestJson("/api/health", { method: "GET", auth: false });
  },

  getThemes(): Promise<ThemesResponse> {
    return requestJson("/api/themes", { method: "GET", auth: false });
  },

  registerNickname(nickname: string, pin?: string): Promise<AuthSessionResponse> {
    return requestJson("/api/auth/register-nickname", {
      method: "POST",
      auth: false,
      body: JSON.stringify(pin ? { nickname, pin } : { nickname }),
    });
  },

  checkNickname(nickname: string): Promise<CheckNicknameResponse> {
    return requestJson(
      `/api/auth/check-nickname?nickname=${encodeURIComponent(nickname)}`,
      { method: "GET", auth: false }
    );
  },

  loginWithPin(nickname: string, pin: string): Promise<AuthSessionResponse> {
    return requestJson("/api/auth/login-pin", {
      method: "POST",
      auth: false,
      body: JSON.stringify({ nickname, pin }),
    });
  },

  getMyPin(): Promise<UserPinResponse> {
    return requestJson("/api/auth/pin", { method: "GET", auth: true });
  },

  updateMyPin(pin: string): Promise<UserPinResponse> {
    return requestJson("/api/auth/pin", {
      method: "PUT",
      auth: true,
      body: JSON.stringify({ pin }),
    });
  },

  suggestNickname(): Promise<SuggestNicknameResponse> {
    return requestJson("/api/auth/suggest-nickname", {
      method: "GET",
      auth: false,
    });
  },

  getMe(): Promise<{ user: UserProfile }> {
    return requestJson("/api/auth/me", { method: "GET", auth: true });
  },

  createTransferCode(): Promise<TransferCodeResponse> {
    return requestJson("/api/auth/transfer-code", {
      method: "POST",
      auth: true,
      body: JSON.stringify({}),
    });
  },

  redeemTransferCode(code: string): Promise<AuthSessionResponse> {
    return requestJson("/api/auth/redeem-transfer", {
      method: "POST",
      auth: false,
      body: JSON.stringify({ code }),
    });
  },

  deleteAccount(pin: string): Promise<DeleteAccountResponse> {
    return requestJson("/api/auth/delete-account", {
      method: "POST",
      auth: true,
      body: JSON.stringify({ pin }),
    });
  },

  parseVoiceIdea(audioBlob: Blob, filename = "idea.webm"): Promise<VoiceParseIdeaResponse> {
    const form = new FormData();
    form.append("audio", audioBlob, filename);
    return requestJson("/api/voice/parse-idea", {
      method: "POST",
      auth: true,
      timeoutMs: 90000,
      body: form,
    });
  },

  parseVoiceBase64(payload: {
    audioBase64: string;
    filename?: string;
    mimetype?: string;
  }): Promise<VoiceParseIdeaResponse> {
    return requestJson("/api/voice/parse-idea", {
      method: "POST",
      auth: true,
      timeoutMs: 90000,
      body: JSON.stringify(payload),
    });
  },

  refineVoiceText(payload: VoiceRefineTextRequest): Promise<VoiceRefineTextResponse> {
    return requestJson("/api/voice/refine-text", {
      method: "POST",
      auth: true,
      timeoutMs: 6000,
      body: JSON.stringify(payload),
    });
  },

  generateGame(payload: GenerateGameRequest): Promise<GameResponse> {
    return requestJson("/api/games/generate", {
      method: "POST",
      auth: true,
      timeoutMs: 90000,
      body: JSON.stringify(payload),
    });
  },

  reviseGame(gameId: string, payload: ReviseGameRequest): Promise<GameResponse> {
    return requestJson(`/api/games/${encodeURIComponent(gameId)}/revise`, {
      method: "POST",
      auth: true,
      timeoutMs: 90000,
      body: JSON.stringify(payload),
    });
  },

  getMyGames(): Promise<MyGamesResponse> {
    return requestJson("/api/games/mine", { method: "GET", auth: true });
  },

  getGame(gameId: string): Promise<GameResponse> {
    return requestJson(`/api/games/${encodeURIComponent(gameId)}`, {
      method: "GET",
      auth: true,
    });
  },

  publishGame(gameId: string): Promise<GameResponse> {
    return requestJson(`/api/games/${encodeURIComponent(gameId)}/publish`, {
      method: "POST",
      auth: true,
      body: JSON.stringify({}),
    });
  },

  remixGame(gameId: string): Promise<GameResponse> {
    return requestJson(`/api/games/${encodeURIComponent(gameId)}/remix`, {
      method: "POST",
      auth: true,
      body: JSON.stringify({}),
    });
  },

  deleteGame(gameId: string): Promise<DeleteGameResponse> {
    return requestJson(`/api/games/${encodeURIComponent(gameId)}`, {
      method: "DELETE",
      auth: true,
      body: JSON.stringify({}),
    });
  },

  getCatalog(query: Partial<CatalogQuery> = {}): Promise<CatalogResponse> {
    const params = new URLSearchParams();
    if (query.sort) params.set("sort", query.sort);
    if (query.theme) params.set("theme", query.theme);
    if (query.mode) params.set("mode", query.mode);
    if (query.q) params.set("q", query.q);
    if (query.limit !== undefined) params.set("limit", String(query.limit));
    if (query.offset !== undefined) params.set("offset", String(query.offset));
    const qs = params.toString();
    return requestJson(`/api/catalog${qs ? `?${qs}` : ""}`, {
      method: "GET",
      auth: true,
    });
  },

  recordPlay(gameId: string): Promise<PlayCounterResponse> {
    return requestJson(`/api/catalog/${encodeURIComponent(gameId)}/play`, {
      method: "POST",
      auth: false,
      body: JSON.stringify({}),
    });
  },

  toggleLike(gameId: string): Promise<LikeToggleResponse> {
    return requestJson(`/api/catalog/${encodeURIComponent(gameId)}/like`, {
      method: "POST",
      auth: true,
      body: JSON.stringify({}),
    });
  },

  completePublicGame(
    gameId: string,
    coinsCollected: number
  ): Promise<CompleteGameResponse> {
    return requestJson(`/api/catalog/${encodeURIComponent(gameId)}/complete`, {
      method: "POST",
      auth: true,
      body: JSON.stringify({ coinsCollected }),
    });
  },

  purchaseAvatar(avatarId: HeroSpriteId): Promise<PurchaseAvatarResponse> {
    return requestJson("/api/auth/avatars/purchase", {
      method: "POST",
      auth: true,
      body: JSON.stringify({ avatarId }),
    });
  },

  updateMyAvatar(avatarId: HeroSpriteId): Promise<UpdateAvatarResponse> {
    return requestJson("/api/auth/avatar", {
      method: "PUT",
      auth: true,
      body: JSON.stringify({ avatarId }),
    });
  },

  getPlayerProfile(nickname: string): Promise<PublicProfileResponse> {
    return requestJson(`/api/players/${encodeURIComponent(nickname)}`, {
      method: "GET",
      auth: true,
    });
  },

  updateSecuritySettings(
    allowPinLogin: boolean
  ): Promise<UpdateSecuritySettingsResponse> {
    return requestJson("/api/auth/security", {
      method: "PUT",
      auth: true,
      body: JSON.stringify({ allowPinLogin }),
    });
  },

  revokeOtherSessions(): Promise<RevokeOtherSessionsResponse> {
    return requestJson("/api/auth/logout-others", {
      method: "POST",
      auth: true,
      body: JSON.stringify({}),
    });
  },

  getProgression(): Promise<ProgressionSummary> {
    return requestJson("/api/progression", {
      method: "GET",
      auth: true,
    });
  },

  claimQuest(questId: string): Promise<ClaimQuestResponse> {
    return requestJson("/api/progression/claim", {
      method: "POST",
      auth: true,
      body: JSON.stringify({ questId }),
    });
  },
};
