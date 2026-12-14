export const DEFAULT_LLM_MODEL = "deepseek/deepseek-v4.1-flash-1017";

export const OPENROUTER_FALLBACK_MODELS: readonly string[] = [
  DEFAULT_LLM_MODEL,
  "deepseek/deepseek-v4.1-flash",
  "openrouter/auto",
];

function isOpenRouterModelUnavailable(status: number, rawBody: string): boolean {
  if (status === 404) return true;
  if (status === 400) {
    return /not a valid model|no endpoints found|no provider serves|model.*unavailable|unknown model/i.test(
      rawBody
    );
  }
  return false;
}

function buildUserSafeLlmHttpMessage(status: number): string {
  if (status === 404) {
    return "ИИ-модель сейчас недоступна (HTTP 404). Попробуй ещё раз чуть позже.";
  }
  if (status === 401 || status === 403) {
    return `Сервис ИИ временно недоступен (HTTP ${status}). Попробуй ещё раз чуть позже.`;
  }
  if (status === 429) {
    return "ИИ сейчас занят. Подожди пару секунд и попробуй ещё раз.";
  }
  if (status >= 500) {
    return `Сервис ИИ временно не отвечает (HTTP ${status}). Попробуй ещё раз.`;
  }
  return `Не удалось получить ответ от ИИ (HTTP ${status}). Попробуй ещё раз.`;
}

export class LlmError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly statusCode?: number;
  override readonly cause?: unknown;

  constructor(
    code: string,
    message: string,
    retryable: boolean,
    statusCode?: number,
    cause?: unknown
  ) {
    super(message);
    this.name = "LlmError";
    this.code = code;
    this.retryable = retryable;
    this.statusCode = statusCode;
    this.cause = cause;
  }
}

export interface LlmClientConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
  retryBaseDelayMs?: number;
  allowTestHeaders: boolean;
  fetchImpl?: typeof fetch;
}

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmChatOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  expectJson?: boolean;
  disableReasoning?: boolean;
  timeoutMs?: number;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface OpenAiChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
    code?: string | number;
  };
}

export function isLocalOllamaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]" ||
      host.endsWith(".local")
    );
  } catch {
    return false;
  }
}

export function isOpenRouterUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname.toLowerCase().includes("openrouter.ai");
  } catch {
    return false;
  }
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function readHeaderIgnoreCase(
  headers: Record<string, string | string[] | undefined> | undefined,
  targetName: string
): string | undefined {
  if (!headers) return undefined;
  const lower = targetName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== lower) continue;
    if (Array.isArray(value)) return value[0];
    return value;
  }
  return undefined;
}

function isAbortOrTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === "TimeoutError" ||
    err.name === "AbortError" ||
    /timed?\s*out|abort/i.test(err.message)
  );
}

export function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new LlmError(
      "LLM_INVALID_JSON",
      "Модель вернула пустой ответ вместо JSON.",
      true
    );
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    // Fallback to markdown fence or outermost brackets
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    const candidate = fenceMatch[1].trim();
    try {
      return JSON.parse(candidate);
    } catch {
      // Continue to bracket scan
    }
  }

  const firstObj = trimmed.indexOf("{");
  const lastObj = trimmed.lastIndexOf("}");
  if (firstObj !== -1 && lastObj > firstObj) {
    const candidate = trimmed.slice(firstObj, lastObj + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      // Continue to array scan
    }
  }

  const firstArr = trimmed.indexOf("[");
  const lastArr = trimmed.lastIndexOf("]");
  if (firstArr !== -1 && lastArr > firstArr) {
    const candidate = trimmed.slice(firstArr, lastArr + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      // Fall through to error
    }
  }

  throw new LlmError(
    "LLM_INVALID_JSON",
    "Не удалось разобрать JSON из ответа модели.",
    true,
    502,
    trimmed.slice(0, 4000)
  );
}

export class LlmClient {
  readonly config: LlmClientConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(config?: Partial<LlmClientConfig>) {
    const baseUrl = stripTrailingSlash(
      config?.baseUrl ?? process.env.LLM_BASE_URL ?? "https://openrouter.ai/api/v1"
    );
    const apiKey = config?.apiKey ?? process.env.LLM_API_KEY ?? "";
    const rawModel =
      config?.model !== undefined ? config.model : (process.env.LLM_MODEL ?? "");
    const model = rawModel.trim() || DEFAULT_LLM_MODEL;
    const parsedTimeout = Number(
      config?.timeoutMs ?? process.env.LLM_TIMEOUT_MS ?? 45000
    );
    const parsedRetries = Number(
      config?.maxRetries ?? process.env.LLM_MAX_RETRIES ?? 2
    );

    this.config = {
      baseUrl,
      apiKey: apiKey.trim(),
      model,
      timeoutMs:
        Number.isFinite(parsedTimeout) && parsedTimeout > 0
          ? parsedTimeout
          : 45000,
      maxRetries:
        Number.isFinite(parsedRetries) && parsedRetries >= 0
          ? Math.floor(parsedRetries)
          : 2,
      retryBaseDelayMs:
        config?.retryBaseDelayMs !== undefined &&
        Number.isFinite(config.retryBaseDelayMs) &&
        config.retryBaseDelayMs >= 0
          ? config.retryBaseDelayMs
          : 400,
      allowTestHeaders:
        config?.allowTestHeaders ?? process.env.ALLOW_TEST_HEADERS === "true",
      fetchImpl: config?.fetchImpl,
    };
    this.fetchImpl = config?.fetchImpl ?? globalThis.fetch;
  }

  private checkSimulatedError(options?: LlmChatOptions): void {
    const headerSim = this.config.allowTestHeaders
      ? readHeaderIgnoreCase(options?.headers, "x-simulate-llm-error")
      : undefined;
    const sim = options?.simulateError ?? headerSim;
    if (!sim || sim === "false" || sim === "0") return;

    if (sim.toLowerCase() === "timeout") {
      throw new LlmError(
        "LLM_TIMEOUT",
        "Имитация таймаута LLM-сервера.",
        true,
        504
      );
    }

    throw new LlmError(
      "LLM_SIMULATED_ERROR",
      `Имитация ошибки LLM-сервера (${sim}).`,
      true,
      502
    );
  }

  private async postChatCompletion(
    messages: LlmMessage[],
    options: LlmChatOptions | undefined,
    useResponseFormat: boolean,
    useReasoning = true,
    triedModels?: Set<string>
  ): Promise<string> {
    const timeoutMs = options?.timeoutMs ?? this.config.timeoutMs;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.config.apiKey.length > 0) {
      headers.Authorization = `Bearer ${this.config.apiKey}`;
    }

    const disableReasoningApplied = Boolean(
      useReasoning &&
        options?.disableReasoning &&
        isOpenRouterUrl(this.config.baseUrl)
    );

    const requestedModel =
      (options?.model ?? this.config.model).trim() || DEFAULT_LLM_MODEL;
    const attemptedModels = triedModels
      ? new Set(triedModels)
      : new Set<string>();
    attemptedModels.add(requestedModel);

    const body: Record<string, unknown> = {
      model: requestedModel,
      messages,
      temperature: options?.temperature ?? 0.4,
    };
    if (options?.maxTokens !== undefined) {
      body.max_tokens = options.maxTokens;
    }
    if (useResponseFormat) {
      body.response_format = { type: "json_object" };
    }
    if (disableReasoningApplied) {
      body.reasoning = { enabled: false };
    }

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.config.baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (isAbortOrTimeoutError(err)) {
        throw new LlmError(
          "LLM_TIMEOUT",
          "LLM не успел ответить за отведённое время. Попробуй ещё раз.",
          true,
          504,
          err
        );
      }
      throw new LlmError(
        "LLM_NETWORK_ERROR",
        "Не удалось связаться с LLM-сервером.",
        true,
        502,
        err
      );
    }

    if (!response.ok) {
      let rawBody = "";
      try {
        const text = await response.text();
        if (text) {
          rawBody = text.slice(0, 600);
        }
      } catch {
        // Ignore body read error
      }

      if (
        isOpenRouterUrl(this.config.baseUrl) &&
        isOpenRouterModelUnavailable(response.status, rawBody)
      ) {
        const nextModel = OPENROUTER_FALLBACK_MODELS.find(
          (candidate) => !attemptedModels.has(candidate)
        );
        if (nextModel) {
          attemptedModels.add(nextModel);
          return this.postChatCompletion(
            messages,
            { ...options, model: nextModel },
            useResponseFormat,
            useReasoning,
            attemptedModels
          );
        }
      }

      if (
        (useResponseFormat || disableReasoningApplied) &&
        (response.status === 400 || response.status === 422)
      ) {
        return this.postChatCompletion(
          messages,
          options,
          false,
          false,
          attemptedModels
        );
      }

      const retryable = response.status === 429 || response.status >= 500;
      const mappedStatus = response.status >= 500 ? 502 : response.status;
      const errorDetail = `HTTP ${response.status}${rawBody ? `: ${rawBody}` : ""}`;
      throw new LlmError(
        "LLM_HTTP_ERROR",
        buildUserSafeLlmHttpMessage(response.status),
        retryable,
        mappedStatus,
        errorDetail
      );
    }

    let payload: OpenAiChatCompletionResponse;
    try {
      payload = (await response.json()) as OpenAiChatCompletionResponse;
    } catch (err) {
      throw new LlmError(
        "LLM_INVALID_JSON",
        "LLM API вернул некорректный JSON-ответ.",
        true,
        502,
        err
      );
    }

    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      const upstreamErrorDetail = payload.error
        ? JSON.stringify(payload.error).slice(0, 600)
        : undefined;
      throw new LlmError(
        "LLM_EMPTY_RESPONSE",
        "LLM вернул пустой ответ.",
        true,
        502,
        upstreamErrorDetail
      );
    }

    return content;
  }

  async chat(messages: LlmMessage[], options?: LlmChatOptions): Promise<string> {
    this.checkSimulatedError(options);

    if (!this.config.apiKey && !isLocalOllamaUrl(this.config.baseUrl)) {
      throw new LlmError(
        "LLM_CONFIG_ERROR",
        "Не задан LLM_API_KEY для облачного провайдера.",
        false,
        500
      );
    }

    const maxTransportRetries = Math.min(2, Math.max(0, this.config.maxRetries));
    const baseDelayMs = this.config.retryBaseDelayMs ?? 400;

    for (let attempt = 0; attempt <= maxTransportRetries; attempt += 1) {
      try {
        return await this.postChatCompletion(
          messages,
          options,
          Boolean(options?.expectJson)
        );
      } catch (err) {
        const isTransient =
          err instanceof LlmError &&
          err.retryable &&
          (err.code === "LLM_HTTP_ERROR" || err.code === "LLM_NETWORK_ERROR");
        if (!isTransient || attempt >= maxTransportRetries) {
          throw err;
        }
        const delayMs = baseDelayMs * (attempt + 1);
        if (delayMs > 0) {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, delayMs);
          });
        }
      }
    }

    throw new LlmError(
      "LLM_NETWORK_ERROR",
      "Не удалось связаться с LLM-сервером.",
      true,
      502
    );
  }

  async chatJson<T = unknown>(
    messages: LlmMessage[],
    options?: LlmChatOptions
  ): Promise<T> {
    const raw = await this.chat(messages, { ...options, expectJson: true });
    return extractJsonFromText(raw) as T;
  }
}

export function createLlmClientFromEnv(
  overrides?: Partial<LlmClientConfig>
): LlmClient {
  return new LlmClient(overrides);
}
