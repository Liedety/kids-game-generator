import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SAMPLE_GAMES, type ThemeConfig } from "@kids-game/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiClientError,
  apiClient,
  buildTransferUrl,
  parseTransferCodeFromSearch,
  setAuthToken,
} from "../../api/client.ts";
import { parseTranscriptLocally } from "../../hooks/useVoiceRecorder.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_SRC = path.resolve(__dirname, "../..");

function collectFrontendSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFrontendSourceFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const FALLBACK_PALETTE = {
  sky: "#201C26",
  ground: "#2D2736",
  platform: "#3AD197",
  accent: "#FFD24C",
  hazard: "#FF5E7E",
};

const SAMPLE_THEMES: ThemeConfig[] = [
  {
    id: "space",
    title: "Космос",
    description: "Космические базы и звёзды",
    icon: "Rocket",
    accentColor: "#4C97FF",
    palette: FALLBACK_PALETTE,
    suggestedHeroes: [{ name: "Робот Бип", sprite: "robot", color: "#4C97FF" }],
    suggestedGoals: ["Долететь до планеты"],
    preferredSprites: {
      enemies: ["ufo"],
      items: ["crystal"],
      goals: ["rocket"],
    },
  },
  {
    id: "magic-forest",
    title: "Волшебный лес",
    description: "Тропы и лесные хранители",
    icon: "Trees",
    accentColor: "#38B764",
    palette: FALLBACK_PALETTE,
    suggestedHeroes: [{ name: "Хитрый Лис", sprite: "fox", color: "#FFAB19" }],
    suggestedGoals: ["Найти ключи"],
    preferredSprites: {
      enemies: ["ghost"],
      items: ["key"],
      goals: ["portal"],
    },
  },
];

describe("T6 UI, API Client, Auth/QR & Voice Fallback", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setAuthToken(null);
  });

  it("contains zero Unicode emojis and zero backdrop-filter across all frontend/src files", () => {
    const files = collectFrontendSourceFiles(FRONTEND_SRC);
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const content = fs.readFileSync(file, "utf-8");
      expect(emojiRegex.test(content), `Found emoji in ${file}`).toBe(false);
      if (!file.includes("__tests__")) {
        expect(/backdrop-filter\s*:/i.test(content), `Found backdrop-filter in ${file}`).toBe(false);
      }
    }
  });

  it("builds and parses QR transfer URLs", () => {
    const url = buildTransferUrl("ABC123", "https://kids.local");
    expect(url).toBe("https://kids.local/auth?transfer=ABC123");
    expect(parseTransferCodeFromSearch("?transfer=ABC123")).toBe("ABC123");
    expect(parseTransferCodeFromSearch("")).toBeNull();
  });

  it("handles 409 NICKNAME_TAKEN with suggestedNicknames and 502 retryable errors", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "NICKNAME_TAKEN",
            message: "Этот ник уже занят.",
            retryable: false,
            suggestedNicknames: ["КосмоКот77", "КосмоКот88"],
          },
        }),
        { status: 409, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiClient.registerNickname("КосмоКот42")).rejects.toMatchObject({
      name: "ApiClientError",
      status: 409,
      code: "NICKNAME_TAKEN",
      suggestedNicknames: ["КосмоКот77", "КосмоКот88"],
    });

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "LLM_TIMEOUT",
            message: "ИИ устал, попробуй ещё раз.",
            retryable: true,
          },
        }),
        { status: 502, headers: { "Content-Type": "application/json" } }
      )
    );

    let caught: unknown;
    try {
      await apiClient.generateGame({ themeId: "space", goal: "Победить НЛО" });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ApiClientError);
    expect((caught as ApiClientError).retryable).toBe(true);
    expect((caught as ApiClientError).status).toBe(502);
  });

  it("sends Bearer token on reviseGame and returns updated v2 record", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storage.set(k, v);
      },
      removeItem: (k: string) => {
        storage.delete(k);
      },
    });
    setAuthToken("tok_secret_123");

    const revisedRecord = {
      id: "game-1",
      authorId: "user-1",
      authorNickname: "КосмоКот42",
      status: "draft" as const,
      version: 2,
      themeId: "space",
      mode: "html5" as const,
      title: "Космический прыжок Бипа",
      summary: "Обновлённая версия игры",
      definition: SAMPLE_GAMES[0],
      lastChangeSummary: "Добавлена высокая пружина и лёгкий режим",
      playsCount: 0,
      likesCount: 0,
      likedByMe: false,
      createdAt: "2026-12-10T20:00:00Z",
      updatedAt: "2026-12-10T20:05:00Z",
      publishedAt: null,
    };

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ game: revisedRecord }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await apiClient.reviseGame("game-1", {
      difficulty: "easy",
      instruction: "Сделай уровень проще и добавь пружину",
    });

    expect(res.game.version).toBe(2);
    expect(res.game.lastChangeSummary).toContain("пружина");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBe("Bearer tok_secret_123");
  });

  it("parses Russian voice transcript locally in Web Speech fallback", () => {
    const parsed = parseTranscriptLocally(
      "Робот в космосе собирает кристаллы и летит к ракете",
      SAMPLE_THEMES
    );
    expect(parsed.themeId).toBe("space");
    expect(parsed.hero).toBe("Робот Бип");
    expect(parsed.goal).toContain("Робот в космосе");
  });
});
