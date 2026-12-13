import { describe, expect, it } from "vitest";
import {
  buildBossStickerRecipe,
  buildProceduralStickerSvg,
  composeStickerFromRecipe,
  inferStickerRecipeFromText,
  sanitizeStickerSvg,
  STICKER_BODY_SHAPES,
  STICKER_ENEMY_SVGS,
  STICKER_GOAL_SVGS,
  STICKER_HAT_STYLES,
  STICKER_HERO_SVGS,
  STICKER_ITEM_SVGS,
  STICKER_OUTFIT_STYLES,
  STICKER_PROP_STYLES,
} from "../index.js";

describe("sanitizeStickerSvg & stickerFallbacks", () => {
  it("accepts and normalizes all built-in cartoon sticker SVGs", () => {
    const allSvgs = [
      ...Object.values(STICKER_HERO_SVGS),
      ...Object.values(STICKER_ENEMY_SVGS),
      ...Object.values(STICKER_ITEM_SVGS),
      ...Object.values(STICKER_GOAL_SVGS),
      buildProceduralStickerSvg("hero", 1, "#38BDF8", "#FACC15"),
      buildProceduralStickerSvg("enemy", 2),
      buildProceduralStickerSvg("item", 3),
      buildProceduralStickerSvg("goal", 4),
    ];

    for (const raw of allSvgs) {
      const res = sanitizeStickerSvg(raw);
      expect(res.ok, raw.slice(0, 80)).toBe(true);
      if (res.ok) {
        expect(res.svg.startsWith('<svg viewBox="0 0 64 64">')).toBe(true);
        expect(res.svg.endsWith("</svg>")).toBe(true);
      }
    }
  });

  it("normalizes optional xmlns on root <svg> and safe transforms", () => {
    const raw =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><g transform="translate(2, 4)"><circle cx="32" cy="32" r="20" fill="#FF5A36" stroke="#111827" stroke-width="3"/><rect x="20" y="20" width="24" height="10" rx="4" fill="#FFFFFF"/></g></svg>';
    const res = sanitizeStickerSvg(raw);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.svg).toContain('transform="translate(2, 4)"');
      expect(res.svg).not.toContain("http://");
    }
  });

  it("rejects scripts, event handlers, external URLs, text nodes, styles, and emojis", () => {
    const dangerousCases = [
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#fff"/><script>alert(1)</script></svg>',
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" onclick="alert(1)"/><rect x="1" y="1" width="10" height="10"/></svg>',
      '<svg viewBox="0 0 64 64"><image href="https://evil.example/x.png" width="64" height="64"/><circle cx="32" cy="32" r="20"/></svg>',
      '<svg viewBox="0 0 64 64"><foreignObject width="64" height="64"></foreignObject><circle cx="32" cy="32" r="20"/></svg>',
      '<svg viewBox="0 0 64 64"><text x="10" y="20">Hi</text><circle cx="32" cy="32" r="20"/></svg>',
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="url(#grad)"/><rect x="1" y="1" width="10" height="10"/></svg>',
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#fff"/><rect x="1" y="1" width="10" height="10" fill="#000"/><!-- \u{1F680} --></svg>',
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#fff"/></svg>', // fewer than 2 primitives
    ];

    for (const bad of dangerousCases) {
      expect(sanitizeStickerSvg(bad).ok).toBe(false);
    }
  });

  it("composes valid sanitized SVGs for all 27 body shapes, accessories, boss recipe, and Russian keyword inference", () => {
    expect(STICKER_BODY_SHAPES.length).toBeGreaterThanOrEqual(27);

    for (const body of STICKER_BODY_SHAPES) {
      const svg = composeStickerFromRecipe({ body, eyes: "big", hat: "crown", outfit: "wings", prop: "hammer" }, 7);
      const checked = sanitizeStickerSvg(svg);
      expect(checked.ok, `body=${body}`).toBe(true);
    }
    for (const hat of STICKER_HAT_STYLES) {
      expect(sanitizeStickerSvg(composeStickerFromRecipe({ body: "round", hat }, 3)).ok, `hat=${hat}`).toBe(true);
    }
    for (const outfit of STICKER_OUTFIT_STYLES) {
      expect(sanitizeStickerSvg(composeStickerFromRecipe({ body: "cat", outfit }, 4)).ok, `outfit=${outfit}`).toBe(true);
    }
    for (const prop of STICKER_PROP_STYLES) {
      expect(sanitizeStickerSvg(composeStickerFromRecipe({ body: "fox", prop }, 5)).ok, `prop=${prop}`).toBe(true);
    }

    expect(inferStickerRecipeFromText("красная машинка", "hero").body).toBe("car");
    expect(inferStickerRecipeFromText("весёлый щенок", "hero").body).toBe("dog");
    expect(inferStickerRecipeFromText("рыжий лисёнок", "hero").body).toBe("fox");
    expect(inferStickerRecipeFromText("пингвин на льду", "hero").body).toBe("penguin");
    expect(inferStickerRecipeFromText("космонавт в ракете", "hero").body).toBe("astronaut");
    expect(inferStickerRecipeFromText("волшебник с посохом", "hero").body).toBe("wizard");
    expect(inferStickerRecipeFromText("подводная медуза", "hero").body).toBe("jellyfish");
    expect(inferStickerRecipeFromText("пчела на полянке", "hero").body).toBe("bee");
    expect(inferStickerRecipeFromText("сундук сокровищ", "goal").body).toBe("chest");
    expect(inferStickerRecipeFromText("сырная пицца", "item").body).toBe("pizza");

    const bossRecipe = buildBossStickerRecipe("Слизень", "Мега-Дракон", "битва в замке", 9);
    expect(bossRecipe.eyes).toBe("angry");
    expect(bossRecipe.hat).not.toBe("none");
    expect(sanitizeStickerSvg(composeStickerFromRecipe(bossRecipe, 9)).ok).toBe(true);
  });
});
