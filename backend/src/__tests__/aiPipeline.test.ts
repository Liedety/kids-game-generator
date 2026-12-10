import { describe, expect, it, vi } from "vitest";
import {
  type ArcadeGame,
  type GameDefinition,
  type PlatformerGame,
  SAMPLE_GAMES,
  type TopDownGame,
} from "@kids-game/shared";
import { LlmClient, LlmError, extractJsonFromText } from "../services/llmClient.js";
import {
  stripEmojis,
  validateAndFixArcadeLevel,
  validateAndFixGame,
  validateAndFixPlatformerLevel,
  validateAndFixTopDownLevel,
} from "../services/passabilityValidators.js";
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

    // Header ignored when allowTestHeaders is false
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
});

describe("passabilityValidators", () => {
  it("fixes unreachable platformer gap by inserting stepping-stone platform without mutating input", () => {
    const basePlatformer = structuredClone(
      SAMPLE_GAMES.find((g) => g.mode === "platformer")!
    ) as PlatformerGame;
    const level = structuredClone(basePlatformer.levels[0]);
    // Keep only spawn platform and a very distant goal platform
    level.platforms = [
      { x: 20, y: 460, w: 200, h: 28, kind: "solid" },
      { x: 1000, y: 200, w: 200, h: 28, kind: "solid" },
      { x: 1100, y: 180, w: 120, h: 24, kind: "solid" },
    ];
    level.goal = { x: 1120, y: 140, sprite: "rocket" };
    // Add hazard right on spawn to verify safe zone cleanup
    level.hazards = [{ x: 50, y: 445, w: 40, h: 18, kind: "spike" }];

    const beforeCount = level.platforms.length;
    const fixed = validateAndFixPlatformerLevel(level);

    expect(level.platforms.length).toBe(beforeCount); // input immutable
    expect(fixed.platforms.length).toBeGreaterThan(beforeCount);
    expect(fixed.hazards.length).toBe(0);
  });

  it("clears topdown entity cells and carves BFS path through walls to keys and exit", () => {
    const baseTopdown = structuredClone(
      SAMPLE_GAMES.find((g) => g.mode === "topdown")!
    ) as TopDownGame;
    const level = structuredClone(baseTopdown.levels[0]);
    level.cols = 10;
    level.rows = 10;
    level.spawn = { col: 1, row: 1 };
    level.exit = { col: 8, row: 8, sprite: "portal" };
    level.keys = [{ id: "k1", col: 8, row: 1, sprite: "key" }];
    level.bonuses = [{ id: "b1", col: 1, row: 8, sprite: "star" }];
    level.npc = { col: 5, row: 5, name: "Сова", hintText: "Ищи ключи" };
    // Completely walled-off grid with walls even under spawn/exit/keys
    level.grid = Array.from({ length: 10 }, () => "##########");

    const fixed = validateAndFixTopDownLevel(level);

    expect(fixed.grid[1][1]).toBe(".");
    expect(fixed.grid[8][8]).toBe(".");
    expect(fixed.grid[1][8]).toBe(".");
    expect(fixed.grid[8][1]).toBe(".");
    expect(fixed.grid[5][5]).toBe(".");

    // Verify BFS reachability from spawn to key and exit
    const bfs = (targetCol: number, targetRow: number): boolean => {
      const seen = new Set<string>(["1,1"]);
      const q: Array<[number, number]> = [[1, 1]];
      while (q.length > 0) {
        const [c, r] = q.shift()!;
        if (c === targetCol && r === targetRow) return true;
        for (const [dc, dr] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nc >= 10 || nr < 0 || nr >= 10) continue;
          if (fixed.grid[nr][nc] !== ".") continue;
          const key = `${nc},${nr}`;
          if (!seen.has(key)) {
            seen.add(key);
            q.push([nc, nr]);
          }
        }
      }
      return false;
    };

    expect(bfs(8, 1)).toBe(true);
    expect(bfs(8, 8)).toBe(true);
  });

  it("clamps arcade speeds and adjusts unreachable targetScore", () => {
    const baseArcade = structuredClone(
      SAMPLE_GAMES.find((g) => g.mode === "arcade")!
    ) as ArcadeGame;
    const level = structuredClone(baseArcade.levels[0]);
    level.durationSec = 15;
    level.targetScore = 30;
    level.goodObject.points = 1;
    level.enemyWaves = [
      { sprite: "ufo", count: 2, speed: 9.5, hp: 1, isBoss: false },
    ];

    const fixed = validateAndFixArcadeLevel(level);
    expect(fixed.enemyWaves[0].speed).toBe(6);
    expect(fixed.targetScore).toBeLessThanOrEqual(20);
    expect(fixed.targetScore).toBeGreaterThanOrEqual(5);
  });
});

describe("gameGenerator", () => {
  it("generates all 3 modes (platformer, topdown, arcade) and strips emojis", async () => {
    for (const sample of SAMPLE_GAMES) {
      const withEmoji = structuredClone(sample);
      withEmoji.title = `${sample.title} 🚀🔥`;
      withEmoji.goalText = `${sample.goalText} ✨`;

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

      expect(generated.mode).toBe(sample.mode);
      expect(generated.levels.length).toBeGreaterThanOrEqual(1);
      expect(generated.levels.length).toBeLessThanOrEqual(3);
      expect(EMOJI_CHECK.test(JSON.stringify(generated))).toBe(false);
    }
  });

  it("retries broken JSON and Zod validation errors and succeeds", async () => {
    const sample = structuredClone(SAMPLE_GAMES[0]);
    let attempt = 0;
    const fetchMock = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) {
        return makeOpenAiResponse("{broken json");
      }
      if (attempt === 2) {
        // Valid JSON but fails Zod (title too short)
        return makeOpenAiResponse(JSON.stringify({ ...sample, title: "A" }));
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
    v2.title = "Космический турбо-прыжок 🚀";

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
      reviseGame(v1, { instruction: "Добавь ещё один ключ" }, client)
    ).rejects.toMatchObject({
      retryable: true,
    });

    expect(JSON.stringify(v1)).toBe(v1Snapshot);
    expect(stripEmojis("Привет 🚀 мир")).toBe("Привет мир");
  });
});
