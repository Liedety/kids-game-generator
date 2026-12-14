import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_GAMES } from "@kids-game/shared";
import { buildApp } from "../app.js";
import { LlmClient } from "../services/llmClient.js";
import { createModerationService } from "../services/moderationService.js";
import { createThemeLoader } from "../services/themeLoader.js";
import { createVoiceService } from "../services/voiceService.js";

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

function makeMultipartAudioPayload(
  audioContent: string,
  filename = "idea.webm",
  mimetype = "audio/webm"
): { body: Buffer; contentType: string } {
  const boundary = "----TestBoundary73846a2f";
  const head = [
    `--${boundary}`,
    `Content-Disposition: form-data; name="audio"; filename="${filename}"`,
    `Content-Type: ${mimetype}`,
    "",
    "",
  ].join("\r\n");
  const tail = `\r\n--${boundary}--\r\n`;
  const body = Buffer.concat([
    Buffer.from(head, "utf-8"),
    Buffer.from(audioContent, "utf-8"),
    Buffer.from(tail, "utf-8"),
  ]);
  return {
    body,
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

function makeTestBlueprint(overrides: Record<string, unknown> = {}) {
  return {
    title: "Супер-Акула в кроссовках",
    summary: "Акула в кроссовках прыгает по небу и собирает звёзды.",
    victoryLine: "Ура! Победа!",
    heroName: "Акула в кроссовках",
    enemyName: "Краб-дрон",
    itemName: "Золотая звезда",
    goalName: "Звёздный портал",
    themeId: "space",
    ability: "double_jump",
    difficulty: "normal",
    acts: [
      { title: "Старт", introLine: "Вперёд!", archetype: "run", biome: "space", enemyCount: 2, itemCount: 5, hasBounce: true, hasMoving: false, hasCrumbling: false },
      { title: "Башня", introLine: "Выше!", archetype: "tower", biome: "sky", enemyCount: 3, itemCount: 5, hasBounce: true, hasMoving: true, hasCrumbling: false },
      { title: "Финал", introLine: "Босс!", archetype: "boss", biome: "castle", enemyCount: 2, itemCount: 4, hasBounce: true, hasMoving: false, hasCrumbling: false, bossName: "Мега-Краб", bossPattern: "hop" },
    ],
    ...overrides,
  };
}

const TEST_STICKER_SVG =
  '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#FF5A36" stroke="#111827" stroke-width="3"/><circle cx="26" cy="28" r="3" fill="#FFFFFF"/></svg>';

function makeStickerLlmMock(bpOrFn: unknown) {
  return vi.fn(async (_url: unknown, init?: RequestInit) => {
    const bodyStr = String(init?.body ?? "");
    if (bodyStr.includes("viewBox") || bodyStr.includes("visualBrief")) {
      return makeOpenAiResponse(
        JSON.stringify({
          visualBrief: "Яркий мультяшный стикер",
          heroSvg: TEST_STICKER_SVG,
          enemySvg: TEST_STICKER_SVG,
          itemSvg: TEST_STICKER_SVG,
          goalSvg: TEST_STICKER_SVG,
        })
      );
    }
    const payload = typeof bpOrFn === "function" ? bpOrFn(bodyStr) : bpOrFn;
    return makeOpenAiResponse(JSON.stringify(payload));
  });
}

describe("AI & Voice routes integration", () => {
  const appsToClose: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) await app.close();
    }
  });

  async function createTestApp(opts?: {
    allowTestHeaders?: boolean;
    llmFetch?: typeof fetch;
    sttFetch?: typeof fetch;
  }) {
    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        allowTestHeaders: opts?.allowTestHeaders ?? true,
        llm: {
          baseUrl: "http://localhost:11434/v1",
          apiKey: "",
          model: "test-llm",
          timeoutMs: 5000,
          maxRetries: 1,
        },
        stt: {
          baseUrl: "http://localhost:11434/v1",
          apiKey: "",
          model: "whisper-test",
          timeoutMs: 5000,
        },
      },
      llmFetch: opts?.llmFetch,
      sttFetch: opts?.sttFetch,
    });
    appsToClose.push(app);
    return app;
  }

  async function registerUser(
    app: Awaited<ReturnType<typeof createTestApp>>,
    nickname: string
  ): Promise<string> {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname },
    });
    expect(res.statusCode).toBe(201);
    return (res.json() as { token: string }).token;
  }

  it("handles POST /api/games/generate (auth, moderation, SQLite draft v1, and x-simulate-llm-error gating)", async () => {
    const bp = makeTestBlueprint({ title: "Супер-Акула в кроссовках" });
    const llmFetch = makeStickerLlmMock(bp);

    const app = await createTestApp({
      allowTestHeaders: true,
      llmFetch: llmFetch as typeof fetch,
    });

    // 401 without auth
    const unauth = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      payload: { themeId: "space", goal: "Собери кристаллы" },
    });
    expect(unauth.statusCode).toBe(401);

    const token = await registerUser(app, "КосмоКот11");

    // 422 moderation rejection on phone/link
    const modReject = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { freeIdea: "Позвони +7 999 123-45-67 или зайди на https://evil.ru" },
    });
    expect(modReject.statusCode).toBe(422);
    expect((modReject.json() as { error: { code: string } }).error.code).toBe(
      "MODERATION_REJECTED"
    );

    // 504 simulated timeout when allowTestHeaders: true
    const simTimeout = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: {
        Authorization: `Bearer ${token}`,
        "x-simulate-llm-error": "timeout",
      },
      payload: { themeId: "space", goal: "Прыгай по планетам" },
    });
    expect(simTimeout.statusCode).toBe(504);
    expect(
      (simTimeout.json() as { error: { retryable: boolean } }).error.retryable
    ).toBe(true);

    // 201 creates draft v1 in SQLite
    const created = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { themeId: "space", hero: "Робот Бип", goal: "Собери звёзды" },
    });
    expect(created.statusCode).toBe(201);
    const body = created.json() as {
      game: { id: string; status: string; version: number; title: string };
    };
    expect(body.game.status).toBe("draft");
    expect(body.game.version).toBe(1);
    expect(body.game.title).toBe("Супер-Акула в кроссовках");

    // Verify x-simulate-llm-error is ignored when allowTestHeaders: false
    const prodApp = await createTestApp({
      allowTestHeaders: false,
      llmFetch: llmFetch as typeof fetch,
    });
    const prodToken = await registerUser(prodApp, "ЗвездаЛис22");
    const prodRes = await prodApp.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: {
        Authorization: `Bearer ${prodToken}`,
        "x-simulate-llm-error": "timeout",
      },
      payload: { themeId: "space", goal: "Долети до ракеты" },
    });
    expect(prodRes.statusCode).toBe(201);
  });

  it("handles POST /api/games/:id/revise (author check, v1 -> v2, and preserves v1 on LLM failure)", async () => {
    const bpV1 = makeTestBlueprint({ title: "Супер-Акула в кроссовках" });
    const bpV2 = makeTestBlueprint({
      title: "Космический гипер-прыжок",
      difficulty: "hard",
    });

    const llmFetch = makeStickerLlmMock((bodyStr: string) => {
      if (bodyStr.includes("Текущий blueprint") || bodyStr.includes("changeSummary")) {
        return {
          blueprint: bpV2,
          changeSummary: "Сложность повышена до hard",
        };
      }
      return bpV1;
    });

    const app = await createTestApp({
      allowTestHeaders: true,
      llmFetch: llmFetch as typeof fetch,
    });

    const authorToken = await registerUser(app, "АвторИгр33");
    const otherToken = await registerUser(app, "ДругойИгрок44");

    const genRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${authorToken}` },
      payload: { themeId: "space", goal: "Собери кристаллы" },
    });
    expect(genRes.statusCode).toBe(201);
    const gameId = (genRes.json() as { game: { id: string } }).game.id;

    // 403 for another user
    const forbidden = await app.inject({
      method: "POST",
      url: `/api/games/${gameId}/revise`,
      headers: { Authorization: `Bearer ${otherToken}` },
      payload: { instruction: "Сделай сложнее" },
    });
    expect(forbidden.statusCode).toBe(403);

    // Simulated LLM failure preserves v1 in SQLite
    const failedRevise = await app.inject({
      method: "POST",
      url: `/api/games/${gameId}/revise`,
      headers: {
        Authorization: `Bearer ${authorToken}`,
        "x-simulate-llm-error": "502",
      },
      payload: { difficulty: "hard", instruction: "Сделай сложнее" },
    });
    expect(failedRevise.statusCode).toBe(502);
    expect(
      (failedRevise.json() as { error: { retryable: boolean } }).error.retryable
    ).toBe(true);

    const rowAfterFail = app.ctx.db
      .prepare("SELECT version, title FROM games WHERE id = ?")
      .get(gameId) as { version: number; title: string };
    expect(rowAfterFail.version).toBe(1);
    expect(rowAfterFail.title).toBe(bpV1.title);

    // Successful revise updates version to 2 and saves lastChangeSummary
    const okRevise = await app.inject({
      method: "POST",
      url: `/api/games/${gameId}/revise`,
      headers: { Authorization: `Bearer ${authorToken}` },
      payload: { difficulty: "hard", instruction: "Сделай сложнее" },
    });
    expect(okRevise.statusCode).toBe(200);
    const revisedGame = (
      okRevise.json() as {
        game: { version: number; lastChangeSummary: string; title: string };
      }
    ).game;
    expect(revisedGame.version).toBe(2);
    expect(revisedGame.lastChangeSummary).toBe("Сложность повышена до hard");
    expect(revisedGame.title).toBe("Космический гипер-прыжок");
  });

  it("handles POST /api/voice/parse-idea (auth, multipart STT + LLM extraction, and moderation)", async () => {
    let sttTranscript =
      "Хочу игру про космос, где робот Бип собирает кристаллы";
    const sttFetch = vi.fn(async () => {
      return new Response(JSON.stringify({ text: sttTranscript }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const llmFetch = vi.fn(async () =>
      makeOpenAiResponse(
        JSON.stringify({
          themeId: "space",
          customTheme: null,
          hero: "Робот Бип",
          goal: "Собрать кристаллы",
        })
      )
    );

    const app = await createTestApp({
      llmFetch: llmFetch as typeof fetch,
      sttFetch: sttFetch as typeof fetch,
    });

    const mp = makeMultipartAudioPayload("fake-webm-audio-bytes");

    // 200 even without auth (optionalAuth for pre-login /create fallback)
    const unauth = await app.inject({
      method: "POST",
      url: "/api/voice/parse-idea",
      headers: { "content-type": mp.contentType },
      payload: mp.body,
    });
    expect(unauth.statusCode).toBe(200);

    const token = await registerUser(app, "ГолосГерой55");

    // 200 parsed idea
    const okRes = await app.inject({
      method: "POST",
      url: "/api/voice/parse-idea",
      headers: {
        Authorization: `Bearer ${token}`,
        "content-type": mp.contentType,
      },
      payload: mp.body,
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json()).toEqual({
      transcript: "Хочу игру про космос, где робот Бип собирает кристаллы",
      mode: "platformer",
      themeId: "space",
      customTheme: null,
      hero: "Робот Бип",
      goal: "Собрать кристаллы",
      rawIdea: "Хочу игру про космос, где робот Бип собирает кристаллы",
    });

    // 200 parsed idea via JSON audioBase64 (used by Capacitor Android MediaRecorder)
    const jsonRes = await app.inject({
      method: "POST",
      url: "/api/voice/parse-idea",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      payload: {
        audioBase64: Buffer.from("fake-m4a-audio-bytes").toString("base64"),
        filename: "idea.m4a",
        mimetype: "audio/mp4",
      },
    });
    expect(jsonRes.statusCode).toBe(200);
    expect(jsonRes.json()).toEqual({
      transcript: "Хочу игру про космос, где робот Бип собирает кристаллы",
      mode: "platformer",
      themeId: "space",
      customTheme: null,
      hero: "Робот Бип",
      goal: "Собрать кристаллы",
      rawIdea: "Хочу игру про космос, где робот Бип собирает кристаллы",
    });

    // 422 moderation rejection when transcript has phone number
    sttTranscript = "Звони мне на +7 999 888-77-66";
    const modRes = await app.inject({
      method: "POST",
      url: "/api/voice/parse-idea",
      headers: {
        Authorization: `Bearer ${token}`,
        "content-type": mp.contentType,
      },
      payload: mp.body,
    });
    expect(modRes.statusCode).toBe(422);
    expect((modRes.json() as { error: { code: string } }).error.code).toBe(
      "MODERATION_REJECTED"
    );
  });

  it("falls back to OpenRouter audio/transcriptions & multimodal input_audio STT when STT_API_KEY is empty", async () => {
    const audioFetch = vi.fn(async (url: unknown, init?: RequestInit) => {
      const urlStr = String(url ?? "");
      const bodyStr = String(init?.body ?? "");
      if (urlStr.includes("/audio/transcriptions")) {
        return new Response(
          JSON.stringify({ text: "Тун-Тун Сахур спасает Балерину Капучино" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (bodyStr.includes("input_audio")) {
        return makeOpenAiResponse("Тун-Тун Сахур спасает Балерину Капучино");
      }
      return makeOpenAiResponse(
        JSON.stringify({
          mode: "platformer",
          themeId: null,
          customTheme: "Тун-Тун Сахур спасает Балерину Капучино",
          hero: "Тун-Тун Сахур",
          goal: "Спасти Балерину Капучино",
        })
      );
    });

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        stt: {
          baseUrl: "https://api.groq.com/openai/v1",
          apiKey: "",
          model: "whisper-large-v3-turbo",
          timeoutMs: 10000,
        },
        llm: {
          baseUrl: "https://openrouter.ai/api/v1",
          apiKey: "test-openrouter-key",
          model: "deepseek/deepseek-v4.1-flash",
          timeoutMs: 10000,
          maxRetries: 0,
        },
      },
      sttFetch: audioFetch as typeof fetch,
      llmFetch: audioFetch as typeof fetch,
    });
    appsToClose.push(app);

    const token = await registerUser(app, "ГолосОткрытый77");
    const res = await app.inject({
      method: "POST",
      url: "/api/voice/parse-idea",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        audioBase64: Buffer.from("fake-wav-bytes").toString("base64"),
        filename: "idea.wav",
        mimetype: "audio/wav",
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      transcript: "Тун-Тун Сахур спасает Балерину Капучино",
      hero: "Тун-Тун Сахур",
    });
  });

  it("allows DELETE /api/games/:id with text/plain or empty application/json (CapacitorHttp)", async () => {
    const bp1 = makeTestBlueprint({ title: "Игра для удаления 1" });
    const bp2 = makeTestBlueprint({ title: "Игра для удаления 2" });
    let genCount = 0;
    const llmFetch = makeStickerLlmMock(() => {
      genCount += 1;
      return genCount === 1 ? bp1 : bp2;
    });
    const app = await createTestApp({ llmFetch: llmFetch as typeof fetch });
    const token = await registerUser(app, "Удалитель01");

    const g1 = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { themeId: "space", goal: "Собери звёзды" },
    });
    const g2 = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { themeId: "forest", goal: "Собери ягоды" },
    });
    const id1 = (g1.json() as { game: { id: string } }).game.id;
    const id2 = (g2.json() as { game: { id: string } }).game.id;

    const delText = await app.inject({
      method: "DELETE",
      url: `/api/games/${id1}`,
      headers: {
        Authorization: `Bearer ${token}`,
        "content-type": "text/plain",
      },
      payload: "",
    });
    expect(delText.statusCode).toBe(200);

    const delEmptyJson = await app.inject({
      method: "DELETE",
      url: `/api/games/${id2}`,
      headers: {
        Authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      payload: "",
    });
    expect(delEmptyJson.statusCode).toBe(200);
  });

  it("uses app.ctx.now() for timestamps on POST /api/games/generate", async () => {
    const fixedIso = "2026-01-15T12:34:56.000Z";
    const sample = structuredClone(SAMPLE_GAMES[0]);
    const llmFetch = vi.fn(async () =>
      makeOpenAiResponse(JSON.stringify(sample))
    );

    const app = await buildApp({
      now: () => new Date(fixedIso),
      config: {
        databasePath: ":memory:",
        allowTestHeaders: true,
        llm: {
          baseUrl: "http://localhost:11434/v1",
          apiKey: "",
          model: "test-llm",
          timeoutMs: 5000,
          maxRetries: 1,
        },
      },
      llmFetch: llmFetch as typeof fetch,
    });
    appsToClose.push(app);

    const token = await registerUser(app, "ЧасыТест01");
    const genRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { themeId: "space", goal: "Собери звёзды" },
    });
    expect(genRes.statusCode).toBe(201);
    const { game } = genRes.json() as {
      game: { createdAt: string; updatedAt: string };
    };
    expect(game.createdAt).toBe(fixedIso);
    expect(game.updatedAt).toBe(fixedIso);
  });

  it("blocks unsafe LLM output on POST /api/games/:id/revise without overwriting a published game", async () => {
    const cleanBp = makeTestBlueprint({ title: "Чистый платформер" });
    const unsafeBp = makeTestBlueprint({
      title: "Небезопасный платформер",
      summary: "Пиши мне в t.me/secret_channel за призом",
    });

    const llmFetch = makeStickerLlmMock((bodyStr: string) => {
      if (bodyStr.includes("Текущий blueprint") || bodyStr.includes("changeSummary")) {
        return {
          blueprint: unsafeBp,
          changeSummary: "Добавлена ссылка в описание",
        };
      }
      return cleanBp;
    });

    const app = await createTestApp({ llmFetch: llmFetch as typeof fetch });
    const token = await registerUser(app, "ЗащитаИгры01");

    const genRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { themeId: "space", goal: "Собери звёзды" },
    });
    expect(genRes.statusCode).toBe(201);
    const created = (genRes.json() as { game: { id: string; summary: string } }).game;

    const pubRes = await app.inject({
      method: "POST",
      url: `/api/games/${created.id}/publish`,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(pubRes.statusCode).toBe(200);

    const revRes = await app.inject({
      method: "POST",
      url: `/api/games/${created.id}/revise`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { instruction: "Добавь описание" },
    });
    expect(revRes.statusCode).toBe(422);
    expect((revRes.json() as { error: { code: string } }).error.code).toBe(
      "MODERATION_REJECTED"
    );

    const getRes = await app.inject({
      method: "GET",
      url: `/api/games/${created.id}`,
    });
    expect(getRes.statusCode).toBe(200);
    const saved = (
      getRes.json() as { game: { version: number; status: string; summary: string } }
    ).game;
    expect(saved.version).toBe(1);
    expect(saved.status).toBe("published");
    expect(saved.summary).toBe(created.summary);
  });

  it("isolates AI generate rate limits per user on the same IP", async () => {
    const sample = structuredClone(SAMPLE_GAMES[0]);
    const llmFetch = vi.fn(async () =>
      makeOpenAiResponse(JSON.stringify(sample))
    );

    const app = await createTestApp({ llmFetch: llmFetch as typeof fetch });
    const tokenA = await registerUser(app, "ЛимитИгрокА");
    const tokenB = await registerUser(app, "ЛимитИгрокБ");

    for (let i = 0; i < 30; i += 1) {
      const res = await app.inject({
        method: "POST",
        url: "/api/games/generate",
        headers: { Authorization: `Bearer ${tokenA}` },
        payload: { themeId: "space", goal: `Уровень ${i + 1}` },
      });
      expect(res.statusCode).toBe(201);
    }

    const blockedA = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${tokenA}` },
      payload: { themeId: "space", goal: "Лишняя генерация" },
    });
    expect(blockedA.statusCode).toBe(429);
    expect((blockedA.json() as { error: { code: string } }).error.code).toBe(
      "RATE_LIMITED"
    );

    const allowedB = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${tokenB}` },
      payload: { themeId: "space", goal: "Первая игра второго игрока" },
    });
    expect(allowedB.statusCode).toBe(201);
  });

  it("falls back to local idea parsing on POST /api/voice/parse-idea when LLM fails after STT", async () => {
    const mp = makeMultipartAudioPayload("fake-audio-bytes");
    const sttFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            text: "Хочу игру про космос и звёзды",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
    );
    const llmFetch = vi.fn(
      async () => new Response("Internal Server Error", { status: 500 })
    );

    const app = await createTestApp({
      sttFetch: sttFetch as typeof fetch,
      llmFetch: llmFetch as typeof fetch,
    });
    const token = await registerUser(app, "ФоллбэкГолос01");

    const res = await app.inject({
      method: "POST",
      url: "/api/voice/parse-idea",
      headers: {
        Authorization: `Bearer ${token}`,
        "content-type": mp.contentType,
      },
      payload: mp.body,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      transcript: "Хочу игру про космос и звёзды",
      mode: "platformer",
      themeId: "space",
      customTheme: null,
      hero: null,
      goal: "Хочу игру про космос и звёзды",
      rawIdea: "Хочу игру про космос и звёзды",
    });
  });

  it("handles POST /api/voice/refine-text for unclear child speech without requiring login", async () => {
    const llmFetch = vi.fn(async () =>
      makeOpenAiResponse(
        JSON.stringify({
          refinedText: "Робот прыгает в космосе и собирает звёзды",
        })
      )
    );

    const app = await createTestApp({
      llmFetch: llmFetch as typeof fetch,
    });

    const okRes = await app.inject({
      method: "POST",
      url: "/api/voice/refine-text",
      payload: {
        transcript: "лабот в космасе сабирает зведы",
        alternatives: ["робот в космосе собирает звезды"],
        context: "create",
      },
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json()).toEqual({
      refinedText: "Робот прыгает в космосе и собирает звёзды",
      changed: true,
    });

    const modRes = await app.inject({
      method: "POST",
      url: "/api/voice/refine-text",
      payload: {
        transcript: "пиши мне в t.me/badlink",
        context: "create",
      },
    });
    expect(modRes.statusCode).toBe(422);
  });

  it("enforces secondary IP rate limit across multiple users on POST /api/games/generate and isolates different IPs", async () => {
    const sample = structuredClone(SAMPLE_GAMES[0]);
    const llmFetch = vi.fn(async () =>
      makeOpenAiResponse(JSON.stringify(sample))
    );

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        trustProxy: true,
        allowTestHeaders: true,
        llm: {
          baseUrl: "http://localhost:11434/v1",
          apiKey: "",
          model: "test-llm",
          timeoutMs: 5000,
          maxRetries: 1,
        },
      },
      llmFetch: llmFetch as typeof fetch,
    });
    appsToClose.push(app);

    const ipShared = "203.0.113.10";
    const ipOther = "203.0.113.20";

    const regUser = async (nickname: string, ip: string): Promise<string> => {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        headers: { "x-forwarded-for": ip },
        payload: { nickname },
      });
      expect(res.statusCode).toBe(201);
      return (res.json() as { token: string }).token;
    };

    const tokenA = await regUser("ИпЛимитА1", ipShared);
    const tokenB = await regUser("ИпЛимитБ2", ipShared);
    const tokenC = await regUser("ИпЛимитВ3", ipShared);
    const tokenOther = await regUser("ИпЛимитД4", ipOther);

    const callsByUser: Array<[string, number]> = [
      [tokenA, 25],
      [tokenB, 25],
      [tokenC, 10],
    ];
    for (const [token, count] of callsByUser) {
      for (let i = 0; i < count; i += 1) {
        const res = await app.inject({
          method: "POST",
          url: "/api/games/generate",
          headers: {
            Authorization: `Bearer ${token}`,
            "x-forwarded-for": ipShared,
          },
          payload: { mode: "platformer", themeId: "space", goal: `Уровень ${i + 1}` },
        });
        expect(res.statusCode).toBe(201);
      }
    }

    // 61st request from same IP across users must be blocked by secondary IP limiter
    const blockedIp = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: {
        Authorization: `Bearer ${tokenC}`,
        "x-forwarded-for": ipShared,
      },
      payload: { mode: "platformer", themeId: "space", goal: "Лишний запрос с IP" },
    });
    expect(blockedIp.statusCode).toBe(429);
    expect((blockedIp.json() as { error: { code: string } }).error.code).toBe(
      "RATE_LIMITED"
    );

    // Different IP is unaffected
    const otherIpRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: {
        Authorization: `Bearer ${tokenOther}`,
        "x-forwarded-for": ipOther,
      },
      payload: { mode: "platformer", themeId: "space", goal: "Другой IP" },
    });
    expect(otherIpRes.statusCode).toBe(201);
  });

  it("enforces secondary IP rate limit on POST /api/games/:id/revise as well", async () => {
    const sample = structuredClone(SAMPLE_GAMES[0]);
    const llmFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        messages?: Array<{ content: string }>;
      };
      const sys = body.messages?.[0]?.content ?? "";
      if (sys.includes("редактор")) {
        return makeOpenAiResponse(
          JSON.stringify({
            definition: sample,
            changeSummary: "Небольшая правка",
          })
        );
      }
      return makeOpenAiResponse(JSON.stringify(sample));
    });

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        trustProxy: true,
        allowTestHeaders: true,
        llm: {
          baseUrl: "http://localhost:11434/v1",
          apiKey: "",
          model: "test-llm",
          timeoutMs: 5000,
          maxRetries: 1,
        },
      },
      llmFetch: llmFetch as typeof fetch,
    });
    appsToClose.push(app);

    const ipShared = "198.51.100.5";
    const ipOther = "198.51.100.9";

    const setupUserAndGame = async (nickname: string, ip: string) => {
      const reg = await app.inject({
        method: "POST",
        url: "/api/auth/register-nickname",
        headers: { "x-forwarded-for": ip },
        payload: { nickname },
      });
      expect(reg.statusCode).toBe(201);
      const token = (reg.json() as { token: string }).token;
      const gen = await app.inject({
        method: "POST",
        url: "/api/games/generate",
        headers: { Authorization: `Bearer ${token}`, "x-forwarded-for": ip },
        payload: { mode: "platformer", themeId: "space", goal: "Собери звёзды" },
      });
      expect(gen.statusCode).toBe(201);
      const gameId = (gen.json() as { game: { id: string } }).game.id;
      return { token, gameId };
    };

    // 3 generate calls from ipShared (3/60)
    const u1 = await setupUserAndGame("РевИпЮзер1", ipShared);
    const u2 = await setupUserAndGame("РевИпЮзер2", ipShared);
    const u3 = await setupUserAndGame("РевИпЮзер3", ipShared);
    const uOther = await setupUserAndGame("РевИпДругой", ipOther);

    // 57 revise calls from ipShared -> total 60/60 (each user <= 20 < 30 per-user limit)
    const counts: Array<[{ token: string; gameId: string }, number]> = [
      [u1, 20],
      [u2, 20],
      [u3, 17],
    ];
    for (const [u, n] of counts) {
      for (let i = 0; i < n; i += 1) {
        const res = await app.inject({
          method: "POST",
          url: `/api/games/${u.gameId}/revise`,
          headers: { Authorization: `Bearer ${u.token}`, "x-forwarded-for": ipShared },
          payload: { instruction: `Правка ${i + 1}` },
        });
        expect(res.statusCode).toBe(200);
      }
    }

    // 61st AI call from ipShared via revise -> 429 RATE_LIMITED
    const blockedRevise = await app.inject({
      method: "POST",
      url: `/api/games/${u3.gameId}/revise`,
      headers: { Authorization: `Bearer ${u3.token}`, "x-forwarded-for": ipShared },
      payload: { instruction: "Лишняя правка" },
    });
    expect(blockedRevise.statusCode).toBe(429);
    expect((blockedRevise.json() as { error: { code: string } }).error.code).toBe(
      "RATE_LIMITED"
    );

    // Different IP still works
    const allowedOther = await app.inject({
      method: "POST",
      url: `/api/games/${uOther.gameId}/revise`,
      headers: { Authorization: `Bearer ${uOther.token}`, "x-forwarded-for": ipOther },
      payload: { instruction: "Правка с другого IP" },
    });
    expect(allowedOther.statusCode).toBe(200);
  });

  it("supports underwater platformer end-to-end through generate and publish (P0-1)", async () => {
    const underwaterBp = makeTestBlueprint({
      title: "Подводный исследователь",
      summary: "Краб ищет жемчужины на коралловом рифе",
      themeId: "pirates",
      heroName: "Крабби",
      enemyName: "Медуза",
      itemName: "Жемчужина",
      goalName: "Сундук",
      ability: "dash",
      acts: [
        { title: "Риф", introLine: "Плывём!", archetype: "run", biome: "underwater", enemyCount: 2, itemCount: 5, hasBounce: true, hasMoving: false, hasCrumbling: false },
        { title: "Кораллы", introLine: "Выше!", archetype: "tower", biome: "underwater", enemyCount: 3, itemCount: 5, hasBounce: true, hasMoving: true, hasCrumbling: false },
        { title: "Лагуна", introLine: "Финал!", archetype: "boss", biome: "underwater", enemyCount: 2, itemCount: 4, hasBounce: true, hasMoving: false, hasCrumbling: false, bossName: "Мега-Скат", bossPattern: "hop" },
      ],
    });

    const llmFetch = makeStickerLlmMock(underwaterBp);

    const app = await createTestApp({ llmFetch: llmFetch as typeof fetch });
    const token = await registerUser(app, "Подводник77");

    const genRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { freeIdea: "Подводный краб ищет жемчужины" },
    });
    expect(genRes.statusCode).toBe(201);
    const created = (
      genRes.json() as {
        game: {
          id: string;
          definition: {
            stickerPlatformer?: { acts: Array<{ biome: string }> };
          };
        };
      }
    ).game;
    expect(created.definition.stickerPlatformer?.acts[0]?.biome).toBe("underwater");

    const pubRes = await app.inject({
      method: "POST",
      url: `/api/games/${created.id}/publish`,
      headers: { Authorization: `Bearer ${token}` },
      payload: {},
    });
    expect(pubRes.statusCode).toBe(200);
  });

  it("preserves v1 intact in SQLite when revised definition fails GameDefinitionSchema (P0-1)", async () => {
    const cleanBp = makeTestBlueprint({ title: "Надёжная версия 1" });
    let reviseCall = false;
    const llmFetch = makeStickerLlmMock((bodyStr: string) => {
      if (bodyStr.includes("Текущий blueprint") || bodyStr.includes("changeSummary")) {
        reviseCall = true;
        return {
          blueprint: makeTestBlueprint({ title: "Версия 2 до проверки" }),
          changeSummary: "Обновление версии",
        };
      }
      return cleanBp;
    });

    const app = await createTestApp({ llmFetch: llmFetch as typeof fetch });
    const token = await registerUser(app, "ХранительВ1");

    const genRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { mode: "platformer", themeId: "space", goal: "Собрать звёзды" },
    });
    expect(genRes.statusCode).toBe(201);
    const v1 = (genRes.json() as { game: { id: string; title: string; version: number } }).game;

    const validatorMod = await import("../services/stickerPlatformerValidator.js");
    const spy = vi
      .spyOn(validatorMod, "validateAndRepairStickerPlatformer")
      .mockImplementationOnce((def) => ({
        definition: { ...def, gravity: 10 },
        report: { ok: true, repairedActs: [], actReachable: [true, true, true] },
      }));

    const revRes = await app.inject({
      method: "POST",
      url: `/api/games/${v1.id}/revise`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { instruction: "Уменьши гравитацию" },
    });
    spy.mockRestore();

    expect(reviseCall).toBe(true);
    expect(revRes.statusCode).toBe(422);
    expect((revRes.json() as { error: { code: string } }).error.code).toBe(
      "INVALID_GAME_DEFINITION"
    );

    const getRes = await app.inject({
      method: "GET",
      url: `/api/games/${v1.id}`,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(getRes.statusCode).toBe(200);
    const persisted = (getRes.json() as { game: { version: number; title: string } }).game;
    expect(persisted.version).toBe(1);
    expect(persisted.title).toBe(v1.title);
  });

  it("rejects emojis with 422 MODERATION_REJECTED on generate, revise, and voice/refine-text (P0-3)", async () => {
    const sample = structuredClone(SAMPLE_GAMES[0]);
    const llmFetch = vi.fn(async () => makeOpenAiResponse(JSON.stringify(sample)));
    const app = await createTestApp({ llmFetch: llmFetch as typeof fetch });
    const token = await registerUser(app, "АнтиЭмодзи");

    const genEmoji = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { freeIdea: "Кот в космосе \u{1F680}" },
    });
    expect(genEmoji.statusCode).toBe(422);
    expect((genEmoji.json() as { error: { code: string } }).error.code).toBe("MODERATION_REJECTED");

    const genOk = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { mode: "platformer", themeId: "space", goal: "Собрать звёзды" },
    });
    expect(genOk.statusCode).toBe(201);
    const gameId = (genOk.json() as { game: { id: string } }).game.id;

    const revEmoji = await app.inject({
      method: "POST",
      url: `/api/games/${gameId}/revise`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { instruction: "Добавь ракету \u{1F680}" },
    });
    expect(revEmoji.statusCode).toBe(422);
    expect((revEmoji.json() as { error: { code: string } }).error.code).toBe("MODERATION_REJECTED");

    const refineEmoji = await app.inject({
      method: "POST",
      url: "/api/voice/refine-text",
      payload: { transcript: "Кот прыгает \u{1F600}", context: "create" },
    });
    expect(refineEmoji.statusCode).toBe(422);
    expect((refineEmoji.json() as { error: { code: string } }).error.code).toBe("MODERATION_REJECTED");
  });

  it("enforces IP rate limits on /api/voice/parse-idea and /api/voice/refine-text and passes disableReasoning:true (P0-4, P1-7)", async () => {
    const seenBodies: Array<Record<string, unknown>> = [];
    const sttFetch = vi.fn(async () =>
      new Response(JSON.stringify({ text: "Кот в космосе собирает кристаллы" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const llmFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      seenBodies.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      return makeOpenAiResponse(
        JSON.stringify({
          themeId: "space",
          customTheme: null,
          hero: "Кот",
          goal: "Собрать кристаллы",
          refinedText: "Кот в космосе собирает кристаллы",
        })
      );
    });

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        trustProxy: true,
        llm: {
          baseUrl: "https://openrouter.ai/api/v1",
          apiKey: "test-key",
          model: "google/gemini-2.5-flash",
          timeoutMs: 5000,
          maxRetries: 0,
        },
        stt: {
          baseUrl: "http://mock-stt.local/v1",
          apiKey: "test-stt",
          model: "whisper-large-v3-turbo",
          timeoutMs: 5000,
        },
      },
      llmFetch: llmFetch as typeof fetch,
      sttFetch: sttFetch as typeof fetch,
    });
    appsToClose.push(app);

    const mp = makeMultipartAudioPayload("fake-audio");
    const ipVoice = "198.51.100.77";
    const voiceUserA = await registerUser(app, "ГолосПарсА");
    const voiceUserB = await registerUser(app, "ГолосПарсБ");

    for (let i = 0; i < 50; i += 1) {
      const tok = i < 25 ? voiceUserA : voiceUserB;
      const res = await app.inject({
        method: "POST",
        url: "/api/voice/parse-idea",
        headers: {
          Authorization: `Bearer ${tok}`,
          "x-forwarded-for": ipVoice,
          "content-type": mp.contentType,
        },
        payload: mp.body,
      });
      expect(res.statusCode).toBe(200);
    }

    const blockedParse = await app.inject({
      method: "POST",
      url: "/api/voice/parse-idea",
      headers: {
        Authorization: `Bearer ${voiceUserB}`,
        "x-forwarded-for": ipVoice,
        "content-type": mp.contentType,
      },
      payload: mp.body,
    });
    expect(blockedParse.statusCode).toBe(429);

    const tokenA = await registerUser(app, "ГолосЛимитА", );
    const tokenB = await registerUser(app, "ГолосЛимитБ");
    const ipRefine = "198.51.100.88";

    for (let i = 0; i < 30; i += 1) {
      const tok = i < 15 ? tokenA : tokenB;
      const res = await app.inject({
        method: "POST",
        url: "/api/voice/refine-text",
        headers: {
          Authorization: `Bearer ${tok}`,
          "x-forwarded-for": ipRefine,
        },
        payload: { transcript: "Кот ищет звезды", context: "create" },
      });
      expect(res.statusCode).toBe(200);
    }

    const blockedRefine = await app.inject({
      method: "POST",
      url: "/api/voice/refine-text",
      headers: {
        Authorization: `Bearer ${tokenB}`,
        "x-forwarded-for": ipRefine,
      },
      payload: { transcript: "Лишний вызов", context: "create" },
    });
    expect(blockedRefine.statusCode).toBe(429);

    expect(seenBodies.length).toBeGreaterThan(0);
    expect(seenBodies[0].reasoning).toEqual({ enabled: false });
    expect(seenBodies[0].max_tokens).toBe(256);
    expect(seenBodies[0].temperature).toBe(0.2);
  });

  it("auto-matches themeId from freeIdea even for newly added config/themes/*.json (P1-3)", async () => {
    const tmpThemesDir = fs.mkdtempSync(path.join(os.tmpdir(), "themes-dinosaurs-"));
    fs.writeFileSync(
      path.join(tmpThemesDir, "dinosaurs.json"),
      JSON.stringify({
        id: "dinosaurs",
        title: "Динозавры",
        description: "Джунгли, вулканы и древние ящеры.",
        icon: "Flame",
        accentColor: "#22C55E",
        palette: {
          sky: "#123426",
          ground: "#3A5A40",
          platform: "#588157",
          accent: "#22C55E",
          hazard: "#EF4444",
        },
        suggestedHeroes: [{ name: "Рекс", sprite: "dino", color: "#22C55E" }],
        suggestedGoals: ["Собрать яйца динозавров"],
        preferredSprites: {
          enemies: ["slime"],
          items: ["gem"],
          goals: ["portal"],
        },
      })
    );

    let capturedUserPrompt = "";
    const bp = makeTestBlueprint({ themeId: "dinosaurs" });
    const llmFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        messages?: Array<{ content: string }>;
      };
      const sys = body.messages?.[0]?.content ?? "";
      const usr = body.messages?.[1]?.content ?? "";
      if (sys.includes("viewBox")) {
        return makeOpenAiResponse(
          JSON.stringify({
            visualBrief: "Динозавр",
            heroSvg: TEST_STICKER_SVG,
            enemySvg: TEST_STICKER_SVG,
            itemSvg: TEST_STICKER_SVG,
            goalSvg: TEST_STICKER_SVG,
          })
        );
      }
      if (usr.includes("Базовая тема:")) {
        capturedUserPrompt = usr;
      }
      return makeOpenAiResponse(JSON.stringify(bp));
    });

    try {
      const app = await buildApp({
        config: {
          databasePath: ":memory:",
          themesDir: tmpThemesDir,
          llm: {
            baseUrl: "http://localhost:11434/v1",
            apiKey: "",
            model: "test-llm",
            timeoutMs: 5000,
            maxRetries: 0,
          },
        },
        llmFetch: llmFetch as typeof fetch,
      });
      appsToClose.push(app);

      const token = await registerUser(app, "ДиноТест1");
      const res = await app.inject({
        method: "POST",
        url: "/api/games/generate",
        headers: { Authorization: `Bearer ${token}` },
        payload: { mode: "platformer", freeIdea: "Игра про динозавров в джунглях" },
      });
      expect(res.statusCode).toBe(201);
      const game = (res.json() as { game: { themeId: string } }).game;
      expect(game.themeId).toBe("dinosaurs");
      expect(capturedUserPrompt).toContain("dinosaurs");
      expect(capturedUserPrompt).toContain("Динозавры");
    } finally {
      fs.rmSync(tmpThemesDir, { recursive: true, force: true });
    }
  });

  it("moderates themeId on POST /api/games/generate and alternatives on POST /api/voice/refine-text before LLM (P1-5, P1-6)", async () => {
    const llmFetch = vi.fn(async () => makeOpenAiResponse("{}"));
    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        llm: {
          baseUrl: "http://localhost:11434/v1",
          apiKey: "",
          model: "test-llm",
          timeoutMs: 5000,
          maxRetries: 0,
        },
      },
      llmFetch: llmFetch as typeof fetch,
    });
    appsToClose.push(app);

    const token = await registerUser(app, "МодТема1");

    for (const badThemeId of ["t.me/badchannel", "пиши@ivan123"]) {
      const genRes = await app.inject({
        method: "POST",
        url: "/api/games/generate",
        headers: { Authorization: `Bearer ${token}` },
        payload: { themeId: badThemeId, freeIdea: "кот" },
      });
      expect(genRes.statusCode).toBe(422);
      expect((genRes.json() as { error: { code: string } }).error.code).toBe(
        "MODERATION_REJECTED"
      );
    }

    for (const badAlt of ["пиши @bad_kid", "супер игра \u{1F680}"]) {
      const refRes = await app.inject({
        method: "POST",
        url: "/api/voice/refine-text",
        payload: {
          transcript: "кот в космосе",
          alternatives: [badAlt],
          context: "create",
        },
      });
      expect(refRes.statusCode).toBe(422);
      expect((refRes.json() as { error: { code: string } }).error.code).toBe(
        "MODERATION_REJECTED"
      );
    }

    expect(llmFetch).not.toHaveBeenCalled();
  });

  it("retries transient STT failures in voiceService and routes to platformer in parseIdeaFromAudio (P1-6)", async () => {
    const mod = createModerationService();
    const themeLoader = createThemeLoader();
    const dummyLlm = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: vi.fn(async () => new Response("down", { status: 503 })) as typeof fetch,
    });

    // 1. Retries 503 -> 429 -> 200
    let attemptTransient = 0;
    const sttRetryFetch = vi.fn(async () => {
      attemptTransient += 1;
      if (attemptTransient === 1) return new Response("err", { status: 503 });
      if (attemptTransient === 2) return new Response("rate", { status: 429 });
      return new Response(JSON.stringify({ text: "рубить ящики и искать выход в лабиринте" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    let capturedSysPrompt = "";
    const captureLlm = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock",
      timeoutMs: 5000,
      maxRetries: 0,
      fetchImpl: vi.fn(async (_url: unknown, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          messages?: Array<{ content: string }>;
        };
        capturedSysPrompt = body.messages?.[0]?.content ?? "";
        return new Response("down", { status: 503 });
      }) as typeof fetch,
    });

    const voiceFree = createVoiceService({
      sttConfig: {
        baseUrl: "http://mock-stt.local/v1",
        apiKey: "stt-key",
        model: "whisper-1",
        timeoutMs: 5000,
      },
      llmClient: captureLlm,
      themeLoader,
      moderationService: mod,
      freeModeEnabled: true,
      fetchImpl: sttRetryFetch as typeof fetch,
      sttMaxRetries: 2,
      sttRetryBaseDelayMs: 0,
    });

    const parsed = await voiceFree.parseIdeaFromAudio({
      buffer: Buffer.from("audio"),
      filename: "idea.webm",
      mimetype: "audio/webm",
    });
    expect(sttRetryFetch).toHaveBeenCalledTimes(3);
    expect(capturedSysPrompt).toContain('"platformer"');
    expect(parsed.mode).toBe("platformer");

    // 2. Does not retry 400 or timeout
    const sttBadReq = vi.fn(async () => new Response("bad", { status: 400 }));
    const voiceNoRetry = createVoiceService({
      sttConfig: {
        baseUrl: "http://mock-stt.local/v1",
        apiKey: "stt-key",
        model: "whisper-1",
        timeoutMs: 5000,
      },
      llmClient: dummyLlm,
      themeLoader,
      moderationService: mod,
      fetchImpl: sttBadReq as typeof fetch,
      sttMaxRetries: 2,
      sttRetryBaseDelayMs: 0,
    });
    await expect(
      voiceNoRetry.transcribeAudio({ buffer: Buffer.from("audio") })
    ).rejects.toMatchObject({ code: "STT_UNAVAILABLE" });
    expect(sttBadReq).toHaveBeenCalledTimes(1);

    const sttTimeout = vi.fn(async () => {
      const err = new Error("timed out");
      err.name = "TimeoutError";
      throw err;
    });
    const voiceTimeout = createVoiceService({
      sttConfig: {
        baseUrl: "http://mock-stt.local/v1",
        apiKey: "stt-key",
        model: "whisper-1",
        timeoutMs: 5000,
      },
      llmClient: dummyLlm,
      themeLoader,
      moderationService: mod,
      fetchImpl: sttTimeout as typeof fetch,
      sttMaxRetries: 2,
      sttRetryBaseDelayMs: 0,
    });
    await expect(
      voiceTimeout.transcribeAudio({ buffer: Buffer.from("audio") })
    ).rejects.toMatchObject({ code: "STT_TIMEOUT" });
    expect(sttTimeout).toHaveBeenCalledTimes(1);
  });

  it("recovers POST /api/games/:id/revise on OpenRouter 404 model deprecation and sanitizes unrecoverable upstream errors", async () => {
    const bpV1 = makeTestBlueprint({ title: "Капитан Бим: Вперёд" });
    const bpV2 = makeTestBlueprint({
      title: "Капитан Бим и Вулкан",
      difficulty: "normal",
    });

    // Case 1: OpenRouter 404 for retired google/gemini-2.5-flash -> fallback model succeeds
    let mode: "fallback_ok" | "all_404" = "fallback_ok";
    const llmFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        model?: string;
        messages?: Array<{ content?: string }>;
      };
      const sys = body.messages?.[0]?.content ?? "";
      if (mode === "all_404" || body.model === "google/gemini-2.5-flash") {
        return new Response(
          JSON.stringify({
            error: {
              message:
                "google/gemini-2.5-flash is unavailable on OpenRouter: no provider serves this model anymore. See available models at https://openrouter.ai/models",
              code: 404,
            },
            user_id: "user_3EfnaNqTGVlqi6i29xLEAK",
          }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }
      if (sys.includes("changeSummary")) {
        return makeOpenAiResponse(
          JSON.stringify({
            blueprint: bpV2,
            changeSummary: "Обновлено через резервную модель",
          })
        );
      }
      return makeOpenAiResponse(JSON.stringify(bpV1));
    });

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        trustProxy: true,
        llm: {
          baseUrl: "https://openrouter.ai/api/v1",
          apiKey: "test-key",
          model: "google/gemini-2.5-flash",
          timeoutMs: 5000,
          maxRetries: 0,
        },
      },
      llmFetch: llmFetch as typeof fetch,
    });
    appsToClose.push(app);

    const token = await registerUser(app, "РевизорМодели1");
    const genRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token}` },
      payload: { freeIdea: "пират ищет сундук" },
    });
    expect(genRes.statusCode).toBe(201);
    const gameId = (genRes.json() as { game: { id: string } }).game.id;

    // Fallback model rescues 404 -> 200 v2
    const revOk = await app.inject({
      method: "POST",
      url: `/api/games/${gameId}/revise`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { instruction: "Добавь поднимающуюся лаву снизу" },
    });
    expect(revOk.statusCode).toBe(200);
    expect((revOk.json() as { game: { version: number } }).game.version).toBe(2);

    // Case 2: All upstream models fail with 404 -> concrete edit still succeeds via deterministic fallback (v3)
    mode = "all_404";
    const revDet = await app.inject({
      method: "POST",
      url: `/api/games/${gameId}/revise`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { instruction: "Дай герою способность стрелять" },
    });
    expect(revDet.statusCode).toBe(200);
    const revDetGame = (
      revDet.json() as {
        game: {
          version: number;
          definition: { stickerPlatformer?: { ability?: string } };
        };
      }
    ).game;
    expect(revDetGame.version).toBe(3);
    expect(revDetGame.definition.stickerPlatformer?.ability).toBe("shoot");

    // Case 3: All upstream models fail with 404 on open-ended creative edit -> HTTP 502 with sanitized error (no user_id/JSON/URL), retryable: true for UI retry CTA, & v3 preserved
    const revFail = await app.inject({
      method: "POST",
      url: `/api/games/${gameId}/revise`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { instruction: "Придумай необычный сюжетный поворот" },
    });
    expect(revFail.statusCode).toBe(502);
    const errBody = revFail.json() as {
      error: { code: string; message: string; retryable: boolean };
    };
    expect(errBody.error.code).toBe("LLM_HTTP_ERROR");
    expect(errBody.error.retryable).toBe(true);
    expect(errBody.error.message).not.toContain("user_3EfnaNqTGVlqi6i29xLEAK");
    expect(errBody.error.message).not.toContain("openrouter.ai");
    expect(errBody.error.message).not.toContain('{"error"');

    const row = app.ctx.db
      .prepare("SELECT version FROM games WHERE id = ?")
      .get(gameId) as { version: number };
    expect(row.version).toBe(3);

    // Case 4: HTTP 401 unauthorized from upstream stays retryable: false while mapped to 502 with sanitized message
    const app401 = await buildApp({
      config: {
        databasePath: ":memory:",
        trustProxy: true,
        llm: {
          baseUrl: "https://openrouter.ai/api/v1",
          apiKey: "bad-key",
          model: "deepseek/deepseek-v4.1-flash-1017",
          timeoutMs: 5000,
          maxRetries: 0,
        },
      },
      llmFetch: (async () =>
        new Response('{"error":{"message":"invalid key","code":401}}', {
          status: 401,
        })) as typeof fetch,
    });
    appsToClose.push(app401);
    const token401 = await registerUser(app401, "РевизорКлюч1");
    const gen401 = await app401.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${token401}` },
      payload: { freeIdea: "пират ищет сундук" },
    });
    const gameId401 = (gen401.json() as { game: { id: string } }).game.id;
    const rev401 = await app401.inject({
      method: "POST",
      url: `/api/games/${gameId401}/revise`,
      headers: { Authorization: `Bearer ${token401}` },
      payload: { instruction: "Добавь поднимающуюся лаву снизу" },
    });
    expect(rev401.statusCode).toBe(502);
    expect((rev401.json() as { error: { retryable: boolean } }).error.retryable).toBe(false);
  });
});
