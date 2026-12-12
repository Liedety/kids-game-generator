import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_GAMES } from "@kids-game/shared";
import { buildApp } from "../app.js";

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
    const sample = structuredClone(SAMPLE_GAMES[0]);
    const llmFetch = vi.fn(async () =>
      makeOpenAiResponse(JSON.stringify(sample))
    );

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
    expect(body.game.title).toBe(sample.title);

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
    const v1 = structuredClone(SAMPLE_GAMES[0]);
    const v2 = structuredClone(v1);
    v2.difficulty = "hard";
    v2.title = "Космический гипер-прыжок";

    let callNum = 0;
    const llmFetch = vi.fn(async () => {
      callNum += 1;
      if (callNum === 1) {
        return makeOpenAiResponse(JSON.stringify(v1));
      }
      return makeOpenAiResponse(
        JSON.stringify({
          definition: v2,
          changeSummary: "Сложность повышена до hard",
        })
      );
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
    expect(rowAfterFail.title).toBe(v1.title);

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

    // 401 without auth
    const unauth = await app.inject({
      method: "POST",
      url: "/api/voice/parse-idea",
      headers: { "content-type": mp.contentType },
      payload: mp.body,
    });
    expect(unauth.statusCode).toBe(401);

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
    const cleanSample = structuredClone(SAMPLE_GAMES[0]);
    const unsafeSample = structuredClone(SAMPLE_GAMES[0]);
    unsafeSample.summary = "Пиши мне в t.me/secret_channel за призом";

    let callIndex = 0;
    const llmFetch = vi.fn(async () => {
      callIndex += 1;
      if (callIndex === 1) {
        return makeOpenAiResponse(JSON.stringify(cleanSample));
      }
      return makeOpenAiResponse(
        JSON.stringify({
          definition: unsafeSample,
          changeSummary: "Добавлена ссылка в описание",
        })
      );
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
});
