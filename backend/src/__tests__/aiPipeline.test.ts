import { describe, expect, it, vi } from "vitest";
import { type GameDefinition, SAMPLE_GAMES } from "@kids-game/shared";
import { LlmClient, LlmError, extractJsonFromText } from "../services/llmClient.js";
import {
  stripEmojis,
  validateAndSanitizeHtmlGame,
  validateHtmlCodeSecurity,
  validateHtmlCodeSyntax,
} from "../services/htmlGameValidator.js";
import { generateGame } from "../services/gameGenerator.js";
import { reviseGame } from "../services/gameReviser.js";

function makeOpenAiResponse(content: string, status = 200): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
    }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    }
  );
}

const EMOJI_CHECK = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe("LlmClient", () => {
  it("sends Bearer auth and response_format to cloud OpenAI-compatible API", async () => {
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      const body = JSON.parse(String(init?.body));
      expect(headers.Authorization).toBe("Bearer secret-key");
      expect(body.response_format).toEqual({ type: "json_object" });
      return makeOpenAiResponse('{"ok": true}');
    });

    const client = new LlmClient({
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "secret-key",
      model: "google/gemini-2.5-flash",
      fetchImpl: fetchMock as typeof fetch,
    });

    const res = await client.chatJson<{ ok: boolean }>([
      { role: "user", content: "hi" },
    ]);
    expect(res).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("supports local Ollama without API key, falls back on 400 response_format, and parses markdown JSON", async () => {
    let callCount = 0;
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      callCount += 1;
      const headers = init?.headers as Record<string, string>;
      const body = JSON.parse(String(init?.body));
      expect(headers.Authorization).toBeUndefined();

      if (callCount === 1) {
        expect(body.response_format).toEqual({ type: "json_object" });
        return new Response('{"error":"response_format not supported"}', {
          status: 400,
        });
      }

      expect(body.response_format).toBeUndefined();
      return makeOpenAiResponse('Вот результат:\n```json\n{"hello": "ollama"}\n```');
    });

    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      apiKey: "",
      model: "qwen2.5:7b-instruct",
      fetchImpl: fetchMock as typeof fetch,
    });

    const res = await client.chatJson<{ hello: string }>([
      { role: "user", content: "test" },
    ]);
    expect(res).toEqual({ hello: "ollama" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("maps timeout errors to retryable LlmError(LLM_TIMEOUT)", async () => {
    const fetchMock = vi.fn(async () => {
      const err = new Error("The operation was aborted due to timeout");
      err.name = "TimeoutError";
      throw err;
    });

    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      timeoutMs: 100,
      fetchImpl: fetchMock as typeof fetch,
    });

    await expect(
      client.chatJson([{ role: "user", content: "hi" }])
    ).rejects.toMatchObject({
      code: "LLM_TIMEOUT",
      retryable: true,
      statusCode: 504,
    });
  });

  it("supports error simulation via flag and x-simulate-llm-error only when allowTestHeaders is true", async () => {
    const fetchMock = vi.fn(async () => makeOpenAiResponse('{"ok": true}'));

    const gatedClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      allowTestHeaders: false,
      fetchImpl: fetchMock as typeof fetch,
    });

    const okRes = await gatedClient.chatJson([{ role: "user", content: "hi" }], {
      headers: { "x-simulate-llm-error": "timeout" },
    });
    expect(okRes).toEqual({ ok: true });

    const testClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      allowTestHeaders: true,
      fetchImpl: fetchMock as typeof fetch,
    });

    await expect(
      testClient.chatJson([{ role: "user", content: "hi" }], {
        headers: { "x-simulate-llm-error": "timeout" },
      })
    ).rejects.toMatchObject({ code: "LLM_TIMEOUT", retryable: true });

    await expect(
      testClient.chatJson([{ role: "user", content: "hi" }], {
        simulateError: "502",
      })
    ).rejects.toMatchObject({ code: "LLM_SIMULATED_ERROR", retryable: true });
  });

  it("throws LLM_INVALID_JSON when response text is not JSON", () => {
    expect(() => extractJsonFromText("просто текст без json")).toThrowError(
      LlmError
    );
  });

  it("sends reasoning:{enabled:false} on OpenRouter when disableReasoning:true and omits it for local Ollama", async () => {
    let seenBodies: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      seenBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return makeOpenAiResponse('{"ok": true}');
    });

    const openRouterClient = new LlmClient({
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "secret",
      model: "deepseek/deepseek-v4.1-flash",
      fetchImpl: fetchMock as typeof fetch,
    });
    await openRouterClient.chatJson([{ role: "user", content: "hi" }], {
      disableReasoning: true,
    });

    const ollamaClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      apiKey: "",
      model: "qwen2.5:7b-instruct",
      fetchImpl: fetchMock as typeof fetch,
    });
    await ollamaClient.chatJson([{ role: "user", content: "hi" }], {
      disableReasoning: true,
    });

    expect(seenBodies[0].reasoning).toEqual({ enabled: false });
    expect(seenBodies[1].reasoning).toBeUndefined();
  });
});

describe("htmlGameValidator", () => {
  it("passes all 4 clean SAMPLE_GAMES without errors", () => {
    for (const sample of SAMPLE_GAMES) {
      expect(validateHtmlCodeSecurity(sample.htmlCode)).toEqual([]);
      expect(validateHtmlCodeSyntax(sample.htmlCode)).toBeNull();
      const sanitized = validateAndSanitizeHtmlGame(sample);
      expect(sanitized.mode).toBe("html5");
    }
  });

  it("detects external URLs, forbidden APIs, missing canvas/script, and JS syntax errors", () => {
    const secErrs = validateHtmlCodeSecurity(
      '<canvas></canvas><script>fetch("https://evil.com/x"); eval("1");</script>'
    );
    expect(secErrs.length).toBeGreaterThanOrEqual(2);

    const noScript = validateHtmlCodeSecurity("<canvas></canvas><p>Hi</p>");
    expect(noScript.some((v) => v.type === "invalid_schema")).toBe(true);

    const syntaxErr = validateHtmlCodeSyntax(
      "<canvas></canvas><script>function broken( { return 1; }</script>"
    );
    expect(syntaxErr).toContain("Синтаксическая ошибка");
  });

  it("strips emojis cleanly while preserving multiline JS comments and newlines", () => {
    const sample = structuredClone(SAMPLE_GAMES[0]);
    sample.title = "Супер Кот 🚀";
    sample.htmlCode =
      "<canvas id='c'></canvas>\n<script>\n// комментарий 🎉\nconst x = 1;\n</script>";

    const clean = validateAndSanitizeHtmlGame(sample);
    expect(clean.title).toBe("Супер Кот");
    expect(EMOJI_CHECK.test(clean.htmlCode)).toBe(false);
    expect(clean.htmlCode).toContain("\nconst x = 1;\n");
  });
});

describe("gameGenerator", () => {
  it("generates valid HTML5 games and strips emojis", async () => {
    for (const sample of SAMPLE_GAMES) {
      const withEmoji = structuredClone(sample);
      withEmoji.title = `${sample.title} 🚀🔥`;
      withEmoji.summary = `${sample.summary} ✨`;

      const fetchMock = vi.fn(async () =>
        makeOpenAiResponse(JSON.stringify(withEmoji))
      );
      const client = new LlmClient({
        baseUrl: "http://localhost:11434/v1",
        fetchImpl: fetchMock as typeof fetch,
      });

      const generated = await generateGame(
        { freeIdea: "Весёлая игра для детей" },
        client
      );

      expect(generated.mode).toBe("html5");
      expect(generated.htmlCode).toContain("<canvas");
      expect(EMOJI_CHECK.test(JSON.stringify(generated))).toBe(false);
    }
  });

  it("retries broken JSON, Zod errors, and JS syntax errors and succeeds", async () => {
    const sample = structuredClone(SAMPLE_GAMES[0]);
    let attempt = 0;
    const fetchMock = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) {
        return makeOpenAiResponse("{broken json");
      }
      if (attempt === 2) {
        return makeOpenAiResponse(
          JSON.stringify({
            ...sample,
            htmlCode: "<canvas></canvas><script>function broken( {</script>" + " ".repeat(80),
          })
        );
      }
      return makeOpenAiResponse(JSON.stringify(sample));
    });

    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 2,
      fetchImpl: fetchMock as typeof fetch,
    });

    const game = await generateGame({ freeIdea: "Космос" }, client);
    expect(game.title).toBe(sample.title);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("propagates timeout as retryable LlmError", async () => {
    const fetchMock = vi.fn(async () => {
      const err = new Error("timeout");
      err.name = "TimeoutError";
      throw err;
    });

    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: fetchMock as typeof fetch,
    });

    await expect(
      generateGame({ freeIdea: "Гонки в космосе" }, client)
    ).rejects.toMatchObject({
      code: "LLM_TIMEOUT",
      retryable: true,
    });
  });
});

describe("gameReviser", () => {
  it("revises v1 -> v2, strips emojis, and returns changeSummary", async () => {
    const v1: GameDefinition = structuredClone(SAMPLE_GAMES[0]);
    const v2: GameDefinition = structuredClone(v1);
    v2.difficulty = "hard";
    v2.title = "Турбо Кот и Пицца 🚀";

    const fetchMock = vi.fn(async () =>
      makeOpenAiResponse(
        JSON.stringify({
          definition: v2,
          changeSummary: "Сложность повышена до hard ✨",
        })
      )
    );

    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: fetchMock as typeof fetch,
    });

    const res = await reviseGame(
      v1,
      { difficulty: "hard", instruction: "Сделай игру сложнее" },
      client
    );

    expect(res.definition.difficulty).toBe("hard");
    expect(res.definition.title).toBe("Турбо Кот и Пицца");
    expect(res.changeSummary).toBe("Сложность повышена до hard");
    expect(EMOJI_CHECK.test(JSON.stringify(res))).toBe(false);
    expect(v1.difficulty).toBe("normal");
  });

  it("preserves v1 and throws retryable LlmError when LLM fails", async () => {
    const v1: GameDefinition = structuredClone(SAMPLE_GAMES[1]);
    const v1Snapshot = JSON.stringify(v1);

    const fetchMock = vi.fn(async () =>
      new Response("Internal Server Error", { status: 500 })
    );
    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: fetchMock as typeof fetch,
    });

    await expect(
      reviseGame(v1, { instruction: "Добавь ещё один бонус" }, client)
    ).rejects.toMatchObject({
      retryable: true,
    });

    expect(JSON.stringify(v1)).toBe(v1Snapshot);
    expect(stripEmojis("Привет 🚀 мир")).toBe("Привет мир");
  });
});
