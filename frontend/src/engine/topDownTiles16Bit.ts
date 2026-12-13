import type { BiomeType, ResolvedVisualStyle } from "@kids-game/shared";
import { shadeHex, type VisualPalette } from "./paletteShade.ts";

export type TopDownWallTheme =
  | "forest_hedge"
  | "coral_reef"
  | "sky_marble"
  | "castle_stone"
  | "brick_wall"
  | "wood_shelf"
  | "metal_hull"
  | "ice_crystal"
  | "desert_sandstone"
  | "volcanic_rock"
  | "candy_wafer";

export type TopDownSurfaceMode = "puzzle" | "free";

export interface WallNeighbors {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export interface TopDownWallRenderOpts {
  sx: number;
  sy: number;
  tileSize: number;
  tx: number;
  ty: number;
  theme: TopDownWallTheme;
  style: ResolvedVisualStyle;
  vp: VisualPalette;
  mode: TopDownSurfaceMode;
  neighbors: WallNeighbors;
  nowMs: number;
}

export interface TopDownFloorRenderOpts {
  sx: number;
  sy: number;
  tileSize: number;
  tx: number;
  ty: number;
  theme: TopDownWallTheme;
  vp: VisualPalette;
  mode: TopDownSurfaceMode;
  wallAbove: boolean;
}

/**
 * Resolves a distinct 16-bit top-down wall & floor theme from biome and visualStyle.
 */
export function resolveTopDownWallTheme(
  biome: BiomeType,
  style: ResolvedVisualStyle
): TopDownWallTheme {
  switch (style.tileStyle) {
    case "metal":
      return "metal_hull";
    case "ice":
      return "ice_crystal";
    case "sand":
      return "desert_sandstone";
    case "wood_desk":
      return "wood_shelf";
    case "candy":
      return "candy_wafer";
    case "dark_rock":
      return "volcanic_rock";
    case "brick":
      return "brick_wall";
    case "stone":
      return "castle_stone";
    case "grass":
    default:
      if (biome === "underwater") return "coral_reef";
      if (biome === "sky") return "sky_marble";
      return "forest_hedge";
  }
}

function getFloorBaseColor(theme: TopDownWallTheme, vp: VisualPalette): string {
  switch (theme) {
    case "forest_hedge":
      return "#24402C";
    case "coral_reef":
      return "#173D4D";
    case "sky_marble":
      return "#2D4B6E";
    case "castle_stone":
      return "#2D3347";
    case "brick_wall":
      return "#3F2D2B";
    case "wood_shelf":
      return "#523824";
    case "metal_hull":
      return "#1B2938";
    case "ice_crystal":
      return "#284E68";
    case "desert_sandstone":
      return "#634E34";
    case "volcanic_rock":
      return "#2B1E24";
    case "candy_wafer":
      return "#4D2B48";
    default:
      return shadeHex(vp.skyMid, 0.08);
  }
}

/**
 * Returns a harmonious non-black outer frame color for puzzle rooms.
 */
export function resolvePuzzleOuterFrameColor(
  theme: TopDownWallTheme,
  vp: VisualPalette
): string {
  const base = getFloorBaseColor(theme, vp);
  return shadeHex(base, -0.38);
}

/**
 * Renders 11 distinct 16-bit top-down wall block designs with neighbor-aware seam trimming.
 * Never calls ctx.save() / ctx.restore().
 */
export function renderTopDownWall16Bit(
  ctx: CanvasRenderingContext2D,
  opts: TopDownWallRenderOpts
): void {
  const { sx, sy, tileSize, tx, ty, theme, style, vp, mode, neighbors, nowMs } = opts;
  const capH = Math.max(7, Math.round(tileSize * 0.52));
  const faceY = sy + capH;
  const faceH = Math.max(5, tileSize - capH);
  const hash = ((tx * 37 + ty * 19) & 7);
  const seamLeft = neighbors.left ? 0 : 1;
  const seamRight = neighbors.right ? 0 : 1;
  const topTrim = neighbors.up ? 0 : 1;

  if (theme === "forest_hedge") {
    // Rich dark-bark / deep-bush trunk facade + lush layered green foliage crown
    ctx.fillStyle = mode === "puzzle" ? "#214A27" : "#3B281B";
    ctx.fillRect(sx, faceY, tileSize, faceH);
    ctx.fillStyle = "#19351E";
    ctx.fillRect(sx + seamLeft, faceY + faceH - 2, tileSize - seamLeft - seamRight, 2);

    ctx.fillStyle = "#2E6F36";
    ctx.fillRect(sx, sy, tileSize, capH);
    ctx.fillStyle = "#47994B";
    ctx.fillRect(sx + seamLeft, sy + topTrim, tileSize - seamLeft - seamRight, capH - 2);
    // Leafy tufts
    ctx.fillStyle = "#6EC162";
    const tuftW = Math.max(3, Math.floor(tileSize * 0.25));
    ctx.fillRect(sx + 2, sy + 2, tuftW, 2);
    ctx.fillRect(sx + Math.floor(tileSize * 0.55), sy + 3, tuftW, 2);
    if (!neighbors.down) {
      ctx.fillStyle = "#1F4D26";
      ctx.fillRect(sx, faceY - 1, tileSize, 2);
    }
    if (hash === 1 || hash === 5) {
      ctx.fillStyle = hash === 1 ? "#FDE047" : "#F472B6";
      ctx.fillRect(sx + Math.floor(tileSize * 0.4), sy + 4, 2, 2);
    }
    return;
  }

  if (theme === "coral_reef") {
    ctx.fillStyle = "#103340";
    ctx.fillRect(sx, faceY, tileSize, faceH);
    ctx.fillStyle = "#1D4E5F";
    ctx.fillRect(sx, sy, tileSize, capH);
    ctx.fillStyle = "#2B6E80";
    ctx.fillRect(sx + seamLeft, sy + topTrim, tileSize - seamLeft - seamRight, capH - 2);
    ctx.fillStyle = "#0B232D";
    ctx.fillRect(sx, faceY - 1, tileSize, 2);
    // Coral fan clusters
    const coralColor = hash % 3 === 0 ? "#F472B6" : hash % 3 === 1 ? "#FB923C" : "#38BDF8";
    ctx.fillStyle = coralColor;
    ctx.fillRect(sx + 3, sy + 2, 3, 4);
    ctx.fillRect(sx + tileSize - 7, sy + 3, 4, 3);
    ctx.fillStyle = "#FFF9E6";
    ctx.fillRect(sx + 4, sy + 2, 1, 1);
    return;
  }

  if (theme === "sky_marble") {
    ctx.fillStyle = "#94A3B8";
    ctx.fillRect(sx, faceY, tileSize, faceH);
    ctx.fillStyle = "#CBD5E1";
    ctx.fillRect(sx + 2, faceY + 2, 3, faceH - 4);
    ctx.fillRect(sx + tileSize - 5, faceY + 2, 3, faceH - 4);
    ctx.fillStyle = "#E2E8F0";
    ctx.fillRect(sx, sy, tileSize, capH);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(sx + seamLeft, sy + topTrim, tileSize - seamLeft - seamRight, capH - 2);
    // Golden cornice band
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(sx, faceY - 2, tileSize, 2);
    return;
  }

  if (theme === "castle_stone") {
    // Dressed fortress ashlar masonry with staggered 2-row stone blocks
    ctx.fillStyle = "#334155";
    ctx.fillRect(sx, faceY, tileSize, faceH);
    ctx.fillStyle = "#475569";
    const midX = sx + Math.floor(tileSize / 2);
    ctx.fillRect(sx + 1, faceY + 1, Math.floor(tileSize / 2) - 2, Math.max(2, Math.floor(faceH / 2) - 1));
    ctx.fillRect(midX + 1, faceY + 1, tileSize - Math.floor(tileSize / 2) - 2, Math.max(2, Math.floor(faceH / 2) - 1));
    ctx.fillRect(sx + 3, faceY + Math.floor(faceH / 2) + 1, tileSize - 6, Math.max(2, faceH - Math.floor(faceH / 2) - 2));

    ctx.fillStyle = "#64748B";
    ctx.fillRect(sx, sy, tileSize, capH);
    ctx.fillStyle = "#8594A8";
    ctx.fillRect(sx + seamLeft, sy + topTrim, tileSize - seamLeft - seamRight, capH - 2);
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(sx, faceY - 1, tileSize, 2);
    if (hash === 2) {
      ctx.fillStyle = "#4ADE80";
      ctx.fillRect(sx + 2, sy + 2, 3, 2);
    }
    return;
  }

  if (theme === "brick_wall") {
    // Running-bond terracotta bricks with crisp mortar seams
    ctx.fillStyle = "#421B15";
    ctx.fillRect(sx, sy, tileSize, tileSize);
    ctx.fillStyle = "#A84A3A";
    ctx.fillRect(sx + seamLeft, sy + topTrim, tileSize - seamLeft - seamRight, capH - 2);
    ctx.fillStyle = "#C45E4C";
    const halfW = Math.floor(tileSize / 2);
    ctx.fillRect(sx + 1, sy + 2, halfW - 2, 3);
    ctx.fillRect(sx + halfW + 1, sy + 2, tileSize - halfW - 2, 3);
    // Facade bricks
    ctx.fillStyle = "#7D3327";
    ctx.fillRect(sx + 1, faceY + 1, halfW - 2, faceH - 3);
    ctx.fillRect(sx + halfW + 1, faceY + 1, tileSize - halfW - 2, faceH - 3);
    ctx.fillStyle = "#D6B89C";
    ctx.fillRect(sx, faceY - 1, tileSize, 1);
    return;
  }

  if (theme === "wood_shelf") {
    // Warm oak timber crown over wood facade (+ colorful book spines for bookshelves/puzzle)
    ctx.fillStyle = "#523219";
    ctx.fillRect(sx, faceY, tileSize, faceH);
    ctx.fillStyle = "#6B4223";
    ctx.fillRect(sx + 1, faceY + 1, tileSize - 2, faceH - 2);

    const showBooks = style.bgMotif === "bookshelves" || mode === "puzzle";
    if (showBooks && faceH >= 5) {
      const bookColors = ["#E11D48", "#2563EB", "#EAB308", "#10B981", "#A855F7"];
      const bw = Math.max(2, Math.floor((tileSize - 4) / 4));
      for (let b = 0; b < 4; b += 1) {
        ctx.fillStyle = bookColors[(tx + ty + b) % bookColors.length];
        ctx.fillRect(sx + 2 + b * bw, faceY + 1, Math.max(1, bw - 1), faceH - 2);
      }
    }

    ctx.fillStyle = "#A67242";
    ctx.fillRect(sx, sy, tileSize, capH);
    ctx.fillStyle = "#C6905A";
    ctx.fillRect(sx + seamLeft, sy + topTrim, tileSize - seamLeft - seamRight, capH - 2);
    // Brass corner nails
    ctx.fillStyle = "#FDE047";
    ctx.fillRect(sx + 2, sy + 2, 1, 1);
    ctx.fillRect(sx + tileSize - 3, sy + 2, 1, 1);
    ctx.fillStyle = "#3B220F";
    ctx.fillRect(sx, faceY - 1, tileSize, 2);
    return;
  }

  if (theme === "metal_hull") {
    // Armored sci-fi bulkhead with recessed top bevel, 4 rivets, and accent status strip
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(sx, faceY, tileSize, faceH);
    ctx.fillStyle = "#334155";
    ctx.fillRect(sx + 2, faceY + 2, tileSize - 4, Math.max(2, faceH - 4));

    ctx.fillStyle = "#475569";
    ctx.fillRect(sx, sy, tileSize, capH);
    ctx.fillStyle = "#64748B";
    ctx.fillRect(sx + seamLeft + 1, sy + topTrim + 1, tileSize - seamLeft - seamRight - 2, capH - 3);
    // 4 corner rivets
    ctx.fillStyle = "#CBD5E1";
    ctx.fillRect(sx + 2, sy + 2, 1, 1);
    ctx.fillRect(sx + tileSize - 3, sy + 2, 1, 1);
    ctx.fillRect(sx + 2, faceY - 3, 1, 1);
    ctx.fillRect(sx + tileSize - 3, faceY - 3, 1, 1);
    // Glowing accent cornice strip
    ctx.fillStyle = vp.accentLight || "#38BDF8";
    ctx.fillRect(sx + 2, faceY - 1, tileSize - 4, 2);
    return;
  }

  if (theme === "ice_crystal") {
    // Translucent glacier crystal block with white diagonal specular facets
    ctx.fillStyle = "#0284C7";
    ctx.fillRect(sx, faceY, tileSize, faceH);
    ctx.fillStyle = "#38BDF8";
    ctx.fillRect(sx + 2, faceY + 1, Math.floor(tileSize * 0.4), faceH - 3);

    ctx.fillStyle = "#BAE6FD";
    ctx.fillRect(sx, sy, tileSize, capH);
    ctx.fillStyle = "#E0F2FE";
    ctx.fillRect(sx + seamLeft, sy + topTrim, tileSize - seamLeft - seamRight, capH - 2);
    // Specular ice facet
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(sx + 3, sy + 2, 4, 2);
    ctx.fillRect(sx + 5, sy + 4, 3, 2);
    ctx.fillStyle = "#0369A1";
    ctx.fillRect(sx, faceY - 1, tileSize, 2);
    return;
  }

  if (theme === "desert_sandstone") {
    // Sun-baked sandstone with carved temple geometric trim
    ctx.fillStyle = "#785224";
    ctx.fillRect(sx, faceY, tileSize, faceH);
    ctx.fillStyle = "#9E7238";
    ctx.fillRect(sx + 1, faceY + 1, tileSize - 2, faceH - 2);
    ctx.fillStyle = "#FDE68A";
    ctx.fillRect(sx + 3, faceY + 2, 3, 2);
    ctx.fillRect(sx + tileSize - 6, faceY + 2, 3, 2);

    ctx.fillStyle = "#C99850";
    ctx.fillRect(sx, sy, tileSize, capH);
    ctx.fillStyle = "#E0B873";
    ctx.fillRect(sx + seamLeft, sy + topTrim, tileSize - seamLeft - seamRight, capH - 2);
    ctx.fillStyle = "#5C3D18";
    ctx.fillRect(sx, faceY - 1, tileSize, 2);
    return;
  }

  if (theme === "volcanic_rock") {
    // Dark jagged basalt with gently pulsing molten magma veins
    const magmaPulse = Math.floor(nowMs / 450) % 2 === 0;
    ctx.fillStyle = "#1F151D";
    ctx.fillRect(sx, faceY, tileSize, faceH);
    ctx.fillStyle = "#34242E";
    ctx.fillRect(sx, sy, tileSize, capH);
    ctx.fillStyle = "#4A3542";
    ctx.fillRect(sx + seamLeft, sy + topTrim, tileSize - seamLeft - seamRight, capH - 2);
    ctx.fillStyle = "#120B10";
    ctx.fillRect(sx, faceY - 1, tileSize, 2);

    ctx.fillStyle = magmaPulse ? "#F97316" : "#EA580C";
    ctx.fillRect(sx + 3, sy + 3, 4, 2);
    ctx.fillRect(sx + tileSize - 6, faceY + 2, 3, 3);
    if (hash % 2 === 0) {
      ctx.fillStyle = "#FDE047";
      ctx.fillRect(sx + 4, sy + 3, 2, 1);
    }
    return;
  }

  // candy_wafer
  ctx.fillStyle = "#B45309";
  ctx.fillRect(sx, faceY, tileSize, faceH);
  ctx.fillStyle = "#D97706";
  ctx.fillRect(sx + 2, faceY + 2, tileSize - 4, faceH - 3);
  ctx.fillStyle = "#F9A8D4";
  ctx.fillRect(sx, sy, tileSize, capH);
  ctx.fillStyle = "#FDF2F8";
  ctx.fillRect(sx + seamLeft, sy + topTrim, tileSize - seamLeft - seamRight, capH - 2);
  // Scalloped icing drips onto wafer facade
  ctx.fillStyle = "#F472B6";
  ctx.fillRect(sx + 2, faceY, 3, 2);
  ctx.fillRect(sx + tileSize - 5, faceY, 3, 2);
  ctx.fillStyle = "#38BDF8";
  ctx.fillRect(sx + 4, sy + 3, 2, 1);
  ctx.fillStyle = "#FACC15";
  ctx.fillRect(sx + tileSize - 6, sy + 4, 2, 1);
}

/**
 * Renders 16-bit top-down floor tiles.
 * - "puzzle": tactile beveled chamber grid for clear Sokoban step counting.
 * - "free": organic open-world ground without harsh checkerboard seams.
 * Never calls ctx.save() / ctx.restore().
 */
export function renderTopDownFloor16Bit(
  ctx: CanvasRenderingContext2D,
  opts: TopDownFloorRenderOpts
): void {
  const { sx, sy, tileSize, tx, ty, theme, vp, mode, wallAbove } = opts;
  const baseA = getFloorBaseColor(theme, vp);
  const baseB = shadeHex(baseA, mode === "puzzle" ? -0.07 : -0.04);
  const detailLight = shadeHex(baseA, 0.14);
  const detailDark = shadeHex(baseA, -0.18);
  const tileHash = (tx * 31 + ty * 17) & 7;

  if (mode === "puzzle") {
    const checker = (tx + ty) % 2 === 0;
    ctx.fillStyle = checker ? baseA : baseB;
    ctx.fillRect(sx, sy, tileSize, tileSize);
    // Subtle beveled chamber tile rim
    ctx.fillStyle = detailLight;
    ctx.fillRect(sx, sy, tileSize - 1, 1);
    ctx.fillRect(sx, sy, 1, tileSize - 1);
    ctx.fillStyle = detailDark;
    ctx.fillRect(sx, sy + tileSize - 1, tileSize, 1);
    ctx.fillRect(sx + tileSize - 1, sy, 1, tileSize);
  } else {
    // Organic continuous terrain (no harsh chess grid)
    const patch = (tx * 13 + ty * 29) % 5 === 0;
    ctx.fillStyle = patch ? baseB : baseA;
    ctx.fillRect(sx, sy, tileSize, tileSize);
  }

  // Theme-specific floor surface details
  if (theme === "forest_hedge") {
    if (tileHash < 3) {
      ctx.fillStyle = detailLight;
      ctx.fillRect(sx + 3 + tileHash * 2, sy + 4, 1, 2);
      ctx.fillRect(sx + 5 + tileHash * 2, sy + 5, 1, 2);
    } else if (tileHash === 6) {
      ctx.fillStyle = vp.accentLight;
      ctx.fillRect(sx + Math.floor(tileSize * 0.6), sy + Math.floor(tileSize * 0.6), 2, 2);
    }
  } else if (theme === "metal_hull") {
    ctx.fillStyle = detailLight;
    ctx.fillRect(sx + 2, sy + 2, 1, 1);
    ctx.fillRect(sx + tileSize - 3, sy + tileSize - 3, 1, 1);
    if (tileHash === 0) {
      ctx.fillStyle = detailDark;
      ctx.fillRect(sx + 4, sy + Math.floor(tileSize / 2), tileSize - 8, 1);
    }
  } else if (theme === "wood_shelf") {
    ctx.fillStyle = detailDark;
    ctx.fillRect(sx, sy + Math.floor(tileSize / 2), tileSize, 1);
    if (tileHash % 2 === 0) {
      ctx.fillStyle = detailLight;
      ctx.fillRect(sx + 4, sy + 3, 5, 1);
    }
  } else if (theme === "desert_sandstone") {
    if (tileHash < 4) {
      ctx.fillStyle = detailLight;
      ctx.fillRect(sx + 3, sy + 4 + tileHash * 2, Math.max(4, Math.floor(tileSize * 0.4)), 1);
    }
  } else if (theme === "ice_crystal") {
    if (tileHash < 3) {
      ctx.fillStyle = "#BAE6FD";
      ctx.fillRect(sx + 4 + tileHash * 2, sy + 4, 3, 1);
      ctx.fillRect(sx + 3 + tileHash * 2, sy + 5, 2, 1);
    }
  } else if (theme === "volcanic_rock") {
    if (tileHash < 3) {
      ctx.fillStyle = tileHash === 0 ? "#F97316" : detailDark;
      ctx.fillRect(sx + 5, sy + 7, 3, 1);
    }
  } else if (theme === "candy_wafer") {
    if (tileHash < 3) {
      ctx.fillStyle = tileHash === 0 ? "#F472B6" : "#7DD3FC";
      ctx.fillRect(sx + 4 + tileHash * 3, sy + 5, 2, 1);
    }
  } else if (tileHash < 3) {
    ctx.fillStyle = detailLight;
    ctx.fillRect(sx + 3, sy + 3, 2, 2);
  }

  // 2px drop shadow below walls
  if (wallAbove) {
    ctx.fillStyle = "rgba(10, 14, 22, 0.34)";
    ctx.fillRect(sx, sy, tileSize, 2);
  }
}
