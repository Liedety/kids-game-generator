import type {
  BackdropType,
  BiomeType,
  ResolvedVisualStyle,
  TileStyleType,
  WorldPalette,
} from "@kids-game/shared";

export interface VisualPalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  celestial: string;
  parallaxFar: string;
  parallaxMid: string;
  platTop: string;
  platTopLight: string;
  platBody: string;
  platBodyDark: string;
  platOutline: string;
  decorPrimary: string;
  decorAccent: string;
  heroPrimary: string;
  heroLight: string;
  heroDark: string;
  accent: string;
  accentLight: string;
  accentDark: string;
  hazard: string;
  hazardLight: string;
  hazardDark: string;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [Number.isFinite(r) ? r : 128, Number.isFinite(g) ? g : 128, Number.isFinite(b) ? b : 128];
  }
  if (clean.length < 6) {
    return [128, 128, 128];
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 128,
    Number.isFinite(g) ? g : 128,
    Number.isFinite(b) ? b : 128,
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function shadeHex(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const t = Math.max(-1, Math.min(1, amount));
  if (t >= 0) {
    return rgbToHex(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t);
  }
  const factor = 1 + t;
  return rgbToHex(r * factor, g * factor, b * factor);
}

export function mixHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return rgbToHex(
    r1 + (r2 - r1) * clamped,
    g1 + (g2 - g1) * clamped,
    b1 + (b2 - b1) * clamped
  );
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

const BIOME_TINTS: Record<
  BiomeType,
  { horizon: string; topTrim: string; decor: string; celestial: string }
> = {
  forest: {
    horizon: "#5DA6A8",
    topTrim: "#579C42",
    decor: "#4B8C3B",
    celestial: "#FFF1B8",
  },
  space: {
    horizon: "#1D2448",
    topTrim: "#6B82A8",
    decor: "#7EC8E3",
    celestial: "#E4EEFA",
  },
  lava: {
    horizon: "#6B241E",
    topTrim: "#75433D",
    decor: "#E87A38",
    celestial: "#F59C42",
  },
  snow: {
    horizon: "#89B7C9",
    topTrim: "#DFEEF4",
    decor: "#B7DCEB",
    celestial: "#FFF9DE",
  },
  castle: {
    horizon: "#393654",
    topTrim: "#7B8296",
    decor: "#E5A03D",
    celestial: "#EDE9D5",
  },
  desert: {
    horizon: "#D9A86A",
    topTrim: "#D9B36C",
    decor: "#578F4D",
    celestial: "#FFF0A8",
  },
  underwater: {
    horizon: "#1D6F7D",
    topTrim: "#3BA196",
    decor: "#45B57D",
    celestial: "#9BE5E8",
  },
  sky: {
    horizon: "#A8D6ED",
    topTrim: "#F4F6F0",
    decor: "#E8BF4A",
    celestial: "#FFF7C2",
  },
};

const BACKDROP_HORIZON_TINTS: Partial<Record<BackdropType, string>> = {
  indoor_wall: "#8C7E6E",
  cave: "#5E2822",
  space: "#1A2244",
  sky_night: "#242B4A",
  sky_sunset: "#D9885B",
  underwater: "#1B6C7A",
};

const TILE_TOP_TINTS: Partial<Record<TileStyleType, string>> = {
  wood_desk: "#B58452",
  metal: "#7A8B9C",
  candy: "#F5B8CC",
  brick: "#B86B54",
  ice: "#D8F0F8",
  sand: "#DEC07C",
  stone: "#88909E",
  dark_rock: "#5C4A4E",
  grass: "#579C42",
};

export function deriveVisualPalette(
  palette: WorldPalette,
  biome: BiomeType,
  heroColor: string,
  visualStyle?: ResolvedVisualStyle
): VisualPalette {
  const tint = BIOME_TINTS[biome] ?? BIOME_TINTS.forest;
  const horizonTint =
    (visualStyle ? BACKDROP_HORIZON_TINTS[visualStyle.backdrop] : undefined) ??
    tint.horizon;
  const topTrimTint =
    (visualStyle ? TILE_TOP_TINTS[visualStyle.tileStyle] : undefined) ??
    tint.topTrim;
  const skyLum = relativeLuminance(palette.sky);
  const platLum = relativeLuminance(palette.platform);

  // Sky 3-band gradient tailored to backdrop / biome
  const skyTop = shadeHex(palette.sky, skyLum < 0.25 ? -0.18 : -0.12);
  const skyMid = palette.sky;
  const horizonMix =
    visualStyle?.backdrop === "indoor_wall"
      ? 0.22
      : skyLum < 0.15
        ? 0.34
        : 0.42;
  const skyBottom = mixHex(palette.sky, horizonTint, horizonMix);

  // Auto-contrast: guarantee clear separation between sky and platforms
  let platBody = palette.platform;
  if (Math.abs(skyLum - platLum) < 0.16) {
    platBody = skyLum < 0.45 ? shadeHex(palette.platform, 0.32) : shadeHex(palette.platform, -0.34);
  }
  const platBodyDark = shadeHex(platBody, -0.32);

  // Top trim blends game's ground color with tileStyle / biome surface character
  const baseTop = mixHex(palette.ground, topTrimTint, 0.52);
  const platTop =
    Math.abs(relativeLuminance(baseTop) - relativeLuminance(skyBottom)) < 0.14
      ? shadeHex(baseTop, skyLum < 0.45 ? 0.24 : -0.26)
      : baseTop;
  const platTopLight = shadeHex(platTop, 0.28);

  const parallaxFar = mixHex(skyMid, horizonTint, 0.48);
  const parallaxMid = shadeHex(mixHex(skyBottom, platBodyDark, 0.46), -0.1);

  return {
    skyTop,
    skyMid,
    skyBottom,
    celestial: mixHex(tint.celestial, palette.accent, 0.22),
    parallaxFar,
    parallaxMid,
    platTop,
    platTopLight,
    platBody,
    platBodyDark,
    platOutline: "#121820",
    decorPrimary: mixHex(tint.decor, palette.ground, 0.25),
    decorAccent: palette.accent,
    heroPrimary: heroColor,
    heroLight: shadeHex(heroColor, 0.28),
    heroDark: shadeHex(heroColor, -0.28),
    accent: palette.accent,
    accentLight: shadeHex(palette.accent, 0.32),
    accentDark: shadeHex(palette.accent, -0.28),
    hazard: palette.hazard,
    hazardLight: shadeHex(palette.hazard, 0.34),
    hazardDark: shadeHex(palette.hazard, -0.32),
  };
}
