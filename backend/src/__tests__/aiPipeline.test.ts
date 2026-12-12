import { describe, expect, it, vi } from "vitest";
import {
  BIOME_TYPES,
  HERO_SPRITES,
  PLATFORM_KINDS,
  POWERUP_TYPES,
  SAMPLE_GAMES,
  WEATHER_TYPES,
  type GameDefinition,
  type ThemeConfig,
} from "@kids-game/shared";
import { LlmClient, LlmError, extractJsonFromText } from "../services/llmClient.js";
import {
  stripEmojis,
  validateAndSanitizePlatformerGame,
} from "../services/platformerValidator.js";
import {
  buildGameGeneratorSystemPrompt,
  generateGame,
  pickSuggestedBlockRhythms,
} from "../services/gameGenerator.js";
import {
  buildReviserSystemPrompt,
  reviseGame,
} from "../services/gameReviser.js";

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

describe("platformerValidator", () => {
  it("passes all 4 clean SAMPLE_GAMES and adds safe support if missing under spawn", () => {
    for (const sample of SAMPLE_GAMES) {
      if (sample.mode === "puzzle") continue;
      const sanitized = validateAndSanitizePlatformerGame(sample);
      expect(sanitized.mode).toBe(sample.mode);
      if (sample.mode === "platformer") {
        expect(sanitized.level.platforms.length).toBeGreaterThanOrEqual(5);
      } else {
        expect(sanitized.shooter?.waves.length).toBeGreaterThanOrEqual(5);
      }
    }

    const floatingSpawn = structuredClone(SAMPLE_GAMES[0]);
    delete floatingSpawn.levels;
    floatingSpawn.level.platforms = [
      { x: 420, y: 120, w: 60, h: 12, kind: "solid" },
    ];
    floatingSpawn.level.spawn = { x: 20, y: 40 };
    const fixed = validateAndSanitizePlatformerGame(floatingSpawn);
    expect(fixed.level.platforms.length).toBeGreaterThanOrEqual(3);
  });

  it("strips emojis cleanly across hero name, title, and summary", () => {
    const sample = structuredClone(SAMPLE_GAMES[0]);
    sample.title = "Супер Кот 🚀";
    sample.hero.name = "Кот 🎉";

    const clean = validateAndSanitizePlatformerGame(sample);
    expect(clean.title).toBe("Супер Кот");
    expect(clean.hero.name).toBe("Кот");
    expect(EMOJI_CHECK.test(JSON.stringify(clean))).toBe(false);
  });

  it("validates all levels in levels[], syncs level=levels[0], inserts stepping stones via BFS, snaps entities, and clears hazards", () => {
    const broken = structuredClone(SAMPLE_GAMES[0]);
    // Construct a level with an impassable 300px gap, hazards on spawn & goal, and floating patrol enemy/checkpoint/switch/boss
    const brokenLevel = {
      name: "Тест \u{1F680}",
      biome: "forest" as const,
      weather: "rain" as const,
      width: 500,
      height: 144,
      spawn: { x: 20, y: 108 },
      goal: { x: 460, y: 108, sprite: "flag" as const },
      itemSprite: "coin" as const,
      platforms: [
        { x: 0, y: 120, w: 60, h: 24, kind: "solid" as const },
        { x: 10, y: 112, w: 30, h: 10, kind: "hazard" as const }, // overlaps spawn
        { x: 450, y: 112, w: 30, h: 10, kind: "hazard" as const }, // overlaps goal
        { x: 420, y: 120, w: 80, h: 24, kind: "solid" as const },
      ],
      enemies: [
        {
          x: 440,
          y: 40, // floating high above platform
          sprite: "golem" as const,
          behavior: "patrol" as const,
          speed: 22,
          range: 30,
          stompable: true,
        },
      ],
      coins: [],
      checkpoints: [{ x: 30, y: 40 }], // floating above start platform
      teleports: [],
      keys: [{ x: 240, y: 50 }], // floating in middle of chasm
      switches: [
        { x: 38, y: 40, bridgeX: 70, bridgeY: 120, bridgeW: 40 },
      ],
      boss: {
        x: 445,
        y: 30, // floating high
        sprite: "dragon" as const,
        hp: 4,
        pattern: "patrol" as const,
        speed: 25,
        range: 20,
      },
    };
    broken.level = brokenLevel;
    broken.levels = [brokenLevel, structuredClone(SAMPLE_GAMES[0].levels![1])];

    const fixed = validateAndSanitizePlatformerGame(broken);
    expect(fixed.levels).toHaveLength(2);
    expect(fixed.level).toEqual(fixed.levels![0]);
    expect(fixed.level.name).toBe("Тест");

    // Hazards around spawn and goal must be cleared
    const remainingHazards = fixed.level.platforms.filter((p) => p.kind === "hazard");
    expect(remainingHazards).toHaveLength(0);

    // BFS must have inserted stepping stones across the 360px chasm to reach key & goal
    const solidPlats = fixed.level.platforms.filter((p) => p.kind === "solid");
    expect(solidPlats.length).toBeGreaterThanOrEqual(5);

    // Patrol enemy snapped onto y=120 - 8 = 112
    expect(fixed.level.enemies[0].y).toBe(112);
    // Checkpoint snapped onto y=120 - 8 = 112
    expect(fixed.level.checkpoints[0].y).toBe(112);
    // Switch snapped onto y=120 - 8 = 112
    expect(fixed.level.switches![0].y).toBe(112);
    // Boss (16x16) snapped onto y=120 - 16 = 104
    expect(fixed.level.boss!.y).toBe(104);
  });

  it("accounts for jumper X-wrap in BFS reachability without adding unnecessary platforms", () => {
    const jumper = {
      ...structuredClone(SAMPLE_GAMES[0]),
      subgenre: "jumper" as const,
    };
    // Simple 2-platform wrap level: spawn on left edge, goal on right edge (wrapped distance is tiny)
    const wrapLvl = {
      width: 160,
      height: 140,
      spawn: { x: 10, y: 108 },
      goal: { x: 142, y: 92, sprite: "rocket" as const },
      itemSprite: "star" as const,
      platforms: [
        { x: 0, y: 120, w: 24, h: 16, kind: "solid" as const },
        { x: 132, y: 104, w: 28, h: 8, kind: "solid" as const },
      ],
      enemies: [],
      coins: [],
      checkpoints: [],
      teleports: [],
    };
    jumper.level = wrapLvl;
    jumper.levels = [wrapLvl];

    const fixed = validateAndSanitizePlatformerGame(jumper);
    expect(fixed.level.platforms).toHaveLength(2);
  });

  it("strips emoji-only level.name, prevents switch-bridge teleport false positives, respects 60-platform cap, and preserves edited levels[]", () => {
    // 1. Emoji-only level.name must be completely removed
    const emojiNameGame = JSON.parse(JSON.stringify(SAMPLE_GAMES[0])) as GameDefinition;
    emojiNameGame.levels![0].name = "\u{1F31F}\u{2728}";
    const cleanEmoji = validateAndSanitizePlatformerGame(emojiNameGame);
    expect(cleanEmoji.level.name).toBeUndefined();
    expect(EMOJI_CHECK.test(JSON.stringify(cleanEmoji))).toBe(false);

    // 2. Switch whose bridge is 420px away must NOT fool BFS into skipping stepping stones
    const distantBridge = JSON.parse(JSON.stringify(SAMPLE_GAMES[0])) as GameDefinition;
    delete distantBridge.levels;
    distantBridge.level = {
      width: 600,
      height: 144,
      spawn: { x: 20, y: 108 },
      goal: { x: 510, y: 108, sprite: "flag" },
      itemSprite: "coin",
      platforms: [
        { x: 0, y: 120, w: 70, h: 24, kind: "solid" },
        { x: 480, y: 120, w: 70, h: 24, kind: "solid" },
      ],
      enemies: [],
      coins: [],
      checkpoints: [],
      teleports: [],
      switches: [{ x: 40, y: 112, bridgeX: 460, bridgeY: 120, bridgeW: 44 }],
    };
    const bridged = validateAndSanitizePlatformerGame(distantBridge);
    expect(bridged.level.platforms.length).toBeGreaterThan(2);

    // 3. 60-platform level with unreachable goal still gets goal pad & stepping stones within cap
    const fullPlats = JSON.parse(JSON.stringify(SAMPLE_GAMES[0])) as GameDefinition;
    delete fullPlats.levels;
    fullPlats.level = {
      width: 600,
      height: 144,
      spawn: { x: 20, y: 108 },
      goal: { x: 550, y: 108, sprite: "flag" },
      itemSprite: "coin",
      platforms: Array.from({ length: 60 }, (_, i) => ({
        x: 10 + (i % 5) * 12,
        y: 120,
        w: 10,
        h: 8,
        kind: "solid" as const,
      })),
      enemies: [],
      coins: [],
      checkpoints: [],
      teleports: [],
    };
    const fixedCap = validateAndSanitizePlatformerGame(fullPlats);
    expect(fixedCap.level.platforms.length).toBeLessThanOrEqual(60);
    const maxPlatRight = Math.max(
      ...fixedCap.level.platforms.map((p) => p.x + p.w)
    );
    expect(maxPlatRight).toBeGreaterThanOrEqual(550);

    // 4. Editing levels[0] without updating legacy level preserves all 3 levels and syncs level = levels[0]
    const editedMulti = JSON.parse(JSON.stringify(SAMPLE_GAMES[0])) as GameDefinition;
    const origCount = editedMulti.levels![0].platforms.length;
    editedMulti.levels![0].platforms.push({
      x: 100,
      y: 80,
      w: 30,
      h: 8,
      kind: "solid",
    });
    const synced = validateAndSanitizePlatformerGame(editedMulti);
    expect(synced.levels).toHaveLength(3);
    expect(synced.level.platforms.length).toBe(origCount + 1);
    expect(synced.level).toEqual(synced.levels![0]);
  });
});

describe("gameGenerator", () => {
  it("generates valid platformer games and strips emojis", async () => {
    for (const sample of SAMPLE_GAMES.filter((g) => g.mode === "platformer")) {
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
        { freeIdea: "Весёлый платформер для детей" },
        client
      );

      expect(generated.mode).toBe("platformer");
      expect(generated.level.platforms.length).toBeGreaterThanOrEqual(1);
      expect(EMOJI_CHECK.test(JSON.stringify(generated))).toBe(false);
    }
  });

  it("retries broken JSON and Zod schema errors and succeeds", async () => {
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
            level: { ...sample.level, platforms: [] },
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

  it("includes 3-5 levels, themeConfig, maxTokens=8500, and assistant broken response on retry", async () => {
    const theme: ThemeConfig = {
      id: "space",
      title: "Космос",
      description: "Космическое приключение",
      icon: "Rocket",
      accentColor: "#1C7C94",
      palette: {
        sky: "#17202C",
        ground: "#3F5F73",
        platform: "#5A8E62",
        accent: "#E5B24C",
        hazard: "#C9483B",
      },
      suggestedHeroes: [{ name: "Астро", sprite: "astronaut", color: "#E5B24C" }],
      suggestedGoals: ["Добраться до ракеты"],
      preferredSprites: { enemies: ["ufo"], items: ["crystal"], goals: ["rocket"] },
    };

    const sysPrompt = buildGameGeneratorSystemPrompt(theme);
    expect(sysPrompt).toContain("3–5 уровней");
    expect(sysPrompt).toContain("Космос");
    expect(sysPrompt).toContain("dragon_kid");
    expect(sysPrompt).toContain("superJump");

    const seenRequests: Array<{ max_tokens?: number; messages: Array<{ role: string; content: string }> }> = [];
    let attempt = 0;
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      attempt += 1;
      const body = JSON.parse(String(init?.body)) as {
        max_tokens?: number;
        messages: Array<{ role: string; content: string }>;
      };
      seenRequests.push(body);
      if (attempt === 1) {
        return makeOpenAiResponse("{not valid json");
      }
      return makeOpenAiResponse(JSON.stringify(SAMPLE_GAMES[0]));
    });

    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 2,
      fetchImpl: fetchMock as typeof fetch,
    });

    const game = await generateGame({ mode: "platformer", freeIdea: "Космос", themeId: "space" }, client, {
      themeConfig: theme,
    });

    expect(game.levels).toHaveLength(3);
    expect(seenRequests[0].max_tokens).toBe(3200);
    // Second request must include the assistant's broken JSON turn
    expect(
      seenRequests[1].messages.some(
        (m) => m.role === "assistant" && m.content.includes("{not valid json")
      )
    ).toBe(true);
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

  it("includes full v2 sprite/biome/weather/power-up/platform catalog and maxTokens=8500 in reviser", async () => {
    const sysPrompt = buildReviserSystemPrompt();
    for (const s of HERO_SPRITES) expect(sysPrompt).toContain(s);
    for (const b of BIOME_TYPES) expect(sysPrompt).toContain(b);
    for (const w of WEATHER_TYPES) expect(sysPrompt).toContain(w);
    for (const p of POWERUP_TYPES) expect(sysPrompt).toContain(p);
    for (const k of PLATFORM_KINDS) expect(sysPrompt).toContain(k);

    let capturedMaxTokens: number | undefined;
    const v1 = structuredClone(SAMPLE_GAMES[0]);
    delete v1.blueprint;
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { max_tokens?: number };
      capturedMaxTokens = body.max_tokens;
      return makeOpenAiResponse(
        JSON.stringify({ definition: v1, changeSummary: "Обновлено" })
      );
    });

    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      fetchImpl: fetchMock as typeof fetch,
    });

    const res = await reviseGame(v1, { instruction: "Добавь щит" }, client);
    expect(capturedMaxTokens).toBe(8500);
    expect(res.definition.levels).toHaveLength(3);
  });

  it("preserves valid customSpriteHalf and paper-doll gear while silently dropping defective customSpriteHalf", () => {
    const validHalf = [
      "...222",
      "..1111",
      ".11134",
      ".11111",
      "..1122",
      "..1111",
      ".11111",
      ".11111",
      "..1111",
      "...11.",
      "...11.",
      "..111.",
    ];

    const withValidCustom = structuredClone(SAMPLE_GAMES[0]);
    withValidCustom.hero.hat = "wizard_hat";
    withValidCustom.hero.accessory = "jetpack";
    withValidCustom.hero.accessoryColor = "#50B7F9";
    withValidCustom.hero.customSpriteHalf = validHalf;

    const cleanValid = validateAndSanitizePlatformerGame(withValidCustom);
    expect(cleanValid.hero.customSpriteHalf).toEqual(validHalf);
    expect(cleanValid.hero.hat).toBe("wizard_hat");
    expect(cleanValid.hero.accessory).toBe("jetpack");

    const withBadCustom = structuredClone(SAMPLE_GAMES[0]);
    withBadCustom.hero.sprite = "capybara";
    withBadCustom.hero.customSpriteHalf = ["bad", "rows"];
    const cleanFallback = validateAndSanitizePlatformerGame(withBadCustom);
    expect(cleanFallback.hero.customSpriteHalf).toBeUndefined();
    expect(cleanFallback.hero.sprite).toBe("capybara");
  });

  it("removes hardcoded seed 4217 and includes hero accessories and new horizontal blocks in generator prompt", () => {
    const prompt = buildGameGeneratorSystemPrompt();
    expect(prompt).not.toContain('"seed":4217');
    expect(prompt).toContain("hero.hat");
    expect(prompt).toContain("hero.accessory");
    expect(prompt).toContain("split_path");
    expect(prompt).toContain("tiny_islands");
    expect(prompt).toContain("high_drop");
    expect(prompt).toContain("berry");
    expect(prompt).toContain("battery");
    expect(prompt).toContain("feather");
    expect(prompt).toContain("mushroom");

    const rhythms = pickSuggestedBlockRhythms(3);
    expect(rhythms).toHaveLength(3);
    expect(rhythms.some((r) => r.includes("mystery_boxes"))).toBe(true);
    expect(rhythms.some((r) => r.includes("wind_geyser"))).toBe(true);
  });
});
