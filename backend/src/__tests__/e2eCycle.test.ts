import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiErrorResponseSchema,
  AuthSessionResponseSchema,
  CatalogResponseSchema,
  GameResponseSchema,
  LikeToggleResponseSchema,
  MyGamesResponseSchema,
  PlayCounterResponseSchema,
  SAMPLE_GAMES,
  SuggestNicknameResponseSchema,
  ThemesResponseSchema,
  TransferCodeResponseSchema,
  VoiceParseIdeaResponseSchema,
} from "@kids-game/shared";
import { buildApp } from "../app.js";
import { REPO_ROOT } from "../config.js";
import { EMOJI_REGEX, loadThemes } from "../services/themeLoader.js";

function makeOpenAiChatResponse(content: string, status = 200): Response {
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
  audioBytes: string,
  filename = "idea.webm",
  mimetype = "audio/webm"
): { body: Buffer; contentType: string } {
  const boundary = "----E2EVoiceBoundary98765";
  const head = [
    `--${boundary}`,
    `Content-Disposition: form-data; name="audio"; filename="${filename}"`,
    `Content-Type: ${mimetype}`,
    "",
    "",
  ].join("\r\n");
  const tail = `\r\n--${boundary}--\r\n`;
  return {
    body: Buffer.concat([
      Buffer.from(head, "utf-8"),
      Buffer.from(audioBytes, "utf-8"),
      Buffer.from(tail, "utf-8"),
    ]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

describe("E2E full user cycle, resilience, themes, and deployment configs (T11)", () => {
  const openApps: Array<{ close: () => Promise<void> }> = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (openApps.length > 0) {
      const app = openApps.pop();
      if (app) {
        await app.close();
      }
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function makeTempDir(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  const testLlmConfig = {
    baseUrl: "http://localhost:11434/v1",
    apiKey: "",
    model: "test-model",
    timeoutMs: 5000,
    maxRetries: 1,
  };

  const testSttConfig = {
    baseUrl: "http://localhost:11434/v1",
    apiKey: "",
    model: "whisper-test",
    timeoutMs: 5000,
  };

  it("runs complete end-to-end flow: Player A -> generate -> try -> revise v1->v2 -> publish -> QR transfer -> Player B catalog play/like -> SQLite persistence", async () => {
    const workDir = makeTempDir("kids-e2e-flow-");
    const dbPath = path.join(workDir, "data", "app.sqlite");

    const v1Draft = structuredClone(SAMPLE_GAMES[0]);
    v1Draft.title = "Космическая одиссея Алисы";
    v1Draft.summary = "Робот Бип исследует астероиды и собирает звёздные кристаллы.";

    const v2Draft = structuredClone(v1Draft);
    v2Draft.difficulty = "hard";
    v2Draft.goalText = "Собери все кристаллы на турбо-режиме";
    v2Draft.title = "Космическая одиссея Алисы: Турбо";

    let llmCalls = 0;
    const llmFetch = vi.fn(async () => {
      llmCalls += 1;
      if (llmCalls === 1) {
        return makeOpenAiChatResponse(JSON.stringify(v1Draft));
      }
      return makeOpenAiChatResponse(
        JSON.stringify({
          definition: v2Draft,
          changeSummary: "Увеличена сложность до hard и обновлена цель игры",
        })
      );
    });

    const app = await buildApp({
      config: {
        databasePath: dbPath,
        allowTestHeaders: true,
        llm: {
          baseUrl: "http://localhost:11434/v1",
          apiKey: "",
          model: "test-model",
          timeoutMs: 5000,
          maxRetries: 1,
        },
      },
      llmFetch: llmFetch as typeof fetch,
    });
    openApps.push(app);

    // 1. Player A gets a nickname suggestion and registers
    const suggestRes = await app.inject({
      method: "GET",
      url: "/api/auth/suggest-nickname",
    });
    expect(suggestRes.statusCode).toBe(200);
    const suggested = SuggestNicknameResponseSchema.parse(suggestRes.json());
    expect(suggested.nickname.length).toBeGreaterThanOrEqual(3);

    const regARes = await app.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "АлисаКосмо" },
    });
    expect(regARes.statusCode).toBe(201);
    const playerA = AuthSessionResponseSchema.parse(regARes.json());

    const meRes = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { Authorization: `Bearer ${playerA.token}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json()).toEqual({ user: playerA.user });

    // 2. Player A generates v1 draft
    const genRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${playerA.token}` },
      payload: {
        themeId: "space",
        hero: "Робот Бип",
        goal: "Собери кристаллы на поясе астероидов",
      },
    });
    expect(genRes.statusCode).toBe(201);
    const generated = GameResponseSchema.parse(genRes.json()).game;
    expect(generated.version).toBe(1);
    expect(generated.status).toBe("draft");
    expect(generated.authorNickname).toBe("АлисаКосмо");

    // Draft is playable/viewable by author, hidden from guests
    const authorReadDraft = await app.inject({
      method: "GET",
      url: `/api/games/${generated.id}`,
      headers: { Authorization: `Bearer ${playerA.token}` },
    });
    expect(authorReadDraft.statusCode).toBe(200);

    const guestReadDraft = await app.inject({
      method: "GET",
      url: `/api/games/${generated.id}`,
    });
    expect(guestReadDraft.statusCode).toBe(403);

    // 3. Player A revises v1 -> v2 with AI
    const reviseRes = await app.inject({
      method: "POST",
      url: `/api/games/${generated.id}/revise`,
      headers: { Authorization: `Bearer ${playerA.token}` },
      payload: {
        difficulty: "hard",
        instruction: "Сделай сложнее и добавь турбо-режим",
      },
    });
    expect(reviseRes.statusCode).toBe(200);
    const revised = GameResponseSchema.parse(reviseRes.json()).game;
    expect(revised.version).toBe(2);
    expect(revised.title).toBe("Космическая одиссея Алисы: Турбо");
    expect(revised.lastChangeSummary).toBe(
      "Увеличена сложность до hard и обновлена цель игры"
    );

    // 4. Player A publishes v2 to Roblox-style catalog
    const publishRes = await app.inject({
      method: "POST",
      url: `/api/games/${generated.id}/publish`,
      headers: { Authorization: `Bearer ${playerA.token}` },
    });
    expect(publishRes.statusCode).toBe(200);
    const published = GameResponseSchema.parse(publishRes.json()).game;
    expect(published.status).toBe("published");
    expect(published.publishedAt).toBeTruthy();

    // 5. Player A generates 5-min QR transfer code and redeems on Device 2
    const transferRes = await app.inject({
      method: "POST",
      url: "/api/auth/transfer-code",
      headers: { Authorization: `Bearer ${playerA.token}` },
    });
    expect(transferRes.statusCode).toBe(201);
    const transfer = TransferCodeResponseSchema.parse(transferRes.json());
    expect(transfer.ttlSeconds).toBe(300);

    const redeemRes = await app.inject({
      method: "POST",
      url: "/api/auth/redeem-transfer",
      payload: { code: transfer.code },
    });
    expect(redeemRes.statusCode).toBe(200);
    const device2Session = AuthSessionResponseSchema.parse(redeemRes.json());
    expect(device2Session.user.id).toBe(playerA.user.id);
    expect(device2Session.token).not.toBe(playerA.token);

    // One-time code cannot be reused
    const reuseRes = await app.inject({
      method: "POST",
      url: "/api/auth/redeem-transfer",
      payload: { code: transfer.code },
    });
    expect(reuseRes.statusCode).toBe(400);

    // 6. Player B registers, searches catalog for Alice's game, plays and likes it
    const regBRes = await app.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "БорисИгрок" },
    });
    expect(regBRes.statusCode).toBe(201);
    const playerB = AuthSessionResponseSchema.parse(regBRes.json());

    const searchRes = await app.inject({
      method: "GET",
      url: `/api/catalog?theme=space&q=${encodeURIComponent("одиссея")}`,
      headers: { Authorization: `Bearer ${playerB.token}` },
    });
    expect(searchRes.statusCode).toBe(200);
    const searchCatalog = CatalogResponseSchema.parse(searchRes.json());
    expect(searchCatalog.total).toBe(1);
    expect(searchCatalog.items[0].id).toBe(published.id);
    expect(searchCatalog.items[0].version).toBe(2);
    expect(searchCatalog.items[0].likedByMe).toBe(false);

    // Play twice -> playsCount = 2
    await app.inject({
      method: "POST",
      url: `/api/catalog/${published.id}/play`,
    });
    const play2Res = await app.inject({
      method: "POST",
      url: `/api/catalog/${published.id}/play`,
    });
    expect(play2Res.statusCode).toBe(200);
    expect(PlayCounterResponseSchema.parse(play2Res.json()).playsCount).toBe(2);

    // Like -> likesCount = 1, likedByMe = true
    const likeRes = await app.inject({
      method: "POST",
      url: `/api/catalog/${published.id}/like`,
      headers: { Authorization: `Bearer ${playerB.token}` },
    });
    expect(likeRes.statusCode).toBe(200);
    expect(LikeToggleResponseSchema.parse(likeRes.json())).toEqual({
      likesCount: 1,
      likedByMe: true,
    });

    // Verify top_rated & popular put Alice's game first, and total catalog has 4 items (3 seeded + 1 published)
    const allCatalogRes = await app.inject({
      method: "GET",
      url: "/api/catalog?sort=top_rated",
      headers: { Authorization: `Bearer ${playerB.token}` },
    });
    const allCatalog = CatalogResponseSchema.parse(allCatalogRes.json());
    expect(allCatalog.total).toBe(4);
    expect(allCatalog.items[0].id).toBe(published.id);
    expect(allCatalog.items[0].playsCount).toBe(2);
    expect(allCatalog.items[0].likesCount).toBe(1);
    expect(allCatalog.items[0].likedByMe).toBe(true);

    // 7. Close server and restart against same SQLite WAL DB to verify durability & idempotent seeding
    await app.close();
    openApps.pop();

    const restartedApp = await buildApp({
      config: { databasePath: dbPath },
    });
    openApps.push(restartedApp);

    const mineAfterRestart = await restartedApp.inject({
      method: "GET",
      url: "/api/games/mine",
      headers: { Authorization: `Bearer ${device2Session.token}` },
    });
    expect(mineAfterRestart.statusCode).toBe(200);
    const mine = MyGamesResponseSchema.parse(mineAfterRestart.json()).games;
    expect(mine).toHaveLength(1);
    expect(mine[0].id).toBe(published.id);
    expect(mine[0].playsCount).toBe(2);
    expect(mine[0].likesCount).toBe(1);

    const catalogAfterRestart = await restartedApp.inject({
      method: "GET",
      url: "/api/catalog",
    });
    expect(CatalogResponseSchema.parse(catalogAfterRestart.json()).total).toBe(4);
  });

  it("blocks moderation violations across nickname, prompt, and nested publish fields without leaking to catalog (ФТ-6)", async () => {
    const unsafeNestedGame = structuredClone(SAMPLE_GAMES[1]);
    if (unsafeNestedGame.mode !== "topdown" || !unsafeNestedGame.levels[0].npc) {
      throw new Error("Expected topdown sample with NPC");
    }
    unsafeNestedGame.levels[0].npc.hintText =
      "Ищи меня на https://bad-portal.ru или +7 999 555-44-33";

    const llmFetch = vi.fn(async () =>
      makeOpenAiChatResponse(JSON.stringify(unsafeNestedGame))
    );

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        llm: testLlmConfig,
      },
      llmFetch: llmFetch as typeof fetch,
    });
    openApps.push(app);

    // Unsafe nickname rejected
    const badNick = await app.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "vk.com/badkid" },
    });
    expect(badNick.statusCode).toBe(422);
    expect(ApiErrorResponseSchema.parse(badNick.json()).error.code).toBe(
      "MODERATION_REJECTED"
    );

    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "МодераторТест" },
    });
    const player = AuthSessionResponseSchema.parse(reg.json());

    // Unsafe prompt rejected before LLM call
    const badPrompt = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${player.token}` },
      payload: { freeIdea: "Напиши игру про казино и @my_telegram" },
    });
    expect(badPrompt.statusCode).toBe(422);
    expect(ApiErrorResponseSchema.parse(badPrompt.json()).error.code).toBe(
      "MODERATION_REJECTED"
    );
    expect(llmFetch).not.toHaveBeenCalled();

    // Generate succeeds with clean prompt, but LLM output contains unsafe nested NPC hint
    const genRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${player.token}` },
      payload: { themeId: "magic-forest", goal: "Найти все лесные ключи" },
    });
    expect(genRes.statusCode).toBe(201);
    const created = GameResponseSchema.parse(genRes.json()).game;

    // Publish catches nested contact/link violation and keeps status as draft
    const pubRes = await app.inject({
      method: "POST",
      url: `/api/games/${created.id}/publish`,
      headers: { Authorization: `Bearer ${player.token}` },
    });
    expect(pubRes.statusCode).toBe(422);
    const pubErr = ApiErrorResponseSchema.parse(pubRes.json());
    expect(pubErr.error.code).toBe("MODERATION_REJECTED");
    expect(pubErr.error.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "levels[0].npc.hintText" }),
      ])
    );

    // Must remain draft and NOT appear in catalog
    const readBack = await app.inject({
      method: "GET",
      url: `/api/games/${created.id}`,
      headers: { Authorization: `Bearer ${player.token}` },
    });
    expect(GameResponseSchema.parse(readBack.json()).game.status).toBe("draft");

    const catalogRes = await app.inject({
      method: "GET",
      url: "/api/catalog",
    });
    const catalog = CatalogResponseSchema.parse(catalogRes.json());
    expect(catalog.items.some((i) => i.id === created.id)).toBe(false);
  });

  it("handles simulated LLM errors gracefully via ALLOW_TEST_HEADERS without losing v1 data (ФТ-2, ФТ-3)", async () => {
    const sample = structuredClone(SAMPLE_GAMES[2]);
    const llmFetch = vi.fn(async () =>
      makeOpenAiChatResponse(JSON.stringify(sample))
    );

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        allowTestHeaders: true,
        llm: testLlmConfig,
      },
      llmFetch: llmFetch as typeof fetch,
    });
    openApps.push(app);

    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "КапитанТест" },
    });
    const player = AuthSessionResponseSchema.parse(reg.json());

    // Simulated timeout on generate -> 504 retryable=true
    const simGenFail = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: {
        Authorization: `Bearer ${player.token}`,
        "x-simulate-llm-error": "timeout",
      },
      payload: { themeId: "pirates", goal: "Собери монеты" },
    });
    expect(simGenFail.statusCode).toBe(504);
    const genErr = ApiErrorResponseSchema.parse(simGenFail.json());
    expect(genErr.error.retryable).toBe(true);

    // Retry without simulated failure -> succeeds v1
    const genOk = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${player.token}` },
      payload: { themeId: "pirates", goal: "Собери монеты" },
    });
    expect(genOk.statusCode).toBe(201);
    const gameV1 = GameResponseSchema.parse(genOk.json()).game;

    // Simulated 500 on revise -> 502 retryable=true, v1 remains untouched
    const simReviseFail = await app.inject({
      method: "POST",
      url: `/api/games/${gameV1.id}/revise`,
      headers: {
        Authorization: `Bearer ${player.token}`,
        "x-simulate-llm-error": "500",
      },
      payload: { instruction: "Добавь ещё волну метеоритов" },
    });
    expect(simReviseFail.statusCode).toBe(502);
    expect(ApiErrorResponseSchema.parse(simReviseFail.json()).error.retryable).toBe(
      true
    );

    const checkV1 = await app.inject({
      method: "GET",
      url: `/api/games/${gameV1.id}`,
      headers: { Authorization: `Bearer ${player.token}` },
    });
    expect(GameResponseSchema.parse(checkV1.json()).game.version).toBe(1);

    // With ALLOW_TEST_HEADERS=false, simulated error header must be ignored
    const prodApp = await buildApp({
      config: {
        databasePath: ":memory:",
        allowTestHeaders: false,
        llm: testLlmConfig,
      },
      llmFetch: llmFetch as typeof fetch,
    });
    openApps.push(prodApp);

    const prodReg = await prodApp.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "ПродИгрок" },
    });
    const prodPlayer = AuthSessionResponseSchema.parse(prodReg.json());
    const prodRes = await prodApp.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: {
        Authorization: `Bearer ${prodPlayer.token}`,
        "x-simulate-llm-error": "timeout",
      },
      payload: { themeId: "pirates", goal: "Собери монеты" },
    });
    expect(prodRes.statusCode).toBe(201);
  });

  it("supports hot-adding themes in config/themes/ without code changes and parses voice ideas (ФТ-7, Бонус +10)", async () => {
    const themesDir = makeTempDir("kids-e2e-themes-");
    for (const theme of loadThemes()) {
      fs.writeFileSync(
        path.join(themesDir, `${theme.id}.json`),
        JSON.stringify(theme),
        "utf-8"
      );
    }

    const sttFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          text: "Хочу игру про подводный мир, где робот собирает жемчужины",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const llmFetch = vi.fn(async () =>
      makeOpenAiChatResponse(
        JSON.stringify({
          themeId: "underwater",
          customTheme: null,
          hero: "Робот",
          goal: "Собрать жемчужины",
        })
      )
    );

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        themesDir,
        llm: testLlmConfig,
        stt: testSttConfig,
      },
      sttFetch: sttFetch as typeof fetch,
      llmFetch: llmFetch as typeof fetch,
    });
    openApps.push(app);

    // 4 initial themes, zero emojis
    const themes1Res = await app.inject({
      method: "GET",
      url: "/api/themes",
    });
    expect(themes1Res.statusCode).toBe(200);
    const themes1 = ThemesResponseSchema.parse(themes1Res.json()).themes;
    expect(themes1).toHaveLength(4);
    expect(EMOJI_REGEX.test(JSON.stringify(themes1))).toBe(false);

    // Hot-add 5th theme JSON dynamically
    const baseTheme = themes1[0];
    fs.writeFileSync(
      path.join(themesDir, "underwater.json"),
      JSON.stringify({
        ...baseTheme,
        id: "underwater",
        title: "Подводный мир",
        description: "Коралловые рифы, батискафы и сияющие жемчужины.",
        icon: "Waves",
      }),
      "utf-8"
    );

    const themes2Res = await app.inject({
      method: "GET",
      url: "/api/themes",
    });
    expect(themes2Res.statusCode).toBe(200);
    const themes2 = ThemesResponseSchema.parse(themes2Res.json()).themes;
    expect(themes2).toHaveLength(5);
    expect(themes2.some((t) => t.id === "underwater")).toBe(true);

    // Voice parse-idea works with hot-added theme context
    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register-nickname",
      payload: { nickname: "ГолосМоря7" },
    });
    const player = AuthSessionResponseSchema.parse(reg.json());
    const mp = makeMultipartAudioPayload("fake-audio-webm");

    const voiceRes = await app.inject({
      method: "POST",
      url: "/api/voice/parse-idea",
      headers: {
        Authorization: `Bearer ${player.token}`,
        "content-type": mp.contentType,
      },
      payload: mp.body,
    });
    expect(voiceRes.statusCode).toBe(200);
    const parsedVoice = VoiceParseIdeaResponseSchema.parse(voiceRes.json());
    expect(parsedVoice.themeId).toBe("underwater");
    expect(parsedVoice.hero).toBe("Робот");
  });

  it("includes valid Docker Compose, Backend/Frontend Dockerfiles, Nginx SPA/API proxy, and Caddyfile auto-HTTPS configs", () => {
    const requiredFiles = [
      ".dockerignore",
      "backend/Dockerfile",
      "frontend/Dockerfile",
      "frontend/nginx.conf",
      "docker-compose.yml",
      "Caddyfile",
    ];

    for (const relPath of requiredFiles) {
      const fullPath = path.join(REPO_ROOT, relPath);
      expect(fs.existsSync(fullPath), `Missing ${relPath}`).toBe(true);
    }

    const backendDockerfile = fs.readFileSync(
      path.join(REPO_ROOT, "backend/Dockerfile"),
      "utf-8"
    );
    expect(backendDockerfile).toContain("FROM node:22-bookworm-slim");
    expect(backendDockerfile).toContain("backend/src/db/schema.sql");
    expect(backendDockerfile).toContain("USER node");
    expect(backendDockerfile).toContain("HEALTHCHECK");
    expect(backendDockerfile).toContain("backend/dist/index.js");

    const frontendDockerfile = fs.readFileSync(
      path.join(REPO_ROOT, "frontend/Dockerfile"),
      "utf-8"
    );
    expect(frontendDockerfile).toContain("npm run build:frontend");
    expect(frontendDockerfile).toContain("FROM nginx:1.27-alpine");
    expect(frontendDockerfile).toContain("frontend/nginx.conf");

    const nginxConf = fs.readFileSync(
      path.join(REPO_ROOT, "frontend/nginx.conf"),
      "utf-8"
    );
    expect(nginxConf).toContain("client_max_body_size 6m;");
    expect(nginxConf).toContain("location /api/");
    expect(nginxConf).toContain("proxy_pass http://backend:3001;");
    expect(nginxConf).toContain("try_files $uri $uri/ /index.html;");

    const composeYml = fs.readFileSync(
      path.join(REPO_ROOT, "docker-compose.yml"),
      "utf-8"
    );
    expect(composeYml).toContain("./data:/app/data");
    expect(composeYml).toContain("./config:/app/config:ro");
    expect(composeYml).toContain("backend/Dockerfile");
    expect(composeYml).toContain("frontend/Dockerfile");
    expect(composeYml).toContain("caddy:2-alpine");
    expect(composeYml).toContain("./Caddyfile:/etc/caddy/Caddyfile:ro");

    const caddyfile = fs.readFileSync(
      path.join(REPO_ROOT, "Caddyfile"),
      "utf-8"
    );
    expect(caddyfile).toContain("{$APP_DOMAIN:localhost}");
    expect(caddyfile).toContain("reverse_proxy backend:3001");
    expect(caddyfile).toContain("reverse_proxy frontend:80");
    expect(caddyfile).toContain("microphone=(self)");
  });
});
