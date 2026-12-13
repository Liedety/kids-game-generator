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

    const validSvg =
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#38BDF8" stroke="#111827" stroke-width="3"/><circle cx="25" cy="28" r="3" fill="#FFFFFF"/><circle cx="39" cy="28" r="3" fill="#FFFFFF"/></svg>';

    const makeBlueprint = (overrides: Record<string, unknown> = {}) => ({
      title: "Космическая одиссея Алисы",
      summary: "Робот Бип исследует астероиды и собирает звёздные кристаллы.",
      victoryLine: "Ура! Робот Бип собрал все кристаллы!",
      heroName: "Робот Бип",
      enemyName: "Красный дрон",
      itemName: "Кристалл",
      goalName: "Звёздный портал",
      themeId: "space",
      ability: "double_jump",
      difficulty: "normal",
      acts: [
        { title: "Старт", introLine: "Поехали!", archetype: "run", biome: "space", enemyCount: 2, itemCount: 5, hasBounce: true, hasMoving: false, hasCrumbling: false },
        { title: "Башня", introLine: "Выше!", archetype: "tower", biome: "sky", enemyCount: 3, itemCount: 5, hasBounce: true, hasMoving: true, hasCrumbling: false },
        { title: "Босс", introLine: "Финал!", archetype: "boss", biome: "castle", enemyCount: 2, itemCount: 4, hasBounce: true, hasMoving: false, hasCrumbling: false, bossName: "Мега-Дрон", bossPattern: "hop" },
      ],
      ...overrides,
    });

    const llmFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const bodyStr = String(init?.body ?? "");
      if (bodyStr.includes("viewBox") || bodyStr.includes("visualBrief")) {
        return makeOpenAiChatResponse(
          JSON.stringify({
            visualBrief: "Космический робот стикер",
            heroSvg: validSvg,
            enemySvg: validSvg,
            itemSvg: validSvg,
            goalSvg: validSvg,
          })
        );
      }
      if (bodyStr.includes("Текущий blueprint") || bodyStr.includes("измени") || bodyStr.includes("changeSummary")) {
        return makeOpenAiChatResponse(
          JSON.stringify({
            blueprint: makeBlueprint({
              title: "Космическая одиссея Алисы: Турбо",
              difficulty: "hard",
            }),
            changeSummary: "Увеличена сложность до hard и обновлена цель игры",
          })
        );
      }
      return makeOpenAiChatResponse(JSON.stringify(makeBlueprint()));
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
    expect(generated.mode).toBe("platformer");
    expect(generated.authorNickname).toBe("АлисаКосмо");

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

    const publishRes = await app.inject({
      method: "POST",
      url: `/api/games/${generated.id}/publish`,
      headers: { Authorization: `Bearer ${playerA.token}` },
    });
    expect(publishRes.statusCode).toBe(200);
    const published = GameResponseSchema.parse(publishRes.json()).game;
    expect(published.status).toBe("published");
    expect(published.publishedAt).toBeTruthy();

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

    const reuseRes = await app.inject({
      method: "POST",
      url: "/api/auth/redeem-transfer",
      payload: { code: transfer.code },
    });
    expect(reuseRes.statusCode).toBe(400);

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

    const allCatalogRes = await app.inject({
      method: "GET",
      url: "/api/catalog?sort=top_rated",
      headers: { Authorization: `Bearer ${playerB.token}` },
    });
    const allCatalog = CatalogResponseSchema.parse(allCatalogRes.json());
    expect(allCatalog.total).toBe(7);
    expect(allCatalog.items[0].id).toBe(published.id);
    expect(allCatalog.items[0].playsCount).toBe(2);
    expect(allCatalog.items[0].likesCount).toBe(1);
    expect(allCatalog.items[0].likedByMe).toBe(true);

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
    expect(CatalogResponseSchema.parse(catalogAfterRestart.json()).total).toBe(7);
  });

  it("blocks moderation violations across nickname, prompt, and htmlCode fields without leaking to catalog (ФТ-6)", async () => {
    const unsafeGame = structuredClone(SAMPLE_GAMES[1]);
    unsafeGame.summary = "Заходи к нам в +7 999 555-44-33 прямо сейчас";

    const unsafeBlueprint = {
      title: "Лесной герой",
      summary: "Заходи к нам в +7 999 555-44-33 прямо сейчас",
      victoryLine: "Победа!",
      heroName: "Лис",
      enemyName: "Слайм",
      itemName: "Монета",
      goalName: "Портал",
      themeId: "magic-forest",
      ability: "double_jump",
      difficulty: "normal",
      acts: [
        { title: "Акт 1", introLine: "Старт", archetype: "run", biome: "forest", enemyCount: 2, itemCount: 4, hasBounce: true, hasMoving: false, hasCrumbling: false },
        { title: "Акт 2", introLine: "Прыг", archetype: "tower", biome: "sky", enemyCount: 2, itemCount: 4, hasBounce: true, hasMoving: true, hasCrumbling: false },
        { title: "Акт 3", introLine: "Босс", archetype: "boss", biome: "castle", enemyCount: 2, itemCount: 4, hasBounce: true, hasMoving: false, hasCrumbling: false, bossName: "Босс", bossPattern: "hop" },
      ],
    };

    const validSvg =
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#22C55E" stroke="#111827" stroke-width="3"/><circle cx="26" cy="28" r="3" fill="#FFFFFF"/><circle cx="38" cy="28" r="3" fill="#FFFFFF"/></svg>';

    const llmFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const bodyStr = String(init?.body ?? "");
      if (bodyStr.includes("viewBox") || bodyStr.includes("visualBrief")) {
        return makeOpenAiChatResponse(
          JSON.stringify({
            heroSvg: validSvg,
            enemySvg: validSvg,
            itemSvg: validSvg,
            goalSvg: validSvg,
          })
        );
      }
      return makeOpenAiChatResponse(JSON.stringify(unsafeBlueprint));
    });

    const app = await buildApp({
      config: {
        databasePath: ":memory:",
        llm: testLlmConfig,
      },
      llmFetch: llmFetch as typeof fetch,
    });
    openApps.push(app);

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

    const genRes = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${player.token}` },
      payload: { themeId: "magic-forest", goal: "Найти все лесные ключи" },
    });
    expect(genRes.statusCode).toBe(422);
    const genErr = ApiErrorResponseSchema.parse(genRes.json());
    expect(genErr.error.code).toBe("MODERATION_REJECTED");
    expect(genErr.error.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "summary" }),
      ])
    );

    const draftId = "unsafe-draft-moderation-test";
    const nowIso = new Date().toISOString();
    app.ctx.db
      .prepare(
        `INSERT INTO games (
          id, author_id, status, version, theme_id, mode,
          title, summary, definition_json, last_change_summary,
          plays_count, likes_count, created_at, updated_at, published_at
        ) VALUES (?, ?, 'draft', 1, ?, ?, ?, ?, ?, NULL, 0, 0, ?, ?, NULL)`
      )
      .run(
        draftId,
        player.user.id,
        unsafeGame.themeId,
        unsafeGame.mode,
        unsafeGame.title,
        unsafeGame.summary,
        JSON.stringify(unsafeGame),
        nowIso,
        nowIso
      );

    const pubRes = await app.inject({
      method: "POST",
      url: `/api/games/${draftId}/publish`,
      headers: { Authorization: `Bearer ${player.token}` },
    });
    expect(pubRes.statusCode).toBe(422);
    const pubErr = ApiErrorResponseSchema.parse(pubRes.json());
    expect(pubErr.error.code).toBe("MODERATION_REJECTED");
    expect(pubErr.error.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "summary" }),
      ])
    );

    const readBack = await app.inject({
      method: "GET",
      url: `/api/games/${draftId}`,
      headers: { Authorization: `Bearer ${player.token}` },
    });
    expect(GameResponseSchema.parse(readBack.json()).game.status).toBe("draft");

    const catalogRes = await app.inject({
      method: "GET",
      url: "/api/catalog",
    });
    const catalog = CatalogResponseSchema.parse(catalogRes.json());
    expect(catalog.items.some((i) => i.id === draftId)).toBe(false);
  });

  it("handles simulated LLM errors gracefully via ALLOW_TEST_HEADERS without losing v1 data (ФТ-2, ФТ-3)", async () => {
    const sample = structuredClone(SAMPLE_GAMES[0]);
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

    const genOk = await app.inject({
      method: "POST",
      url: "/api/games/generate",
      headers: { Authorization: `Bearer ${player.token}` },
      payload: { themeId: "pirates", goal: "Собери монеты" },
    });
    expect(genOk.statusCode).toBe(201);
    const gameV1 = GameResponseSchema.parse(genOk.json()).game;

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

    const themes1Res = await app.inject({
      method: "GET",
      url: "/api/themes",
    });
    expect(themes1Res.statusCode).toBe(200);
    const themes1 = ThemesResponseSchema.parse(themes1Res.json()).themes;
    expect(themes1).toHaveLength(4);
    expect(EMOJI_REGEX.test(JSON.stringify(themes1))).toBe(false);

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
    expect(nginxConf).toContain("client_max_body_size 8m;");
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
    expect(caddyfile).toContain("max_size 8MB");
    expect(caddyfile).toContain("reverse_proxy backend:3001");
    expect(caddyfile).toContain("reverse_proxy frontend:80");
    expect(caddyfile).toContain("microphone=(self)");
  });
});
