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
});
