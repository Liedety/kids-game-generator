import { describe, expect, it, vi } from "vitest";
import {
  SAMPLE_GAMES,
  sanitizeStickerSvg,
  StickerGameDefSchema,
  type GameDefinition,
  type ThemeConfig,
} from "@kids-game/shared";
import { loadConfig } from "../config.js";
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

  it("defaults to active non-deprecated model when LLM_MODEL is unset or blank", () => {
    const cfgDefault = loadConfig({});
    const cfgBlank = loadConfig({ LLM_MODEL: "   " });
    expect(cfgDefault.llm.model).not.toBe("google/gemini-2.5-flash");
    expect(cfgDefault.llm.model).toBe("deepseek/deepseek-v4.1-flash-1017");
    expect(cfgBlank.llm.model).toBe("deepseek/deepseek-v4.1-flash-1017");

    const clientBlank = new LlmClient({ model: "   " });
    expect(clientBlank.config.model).toBe("deepseek/deepseek-v4.1-flash-1017");
  });

  it("falls back to active OpenRouter models when configured model returns HTTP 404", async () => {
    const attemptedModels: string[] = [];
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { model: string };
      attemptedModels.push(body.model);
      if (body.model === "google/gemini-2.5-flash") {
        return new Response(
          JSON.stringify({
            error: {
              message:
                "google/gemini-2.5-flash is unavailable on OpenRouter: no provider serves this model anymore. See available models at https://openrouter.ai/models",
              code: 404,
            },
            user_id: "user_3EfnaNqTGVlqi6i29xSECRET",
          }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }
      return makeOpenAiResponse('{"ok": true}');
    });

    const client = new LlmClient({
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "secret-key",
      model: "google/gemini-2.5-flash",
      maxRetries: 0,
      fetchImpl: fetchMock as typeof fetch,
    });

    const res = await client.chatJson<{ ok: boolean }>([
      { role: "user", content: "hi" },
    ]);
    expect(res).toEqual({ ok: true });
    expect(attemptedModels[0]).toBe("google/gemini-2.5-flash");
    expect(attemptedModels[1]).toBe("deepseek/deepseek-v4.1-flash-1017");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("sanitizes upstream HTTP error body so raw JSON, URLs, and OpenRouter user_id never leak into LlmError.message", async () => {
    const rawUpstream = JSON.stringify({
      error: {
        message:
          "google/gemini-2.5-flash is unavailable on OpenRouter: no provider serves this model anymore. See available models at https://openrouter.ai/models",
        code: 404,
      },
      user_id: "user_3EfnaNqTGVlqi6i29xSECRET",
    });

    const fetchMock = vi.fn(async () => new Response(rawUpstream, { status: 404 }));
    const client = new LlmClient({
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "secret-key",
      model: "google/gemini-2.5-flash",
      maxRetries: 0,
      fetchImpl: fetchMock as typeof fetch,
    });

    let caught: unknown;
    try {
      await client.chatJson([{ role: "user", content: "hi" }]);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(LlmError);
    const llmErr = caught as LlmError;
    expect(llmErr.code).toBe("LLM_HTTP_ERROR");
    expect(llmErr.message).not.toContain("user_3EfnaNqTGVlqi6i29xSECRET");
    expect(llmErr.message).not.toContain("openrouter.ai");
    expect(llmErr.message).not.toContain('{"error"');
    expect(String(llmErr.cause)).toContain("404");
  });

  it("falls back immediately on OpenRouter HTTP 400 invalid model ID and reaches openrouter/auto if pinned models are unavailable", async () => {
    const attempted400: string[] = [];
    const fetch400 = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { model: string };
      attempted400.push(body.model);
      if (body.model === "google/gemini-2.5-flash-invalid") {
        return new Response(
          JSON.stringify({
            error: {
              message: "google/gemini-2.5-flash-invalid is not a valid model ID",
              code: 400,
            },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      return makeOpenAiResponse('{"ok": true}');
    });

    const client400 = new LlmClient({
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "secret-key",
      model: "google/gemini-2.5-flash-invalid",
      maxRetries: 0,
      fetchImpl: fetch400 as typeof fetch,
    });
    expect(await client400.chatJson<{ ok: boolean }>([{ role: "user", content: "hi" }])).toEqual({
      ok: true,
    });
    expect(attempted400).toEqual([
      "google/gemini-2.5-flash-invalid",
      "deepseek/deepseek-v4.1-flash-1017",
    ]);

    const attemptedChain: string[] = [];
    const fetchChain = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { model: string };
      attemptedChain.push(body.model);
      if (body.model !== "openrouter/auto") {
        return new Response(
          JSON.stringify({ error: { message: "no endpoints found", code: 404 } }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }
      return makeOpenAiResponse('{"auto": true}');
    });

    const clientChain = new LlmClient({
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "secret-key",
      model: "google/gemini-2.5-flash",
      maxRetries: 0,
      fetchImpl: fetchChain as typeof fetch,
    });
    expect(
      await clientChain.chatJson<{ auto: boolean }>([{ role: "user", content: "hi" }])
    ).toEqual({ auto: true });
    expect(attemptedChain).toEqual([
      "google/gemini-2.5-flash",
      "deepseek/deepseek-v4.1-flash-1017",
      "deepseek/deepseek-v4.1-flash",
      "openrouter/auto",
    ]);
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

  it("falls back deterministically in reviseGame for all 6 quick-edit prompts when upstream LLM returns 404/403, and still throws on unrecognized instructions", async () => {
    const db = createDbClient(":memory:");
    try {
      let fetchCalls = 0;
      const brokenLlm = new LlmClient({
        baseUrl: "http://mock-llm.local/v1",
        apiKey: "test",
        model: "mock-dead-model",
        maxRetries: 0,
        fetchImpl: (async () => {
          fetchCalls += 1;
          return new Response(
            JSON.stringify({
              error: { message: "model gone", code: 404 },
              user_id: "user_hidden_999",
            }),
            { status: 404 }
          );
        }) as typeof fetch,
      });

      const base = structuredClone(SAMPLE_GAMES[0]!);

      // 1. Lava
      const revLava = await reviseGame(
        base,
        { instruction: "Добавь поднимающуюся лаву снизу" },
        brokenLlm,
        { db }
      );
      expect(revLava.definition.stickerPlatformer?.acts[0]?.twist).toBe("floor_is_lava");

      // 2. Night & lantern
      const revNight = await reviseGame(
        base,
        { instruction: "Сделай ночь с фонариком" },
        brokenLlm,
        { db }
      );
      expect(revNight.definition.stickerPlatformer?.acts[0]?.twist).toBe("dark_lantern");

      // 3. Giant hero
      const revGiant = await reviseGame(
        base,
        { instruction: "Сделай гигантского героя" },
        brokenLlm,
        { db }
      );
      expect(revGiant.definition.stickerPlatformer?.heroScale).toBeGreaterThanOrEqual(1.4);

      // 4. Flying enemies
      const revFly = await reviseGame(
        base,
        { instruction: "Сделай летающих врагов" },
        brokenLlm,
        { db }
      );
      expect(revFly.definition.stickerPlatformer?.acts[0]?.enemies[0]?.behavior).toBe("fly");

      // 5. Hero shooting ability (exact PlayPage quick-edit chip text!)
      const revShoot = await reviseGame(
        base,
        { instruction: "Дай герою способность стрелять" },
        brokenLlm,
        { db }
      );
      expect(revShoot.definition.stickerPlatformer?.ability).toBe("shoot");

      // 6. Easier levels
      const revEasy = await reviseGame(
        base,
        { instruction: "Сделай уровни полегче" },
        brokenLlm,
        { db }
      );
      expect(revEasy.definition.difficulty).toBe("easy");

      // 7. Redraw request works via deterministic sprite fallback when LLM is down
      const revRedraw = await reviseGame(
        base,
        { instruction: "Перерисуй героя в красный костюм" },
        brokenLlm,
        { db }
      );
      expect(revRedraw.definition.stickerPlatformer?.sprites.heroSvg).toContain("#EF4444");

      // 8. Shooting disambiguation: enemy/boss shooting & negation must not grant hero shoot
      const baseDoubleJump = structuredClone(SAMPLE_GAMES[0]!);
      baseDoubleJump.stickerPlatformer!.ability = "double_jump";
      const revEnemyShoot = await reviseGame(
        baseDoubleJump,
        { instruction: "Сделай стреляющих врагов" },
        brokenLlm,
        { db }
      );
      expect(revEnemyShoot.definition.stickerPlatformer?.ability).toBe("double_jump");
      expect(revEnemyShoot.definition.stickerPlatformer?.acts[0]?.enemies[0]?.behavior).toBe("shooter");

      const revBossShoot = await reviseGame(
        baseDoubleJump,
        { instruction: "Сделай босса который стреляет" },
        brokenLlm,
        { db }
      );
      expect(revBossShoot.definition.stickerPlatformer?.ability).toBe("double_jump");
      expect(revBossShoot.definition.stickerPlatformer?.acts[2]?.boss?.pattern).toBe("shoot");

      const revBossLaser = await reviseGame(
        baseDoubleJump,
        { instruction: "Пусть босс стреляет лазерами" },
        brokenLlm,
        { db }
      );
      expect(revBossLaser.definition.stickerPlatformer?.ability).toBe("double_jump");
      expect(revBossLaser.definition.stickerPlatformer?.acts[2]?.boss?.pattern).toBe("shoot");

      const baseHopBoss = structuredClone(baseDoubleJump);
      if (baseHopBoss.stickerPlatformer?.acts[2]?.boss) {
        baseHopBoss.stickerPlatformer.acts[2].boss.pattern = "hop";
      }
      const revHeroShootsBoss = await reviseGame(
        baseHopBoss,
        { instruction: "Дай герою стрелять в босса" },
        brokenLlm,
        { db }
      );
      expect(revHeroShootsBoss.definition.stickerPlatformer?.ability).toBe("shoot");
      expect(revHeroShootsBoss.definition.stickerPlatformer?.acts[2]?.boss?.pattern).toBe("hop");

      // 8b. Negated abilities, behaviors, cannons, chase, and trampolines work deterministically
      const revNoShoot = await reviseGame(
        revShoot.definition,
        { instruction: "Убери стрельбу" },
        brokenLlm,
        { db }
      );
      expect(revNoShoot.definition.stickerPlatformer?.ability).toBe("double_jump");

      const baseDash = structuredClone(SAMPLE_GAMES[0]!);
      baseDash.stickerPlatformer!.ability = "dash";
      const revNoDash = await reviseGame(
        baseDash,
        { instruction: "Убери рывок" },
        brokenLlm,
        { db }
      );
      expect(revNoDash.definition.stickerPlatformer?.ability).toBe("double_jump");

      const revNoFly = await reviseGame(
        revFly.definition,
        { instruction: "Убери летающих врагов" },
        brokenLlm,
        { db }
      );
      expect(revNoFly.definition.stickerPlatformer?.acts[0]?.enemies[0]?.behavior).toBe("patrol");

      const revNoCannons = await reviseGame(
        baseDoubleJump,
        { instruction: "Убери пушки" },
        brokenLlm,
        { db }
      );
      expect(revNoCannons.definition.stickerPlatformer?.acts[0]?.traps?.length ?? 0).toBe(0);
      expect(revNoCannons.definition.stickerPlatformer?.acts[0]?.enemies[0]?.behavior).not.toBe(
        "shooter"
      );

      const baseChase = structuredClone(SAMPLE_GAMES[0]!);
      baseChase.stickerPlatformer!.acts[0]!.twist = "speed_chase";
      const revNoChase = await reviseGame(
        baseChase,
        { instruction: "Убери погоню" },
        brokenLlm,
        { db }
      );
      expect(revNoChase.definition.stickerPlatformer?.acts[0]?.twist).toBe("classic");

      const baseTramp = structuredClone(SAMPLE_GAMES[0]!);
      baseTramp.stickerPlatformer!.acts[0]!.twist = "trampoline_chaos";
      const revNoTramp = await reviseGame(
        baseTramp,
        { instruction: "Убери батуты" },
        brokenLlm,
        { db }
      );
      expect(revNoTramp.definition.stickerPlatformer?.acts[0]?.twist).toBe("classic");

      // 9. Unrecognized open-ended instruction must still reject so v1 is preserved honestly
      fetchCalls = 0;
      await expect(
        reviseGame(
          base,
          { instruction: "Придумай необычный сюжетный поворот" },
          brokenLlm,
          { db }
        )
      ).rejects.toMatchObject({
        code: "LLM_HTTP_ERROR",
      });
      expect(fetchCalls).toBe(1);
    } finally {
      db.close();
    }
  });

  it("R2: generateGame and reviseGame normalize unsafe LLM physics (jumpPower=450, gravity=1650) with 0 repair bridges and 0 stacked columns", async () => {
    const db = createDbClient(":memory:");
    try {
      const unsafeBlueprint = makeStickerBlueprint({
        speed: 210,
        jumpPower: 450,
        gravity: 1650,
      });

      const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
        const bodyStr = String(init?.body ?? "");
        if (bodyStr.includes("viewBox")) {
          return makeOpenAiResponse(
            JSON.stringify({
              visualBrief: "Герой в космосе",
              heroSvg: VALID_STICKER_SVG,
              enemySvg: VALID_STICKER_SVG,
              itemSvg: VALID_STICKER_SVG,
              goalSvg: VALID_STICKER_SVG,
            })
          );
        }
        if (bodyStr.includes("changeSummary")) {
          return makeOpenAiResponse(
            JSON.stringify({
              blueprint: unsafeBlueprint,
              changeSummary: "Обновлены параметры прыжка",
            })
          );
        }
        return makeOpenAiResponse(JSON.stringify(unsafeBlueprint));
      });

      const client = new LlmClient({
        baseUrl: "http://localhost:11434/v1",
        maxRetries: 0,
        fetchImpl: fetchMock as typeof fetch,
      });

      const generated = await generateGame(
        { freeIdea: "космо-кот прыгает по планетам" },
        client,
        { db }
      );
      const genSp = generated.stickerPlatformer!;
      expect(generated.generationMeta?.autofixApplied).toBe(true);
      expect(genSp.jumpPower).toBeGreaterThanOrEqual(560);
      expect(genSp.gravity).toBeLessThanOrEqual(1280);
      const genReport = validateAndRepairStickerPlatformer(genSp).report;
      expect(genReport.ok).toBe(true);
      expect(genReport.repairedActs).toEqual([]);
      for (const act of genSp.acts) {
        expect(act.platforms.some((p) => p.id.includes("bridge-"))).toBe(false);
      }

      const revised = await reviseGame(
        generated,
        { instruction: "Сделай уровни динамичнее" },
        client,
        { db }
      );
      const revSp = revised.definition.stickerPlatformer!;
      expect(revSp.jumpPower).toBeGreaterThanOrEqual(560);
      expect(revSp.gravity).toBeLessThanOrEqual(1280);
      const revReport = validateAndRepairStickerPlatformer(revSp).report;
      expect(revReport.ok).toBe(true);
      expect(revReport.repairedActs).toEqual([]);
      for (const act of revSp.acts) {
        expect(act.platforms.some((p) => p.id.includes("bridge-"))).toBe(false);
      }
    } finally {
      db.close();
    }
  });

  it("R4: reviseGame preserves act archetypes, levelSeed, and flags when making cosmetic/enemy tweaks and ignores generic 'блок' word", async () => {
    const db = createDbClient(":memory:");
    try {
      const base = structuredClone(SAMPLE_GAMES[2]!); // Блок-Крафтер
      const prevSeed = base.stickerPlatformer!.levelSeed;
      const prevArchs = base.stickerPlatformer!.acts.map((a) => a.archetype);
      const brokenLlm = new LlmClient({
        baseUrl: "http://localhost:11434/v1",
        maxRetries: 0,
        fetchImpl: async () => {
          throw new Error("ECONNREFUSED");
        },
      });

      const rev = await reviseGame(
        base,
        { instruction: "Сделай ночь с фонариком и убери врагов" },
        brokenLlm,
        { db }
      );
      const revSp = rev.definition.stickerPlatformer!;
      expect(revSp.levelSeed).toBe(prevSeed);
      expect(revSp.acts.map((a) => a.archetype)).toEqual(prevArchs);
      expect(revSp.acts[2]!.meteors).toBeFalsy();
      expect(revSp.acts.every((a) => a.enemies.length === 0)).toBe(true);
    } finally {
      db.close();
    }
  });
});
