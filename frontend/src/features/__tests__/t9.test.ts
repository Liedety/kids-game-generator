import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_GAMES } from "@kids-game/shared";
import { ApiClientError, apiClient, setAuthToken } from "../../api/client.ts";
import { definitionToCatalogCover } from "../../components/LiveCover.tsx";
import {
  formatApiErrorMessage,
  resolveRetryInstruction,
} from "../catalog/PlayPage.tsx";
import { shareGameLink } from "../catalog/shareLink.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FEATURES_DIR = path.resolve(__dirname, "..");

function collectFeatureFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFeatureFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe("T9 Roblox Catalog, /play/:id & Profile/My Games", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    setAuthToken(null);
  });

  it("contains zero Unicode emojis and zero backdrop-filter in catalog and profile modules", () => {
    const targets = [
      ...collectFeatureFiles(path.join(FEATURES_DIR, "catalog")),
      ...collectFeatureFiles(path.join(FEATURES_DIR, "profile")),
    ];
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(targets.length).toBeGreaterThanOrEqual(4);
    for (const file of targets) {
      const content = fs.readFileSync(file, "utf-8");
      expect(emojiRegex.test(content), `Found emoji in ${file}`).toBe(false);
      expect(/backdrop-filter\s*:/i.test(content), `Found backdrop-filter in ${file}`).toBe(false);
    }
  });

  it("shareGameLink uses Web Share API, falls back to clipboard, and handles unsupported", async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share: shareMock });

    const resShare = await shareGameLink({
      title: "Космический прыжок",
      url: "https://kids.local/play/g1",
    });
    expect(resShare).toBe("shared");
    expect(shareMock).toHaveBeenCalledTimes(1);

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText: writeTextMock } });

    const resCopy = await shareGameLink({
      title: "Космический прыжок",
      url: "https://kids.local/play/g1",
    });
    expect(resCopy).toBe("copied");
    expect(writeTextMock).toHaveBeenCalledWith("https://kids.local/play/g1");

    vi.stubGlobal("navigator", {});
    const resUnsupported = await shareGameLink({
      title: "Космический прыжок",
      url: "https://kids.local/play/g1",
    });
    expect(resUnsupported).toBe("unsupported");
  });

  it("serializes getCatalog query params and calls recordPlay / toggleLike", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [], total: 0 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ playsCount: 7 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ likesCount: 4, likedByMe: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    const catalogRes = await apiClient.getCatalog({
      sort: "popular",
      theme: "space",
      q: "робот",
      limit: 6,
    });
    expect(catalogRes.total).toBe(0);
    const catalogUrl = String(fetchMock.mock.calls[0][0]);
    expect(catalogUrl).toContain("/api/catalog?");
    expect(catalogUrl).toContain("sort=popular");
    expect(catalogUrl).toContain("theme=space");
    expect(catalogUrl).toContain("limit=6");

    const playRes = await apiClient.recordPlay("g-123");
    expect(playRes.playsCount).toBe(7);
    expect(String(fetchMock.mock.calls[1][0])).toBe("/api/catalog/g-123/play");

    const likeRes = await apiClient.toggleLike("g-123");
    expect(likeRes).toEqual({ likesCount: 4, likedByMe: true });
    expect(String(fetchMock.mock.calls[2][0])).toBe("/api/catalog/g-123/like");
  });

  it("extracts 422 MODERATION_REJECTED violations when publishGame fails", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "MODERATION_REJECTED",
            message: "В игре найдены недопустимые контакты или ссылки.",
            retryable: false,
            violations: [
              {
                type: "contact",
                field: "npc.hintText",
                reason: "Номер телефона запрещён",
              },
            ],
          },
        }),
        { status: 422, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    let caught: unknown;
    try {
      await apiClient.publishGame("draft-99");
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiClientError);
    const apiErr = caught as ApiClientError;
    expect(apiErr.status).toBe(422);
    expect(apiErr.code).toBe("MODERATION_REJECTED");
    expect(apiErr.violations).toHaveLength(1);
    expect(apiErr.violations?.[0].field).toBe("npc.hintText");
    expect(formatApiErrorMessage(apiErr, "Ошибка")).toBe(
      "В игре найдены недопустимые контакты или ссылки. — Номер телефона запрещён"
    );
    expect(
      formatApiErrorMessage(
        new ApiClientError({
          status: 422,
          code: "MODERATION_REJECTED",
          message: "Запрещено",
        }),
        "Ошибка"
      )
    ).toBe("Запрещено");
    expect(formatApiErrorMessage(new Error("boom"), "Фолбэк")).toBe("Фолбэк");
  });

  it("calls remixGame and refineVoiceText endpoints with expected payloads", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            refinedText: "Робот прыгает в космосе",
            changed: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            game: {
              id: "remix-1",
              authorId: "u-2",
              authorNickname: "Гость",
              status: "draft",
              version: 1,
              themeId: "space",
              mode: "platformer",
              title: "Ремикс",
              summary: "Копия",
              definition: {},
              lastChangeSummary: "Ремикс игры @Автор",
              playsCount: 0,
              likesCount: 0,
              likedByMe: false,
              createdAt: "2026-12-12T00:00:00Z",
              updatedAt: "2026-12-12T00:00:00Z",
              publishedAt: null,
            },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const refined = await apiClient.refineVoiceText({
      transcript: "лабот в космасе",
      alternatives: ["робот в космосе"],
      context: "create",
    });
    expect(refined).toEqual({
      refinedText: "Робот прыгает в космосе",
      changed: true,
    });
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/voice/refine-text");

    const remixed = await apiClient.remixGame("pub-1");
    expect(remixed.game.id).toBe("remix-1");
    expect(String(fetchMock.mock.calls[1][0])).toBe("/api/games/pub-1/remix");
  });

  it("builds CatalogCover for free mode in definitionToCatalogCover (P1-9)", () => {
    const base = structuredClone(SAMPLE_GAMES[0]);
    const freeDef = {
      ...base,
      mode: "free" as const,
      free: {
        heroAction: "pulse" as const,
        customSprites: [],
        stages: [
          {
            name: "Тайный ход",
            biome: "castle" as const,
            weather: "none" as const,
            layout: "maze" as const,
            width: 16,
            height: 12,
            tiles: Array.from({ length: 12 }, () => "#..............#"),
            spawn: { x: 2, y: 2 },
            instances: [
              {
                id: "g0",
                entityId: "ghost_1",
                name: "Призрак",
                x: 8,
                y: 5,
                role: "enemy" as const,
                behavior: "patrol" as const,
                sprite: "ghost" as const,
                speed: 0.4,
                hp: 1,
              },
              {
                id: "s0",
                entityId: "star_1",
                name: "Звезда",
                x: 5,
                y: 4,
                role: "item" as const,
                behavior: "collectible" as const,
                sprite: "star" as const,
                speed: 0.2,
                hp: 1,
              },
            ],
            win: { type: "reach_exit" as const },
            lose: [{ type: "hp_zero" as const }],
            triggers: [],
            difficulty: 1,
            seed: 101,
          },
        ],
      },
    };
    const cover = definitionToCatalogCover(freeDef);
    expect(cover.biome).toBe("castle");
    expect(cover.goalSprite).toBe("portal");
    expect(cover.levelsCount).toBe(1);
    expect(cover.enemySprite).toBe("ghost");
    expect(cover.itemSprite).toBe("star");
  });

  it("wraps long edit error messages cleanly inside mobile frame without overflow", () => {
    const cssPath = path.resolve(FEATURES_DIR, "../styles/theme.css");
    const css = fs.readFileSync(cssPath, "utf-8");
    const pageMatch = css.match(/\.roblox-game-page\s*\{([^}]*)\}/);
    const cardMatch = css.match(/\.roblox-edit-card\s*\{([^}]*)\}/);
    const slotMatch = css.match(/\.studio-status-slot\s*\{([^}]*)\}/);
    const errMatch = css.match(/\.studio-status-error\s*\{([^}]*)\}/);
    const spanMatch = css.match(/\.studio-status-error\s*>\s*span\s*\{([^}]*)\}/);
    expect(pageMatch?.[1]).toContain("min-width: 0");
    expect(cardMatch?.[1]).toContain("min-width: 0");
    expect(slotMatch?.[1]).toContain("max-width: 100%");
    expect(slotMatch?.[1]).toContain("min-width: 0");
    expect(errMatch?.[1]).toContain("max-width: 100%");
    expect(errMatch?.[1]).toContain("min-width: 0");
    expect(errMatch?.[1]).toContain("overflow-wrap: anywhere");
    expect(spanMatch?.[1]).toContain("overflow-wrap: anywhere");
  });

  it("resolves retry instruction in favor of lastAttemptedInstruction for chip retries even when input has draft text", () => {
    expect(resolveRetryInstruction("", "Добавь поднимающуюся лаву снизу")).toBe(
      "Добавь поднимающуюся лаву снизу"
    );
    expect(
      resolveRetryInstruction("старый черновик", "Добавь поднимающуюся лаву снизу")
    ).toBe("Добавь поднимающуюся лаву снизу");
    expect(resolveRetryInstruction("Сделай ночь с фонариком", "")).toBe(
      "Сделай ночь с фонариком"
    );
    expect(resolveRetryInstruction("а", "")).toBe("");
  });
});
