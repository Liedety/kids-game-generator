import { describe, expect, it } from "vitest";
import { routeGameMode } from "../services/genreRouter.js";
import { LlmClient } from "../services/llmClient.js";

describe("Unified Sticker Platformer genreRouter", () => {
  it("routes any idea or prompt to mode='platformer' with confidence 1", async () => {
    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
    });

    const ideas = [
      "Акула в кроссовках бежит по облакам",
      "Космический уровень со звёздами",
      "Прыжки по лавовой башне",
      "Сражение с боссом драконом",
    ];

    for (const freeIdea of ideas) {
      const result = await routeGameMode({ freeIdea }, client);
      expect(result.mode).toBe("platformer");
      expect(result.meta.mode).toBe("platformer");
      expect(result.meta.confidence).toBe(1);
    }
  });

  it("ignores legacy modeOverride and stays on platformer", async () => {
    const client = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
    });

    const result = await routeGameMode(
      { freeIdea: "Космический бой", modeOverride: "shooter" },
      client
    );
    expect(result.mode).toBe("platformer");
  });
});
