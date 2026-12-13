import { describe, expect, it, vi } from "vitest";
import {
  SAMPLE_GAMES,
  sanitizeStickerSvg,
  StickerGameDefSchema,
  type GameDefinition,
  type ThemeConfig,
} from "@kids-game/shared";
import { LlmClient, LlmError, extractJsonFromText } from "../services/llmClient.js";
import {
  buildOfflineStickerBlueprint,
  generateGame,
} from "../services/gameGenerator.js";
import { reviseGame } from "../services/gameReviser.js";
import { validateAndRepairStickerPlatformer } from "../services/stickerPlatformerValidator.js";
import { createDbClient } from "../db/client.js";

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

const VALID_STICKER_SVG =
  '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#FF5A36" stroke="#111827" stroke-width="3"/><circle cx="26" cy="28" r="3" fill="#FFFFFF"/></svg>';

function makeStickerBlueprint(overrides: Record<string, unknown> = {}) {
  return {
    title: "Космический Кот-Стикер",
    summary: "Кот прыгает по облакам и астероидам к порталу.",
    victoryLine: "Ура! Кот прошёл все 3 акта!",
    heroName: "Кот Бип",
    enemyName: "Слайм-Робот",
    itemName: "Звёздочка",
    goalName: "Радужный портал",
    themeId: "space",
    ability: "double_jump",
    difficulty: "normal",
    acts: [
      {
        title: "Разбег",
        introLine: "Прыгай вперёд!",
        archetype: "run",
        biome: "space",
        enemyCount: 2,
        itemCount: 5,
        hasBounce: true,
        hasMoving: false,
        hasCrumbling: false,
      },
      {
        title: "Башня",
        introLine: "Вверх по платформам!",
        archetype: "tower",
        biome: "sky",
        enemyCount: 3,
        itemCount: 5,
        hasBounce: true,
        hasMoving: true,
        hasCrumbling: false,
      },
      {
        title: "Босс-арена",
        introLine: "Одолей босса!",
        archetype: "boss",
        biome: "castle",
        enemyCount: 2,
        itemCount: 4,
        hasBounce: true,
        hasMoving: false,
        hasCrumbling: false,
        bossName: "Мега-Слайм",
        bossPattern: "hop",
      },
    ],
    ...overrides,
  };
}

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
    const seenBodies: Array<Record<string, unknown>> = [];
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

describe("Sticker Platformer gameGenerator, validator & gameReviser", () => {
  it("validates all 6 starter SAMPLE_GAMES with StickerGameDefSchema and BFS reachability", () => {
    expect(SAMPLE_GAMES).toHaveLength(6);
    for (const sample of SAMPLE_GAMES) {
      expect(sample.mode).toBe("platformer");
      expect(sample.stickerPlatformer).toBeDefined();
      const parsed = StickerGameDefSchema.parse(sample.stickerPlatformer);
      expect(parsed.acts).toHaveLength(3);
      const { report } = validateAndRepairStickerPlatformer(parsed);
      expect(report.ok).toBe(true);
    }
  });

  it("generates a 3-act StickerPlatformer via LLM blueprint + parallel SVG sprites and strips emojis", async () => {
    const db = createDbClient(":memory:");
    try {
      const bpWithEmoji = makeStickerBlueprint({
        title: "Акула в кроссовках \u{1F680}",
        summary: "Весёлый забег по облакам \u{2B50} и прыжки через преграды.",
      });

      const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
        const bodyStr = String(init?.body ?? "");
        if (bodyStr.includes("viewBox")) {
          return makeOpenAiResponse(
            JSON.stringify({
              visualBrief: "Голубая акула в кроссовках",
              heroSvg: VALID_STICKER_SVG,
              enemySvg: VALID_STICKER_SVG,
              itemSvg: VALID_STICKER_SVG,
              goalSvg: VALID_STICKER_SVG,
            })
          );
        }
        return makeOpenAiResponse(JSON.stringify(bpWithEmoji));
      });

      const client = new LlmClient({
        baseUrl: "http://localhost:11434/v1",
        maxRetries: 0,
        fetchImpl: fetchMock as typeof fetch,
      });

      const definition = await generateGame(
        { freeIdea: "Акула в кроссовках прыгает по небу" },
        client,
        { db }
      );

      expect(definition.mode).toBe("platformer");
      expect(definition.title).toBe("Акула в кроссовках");
      expect(definition.summary).not.toContain("\u{2B50}");
      expect(definition.stickerPlatformer?.acts).toHaveLength(3);
      expect(
        sanitizeStickerSvg(definition.stickerPlatformer!.sprites.heroSvg).ok
      ).toBe(true);
    } finally {
      db.close();
    }
  });

  it("falls back to buildOfflineStickerBlueprint on LLM failure, while propagating x-simulate-llm-error", async () => {
    const failingFetch = vi.fn(async () => new Response("down", { status: 503 }));
    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      allowTestHeaders: true,
      maxRetries: 0,
      fetchImpl: failingFetch as typeof fetch,
    });

    const fallbackDefinition = await generateGame(
      { freeIdea: "Капибара с мандарином в джунглях" },
      client
    );
    expect(fallbackDefinition.mode).toBe("platformer");
    expect(fallbackDefinition.stickerPlatformer?.acts).toHaveLength(3);

    await expect(
      generateGame({ freeIdea: "Космос" }, client, {
        headers: { "x-simulate-llm-error": "timeout" },
      })
    ).rejects.toMatchObject({ code: "LLM_TIMEOUT", retryable: true });
  });

  it("builds theme-aware offline blueprint even for underwater and shooting prompts", () => {
    const bp = buildOfflineStickerBlueprint(
      { freeIdea: "Подводная медуза стреляет пузырями" },
      123
    );
    expect(bp.ability).toBe("shoot");
    expect(bp.acts[0]?.biome).toBe("underwater");
    expect(bp.acts).toHaveLength(3);
  });

  it("revises v1 -> v2 keeping cached SVGs when hero labels stay the same, and regenerates SVGs when heroName changes", async () => {
    const db = createDbClient(":memory:");
    try {
      const current: GameDefinition = structuredClone(SAMPLE_GAMES[0]);
      let svgCalls = 0;

      const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
        const bodyStr = String(init?.body ?? "");
        if (bodyStr.includes("viewBox")) {
          svgCalls += 1;
          return makeOpenAiResponse(
            JSON.stringify({
              visualBrief: "Новый герой",
              heroSvg: VALID_STICKER_SVG,
              enemySvg: VALID_STICKER_SVG,
              itemSvg: VALID_STICKER_SVG,
              goalSvg: VALID_STICKER_SVG,
            })
          );
        }
        return makeOpenAiResponse(
          JSON.stringify({
            blueprint: makeStickerBlueprint({
              title: "Супер-Акула: Рывок",
              ability: "dash",
              difficulty: "hard",
              heroName: current.stickerPlatformer!.heroName,
              enemyName: current.stickerPlatformer!.sprites.enemyLabel,
              itemName: current.stickerPlatformer!.sprites.itemLabel,
              goalName: current.stickerPlatformer!.sprites.goalLabel,
            }),
            changeSummary: "Добавлен рывок и повышена сложность",
          })
        );
      });

      const client = new LlmClient({
        baseUrl: "http://localhost:11434/v1",
        maxRetries: 0,
        fetchImpl: fetchMock as typeof fetch,
      });

      const customTheme: ThemeConfig = {
        id: "dinosaurs",
        title: "Динозавры",
        description: "Тропические джунгли и динозавры.",
        icon: "Flame",
        accentColor: "#22C55E",
        palette: {
          sky: "#143322",
          ground: "#3A5A40",
          platform: "#588157",
          accent: "#22C55E",
          hazard: "#EF4444",
        },
        suggestedHeroes: [{ name: "Рекс", sprite: "dino", color: "#22C55E" }],
        suggestedGoals: ["Собрать яйца динозавров"],
        preferredSprites: { enemies: ["slime"], items: ["gem"], goals: ["portal"] },
      };

      const sameHeroRev = await reviseGame(
        current,
        {
          instruction: "Сделай сложнее и добавь рывок",
          difficulty: "hard",
        },
        client,
        { db, themeConfig: customTheme }
      );

      expect(sameHeroRev.definition.stickerPlatformer?.ability).toBe("dash");
      expect(sameHeroRev.changeSummary).toBe("Добавлен рывок и повышена сложность");
      expect(svgCalls).toBe(0);

      // Now return a new heroName so SVG regeneration triggers
      const renameFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
        const bodyStr = String(init?.body ?? "");
        if (bodyStr.includes("viewBox")) {
          svgCalls += 1;
          return makeOpenAiResponse(
            JSON.stringify({
              visualBrief: "Робот с лазером",
              heroSvg: VALID_STICKER_SVG,
              enemySvg: VALID_STICKER_SVG,
              itemSvg: VALID_STICKER_SVG,
              goalSvg: VALID_STICKER_SVG,
            })
          );
        }
        return makeOpenAiResponse(
          JSON.stringify({
            blueprint: makeStickerBlueprint({
              heroName: "Космо-Пингвин Уникальный",
              ability: "shoot",
            }),
            changeSummary: "Герой заменён на Космо-Пингвина",
          })
        );
      });

      const client2 = new LlmClient({
        baseUrl: "http://localhost:11434/v1",
        maxRetries: 0,
        fetchImpl: renameFetch as typeof fetch,
      });

      const newHeroRev = await reviseGame(
        current,
        { instruction: "Сделай героем пингвина" },
        client2,
        { db }
      );
      expect(newHeroRev.definition.stickerPlatformer?.heroName).toBe(
        "Космо-Пингвин Уникальный"
      );
      expect(svgCalls).toBe(1);
    } finally {
      db.close();
    }
  });
});
