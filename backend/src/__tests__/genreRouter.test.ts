import { describe, expect, it, vi } from "vitest";
import { SAMPLE_GAMES } from "@kids-game/shared";
import { buildApp } from "../app.js";
import { loadConfig } from "../config.js";
import { generateGame } from "../services/gameGenerator.js";
import { reviseGame } from "../services/gameReviser.js";
import { EXAMPLE_1_MAZE } from "../services/genres/freeGenre.js";
import {
  CLASSIFIER_CONFIDENCE_THRESHOLD,
  CLASSIFIER_MAX_TOKENS,
  CLASSIFIER_TIMEOUT_MS,
  detectModeByKeywords,
  routeGameMode,
} from "../services/genreRouter.js";
import { LlmClient } from "../services/llmClient.js";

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

describe("Phase 1: FREE_MODE_ENABLED config & genreRouter", () => {
  it("defaults FREE_MODE_ENABLED to false and parses true/false from env", () => {
    expect(loadConfig({}).freeModeEnabled).toBe(false);
    expect(loadConfig({ FREE_MODE_ENABLED: "false" }).freeModeEnabled).toBe(false);
    expect(loadConfig({ FREE_MODE_ENABLED: "0" }).freeModeEnabled).toBe(false);
    expect(loadConfig({ FREE_MODE_ENABLED: "true" }).freeModeEnabled).toBe(true);
    expect(loadConfig({ FREE_MODE_ENABLED: " TRUE " }).freeModeEnabled).toBe(true);
  });

  it("hides 'free' from LLM classifier prompt and never routes to 'free' when freeModeEnabled is false", async () => {
    let capturedBody: Record<string, unknown> = {};
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return makeOpenAiResponse(
        JSON.stringify({
          mode: "free",
          confidence: 0.2,
          reason: "Похоже на лабиринт",
        })
      );
    });

    const client = new LlmClient({
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "test-key",
      fetchImpl: fetchMock as typeof fetch,
    });

    const result = await routeGameMode(
      { freeIdea: "Лабиринт с сокровищами вид сверху" },
      client,
      { freeModeEnabled: false }
    );

    const messages = capturedBody.messages as Array<{ role: string; content: string }>;
    expect(messages[0].content).not.toContain('"free"');
    expect(capturedBody.temperature).toBe(0);
    expect(capturedBody.max_tokens).toBe(CLASSIFIER_MAX_TOKENS);
    expect(capturedBody.reasoning).toEqual({ enabled: false });
    expect(CLASSIFIER_TIMEOUT_MS).toBe(6000);
    expect(CLASSIFIER_CONFIDENCE_THRESHOLD).toBe(0.65);

    // Even though mock LLM returned mode="free" with low confidence, flag is off -> never "free"
    expect(result.mode).not.toBe("free");
    expect(["platformer", "shooter", "puzzle"]).toContain(result.mode);
    expect(result.meta.freeModeEnabled).toBe(false);
  });

  it("exposes 4 modes in classifier prompt and routes mode='free' when freeModeEnabled is true", async () => {
    let capturedSystem = "";
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        messages: Array<{ role: string; content: string }>;
      };
      capturedSystem = body.messages[0].content;
      return makeOpenAiResponse(
        JSON.stringify({
          mode: "free",
          confidence: 0.91,
          reason: "Догонялки в лабиринте с видом сверху",
        })
      );
    });

    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: fetchMock as typeof fetch,
    });

    const result = await routeGameMode(
      { freeIdea: "Догонялки в лабиринте от призраков" },
      client,
      { freeModeEnabled: true }
    );

    expect(capturedSystem).toContain('"free"');
    expect(result.mode).toBe("free");
    expect(result.meta.source).toBe("llm");
    expect(result.meta.confidence).toBeCloseTo(0.91, 2);
    expect(result.meta.reason).toBe("Догонялки в лабиринте с видом сверху");
    expect(result.meta.freeModeEnabled).toBe(true);
  });

  it("routes low-confidence (< 0.65) non-keyword ideas to 'free' when flag is enabled, but respects explicit classic keywords", async () => {
    const lowConfClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: vi.fn(async () =>
        makeOpenAiResponse(
          JSON.stringify({
            mode: "platformer",
            confidence: 0.45,
            reason: "Неоднозначная идея",
          })
        )
      ) as typeof fetch,
    });

    // Ambiguous idea without classic genre keywords -> falls into free
    const toFree = await routeGameMode(
      { freeIdea: "Котик ищет сыр на острове среди призраков" },
      lowConfClient,
      { freeModeEnabled: true }
    );
    expect(toFree.mode).toBe("free");
    expect(toFree.meta.source).toBe("llm_low_confidence");
    expect(toFree.meta.rawMode).toBe("platformer");
    expect(toFree.meta.confidence).toBeCloseTo(0.45, 2);

    // String-encoded low confidence ("0.4") is parsed properly rather than defaulted to 1.0
    const stringConfClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: vi.fn(async () =>
        makeOpenAiResponse(
          JSON.stringify({
            mode: "platformer",
            confidence: "0.4",
            reason: "Строковая уверенность",
          })
        )
      ) as typeof fetch,
    });
    const toFreeFromStr = await routeGameMode(
      { freeIdea: "Лисичка исследует сад среди теней" },
      stringConfClient,
      { freeModeEnabled: true }
    );
    expect(toFreeFromStr.mode).toBe("free");
    expect(toFreeFromStr.meta.source).toBe("llm_low_confidence");
    expect(toFreeFromStr.meta.confidence).toBeCloseTo(0.4, 2);

    // Explicit classic genre keyword overrides low confidence fallback to free
    const keepShooter = await routeGameMode(
      { freeIdea: "Космический шутер с бластером" },
      lowConfClient,
      { freeModeEnabled: true }
    );
    expect(keepShooter.mode).toBe("shooter");
    expect(keepShooter.meta.source).toBe("keyword");

    // High confidence classic genre stays in classic genre
    const highConfClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: vi.fn(async () =>
        makeOpenAiResponse(
          JSON.stringify({
            mode: "puzzle",
            confidence: 0.85,
            reason: "Сокобан с ящиками",
          })
        )
      ) as typeof fetch,
    });
    const toPuzzle = await routeGameMode(
      { freeIdea: "Двигай ящики на плиты" },
      highConfClient,
      { freeModeEnabled: true }
    );
    expect(toPuzzle.mode).toBe("puzzle");
    expect(toPuzzle.meta.source).toBe("llm");
  });

  it("handles keyword fallback for both flag states when classifier returns invalid JSON", async () => {
    const brokenClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: vi.fn(async () => makeOpenAiResponse("not-json")) as typeof fetch,
    });

    // Flag OFF: 3-genre keywords + platformer default
    const offMaze = await routeGameMode(
      { freeIdea: "Лабиринт и догонялки вид сверху" },
      brokenClient,
      { freeModeEnabled: false }
    );
    expect(offMaze.mode).toBe("platformer");
    expect(offMaze.meta.source).toBe("default");

    const offShooter = await routeGameMode(
      { freeIdea: "Космический шутер про нло" },
      brokenClient,
      { freeModeEnabled: false }
    );
    expect(offShooter.mode).toBe("shooter");
    expect(offShooter.meta.source).toBe("keyword");

    const offPuzzle = await routeGameMode(
      { freeIdea: "Головоломка сокобан с ящиками" },
      brokenClient,
      { freeModeEnabled: false }
    );
    expect(offPuzzle.mode).toBe("puzzle");
    expect(offPuzzle.meta.source).toBe("keyword");

    // Flag ON: 4-mode keywords
    const onMaze = await routeGameMode(
      { freeIdea: "Лабиринт с сокровищами вид сверху" },
      brokenClient,
      { freeModeEnabled: true }
    );
    expect(onMaze.mode).toBe("free");
    expect(onMaze.meta.source).toBe("keyword");

    const onArena = await routeGameMode(
      { freeIdea: "Арена выживания от роботов" },
      brokenClient,
      { freeModeEnabled: true }
    );
    expect(onArena.mode).toBe("free");
    expect(onArena.meta.source).toBe("keyword");

    // Keyword helper sanity: "пираты на волнах" is not shooter
    expect(detectModeByKeywords({ freeIdea: "пираты на волнах" }, false)).toBeNull();
  });

  it("rejects explicit mode='free' when freeModeEnabled is false and attaches generationMeta in generateGame", async () => {
    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: vi.fn(async (_url: unknown, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          messages: Array<{ content: string }>;
        };
        if (body.messages[0].content.includes("Выбери наиболее подходящий жанр")) {
          return makeOpenAiResponse(
            JSON.stringify({
              mode: "platformer",
              confidence: 0.9,
              reason: "Прыжки по платформам",
            })
          );
        }
        return makeOpenAiResponse(JSON.stringify(SAMPLE_GAMES[0]));
      }) as typeof fetch,
    });

    await expect(
      routeGameMode(
        { mode: "free" as never, freeIdea: "Лабиринт" },
        client,
        { freeModeEnabled: false }
      )
    ).rejects.toMatchObject({
      code: "FREE_MODE_DISABLED",
    });

    const game = await generateGame(
      { freeIdea: "Рыцарь прыгает по снежным платформам" },
      client,
      { freeModeEnabled: false }
    );
    expect(game.mode).toBe("platformer");
    expect(game.generationMeta).toBeDefined();
    expect(game.generationMeta?.route).toMatchObject({
      mode: "platformer",
      source: "llm",
      confidence: 0.9,
      freeModeEnabled: false,
    });
    expect(game.generationMeta?.status).toBe("llm");
  });

  it("propagates fatal LLM errors (401/429/timeout) from routeGameMode without silent fallback", async () => {
    const unauthorizedClient = new LlmClient({
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "bad-key",
      fetchImpl: vi.fn(async () => new Response("unauthorized", { status: 401 })) as typeof fetch,
    });
    await expect(
      routeGameMode({ freeIdea: "Космос" }, unauthorizedClient, { freeModeEnabled: true })
    ).rejects.toMatchObject({
      code: "LLM_HTTP_ERROR",
      statusCode: 401,
    });
  });

  it("blocks POST /api/games/generate with mode='free' when FREE_MODE_ENABLED is false", async () => {
    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        freeModeEnabled: false,
      },
      llmFetch: vi.fn(async () => makeOpenAiResponse("{}")) as typeof fetch,
    });
    try {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        payload: { nickname: "ФлагТест01" },
      });
      expect(reg.statusCode).toBe(201);
      const token = (reg.json() as { token: string }).token;

      const res = await app.inject({
        method: "POST",
        url: "/api/games/generate",
        headers: { Authorization: `Bearer ${token}` },
        payload: {
          mode: "free",
          freeIdea: "Лабиринт с призраками",
        },
      });
      expect(res.statusCode).toBe(403);
      expect((res.json() as { error: { code: string } }).error.code).toBe(
        "FREE_MODE_DISABLED"
      );
    } finally {
      await app.close();
    }
  });

  it("routes Free Mode V2 action/ice/crate/lantern prompts to 'free' and never misfires 'рубит ящики' as puzzle", async () => {
    const highConfWrongClient = (wrongMode: "platformer" | "shooter" | "puzzle") =>
      new LlmClient({
        baseUrl: "http://localhost:11434/v1",
        fetchImpl: vi.fn(async () =>
          makeOpenAiResponse(
            JSON.stringify({
              mode: wrongMode,
              confidence: 0.92,
              reason: "Ошибочный жанр",
            })
          )
        ) as typeof fetch,
      });

    const knightPrompt =
      "Рыцарь-лис с мечом проходит древний замок, рубит ящики с бонусами, отражает выстрелы турелей и сражается с главным боссом-драконом в финале.";
    const penguinPrompt =
      "Робот-пингвин на ледяной станции скользит по льду, разгоняется на ускорителях под снегопадом, собирает батарейки и отстреливается от дронов.";

    expect(detectModeByKeywords({ freeIdea: knightPrompt }, false)).not.toBe("puzzle");
    expect(detectModeByKeywords({ freeIdea: knightPrompt }, true)).toBe("free");
    expect(detectModeByKeywords({ freeIdea: "двигай ящики на плиты" }, false)).toBe("puzzle");

    const r1 = await routeGameMode(
      { freeIdea: knightPrompt },
      highConfWrongClient("platformer"),
      { freeModeEnabled: true }
    );
    expect(r1.mode).toBe("free");

    const r2 = await routeGameMode(
      { freeIdea: penguinPrompt },
      highConfWrongClient("shooter"),
      { freeModeEnabled: true }
    );
    expect(r2.mode).toBe("free");
  });

  it("matches Cyrillic keyword patterns for shooter, platformer, free, and reviseGame genre switching (P1-2)", async () => {
    expect(detectModeByKeywords({ freeIdea: "волны врагов в космосе" }, true)).toBe("shooter");
    expect(detectModeByKeywords({ freeIdea: "прыгать по платформам" }, true)).toBe("platformer");
    expect(detectModeByKeywords({ freeIdea: "бегать и прыгать" }, true)).toBe("platformer");
    expect(detectModeByKeywords({ freeIdea: "полоса препятствий" }, true)).toBe("platformer");
    expect(detectModeByKeywords({ freeIdea: "островной квест" }, true)).toBe("free");
    expect(detectModeByKeywords({ freeIdea: "рубить ящики и собирать монеты" }, true)).toBe("free");

    const plat = structuredClone(SAMPLE_GAMES[0]);
    const shooterSample = SAMPLE_GAMES.find((g) => g.mode === "shooter")!;

    const switchToFreeClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: vi.fn(async () =>
        makeOpenAiResponse(EXAMPLE_1_MAZE)
      ) as typeof fetch,
    });
    const revFree1 = await reviseGame(
      plat,
      { instruction: "сделай игру с видом сверху" },
      switchToFreeClient,
      { freeModeEnabled: true }
    );
    expect(revFree1.definition.mode).toBe("free");

    const revFree2 = await reviseGame(
      plat,
      { instruction: "сделай свободный режим" },
      switchToFreeClient,
      { freeModeEnabled: true }
    );
    expect(revFree2.definition.mode).toBe("free");

    const cycleClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: vi.fn(async (_url: unknown, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          messages?: Array<{ content: string }>;
        };
        const sys = body.messages?.[0]?.content ?? "";
        if (sys.includes("Выбери наиболее подходящий жанр")) {
          return makeOpenAiResponse(
            JSON.stringify({ mode: "platformer", confidence: 0.9, reason: "тест" })
          );
        }
        return makeOpenAiResponse(JSON.stringify(shooterSample.shooterBlueprint));
      }) as typeof fetch,
    });
    const revCycle = await reviseGame(
      plat,
      { instruction: "поменяй жанр" },
      cycleClient,
      { freeModeEnabled: true }
    );
    expect(revCycle.definition.mode).toBe("shooter");
  });
});
