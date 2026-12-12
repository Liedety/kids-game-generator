import {
  BIOME_TYPES,
  resolveVisualStyle,
  type WorldPalette,
} from "@kids-game/shared";
import { describe, expect, it } from "vitest";
import {
  deriveVisualPalette,
  mixHex,
  relativeLuminance,
  shadeHex,
} from "../paletteShade.ts";

const HEX_RE = /^#[0-9A-F]{6}$/;

describe("paletteShade 16-bit auto-shading & contrast", () => {
  it("produces valid #RRGGBB hex colors for shadeHex and mixHex", () => {
    expect(shadeHex("#336699", 0.3)).toMatch(HEX_RE);
    expect(shadeHex("#336699", -0.3)).toMatch(HEX_RE);
    expect(mixHex("#102030", "#F0E0D0", 0.5)).toMatch(HEX_RE);
    expect(relativeLuminance("#000000")).toBeLessThan(0.01);
    expect(relativeLuminance("#FFFFFF")).toBeGreaterThan(0.99);
  });

  it("separates sky and platform luminance automatically when LLM sends low-contrast colors", () => {
    const lowContrast: WorldPalette = {
      sky: "#1A2230",
      ground: "#1E2634",
      platform: "#1C2432",
      accent: "#F2C94C",
      hazard: "#D9483B",
    };

    const vp = deriveVisualPalette(lowContrast, "space", "#50B7F9");
    const skyLum = relativeLuminance(vp.skyMid);
    const platLum = relativeLuminance(vp.platBody);
    expect(Math.abs(skyLum - platLum)).toBeGreaterThan(0.05);
  });

  it("derives complete valid VisualPalette across all 8 biomes", () => {
    const base: WorldPalette = {
      sky: "#224466",
      ground: "#4A7844",
      platform: "#6C543A",
      accent: "#F2C94C",
      hazard: "#C9483B",
    };

    for (const biome of BIOME_TYPES) {
      const vp = deriveVisualPalette(base, biome, "#E89938");
      expect(vp.skyTop).toMatch(HEX_RE);
      expect(vp.skyMid).toMatch(HEX_RE);
      expect(vp.skyBottom).toMatch(HEX_RE);
      expect(vp.platTop).toMatch(HEX_RE);
      expect(vp.platBody).toMatch(HEX_RE);
      expect(vp.platBodyDark).toMatch(HEX_RE);
      expect(vp.heroLight).toMatch(HEX_RE);
      expect(vp.heroDark).toMatch(HEX_RE);
    }
  });

  it("adapts platTop and skyBottom to visualStyle (indoor_wall + wood_desk vs forest)", () => {
    const base: WorldPalette = {
      sky: "#5A6E82",
      ground: "#6B5642",
      platform: "#7A5B3E",
      accent: "#F2C94C",
      hazard: "#C9483B",
    };

    const forestDefault = deriveVisualPalette(
      base,
      "forest",
      "#E89938",
      resolveVisualStyle("forest")
    );
    const classroom = deriveVisualPalette(
      base,
      "forest",
      "#E89938",
      resolveVisualStyle("forest", {
        backdrop: "indoor_wall",
        tileStyle: "wood_desk",
      })
    );

    expect(classroom.platTop).not.toBe(forestDefault.platTop);
    expect(classroom.skyBottom).not.toBe(forestDefault.skyBottom);
  });
});
