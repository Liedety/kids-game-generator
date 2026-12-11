import { SAMPLE_GAMES } from "@kids-game/shared";
import { describe, expect, it } from "vitest";
import { buildSandboxedGameDoc } from "../HtmlGameStage.tsx";

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe("HTML5 Game Runner & Sandboxed Doc Builder", () => {
  it("injects strict CSP, viewport styles, and GameKit bridge into full HTML documents and fragments", () => {
    const fullDoc = buildSandboxedGameDoc(SAMPLE_GAMES[0].htmlCode);
    expect(fullDoc).toContain('http-equiv="Content-Security-Policy"');
    expect(fullDoc).toContain("default-src 'none'");
    expect(fullDoc).toContain("window.GameKit");
    expect(fullDoc).toContain("touch-action: none");

    const fragmentDoc = buildSandboxedGameDoc("<canvas id='c'></canvas><script>const ok=1;</script>");
    expect(fragmentDoc).toContain("<!doctype html>");
    expect(fragmentDoc).toContain("window.GameKit");
    expect(fragmentDoc).toContain("<canvas id='c'>");
  });

  it("validates all 4 sample HTML5 games contain zero emojis and syntactically valid inline JS", () => {
    expect(SAMPLE_GAMES).toHaveLength(4);
    for (const game of SAMPLE_GAMES) {
      expect(EMOJI_REGEX.test(game.htmlCode)).toBe(false);
      const match = game.htmlCode.match(/<script>([\s\S]*?)<\/script>/);
      expect(match).toBeTruthy();
      expect(() => new Function(match![1])).not.toThrow();
    }
  });
});
