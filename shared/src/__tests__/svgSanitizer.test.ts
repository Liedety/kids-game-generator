import { describe, expect, it } from "vitest";
import {
  buildProceduralStickerSvg,
  sanitizeStickerSvg,
  STICKER_ENEMY_SVGS,
  STICKER_GOAL_SVGS,
  STICKER_HERO_SVGS,
  STICKER_ITEM_SVGS,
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
});
