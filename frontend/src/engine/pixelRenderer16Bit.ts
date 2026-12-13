import type {
  BiomeType,
  GameDefinition,
  HazardStyleType,
  LevelDef,
  PlatformTile,
  PropStyleType,
  ResolvedVisualStyle,
  SwitchDef,
  TileStyleType,
  WeatherType,
  WindZoneDef,
} from "@kids-game/shared";
import type { VisualPalette } from "./paletteShade.ts";
import { renderLevelTransition16Bit } from "./levelTransition.ts";
import { renderStoryIntroCard16Bit } from "./storyIntroCard.ts";
import { renderVictoryScreen16Bit } from "./victoryScreen.ts";
import {
  drawPixelSprite,
  HUD_BOSS_MATRIX,
  HUD_COIN_MATRIX,
  HUD_KEY_MATRIX,
} from "./pixelSprites.ts";

export const RENDER_W = 320;
export const RENDER_H = 240;

/**
 * Stepped 16-bit pixel glow (no blur/gradient AI-slop), reusable across genres.
 */
export function renderPixelGlow16Bit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha = 0.22
): void {
  const r1 = Math.max(4, Math.round(radius));
  const r2 = Math.max(3, Math.round(radius * 0.65));
  const r3 = Math.max(2, Math.round(radius * 0.35));
  const cx = Math.round(x);
  const cy = Math.round(y);
  const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;

  ctx.fillStyle = color;

  ctx.globalAlpha = prevAlpha * alpha * 0.45;
  ctx.fillRect(cx - r1, cy - r1 + 2, r1 * 2, r1 * 2 - 4);
  ctx.fillRect(cx - r1 + 2, cy - r1, r1 * 2 - 4, r1 * 2);

  ctx.globalAlpha = prevAlpha * alpha * 0.7;
  ctx.fillRect(cx - r2, cy - r2 + 1, r2 * 2, r2 * 2 - 2);
  ctx.fillRect(cx - r2 + 1, cy - r2, r2 * 2 - 2, r2 * 2);

  ctx.globalAlpha = prevAlpha * alpha;
  ctx.fillRect(cx - r3, cy - r3, r3 * 2, r3 * 2);

  ctx.globalAlpha = prevAlpha;
}

export interface HudRenderState {
  score: number;
  coinsCollected: number;
  totalGameCoins?: number;
  elapsed: number;
  winElapsed?: number;
  levelIndex: number;
  totalLevels: number;
  keysCollected: number;
  totalKeys: number;
  shieldActive: boolean;
  superJumpT: number;
  magnetT: number;
  speedT: number;
  toastText: string;
  toastT: number;
  won: boolean;
  introCardActive?: boolean;
  introCardElapsed?: number;
  levelTransitionT: number;
  levelRevealT?: number;
  levelBannerT?: number;
  heroScreenX?: number;
  heroScreenY?: number;
  levelCoinsGotCount?: number;
  levelCoinsTotal?: number;
  boss: {
    alive: boolean;
    hp: number;
    maxHp: number;
    ghostHp?: number;
  } | null;
  coinBounceT?: number;
  keyBounceT?: number;
}

function wrapParallaxX(
  baseX: number,
  shift: number,
  span: number,
  marginLeft: number
): number {
  return (((baseX - shift) % span) + span) % span - marginLeft;
}

export function renderSkyAndParallax16Bit(
  ctx: CanvasRenderingContext2D,
  vs: ResolvedVisualStyle,
  vp: VisualPalette,
  cx: number,
  cy: number,
  nowMs: number
): void {
  const { backdrop, bgMotif } = vs;
  const t = nowMs / 1000;
  const farShift = Math.floor(cx * 0.25);
  const midShift = Math.floor(cx * 0.52);

  // 1. Backdrop layer (3-band sky or interior wall / cave)
  if (backdrop === "indoor_wall") {
    // Interior wall: upper plaster wall, subtle vertical panel seams, chair rail & wainscot
    ctx.fillStyle = vp.skyTop;
    ctx.fillRect(0, 0, RENDER_W, 18);
    ctx.fillStyle = vp.skyMid;
    ctx.fillRect(0, 18, RENDER_W, RENDER_H - 64);
    // Subtle vertical wallpaper seams
    ctx.fillStyle = "rgba(0,0,0,0.08)";
    const seamShift = Math.floor(cx * 0.35);
    for (let i = 0; i < 9; i += 1) {
      const sx = ((i * 44 - seamShift) % 396 + 396) % 396 - 16;
      ctx.fillRect(sx, 18, 2, RENDER_H - 64);
    }
    // Wainscot rail & lower paneling
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(0, RENDER_H - 48, RENDER_W, 3);
    ctx.fillStyle = vp.skyBottom;
    ctx.fillRect(0, RENDER_H - 45, RENDER_W, 45);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    for (let i = 0; i < 12; i += 1) {
      const wx = wrapParallaxX(i * 32, seamShift, 384, 32);
      ctx.fillRect(wx + 4, RENDER_H - 40, 24, 34);
    }
  } else {
    ctx.fillStyle = vp.skyTop;
    ctx.fillRect(0, 0, RENDER_W, 82);
    ctx.fillStyle = vp.skyMid;
    ctx.fillRect(0, 82, RENDER_W, 82);
    ctx.fillStyle = vp.skyBottom;
    ctx.fillRect(0, 164, RENDER_W, RENDER_H - 164);

    // Dither strips
    ctx.fillStyle = vp.skyMid;
    for (let x = 0; x < RENDER_W; x += 4) {
      ctx.fillRect(x, 78, 2, 2);
      ctx.fillRect(x + 2, 80, 2, 2);
    }
    ctx.fillStyle = vp.skyBottom;
    for (let x = 0; x < RENDER_W; x += 4) {
      ctx.fillRect(x, 160, 2, 2);
      ctx.fillRect(x + 2, 162, 2, 2);
    }
  }

  // 2. Celestial body / atmospheric accent (never in indoor_wall)
  if (backdrop === "space") {
    const px = wrapParallaxX(236, Math.floor(cx * 0.14), 400, 40);
    ctx.fillStyle = vp.celestial;
    ctx.fillRect(px, 26, 28, 28);
    ctx.fillStyle = vp.skyMid;
    ctx.fillRect(px + 4, 32, 6, 4);
    ctx.fillRect(px + 16, 42, 7, 5);
    ctx.fillStyle = vp.accent;
    ctx.fillRect(px - 10, 38, 48, 4);
    ctx.fillStyle = vp.accentLight;
    ctx.fillRect(px - 6, 37, 40, 2);

    const mx = ((68 - Math.floor(cx * 0.08)) % 360 + 360) % 360 - 20;
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(mx, 64, 12, 12);
  } else if (backdrop === "sky_night") {
    // Crescent moon + faint static stars
    const mx = ((248 - Math.floor(cx * 0.1)) % 360 + 360) % 360 - 20;
    ctx.fillStyle = vp.celestial;
    ctx.fillRect(mx, 22, 20, 20);
    ctx.fillStyle = vp.skyTop;
    ctx.fillRect(mx + 6, 20, 16, 16);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    for (let i = 0; i < 14; i += 1) {
      const sx = (i * 47 + 19) % RENDER_W;
      const sy = 10 + ((i * 23) % 72);
      ctx.fillRect(sx, sy, 2, 2);
    }
  } else if (backdrop === "cave") {
    // Ceiling stalactites + volcanic horizon glow
    ctx.fillStyle = vp.platOutline;
    for (let i = 0; i < 10; i += 1) {
      const sx = ((i * 38 - farShift) % 380 + 380) % 380 - 14;
      const sh = 12 + (i % 3) * 8;
      ctx.fillRect(sx, 0, 12, sh);
      ctx.fillRect(sx + 3, sh, 6, 6);
    }
    ctx.fillStyle = "rgba(240, 110, 48, 0.16)";
    ctx.fillRect(0, 176, RENDER_W, 64);
    ctx.fillStyle = "rgba(255, 168, 70, 0.14)";
    ctx.fillRect(0, 204, RENDER_W, 36);
  } else if (backdrop === "underwater") {
    ctx.fillStyle = "rgba(180, 245, 245, 0.11)";
    for (let i = 0; i < 5; i += 1) {
      const rx = wrapParallaxX(
        i * 88 + 20,
        Math.floor(cx * 0.18 + Math.sin(t + i) * 4),
        440,
        40
      );
      for (let step = 0; step < 8; step += 1) {
        ctx.fillRect(rx + step * 3, step * 22, 14, 22);
      }
    }
  } else if (backdrop === "sky_sunset") {
    // Low warm horizon sun + sunset band
    const sx = wrapParallaxX(220, Math.floor(cx * 0.08), 380, 32);
    ctx.fillStyle = "rgba(255, 196, 120, 0.22)";
    ctx.fillRect(sx - 6, 86, 36, 36);
    ctx.fillStyle = vp.celestial;
    ctx.fillRect(sx, 92, 24, 24);
  } else if (backdrop === "sky_day") {
    const sx = wrapParallaxX(254, Math.floor(cx * 0.08), 380, 32);
    ctx.fillStyle = "rgba(255, 248, 210, 0.18)";
    ctx.fillRect(sx - 4, 18, 28, 28);
    ctx.fillStyle = vp.celestial;
    ctx.fillRect(sx, 22, 20, 20);
  }

  // 3. Layer 1 & Layer 2: Modular 2-layer parallax by bgMotif (with 16-bit 2-tone rim shading)
  if (bgMotif === "trees") {
    for (let i = 0; i < 6; i += 1) {
      const hx = wrapParallaxX(i * 68, farShift, 408, 64);
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(hx, RENDER_H - 58, 62, 58);
      ctx.fillRect(hx + 8, RENDER_H - 70, 46, 12);
      ctx.fillRect(hx + 18, RENDER_H - 78, 26, 8);
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(hx + 18, RENDER_H - 78, 26, 2);
      ctx.fillRect(hx + 8, RENDER_H - 70, 10, 2);
    }
    for (let i = 0; i < 9; i += 1) {
      const tx = ((i * 44 - midShift) % 396 + 396) % 396 - 28;
      ctx.fillStyle = vp.parallaxMid;
      ctx.fillRect(tx + 9, RENDER_H - 42, 6, 42);
      ctx.fillRect(tx, RENDER_H - 40, 24, 16);
      ctx.fillRect(tx + 4, RENDER_H - 54, 16, 14);
      ctx.fillRect(tx + 8, RENDER_H - 64, 8, 10);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(tx + 8, RENDER_H - 64, 2, 10);
      ctx.fillRect(tx + 4, RENDER_H - 54, 2, 14);
      ctx.fillRect(tx, RENDER_H - 40, 2, 16);
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      ctx.fillRect(tx + 21, RENDER_H - 40, 3, 16);
      ctx.fillRect(tx + 17, RENDER_H - 54, 3, 14);
    }
  } else if (bgMotif === "mountains") {
    for (let i = 0; i < 6; i += 1) {
      const mx = wrapParallaxX(i * 64, farShift, 384, 56);
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(mx, RENDER_H - 52, 52, 52);
      ctx.fillRect(mx + 8, RENDER_H - 74, 36, 22);
      ctx.fillRect(mx + 16, RENDER_H - 92, 20, 18);
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(mx + 8, RENDER_H - 74, 4, 22);
      ctx.fillRect(mx, RENDER_H - 52, 4, 52);
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      ctx.fillRect(mx + 38, RENDER_H - 74, 6, 22);
      ctx.fillRect(mx + 44, RENDER_H - 52, 8, 52);
      ctx.fillStyle = vp.platTopLight;
      ctx.fillRect(mx + 16, RENDER_H - 92, 20, 10);
      ctx.fillRect(mx + 12, RENDER_H - 82, 28, 6);
    }
    for (let i = 0; i < 9; i += 1) {
      const tx = ((i * 44 - midShift) % 396 + 396) % 396 - 28;
      ctx.fillStyle = vp.parallaxMid;
      ctx.fillRect(tx + 9, RENDER_H - 42, 6, 42);
      ctx.fillRect(tx, RENDER_H - 40, 24, 16);
      ctx.fillRect(tx + 4, RENDER_H - 54, 16, 14);
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(tx + 4, RENDER_H - 54, 2, 14);
      ctx.fillRect(tx, RENDER_H - 40, 2, 16);
    }
  } else if (bgMotif === "city") {
    // Far skyline
    for (let i = 0; i < 8; i += 1) {
      const bx = wrapParallaxX(i * 48, farShift, 384, 40);
      const bh = 62 + (i % 3) * 24;
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(bx, RENDER_H - bh, 36, bh);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(bx, RENDER_H - bh, 36, 2);
      ctx.fillStyle = vp.accent;
      for (let wy = RENDER_H - bh + 10; wy < RENDER_H - 22; wy += 16) {
        ctx.fillRect(bx + 7, wy, 6, 8);
        ctx.fillRect(bx + 21, wy, 6, 8);
      }
    }
    // Midground buildings
    for (let i = 0; i < 6; i += 1) {
      const bx = wrapParallaxX(i * 64, midShift, 384, 48);
      const bh = 42 + (i % 2) * 18;
      ctx.fillStyle = vp.parallaxMid;
      ctx.fillRect(bx, RENDER_H - bh, 46, bh);
      ctx.fillStyle = vp.platTopLight;
      ctx.fillRect(bx, RENDER_H - bh, 46, 3);
      ctx.fillStyle = "rgba(0,0,0,0.15)";
      ctx.fillRect(bx + 42, RENDER_H - bh + 3, 4, bh - 3);
    }
  } else if (bgMotif === "castle") {
    for (let i = 0; i < 7; i += 1) {
      const tx = ((i * 58 - farShift) % 406 + 406) % 406 - 36;
      const h = i % 2 === 0 ? 86 : 64;
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(tx, RENDER_H - h, 34, h);
      ctx.fillRect(tx, RENDER_H - h - 8, 9, 8);
      ctx.fillRect(tx + 25, RENDER_H - h - 8, 9, 8);
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(tx, RENDER_H - h - 8, 9, 2);
      ctx.fillRect(tx + 25, RENDER_H - h - 8, 9, 2);
      ctx.fillRect(tx, RENDER_H - h, 2, h);
      ctx.fillStyle = vp.accent;
      ctx.fillRect(tx + 14, RENDER_H - h + 16, 6, 8);
    }
    for (let i = 0; i < 7; i += 1) {
      const px = ((i * 58 - midShift) % 406 + 406) % 406 - 24;
      ctx.fillStyle = vp.parallaxMid;
      ctx.fillRect(px, RENDER_H - 48, 14, 48);
      ctx.fillStyle = vp.accent;
      ctx.fillRect(px + 4, RENDER_H - 52, 6, 4);
    }
  } else if (bgMotif === "chalkboard_windows") {
    // Far layer: school windows & green chalkboards on wall
    for (let i = 0; i < 4; i += 1) {
      const bx = wrapParallaxX(i * 116, farShift, 464, 80);
      if (i % 2 === 0) {
        // Classroom chalkboard
        ctx.fillStyle = "#5C3D28";
        ctx.fillRect(bx, 56, 76, 44);
        ctx.fillStyle = "#24543B";
        ctx.fillRect(bx + 4, 60, 68, 34);
        // Chalk scribbles & ledge
        ctx.fillStyle = "#E8F0E8";
        ctx.fillRect(bx + 12, 70, 22, 2);
        ctx.fillRect(bx + 16, 78, 34, 2);
        ctx.fillRect(bx + 46, 68, 14, 2);
        ctx.fillStyle = "#D4A373";
        ctx.fillRect(bx + 2, 96, 72, 4);
      } else {
        // Sunlit classroom window
        ctx.fillStyle = vp.platOutline;
        ctx.fillRect(bx + 10, 50, 44, 52);
        ctx.fillStyle = "#B8E6FA";
        ctx.fillRect(bx + 13, 53, 38, 46);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(bx + 31, 53, 2, 46);
        ctx.fillRect(bx + 13, 75, 38, 2);
      }
    }
    // Mid layer: school lockers along lower wall
    for (let i = 0; i < 8; i += 1) {
      const lx = ((i * 52 - midShift) % 416 + 416) % 416 - 24;
      ctx.fillStyle = vp.parallaxMid;
      ctx.fillRect(lx, RENDER_H - 64, 20, 64);
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(lx + 4, RENDER_H - 58, 12, 4);
      ctx.fillRect(lx + 4, RENDER_H - 52, 12, 2);
      ctx.fillStyle = vp.accentLight;
      ctx.fillRect(lx + 15, RENDER_H - 36, 2, 4);
    }
  } else if (bgMotif === "bookshelves") {
    // Tall library bookshelves with colorful pixel book spines
    const spineColors = [vp.accent, "#C9524A", "#4C8AC9", "#55A65A", "#D9A84E"];
    for (let i = 0; i < 5; i += 1) {
      const sx = wrapParallaxX(i * 84, farShift, 420, 60);
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(sx, 48, 56, RENDER_H - 48);
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(sx + 4, 54, 48, RENDER_H - 62);
      for (let shelf = 0; shelf < 3; shelf += 1) {
        const sy = 68 + shelf * 36;
        for (let b = 0; b < 6; b += 1) {
          ctx.fillStyle = spineColors[(i + shelf + b) % spineColors.length];
          ctx.fillRect(sx + 6 + b * 7, sy - 14, 5, 14);
        }
        ctx.fillStyle = vp.parallaxMid;
        ctx.fillRect(sx + 2, sy, 52, 4);
      }
    }
  } else if (bgMotif === "lab_monitors") {
    // Wall-mounted monitors & blinking lab indicators
    for (let i = 0; i < 5; i += 1) {
      const mx = wrapParallaxX(i * 88, farShift, 440, 52);
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(mx, 56, 48, 36);
      ctx.fillStyle = "#142634";
      ctx.fillRect(mx + 3, 59, 42, 30);
      const blink = Math.floor(t * 3 + i) % 2 === 0;
      ctx.fillStyle = blink ? "#4CE0B3" : "#329E80";
      ctx.fillRect(mx + 7, 72, 10, 2);
      ctx.fillRect(mx + 17, 66, 6, 8);
      ctx.fillRect(mx + 23, 72, 16, 2);
      ctx.fillStyle = vp.accent;
      ctx.fillRect(mx + 6, 83, 4, 3);
    }
    // Midground server racks / pipes
    for (let i = 0; i < 7; i += 1) {
      const px = ((i * 58 - midShift) % 406 + 406) % 406 - 24;
      ctx.fillStyle = vp.parallaxMid;
      ctx.fillRect(px, RENDER_H - 58, 18, 58);
      ctx.fillStyle = Math.floor(t * 2 + i) % 2 === 0 ? "#50E3C2" : vp.accent;
      ctx.fillRect(px + 4, RENDER_H - 50, 4, 3);
    }
  } else if (bgMotif === "candy_hills") {
    // Pastel rounded candy hills & giant candy canes
    for (let i = 0; i < 5; i += 1) {
      const hx = wrapParallaxX(i * 80, farShift, 400, 68);
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(hx, RENDER_H - 60, 64, 60);
      ctx.fillRect(hx + 10, RENDER_H - 76, 44, 16);
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fillRect(hx + 10, RENDER_H - 76, 44, 2);
      ctx.fillStyle = vp.accentLight;
      ctx.fillRect(hx + 22, RENDER_H - 76, 20, 6);
    }
    for (let i = 0; i < 7; i += 1) {
      const cxPos = ((i * 56 - midShift) % 392 + 392) % 392 - 20;
      ctx.fillStyle = "#FFF4F7";
      ctx.fillRect(cxPos, RENDER_H - 48, 8, 48);
      ctx.fillRect(cxPos, RENDER_H - 54, 16, 6);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(cxPos + 1, RENDER_H - 52, 2, 44);
      ctx.fillStyle = vp.accent;
      ctx.fillRect(cxPos, RENDER_H - 42, 8, 6);
      ctx.fillRect(cxPos, RENDER_H - 26, 8, 6);
    }
  } else if (bgMotif === "coral") {
    for (let i = 0; i < 6; i += 1) {
      const rx = wrapParallaxX(i * 66, farShift, 396, 44);
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(rx, RENDER_H - 70, 14, 70);
      ctx.fillRect(rx + 26, RENDER_H - 58, 14, 58);
      ctx.fillRect(rx, RENDER_H - 74, 40, 10);
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(rx, RENDER_H - 74, 40, 2);
    }
    for (let i = 0; i < 10; i += 1) {
      const kx = ((i * 38 - midShift) % 380 + 380) % 380 - 16;
      const sway = Math.round(Math.sin(t * 2 + i) * 2);
      ctx.fillStyle = vp.parallaxMid;
      ctx.fillRect(kx, RENDER_H - 40, 5, 40);
      ctx.fillRect(kx + sway, RENDER_H - 56, 5, 18);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(kx + sway, RENDER_H - 56, 2, 16);
    }
  } else if (bgMotif === "volcano") {
    for (let i = 0; i < 5; i += 1) {
      const vx = wrapParallaxX(i * 94, farShift, 470, 68);
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(vx, RENDER_H - 54, 66, 54);
      ctx.fillRect(vx + 12, RENDER_H - 82, 42, 28);
      ctx.fillStyle = "rgba(255,190,110,0.16)";
      ctx.fillRect(vx + 12, RENDER_H - 82, 42, 2);
      ctx.fillStyle = vp.hazard;
      ctx.fillRect(vx + 24, RENDER_H - 82, 18, 6);
    }
    for (let i = 0; i < 7; i += 1) {
      const px = ((i * 58 - midShift) % 406 + 406) % 406 - 24;
      ctx.fillStyle = vp.parallaxMid;
      ctx.fillRect(px, RENDER_H - 48, 14, 48);
      ctx.fillStyle = vp.accent;
      ctx.fillRect(px + 4, RENDER_H - 52, 6, 4);
    }
  } else if (bgMotif === "clouds") {
    for (let i = 0; i < 5; i += 1) {
      const ix = wrapParallaxX(i * 80, farShift, 400, 56);
      const iy = 86 + (i % 2) * 30;
      ctx.fillStyle = "rgba(255,255,255,0.26)";
      ctx.fillRect(ix, iy, 52, 12);
      ctx.fillRect(ix + 10, iy - 8, 32, 8);
      ctx.fillStyle = "rgba(255,255,255,0.42)";
      ctx.fillRect(ix + 10, iy - 8, 32, 2);
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.fillRect(ix + 2, iy + 10, 48, 2);
    }
    for (let i = 0; i < 5; i += 1) {
      const sx = wrapParallaxX(i * 76, midShift, 380, 44);
      const sy = 150 + (i % 2) * 26;
      ctx.fillStyle = "rgba(255,255,255,0.32)";
      ctx.fillRect(sx, sy, 40, 10);
      ctx.fillRect(sx + 8, sy - 6, 24, 6);
      ctx.fillStyle = "rgba(255,255,255,0.48)";
      ctx.fillRect(sx + 8, sy - 6, 24, 2);
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.fillRect(sx + 2, sy + 8, 36, 2);
    }
  } else {
    // stars: asteroids & satellites
    for (let i = 0; i < 7; i += 1) {
      const ax = ((i * 58 - farShift) % 406 + 406) % 406 - 24;
      const ay = ((i * 41 - Math.floor(cy * 0.35)) % RENDER_H + RENDER_H) % RENDER_H;
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(ax, ay, 14, 10);
      ctx.fillRect(ax + 3, ay - 2, 8, 14);
    }
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    for (let i = 0; i < 8; i += 1) {
      const sx = ((i * 48 - midShift) % 384 + 384) % 384 - 20;
      const sy = ((i * 37 - Math.floor(cy * 0.5)) % RENDER_H + RENDER_H) % RENDER_H;
      ctx.fillRect(sx, sy, 8, 6);
    }
  }

  // 4. Atmospheric depth haze separating parallax from gameplay layer
  const darkBackdrop =
    backdrop === "space" ||
    backdrop === "cave" ||
    backdrop === "sky_night" ||
    backdrop === "indoor_wall";
  ctx.fillStyle = darkBackdrop ? "rgba(12, 18, 28, 0.16)" : "rgba(246, 250, 255, 0.12)";
  ctx.fillRect(0, 128, RENDER_W, 36);
  ctx.fillStyle = darkBackdrop ? "rgba(12, 18, 28, 0.22)" : "rgba(246, 250, 255, 0.16)";
  ctx.fillRect(0, 164, RENDER_W, RENDER_H - 164);

  // 5. Subtle background ambient life (3-5 small details, strictly below gameplay layer)
  renderAmbientLife16Bit(ctx, vs, cx, nowMs);
}

/**
 * Restrained 16-bit background ambient details (fireflies, torch embers, bubbles, rare shooting stars).
 * Strictly avoids ctx.save() / ctx.restore().
 */
export function renderAmbientLife16Bit(
  ctx: CanvasRenderingContext2D,
  vs: ResolvedVisualStyle,
  cx: number,
  nowMs: number
): void {
  const t = nowMs / 1000;
  const shift = Math.floor(cx * 0.4);
  const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;

  if (vs.backdrop === "underwater") {
    for (let i = 0; i < 4; i += 1) {
      const bx = ((i * 78 + 34 - shift + Math.sin(t * 1.4 + i * 2) * 5) % RENDER_W + RENDER_W) % RENDER_W;
      const by = RENDER_H - (((t * (14 + (i % 2) * 6) + i * 58) % (RENDER_H - 18)) + 8);
      const size = i % 2 === 0 ? 3 : 2;
      ctx.globalAlpha = prevAlpha * 0.36;
      ctx.fillStyle = "#D8FAFF";
      ctx.fillRect(Math.round(bx), Math.round(by), size, size);
      ctx.globalAlpha = prevAlpha * 0.65;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(Math.round(bx), Math.round(by), 1, 1);
    }
  } else if (vs.backdrop === "space" || vs.backdrop === "sky_night") {
    // 1-2 rare shooting stars streaking diagonally across the upper sky
    for (let i = 0; i < 2; i += 1) {
      const cycle = 6.5 + i * 3.1;
      const phase = (t + i * 3.7) % cycle;
      if (phase < 0.55) {
        const p = phase / 0.55;
        const startX = i === 0 ? 60 : 185;
        const startY = i === 0 ? 18 : 26;
        const sx = Math.round(startX + p * 92);
        const sy = Math.round(startY + p * 38);
        const fade = Math.sin(p * Math.PI);
        ctx.globalAlpha = prevAlpha * (0.28 * fade);
        ctx.fillStyle = "#FFF9E6";
        ctx.fillRect(sx - 6, sy - 3, 2, 1);
        ctx.fillRect(sx - 4, sy - 2, 2, 1);
        ctx.globalAlpha = prevAlpha * (0.65 * fade);
        ctx.fillRect(sx - 2, sy - 1, 2, 1);
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  } else if (vs.backdrop === "cave" || vs.propStyle === "torches") {
    // Subtle flickering embers/sparks rising from background torches
    for (let i = 0; i < 4; i += 1) {
      const baseX = ((i * 82 + 28 - shift) % RENDER_W + RENDER_W) % RENDER_W;
      const driftX = Math.sin(t * 2.2 + i * 1.9) * 3;
      const cycleY = (t * (16 + (i % 2) * 5) + i * 41) % 72;
      const ey = 178 - cycleY;
      const fade = 1 - cycleY / 72;
      ctx.globalAlpha = prevAlpha * (0.45 * fade);
      ctx.fillStyle = i % 2 === 0 ? "#FFB347" : "#FFE066";
      ctx.fillRect(Math.round(baseX + driftX), Math.round(ey), 2, 2);
    }
  } else if (vs.bgMotif === "trees" || vs.bgMotif === "candy_hills") {
    // 4 gentle fireflies / drifting leaves in forest & meadow backgrounds
    for (let i = 0; i < 4; i += 1) {
      const fx = ((i * 74 + 42 - shift + Math.sin(t * 0.9 + i * 1.7) * 10) % RENDER_W + RENDER_W) % RENDER_W;
      const fy = 112 + (i % 3) * 26 + Math.cos(t * 1.3 + i * 2.3) * 6;
      const pulse = 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(t * 3.1 + i * 2.1));
      ctx.globalAlpha = prevAlpha * pulse;
      ctx.fillStyle = i % 2 === 0 ? "#F6E27F" : "#A6DF8C";
      ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
    }
  }

  ctx.globalAlpha = prevAlpha;
}

export function renderWeather16Bit(
  ctx: CanvasRenderingContext2D,
  weather: WeatherType,
  vs: ResolvedVisualStyle,
  cx: number,
  cy: number,
  nowMs: number
): void {
  if (weather === "none") return;
  // Suppress outdoor weather inside buildings
  if (
    vs.backdrop === "indoor_wall" &&
    (weather === "clouds" || weather === "rain" || weather === "snow")
  ) {
    return;
  }
  const t = nowMs / 1000;

  if (weather === "stars") {
    for (let i = 0; i < 24; i += 1) {
      const sx = (i * 53 + 17) % RENDER_W;
      const sy = ((i * 71 - Math.floor(cy * 0.4)) % RENDER_H + RENDER_H) % RENDER_H;
      const phase = Math.floor(t * 2.5 + i) % 4;
      ctx.fillStyle = phase === 0 ? "rgba(255,255,255,0.85)" : "rgba(220,235,255,0.45)";
      if (phase === 0 && vs.backdrop !== "indoor_wall") {
        ctx.fillRect(sx - 1, sy, 4, 2);
        ctx.fillRect(sx, sy - 1, 2, 4);
      } else {
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  } else if (weather === "clouds") {
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    for (let i = 0; i < 4; i += 1) {
      const x = (((i * 96 + 22 - Math.floor(cx * 0.4 + t * 9)) % 384) + 384) % 384 - 44;
      const y = 20 + i * 18;
      ctx.fillRect(x, y, 42, 10);
      ctx.fillRect(x + 8, y - 6, 24, 6);
    }
  } else if (weather === "snow") {
    ctx.fillStyle = "rgba(244,252,255,0.85)";
    for (let i = 0; i < 28; i += 1) {
      const sx = (((i * 31 + Math.sin(t + i) * 14 - cx * 0.3) % RENDER_W) + RENDER_W) % RENDER_W;
      const sy = (((i * 27 + t * (28 + (i % 3) * 10)) % RENDER_H) + RENDER_H) % RENDER_H;
      const sz = i % 4 === 0 ? 3 : 2;
      ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
    }
  } else if (weather === "rain") {
    ctx.fillStyle = "rgba(175,230,250,0.58)";
    for (let i = 0; i < 30; i += 1) {
      const rx = (((i * 27 - t * 52 - cx * 0.35) % RENDER_W) + RENDER_W) % RENDER_W;
      const ry = (((i * 39 + t * 175) % RENDER_H) + RENDER_H) % RENDER_H;
      ctx.fillRect(Math.round(rx), Math.round(ry), 2, 7);
    }
  } else if (weather === "embers") {
    for (let i = 0; i < 22; i += 1) {
      ctx.fillStyle =
        vs.backdrop === "indoor_wall"
          ? "rgba(255,244,200,0.42)"
          : i % 2 === 0
            ? "rgba(248,178,66,0.86)"
            : "rgba(232,90,48,0.78)";
      const ex = (((i * 37 + Math.sin(t * 2.2 + i) * 10 - cx * 0.35) % RENDER_W) + RENDER_W) % RENDER_W;
      const ey = (((RENDER_H - ((i * 29 + t * (32 + (i % 4) * 9)) % RENDER_H)) % RENDER_H) + RENDER_H) % RENDER_H;
      ctx.fillRect(Math.round(ex), Math.round(ey), 2, 2);
    }
  }
}

function renderPlatformDecor16Bit(
  ctx: CanvasRenderingContext2D,
  p: PlatformTile,
  px: number,
  py: number,
  pw: number,
  propStyle: PropStyleType,
  weather: WeatherType,
  vp: VisualPalette,
  nowMs: number,
  occupiedPoints?: Array<{ x: number; y: number }>
): void {
  // Only place decor on wide solid ground blocks so narrow/floating ledges remain clean
  if (propStyle === "none" || p.kind !== "solid" || p.h < 14 || pw < 92) return;
  const seed = Math.abs(Math.round(p.x * 7 + p.y * 13));
  const t = nowMs / 1000;
  const isBlockedByItem = (worldX: number, worldY: number): boolean => {
    if (!occupiedPoints || occupiedPoints.length === 0) return false;
    return occupiedPoints.some(
      (pt) => Math.abs(pt.x - worldX) < 12 && Math.abs(pt.y - worldY) < 14
    );
  };

  if (propStyle === "flowers") {
    for (let offset = 10; offset < pw - 16; offset += 28) {
      if (isBlockedByItem(p.x + offset * 0.5, p.y - 4)) continue;
      const gx = px + offset;
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(gx - 1, py - 5, 7, 5);
      ctx.fillStyle = vp.decorPrimary;
      ctx.fillRect(gx, py - 4, 2, 4);
      ctx.fillRect(gx + 3, py - 3, 2, 3);
      if ((seed + offset) % 56 === 0) {
        ctx.fillStyle = vp.decorAccent;
        ctx.fillRect(gx + 1, py - 6, 3, 2);
      }
    }
  } else if (propStyle === "books_chalk") {
    if (isBlockedByItem(p.x + 7, p.y - 6)) return;
    // Neat stack of 2-3 books + pencil near left edge
    const bx = px + 10;
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(bx - 1, py - 9, 14, 9);
    ctx.fillStyle = "#4C8AC9";
    ctx.fillRect(bx, py - 4, 12, 4);
    ctx.fillStyle = "#E8EEF4";
    ctx.fillRect(bx + 1, py - 3, 10, 2);
    ctx.fillStyle = "#C9524A";
    ctx.fillRect(bx + 1, py - 8, 10, 4);
    ctx.fillStyle = "#F5D061";
    ctx.fillRect(bx + 2, py - 7, 8, 2);
  } else if (propStyle === "lamps") {
    if (isBlockedByItem(p.x + 6, p.y - 6)) return;
    // Cozy lamp post near left edge
    const lx = px + 10;
    renderPixelGlow16Bit(ctx, lx + 2, py - 10, 10, "#FFE58F", 0.22);
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(lx - 1, py - 12, 6, 12);
    ctx.fillStyle = "#4E5A68";
    ctx.fillRect(lx + 1, py - 8, 2, 8);
    ctx.fillStyle = "#FFE58F";
    ctx.fillRect(lx - 1, py - 12, 6, 4);
    ctx.fillStyle = "#FFF8D6";
    ctx.fillRect(lx, py - 11, 4, 2);
  } else if (propStyle === "torches") {
    // Stone torch sconce near left edge on wide ground (skip when raining)
    if (pw >= 112 && weather !== "rain" && seed % 2 === 0 && !isBlockedByItem(p.x + 6, p.y - 6)) {
      const tx = px + 10;
      const flicker = Math.floor(t * 8 + seed) % 2 === 0;
      renderPixelGlow16Bit(ctx, tx + 2, py - 9, flicker ? 11 : 9, "#F2C94C", 0.24);
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(tx - 1, py - 10, 6, 10);
      ctx.fillStyle = "#5A6470";
      ctx.fillRect(tx, py - 6, 4, 6);
      ctx.fillStyle = "#3E4650";
      ctx.fillRect(tx + 1, py - 5, 2, 5);
      ctx.fillStyle = "#F2C94C";
      ctx.fillRect(tx - 1, py - 10, 6, 4);
      ctx.fillStyle = flicker ? "#FFF5C8" : "#E89B38";
      ctx.fillRect(tx, py - (flicker ? 11 : 10), 4, 3);
    }
  } else if (propStyle === "monitors") {
    if (isBlockedByItem(p.x + 7, p.y - 6)) return;
    // Compact lab terminal / blinking beacon near left edge
    const mx = px + 10;
    const on = Math.floor(t * 2 + seed) % 2 === 0;
    if (on) {
      renderPixelGlow16Bit(ctx, mx + 4, py - 5, 9, "#50E3C2", 0.2);
    }
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(mx - 1, py - 9, 10, 9);
    ctx.fillStyle = "#2E3A46";
    ctx.fillRect(mx, py - 8, 8, 8);
    ctx.fillStyle = on ? "#50E3C2" : vp.accentLight;
    ctx.fillRect(mx + 1, py - 7, 6, 4);
  } else if (propStyle === "crystals") {
    if (isBlockedByItem(p.x + 7, p.y - 6)) return;
    const cxPos = px + 10;
    renderPixelGlow16Bit(ctx, cxPos + 3, py - 4, 8, vp.decorPrimary, 0.2);
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(cxPos - 1, py - 8, 8, 8);
    ctx.fillStyle = vp.decorPrimary;
    ctx.fillRect(cxPos, py - 7, 3, 7);
    ctx.fillRect(cxPos + 4, py - 5, 2, 5);
    ctx.fillStyle = vp.platTopLight;
    ctx.fillRect(cxPos + 1, py - 7, 1, 4);
  } else if (propStyle === "candy_canes") {
    if (isBlockedByItem(p.x + 7, p.y - 6)) return;
    const cxPos = px + 10;
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(cxPos - 1, py - 11, 7, 11);
    ctx.fillStyle = "#FFF4F7";
    ctx.fillRect(cxPos, py - 10, 3, 10);
    ctx.fillRect(cxPos + 2, py - 10, 3, 3);
    ctx.fillStyle = vp.accent;
    ctx.fillRect(cxPos, py - 8, 3, 2);
    ctx.fillRect(cxPos, py - 4, 3, 2);
  }
}

export interface AnimatedFlagOptions {
  active: boolean;
  raiseProgress: number;
  checkered?: boolean;
  vp: VisualPalette;
  nowMs: number;
}

/**
 * 16-bit animated flag with stepped pedestal, golden finial, raising progress, and 3-segment waving swallowtail pennant.
 */
export function renderAnimatedFlag16Bit(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  opts: AnimatedFlagOptions
): void {
  const { active, raiseProgress, checkered = false, vp, nowMs } = opts;
  const t = nowMs / 1000;
  const progress = Math.max(0, Math.min(1, raiseProgress));

  // Stone/metal stepped pedestal at base (ry + 14..18)
  ctx.fillStyle = vp.platOutline;
  ctx.fillRect(rx - 1, ry + 13, 10, 5);
  ctx.fillStyle = "#5D6975";
  ctx.fillRect(rx, ry + 14, 8, 3);
  ctx.fillStyle = "#9BA8B4";
  ctx.fillRect(rx + 1, ry + 14, 6, 1);

  // Shaded flagpole
  ctx.fillStyle = vp.platOutline;
  ctx.fillRect(rx + 2, ry - 11, 4, 25);
  ctx.fillStyle = "#DCEAE5";
  ctx.fillRect(rx + 3, ry - 10, 2, 23);
  ctx.fillStyle = "#96A8A2";
  ctx.fillRect(rx + 4, ry - 10, 1, 23);

  // Golden finial ball + optional active glow
  if (active) {
    renderPixelGlow16Bit(ctx, rx + 4, ry - 11, 7, "#F2C94C", 0.24);
  }
  ctx.fillStyle = vp.platOutline;
  ctx.fillRect(rx + 1, ry - 14, 6, 5);
  ctx.fillStyle = "#F2C94C";
  ctx.fillRect(rx + 2, ry - 13, 4, 3);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(rx + 2, ry - 13, 1, 1);

  // Pennant vertical slide based on raiseProgress (0 = lowered, 1 = top)
  const flagTopY = Math.round(ry - 10 + (1 - progress) * 8);
  const mainCol = checkered
    ? vp.accent
    : active
      ? "#6AA332"
      : vp.hazard;
  const lightCol = checkered
    ? vp.accentLight
    : active
      ? "#AEE375"
      : vp.hazardLight;
  const darkCol = checkered
    ? vp.accentDark
    : active
      ? "#446E1E"
      : vp.hazardDark;

  const waveSpeed = active || checkered ? 7.5 : 3.2;
  const waveAmp = active || checkered ? 1.2 : 0.6;
  const w0 = Math.round(Math.sin(t * waveSpeed) * waveAmp * 0.5);
  const w1 = Math.round(Math.sin(t * waveSpeed + 1.1) * waveAmp);
  const w2 = Math.round(Math.sin(t * waveSpeed + 2.2) * waveAmp * 1.2);

  // Segment 0 (attached to pole, 4px wide x 9px tall)
  ctx.fillStyle = vp.platOutline;
  ctx.fillRect(rx + 5, flagTopY - 1 + w0, 5, 10);
  ctx.fillStyle = mainCol;
  ctx.fillRect(rx + 5, flagTopY + w0, 4, 8);
  ctx.fillStyle = lightCol;
  ctx.fillRect(rx + 5, flagTopY + w0, 4, 2);
  ctx.fillStyle = darkCol;
  ctx.fillRect(rx + 5, flagTopY + 6 + w0, 4, 2);

  // Segment 1 (middle, 4px wide x 8px tall)
  ctx.fillStyle = vp.platOutline;
  ctx.fillRect(rx + 9, flagTopY - 1 + w1, 4, 9);
  ctx.fillStyle = checkered ? "#FFF4C2" : mainCol;
  ctx.fillRect(rx + 9, flagTopY + w1, 4, 7);
  ctx.fillStyle = lightCol;
  ctx.fillRect(rx + 9, flagTopY + w1, 4, 2);
  if (checkered) {
    ctx.fillStyle = mainCol;
    ctx.fillRect(rx + 9, flagTopY + 3 + w1, 2, 2);
    ctx.fillRect(rx + 11, flagTopY + 5 + w1, 2, 2);
  }

  // Segment 2 (swallowtail tip, 4px wide with 2px center notch)
  ctx.fillStyle = vp.platOutline;
  ctx.fillRect(rx + 13, flagTopY + w2, 4, 3);
  ctx.fillRect(rx + 13, flagTopY + 4 + w2, 4, 3);
  ctx.fillStyle = lightCol;
  ctx.fillRect(rx + 13, flagTopY + w2, 3, 2);
  ctx.fillStyle = mainCol;
  ctx.fillRect(rx + 13, flagTopY + 4 + w2, 3, 2);
}

function renderHazard16Bit(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  ph: number,
  hazardStyle: HazardStyleType,
  vp: VisualPalette,
  nowMs: number
): void {
  const t = nowMs / 1000;
  ctx.fillStyle = vp.platOutline;
  ctx.fillRect(px, py + 2, pw, ph - 2);

  if (hazardStyle === "lava") {
    for (let gx = px + 14; gx < px + pw - 10; gx += 28) {
      renderPixelGlow16Bit(ctx, gx, py + 2, 10, "#FF8C3B", 0.22);
    }
    const wallW = pw >= 16 ? 4 : 2;
    const innerX = px + wallW;
    const innerW = Math.max(2, pw - wallW * 2);
    const bodyH = Math.max(4, ph - 4);

    // 3-band glowing magma depth
    ctx.fillStyle = "#631810";
    ctx.fillRect(innerX, py + 3, innerW, bodyH);
    ctx.fillStyle = "#9E2B18";
    ctx.fillRect(innerX, py + 3, innerW, Math.max(3, Math.floor(bodyH * 0.6)));
    ctx.fillStyle = "#E85A24";
    ctx.fillRect(innerX, py + 2, innerW, 4);

    // Rolling magma wave & cooled dark crust strips
    for (let sx = innerX; sx < innerX + innerW - 2; sx += 4) {
      const segW = Math.min(4, innerX + innerW - sx);
      const wave = Math.round(Math.sin(t * 3.8 + sx * 0.18));
      ctx.fillStyle = "#FF9B3D";
      ctx.fillRect(sx, py + 1 + wave, segW, 3);
      if ((sx + Math.floor(t * 6)) % 12 < 4) {
        ctx.fillStyle = "#FFD166";
        ctx.fillRect(sx, py + 1 + wave, Math.min(3, segW), 1);
      }
      if ((sx + Math.floor(t * 2)) % 20 < 4) {
        ctx.fillStyle = "#3A1D1B";
        ctx.fillRect(sx, py + 3 + wave, Math.min(3, segW), 1);
      }
    }

    // Swelling magma bubbles & rising embers
    for (let bx = innerX + 6; bx < innerX + innerW - 6; bx += 18) {
      const cycle = (t * 0.9 + bx * 0.07) % 1;
      if (cycle < 0.72) {
        const by = Math.round(py + bodyH - cycle * (bodyH - 2));
        const bSz = cycle > 0.5 ? 3 : 2;
        ctx.fillStyle = "#FFD166";
        ctx.fillRect(bx, by, bSz, bSz);
      } else {
        const sparkLift = Math.round((cycle - 0.72) * 28);
        ctx.fillStyle = "#FFB74D";
        ctx.fillRect(bx - 1, py - 1 - sparkLift, 2, 2);
      }
    }

    // Basalt basin side walls
    if (pw >= 16) {
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(px, py + 1, wallW, ph - 1);
      ctx.fillRect(px + pw - wallW, py + 1, wallW, ph - 1);
      ctx.fillStyle = "#3B2D32";
      ctx.fillRect(px + 1, py + 2, wallW - 2, ph - 3);
      ctx.fillRect(px + pw - wallW + 1, py + 2, wallW - 2, ph - 3);
      ctx.fillStyle = "#6B565E";
      ctx.fillRect(px + 1, py + 2, wallW - 2, 2);
      ctx.fillRect(px + pw - wallW + 1, py + 2, wallW - 2, 2);
    }
    return;
  }

  if (hazardStyle === "electric") {
    for (let gx = px + 12; gx < px + pw - 8; gx += 28) {
      renderPixelGlow16Bit(ctx, gx, py + 1, 9, "#4DEEEA", 0.22);
    }
    ctx.fillStyle = "#2A333D";
    ctx.fillRect(px + 1, py + ph - 5, pw - 2, 4);
    const phase = Math.floor(t * 10) % 2;
    for (let sx = px + 2; sx < px + pw - 4; sx += 8) {
      ctx.fillStyle = phase === 0 ? "#4DEEEA" : "#FFF36D";
      ctx.fillRect(sx, py, 4, 2);
      ctx.fillRect(sx + 3, py + 2, 4, 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(sx + 2, py + 1, 2, 2);
    }
    return;
  }

  if (hazardStyle === "acid") {
    for (let gx = px + 14; gx < px + pw - 10; gx += 28) {
      renderPixelGlow16Bit(ctx, gx, py + 2, 9, "#5CE65C", 0.2);
    }
    const wallW = pw >= 16 ? 4 : 2;
    const innerX = px + wallW;
    const innerW = Math.max(2, pw - wallW * 2);
    const bodyH = Math.max(4, ph - 4);

    // 3-band translucent toxic depth
    ctx.fillStyle = "#163B22";
    ctx.fillRect(innerX, py + 3, innerW, bodyH);
    ctx.fillStyle = "#1F542E";
    ctx.fillRect(innerX, py + 3, innerW, Math.max(3, Math.floor(bodyH * 0.6)));
    ctx.fillStyle = "#389E42";
    ctx.fillRect(innerX, py + 2, innerW, 4);

    // Rolling surface wave crest
    for (let sx = innerX; sx < innerX + innerW - 2; sx += 4) {
      const segW = Math.min(4, innerX + innerW - sx);
      const wave = Math.round(Math.sin(t * 4.2 + sx * 0.18));
      ctx.fillStyle = "#5CE65C";
      ctx.fillRect(sx, py + 1 + wave, segW, 3);
      ctx.fillStyle = "#B8FF9E";
      ctx.fillRect(sx, py + 1 + wave, Math.min(3, segW), 1);
    }

    // Rising bubbles that swell, glint, and pop at surface + faint vapor wisps
    for (let bx = innerX + 6; bx < innerX + innerW - 6; bx += 16) {
      const cycle = (t * 1.1 + bx * 0.09) % 1;
      if (cycle < 0.72) {
        const by = Math.round(py + bodyH - cycle * (bodyH - 2));
        const bSz = cycle > 0.5 ? 4 : 2;
        ctx.fillStyle = "#B8FF9E";
        ctx.fillRect(bx, by, bSz, bSz);
        if (bSz >= 4) {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(bx, by, 1, 1);
        }
      } else {
        const popLift = Math.round((cycle - 0.72) * 20);
        ctx.fillStyle = "#B8FF9E";
        ctx.fillRect(bx - 2, py - popLift, 2, 2);
        ctx.fillRect(bx + 2, py - popLift - 1, 2, 2);
      }

      const vaporY = Math.round(py - 2 - ((t * 12 + bx * 0.5) % 10));
      ctx.fillStyle = "rgba(184, 255, 158, 0.32)";
      ctx.fillRect(bx + 3, vaporY, 2, 2);
    }

    // Riveted metal basin side walls
    if (pw >= 16) {
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(px, py + 1, wallW, ph - 1);
      ctx.fillRect(px + pw - wallW, py + 1, wallW, ph - 1);
      ctx.fillStyle = "#2B3640";
      ctx.fillRect(px + 1, py + 2, wallW - 2, ph - 3);
      ctx.fillRect(px + pw - wallW + 1, py + 2, wallW - 2, ph - 3);
      ctx.fillStyle = "#4A5A68";
      ctx.fillRect(px + 1, py + 2, wallW - 2, 2);
      ctx.fillRect(px + pw - wallW + 1, py + 2, wallW - 2, 2);
      ctx.fillStyle = "#7A8B9C";
      ctx.fillRect(px + 1, py + Math.max(4, ph - 4), 1, 1);
      ctx.fillRect(px + pw - wallW + 1, py + Math.max(4, ph - 4), 1, 1);
    }
    return;
  }

  if (hazardStyle === "thorns") {
    ctx.fillStyle = "#274728";
    ctx.fillRect(px + 1, py + 4, pw - 2, ph - 5);
    ctx.fillStyle = "#3D703A";
    ctx.fillRect(px + 1, py + 2, pw - 2, 4);
    for (let sx = px + 3; sx < px + pw - 5; sx += 9) {
      ctx.fillStyle = vp.hazard;
      ctx.fillRect(sx, py - 1, 4, 3);
      ctx.fillStyle = vp.hazardLight;
      ctx.fillRect(sx + 1, py - 1, 2, 2);
    }
    return;
  }

  if (hazardStyle === "ice_spikes") {
    ctx.fillStyle = "#3A6B8C";
    ctx.fillRect(px + 1, py + ph - 5, pw - 2, 4);
    for (let sx = px + 2; sx < px + pw - 4; sx += 8) {
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(sx - 1, py - 2, 8, 6);
      ctx.fillStyle = "#7AD1EA";
      ctx.fillRect(sx, py + 1, 6, 5);
      ctx.fillRect(sx + 1, py - 1, 4, 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(sx + 2, py - 1, 2, 4);
    }
    return;
  }

  if (hazardStyle === "tacks") {
    // Colorful thumbtacks on dark desk-mat strip
    ctx.fillStyle = "#2F3640";
    ctx.fillRect(px + 1, py + ph - 5, pw - 2, 4);
    const tackColors = ["#E05A47", "#F2C94C", "#4C8AC9"];
    let idx = 0;
    for (let sx = px + 3; sx < px + pw - 6; sx += 10) {
      ctx.fillStyle = tackColors[idx % tackColors.length];
      ctx.fillRect(sx, py + 2, 6, 3);
      ctx.fillStyle = "#DCE6F0";
      ctx.fillRect(sx + 2, py - 2, 2, 4);
      idx += 1;
    }
    return;
  }

  // Default: classic metallic/crimson spikes
  ctx.fillStyle = vp.hazardDark;
  ctx.fillRect(px + 1, py + ph - 5, pw - 2, 4);
  for (let sx = px + 2; sx < px + pw - 4; sx += 8) {
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(sx - 1, py - 2, 8, 6);
    ctx.fillStyle = vp.hazard;
    ctx.fillRect(sx, py + 1, 6, 5);
    ctx.fillRect(sx + 1, py - 1, 4, 2);
    ctx.fillStyle = vp.hazardLight;
    ctx.fillRect(sx + 2, py - 1, 2, 4);
  }
}

function renderTileBody16Bit(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  ph: number,
  tileStyle: TileStyleType,
  isBlinking: boolean,
  vp: VisualPalette
): void {
  ctx.fillStyle = isBlinking ? vp.accentLight : vp.platBody;
  ctx.fillRect(px, py, pw, ph);

  ctx.fillStyle = vp.platBodyDark;
  ctx.fillRect(px, py + ph - 3, pw, 3);

  if (tileStyle === "wood_desk") {
    // Wood grain & desk drawer accents
    for (let wx = px + 14; wx < px + pw - 8; wx += 22) {
      ctx.fillRect(wx, py + 4, 1, Math.max(2, ph - 7));
    }
    if (ph >= 14) {
      ctx.fillStyle = vp.accentLight;
      for (let hx = px + 12; hx < px + pw - 14; hx += 28) {
        ctx.fillRect(hx, py + Math.floor(ph / 2), 6, 2);
      }
    }
  } else if (tileStyle === "metal") {
    // Layered 16-bit industrial hull plating with horizontal seam, sheen, and vents
    const seamY = py + Math.floor(ph * 0.55);
    if (ph >= 12) {
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(px + 1, seamY, pw - 2, 1);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(px + 2, seamY + 1, pw - 4, 1);
    }
    let panelIdx = 0;
    for (let mx = px + 24; mx < px + pw - 6; mx += 24) {
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(mx, py + 4, 1, Math.max(2, ph - 7));
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(mx + 1, py + 4, 4, 1);
      if (ph >= 16 && panelIdx % 2 === 0 && mx - 14 >= px + 4) {
        // Subtle hull vent slots
        ctx.fillStyle = vp.platBodyDark;
        ctx.fillRect(mx - 14, py + 7, 6, 1);
        ctx.fillRect(mx - 14, py + 9, 6, 1);
      } else if (ph >= 16) {
        // Crisp single corner rivet
        ctx.fillStyle = vp.platTopLight;
        ctx.fillRect(mx - 4, py + 6, 2, 2);
      }
      panelIdx += 1;
    }
  } else if (tileStyle === "candy") {
    // Diagonal wafer stripes
    ctx.fillStyle = vp.accentLight;
    for (let sx = px + 6; sx < px + pw - 6; sx += 14) {
      ctx.fillRect(sx, py + 6, 4, Math.max(2, ph - 10));
    }
  } else if (tileStyle === "brick") {
    // Staggered running-bond brick mortar + subtle brick highlight
    const rowH = ph >= 14 ? 7 : Math.max(4, Math.floor((ph - 4) / 2));
    for (let row = 0; row * rowH + 5 < py + ph - 3 - py; row += 1) {
      const ry = py + 5 + row * rowH;
      if (row > 0) {
        ctx.fillStyle = vp.platBodyDark;
        ctx.fillRect(px + 1, ry, pw - 2, 1);
      }
      const offset = row % 2 === 0 ? 0 : 6;
      for (let mx = px + 6 + offset; mx < px + pw - 4; mx += 12) {
        ctx.fillStyle = vp.platBodyDark;
        ctx.fillRect(mx, ry, 1, Math.min(rowH, ph - (ry - py) - 3));
        if (mx + 2 < px + pw - 4) {
          ctx.fillStyle = "rgba(255,255,255,0.10)";
          ctx.fillRect(mx + 2, ry + 1, 3, 1);
        }
      }
    }
  } else if (tileStyle === "sand") {
    // Wavy dune striations & scattered pebbles
    for (let sx = px + 4; sx < px + pw - 8; sx += 14) {
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(sx, py + 6 + ((sx >> 2) % 2), 6, 1);
      if (ph >= 14) {
        ctx.fillRect(sx + 3, py + Math.floor(ph * 0.65), 3, 2);
        ctx.fillStyle = vp.platTopLight;
        ctx.fillRect(sx + 8, py + Math.floor(ph * 0.45), 2, 1);
      }
    }
  } else if (tileStyle === "ice") {
    // Diagonal crystalline sheen & hairline cracks
    for (let ix = px + 6; ix < px + pw - 10; ix += 18) {
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect(ix, py + 5, 3, 2);
      ctx.fillRect(ix - 2, py + 7, 3, 2);
      if (ph >= 14) {
        ctx.fillStyle = vp.platBodyDark;
        ctx.fillRect(ix + 6, py + 8, 1, 5);
        ctx.fillRect(ix + 7, py + 11, 3, 1);
      }
    }
  } else if (tileStyle === "dark_rock") {
    // Jagged volcanic fractures + subtle ember flecks near base
    for (let dx = px + 8; dx < px + pw - 8; dx += 18) {
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(dx, py + 5, 2, Math.max(2, ph - 10));
      ctx.fillRect(dx + 2, py + 7, 4, 1);
      if (ph >= 16) {
        ctx.fillStyle = vp.hazard;
        ctx.fillRect(dx + 5, py + ph - 5, 2, 1);
      }
    }
  } else if (tileStyle === "grass") {
    // Organic soil speckles beneath grass trim
    for (let gx = px + 6; gx < px + pw - 6; gx += 12) {
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(gx, py + 7, 2, 2);
      if (ph >= 14) {
        ctx.fillRect(gx + 5, py + Math.floor(ph * 0.6), 3, 2);
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fillRect(gx + 3, py + 9, 2, 1);
      }
    }
  } else {
    // stone: ashlar masonry blocks with 1px inner bevel
    for (let mx = px + 10; mx < px + pw - 6; mx += 16) {
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(mx, py + 5, 1, Math.max(2, ph - 8));
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(mx + 1, py + 5, 4, 1);
    }
    if (ph >= 12) {
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(px + 2, py + Math.floor(ph / 2), pw - 4, 1);
    }
  }

  // Top trim
  const topColor =
    isBlinking
      ? "#FFF5C8"
      : tileStyle === "candy"
        ? "#FFF4F7"
        : vp.platTop;
  ctx.fillStyle = topColor;
  ctx.fillRect(px, py, pw, 4);
  ctx.fillStyle = tileStyle === "candy" ? "#FFFFFF" : vp.platTopLight;
  ctx.fillRect(px + 1, py, pw - 2, 2);

  // Overhanging drips for grass, ice, candy
  if (!isBlinking && (tileStyle === "grass" || tileStyle === "ice" || tileStyle === "candy")) {
    ctx.fillStyle = topColor;
    for (let dx = px + 3; dx < px + pw - 4; dx += 10) {
      ctx.fillRect(dx, py + 4, 3, 2);
    }
  }
}

function renderFloatingUnderside16Bit(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  ph: number,
  tileStyle: TileStyleType,
  vp: VisualPalette
): void {
  const bottomY = py + ph;
  if (tileStyle === "grass") {
    for (let ux = px + 6; ux < px + pw - 8; ux += 14) {
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(ux, bottomY, 4, 3);
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(ux + 1, bottomY, 2, 2);
    }
  } else if (tileStyle === "wood_desk") {
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(px + 6, bottomY, 4, 4);
    ctx.fillRect(px + pw - 10, bottomY, 4, 4);
    ctx.fillStyle = vp.platBodyDark;
    ctx.fillRect(px + 7, bottomY, 2, 3);
    ctx.fillRect(px + pw - 9, bottomY, 2, 3);
  } else if (tileStyle === "metal") {
    ctx.fillStyle = "#3E4A56";
    ctx.fillRect(px + 8, bottomY, 6, 3);
    ctx.fillRect(px + pw - 14, bottomY, 6, 3);
    ctx.fillStyle = vp.accent;
    ctx.fillRect(px + 10, bottomY + 1, 2, 2);
    ctx.fillRect(px + pw - 12, bottomY + 1, 2, 2);
  } else if (tileStyle === "ice") {
    for (let ix = px + 6; ix < px + pw - 6; ix += 12) {
      ctx.fillStyle = "#7AD1EA";
      ctx.fillRect(ix, bottomY, 4, 3);
      ctx.fillStyle = "#DCF7FF";
      ctx.fillRect(ix + 1, bottomY + 2, 2, 2);
    }
  } else if (tileStyle === "candy") {
    for (let cxPos = px + 6; cxPos < px + pw - 6; cxPos += 14) {
      ctx.fillStyle = "#FFF4F7";
      ctx.fillRect(cxPos, bottomY, 4, 3);
    }
  } else {
    // stone / brick / sand / dark_rock stepped corbel
    if (pw >= 24) {
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(px + 4, bottomY, pw - 8, 2);
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(px + 5, bottomY, pw - 10, 1);
    }
  }
}

export function renderWindZones16Bit(
  ctx: CanvasRenderingContext2D,
  windZones: WindZoneDef[],
  cx: number,
  cy: number,
  animTime: number,
  vs: ResolvedVisualStyle,
  biome: BiomeType
): void {
  const isSpace = biome === "space" || vs.backdrop === "space";
  const isWater = biome === "underwater" || vs.backdrop === "underwater";
  const isLava = biome === "lava" || vs.hazardStyle === "lava";

  const bandRgb = isSpace
    ? "94, 234, 212"
    : isWater
      ? "125, 211, 252"
      : isLava
        ? "251, 146, 60"
        : "226, 241, 255";
  const particlePrimary = isSpace
    ? "#5EEAD4"
    : isWater
      ? "#7DD3FC"
      : isLava
        ? "#FB923C"
        : "#FFFFFF";
  const particleSecondary = isSpace
    ? "#A78BFA"
    : isWater
      ? "#E0F2FE"
      : isLava
        ? "#FEF08A"
        : "#BCE8FF";

  for (const wz of windZones) {
    const wx = Math.round((wz.x - cx) * 2);
    const wy = Math.round((wz.y - cy) * 2);
    const ww = Math.round(wz.w * 2);
    const wh = Math.round(wz.h * 2);
    if (wx + ww < -8 || wx > RENDER_W + 8 || wy + wh < -8 || wy > RENDER_H + 8) {
      continue;
    }

    // Soft stepped column with top/bottom fade & organic horizontal wave sway
    const fadeTop = Math.min(24, Math.floor(wh * 0.28));
    const fadeBot = Math.min(16, Math.floor(wh * 0.2));
    const stripH = 4;
    let sliceIdx = 0;
    for (let sy = 0; sy < wh; sy += stripH) {
      const sh = Math.min(stripH, wh - sy);
      let edgeFactor = 1;
      if (sy < fadeTop) {
        edgeFactor = Math.max(0.18, (sy + stripH * 0.5) / Math.max(1, fadeTop));
      } else if (sy > wh - fadeBot) {
        edgeFactor = Math.max(0.22, (wh - sy) / Math.max(1, fadeBot));
      }
      const sway = Math.round(Math.sin(animTime * 4 + sliceIdx * 0.7) * 2);
      const outerPad = Math.max(2, Math.round((1 - edgeFactor) * (ww * 0.28)) + 2);
      const outerW = Math.max(4, ww - outerPad * 2);
      ctx.fillStyle = `rgba(${bandRgb}, ${(0.11 * edgeFactor).toFixed(3)})`;
      ctx.fillRect(wx + outerPad + sway, wy + sy, outerW, sh);

      const coreW = Math.max(4, Math.round(outerW * 0.55));
      const coreX = wx + Math.floor((ww - coreW) / 2) + Math.round(sway * 0.5);
      ctx.fillStyle = `rgba(${bandRgb}, ${(0.13 * edgeFactor).toFixed(3)})`;
      ctx.fillRect(coreX, wy + sy, coreW, sh);
      sliceIdx += 1;
    }

    // Compact 16-bit emitter vent/glow at the base
    const ventW = Math.max(12, Math.round(ww * 0.68));
    const ventX = wx + Math.floor((ww - ventW) / 2);
    const ventY = wy + wh - 4;
    ctx.fillStyle = `rgba(${bandRgb}, 0.28)`;
    ctx.fillRect(ventX - 2, ventY - 1, ventW + 4, 3);
    ctx.fillStyle = particlePrimary;
    ctx.fillRect(ventX + 2, ventY + 1, Math.max(6, ventW - 4), 2);
    ctx.fillStyle = particleSecondary;
    ctx.fillRect(ventX + Math.floor(ventW * 0.35), ventY, Math.max(4, Math.floor(ventW * 0.3)), 2);

    // Dual-phase rising particles with smooth edge fade
    const cols = Math.max(3, Math.floor(ww / 11));
    for (let c = 0; c < cols; c += 1) {
      const basePx = wx + 5 + Math.round(((c + 0.5) * (ww - 10)) / cols);
      for (let p = 0; p < 2; p += 1) {
        const speed = 36 + ((c + p) % 3) * 14;
        const cycle = wh + 14;
        const offset = (animTime * speed + c * 21 + p * Math.floor(cycle * 0.5)) % cycle;
        const py = wy + wh - Math.round(offset);
        if (py < wy + 4 || py > wy + wh - 5) continue;

        const px = basePx + Math.round(Math.sin(animTime * 3.5 + c + p * 2) * 1.5);
        ctx.fillStyle = (c + p) % 2 === 0 ? particlePrimary : particleSecondary;
        if (isWater) {
          ctx.fillRect(px, py, 3, 3);
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(px, py, 1, 1);
        } else if (isLava) {
          ctx.fillRect(px, py, 2, 4);
        } else if (isSpace) {
          ctx.fillRect(px - 2, py + 1, 2, 2);
          ctx.fillRect(px, py, 2, 2);
          ctx.fillRect(px + 2, py + 1, 2, 2);
        } else {
          ctx.fillRect(px, py, 2, 6);
        }
      }
    }
  }
}

export function renderPlatformsAndDecor16Bit(
  ctx: CanvasRenderingContext2D,
  platforms: Array<
    PlatformTile & {
      visible: boolean;
      blinkT: number;
      disappearProgress?: number;
      respawnProgress?: number;
      baseX?: number;
      baseY?: number;
      used?: boolean;
      bumpAnim?: number;
    }
  >,
  switches: SwitchDef[],
  switchesActivated: boolean[],
  vs: ResolvedVisualStyle,
  vp: VisualPalette,
  cx: number,
  cy: number,
  nowMs: number,
  weather: WeatherType = "none",
  occupiedPoints?: Array<{ x: number; y: number }>
): void {
  // 0. Moving-platform dashed tracks behind platforms
  for (const p of platforms) {
    if (!p.visible || p.kind !== "moving") continue;
    const range = (p.moveRange ?? 30) * 2;
    const bx = Math.round(((p.baseX ?? p.x) - cx) * 2);
    const by = Math.round(((p.baseY ?? p.y) - cy) * 2);
    const pw = Math.round(p.w * 2);
    const ph = Math.max(10, Math.round(p.h * 2));
    if (p.moveAxis === "y") {
      const rx = bx + Math.floor(pw / 2) - 1;
      const startY = Math.round(by - range * 0.25);
      const endY = Math.round(by + range + Math.floor(ph / 2));
      ctx.fillStyle = "rgba(18, 24, 32, 0.45)";
      ctx.fillRect(rx - 1, startY, 4, endY - startY);
      ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
      for (let ty = startY + 2; ty < endY - 4; ty += 10) {
        ctx.fillRect(rx, ty, 2, 5);
      }
      ctx.fillRect(rx - 1, startY, 4, 4);
      ctx.fillRect(rx - 1, endY - 3, 4, 4);
    } else {
      const ry = by + Math.floor(ph / 2) - 1;
      const startX = bx + 4;
      const endX = bx + range + pw - 4;
      ctx.fillStyle = "rgba(18, 24, 32, 0.45)";
      ctx.fillRect(startX, ry - 1, Math.max(4, endX - startX), 4);
      ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
      for (let tx = startX + 2; tx < endX - 4; tx += 10) {
        ctx.fillRect(tx, ry, 5, 2);
      }
      ctx.fillRect(startX - 1, ry - 1, 4, 4);
      ctx.fillRect(endX - 3, ry - 1, 4, 4);
    }
  }

  // Inactive switch bridges (dotted outline in 320x240)
  for (let i = 0; i < switches.length; i += 1) {
    if (switchesActivated[i]) continue;
    const sw = switches[i];
    const bx = Math.round((sw.bridgeX - cx) * 2);
    const by = Math.round((sw.bridgeY - cy) * 2);
    const bw = (sw.bridgeW ?? 44) * 2;
    ctx.fillStyle = "rgba(255,255,255,0.34)";
    for (let x = bx; x < bx + bw; x += 10) {
      ctx.fillRect(x, by, 5, 3);
      ctx.fillRect(x, by + 9, 5, 2);
    }
  }

  for (const p of platforms) {
    const bumpOffset =
      p.bumpAnim && p.bumpAnim > 0 ? Math.round(Math.sin((p.bumpAnim / 0.2) * Math.PI) * 5) : 0;
    const disappearProg = p.disappearProgress ?? 0;
    const sagOffset =
      p.visible && p.kind === "disappearing" && disappearProg > 0.65
        ? disappearProg > 0.85
          ? 2
          : 1
        : 0;
    const px = Math.round((p.x - cx) * 2);
    const py = Math.round((p.y - cy) * 2) - bumpOffset + sagOffset;
    const pw = Math.round(p.w * 2);
    const ph = Math.max(10, Math.round(p.h * 2));
    if (px + pw < -12 || px > RENDER_W + 12 || py + ph < -12 || py > RENDER_H + 12) {
      continue;
    }

    if (!p.visible) {
      if (p.kind === "disappearing") {
        const respawnProg = p.respawnProgress ?? 0;
        const pulse = respawnProg > 0 && Math.floor(nowMs / 75) % 2 === 0;
        const alpha = respawnProg > 0 ? (pulse ? 0.55 : 0.3) : 0.22;
        ctx.fillStyle = `rgba(220, 232, 244, ${alpha})`;
        for (let dx = px + 2; dx < px + pw - 2; dx += 8) {
          ctx.fillRect(dx, py, 4, 2);
          ctx.fillRect(dx, py + ph - 2, 4, 2);
        }
        ctx.fillRect(px, py + 2, 2, Math.max(2, ph - 4));
        ctx.fillRect(px + pw - 2, py + 2, 2, Math.max(2, ph - 4));
        if (respawnProg > 0.35) {
          ctx.fillStyle = `rgba(255, 255, 255, ${(respawnProg * 0.22).toFixed(2)})`;
          ctx.fillRect(px + 2, py + 2, Math.max(0, pw - 4), Math.max(0, ph - 4));
        }
      }
      continue;
    }

    if (p.kind === "hazard") {
      renderHazard16Bit(ctx, px, py, pw, ph, vs.hazardStyle, vp, nowMs);
      continue;
    }

    // Beveled 1px dark outline around platform (skip outer 1x1 corners for volume)
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(px, py - 1, pw, ph + 2);
    ctx.fillRect(px - 1, py, pw + 2, ph);

    if (p.kind === "bounce") {
      ctx.fillStyle = vp.platBodyDark;
      ctx.fillRect(px, py + 4, pw, ph - 4);
      ctx.fillStyle = vp.accentDark;
      ctx.fillRect(px + 2, py + 5, pw - 4, ph - 6);
      // Coiled spring stripe
      ctx.fillStyle = "#E8EEF2";
      for (let bx = px + 4; bx < px + pw - 6; bx += 8) {
        ctx.fillRect(bx, py + 5, 4, ph - 6);
      }
      // Bright top bounce pad
      ctx.fillStyle = vp.accent;
      ctx.fillRect(px, py, pw, 4);
      ctx.fillStyle = vp.accentLight;
      ctx.fillRect(px + 1, py, pw - 2, 2);
      continue;
    }

    if (p.kind === "ice") {
      ctx.fillStyle = "#7AD1EA";
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = "#52A4C7";
      ctx.fillRect(px, py + Math.max(4, ph - 5), pw, Math.min(5, ph));
      ctx.fillStyle = "#DCF7FF";
      ctx.fillRect(px, py, pw, 3);
      for (let ix = px + 4; ix < px + pw - 8; ix += 14) {
        ctx.fillRect(ix, py + 4, 5, 2);
        ctx.fillRect(ix + 2, py + 6, 4, 2);
      }
      continue;
    }

    if (p.kind === "conveyor") {
      ctx.fillStyle = "#3E4A56";
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = "#252D36";
      ctx.fillRect(px, py + ph - 4, pw, 4);
      const dir = (p.conveyorSpeed ?? 26) >= 0 ? 1 : -1;
      const shift = Math.floor((nowMs / 100) * dir) % 10;
      ctx.fillStyle = vp.accent;
      for (let cxPos = px + ((shift + 10) % 10); cxPos < px + pw - 4; cxPos += 10) {
        ctx.fillRect(cxPos, py + 2, 4, 3);
      }
      ctx.fillStyle = "#9BA8B4";
      for (let rx = px + 4; rx < px + pw - 4; rx += 12) {
        ctx.fillRect(rx, py + ph - 5, 3, 3);
      }
      continue;
    }

    if (p.kind === "mystery") {
      if (p.used) {
        ctx.fillStyle = "#6E655A";
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = "#8C8276";
        ctx.fillRect(px, py, pw, 2);
        ctx.fillRect(px, py, 2, ph);
        ctx.fillStyle = "#4A433B";
        ctx.fillRect(px, py + ph - 3, pw, 3);
      } else {
        ctx.fillStyle = "#F4B41B";
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = "#FFF3B0";
        ctx.fillRect(px, py, pw, 2);
        ctx.fillRect(px, py, 2, ph);
        ctx.fillStyle = "#9C5A00";
        ctx.fillRect(px, py + ph - 3, pw, 3);
        ctx.fillRect(px + pw - 2, py, 2, ph);

        // Pixel "?" glyph centered inside block
        const qx = px + Math.floor(pw / 2) - 4;
        const qy = py + Math.floor(ph / 2) - 5;
        ctx.fillStyle = "#5C2E00";
        ctx.fillRect(qx + 2, qy, 5, 2);
        ctx.fillRect(qx + 5, qy + 2, 2, 2);
        ctx.fillRect(qx + 3, qy + 4, 3, 2);
        ctx.fillRect(qx + 3, qy + 7, 2, 2);
        ctx.fillStyle = "#FFF7CC";
        ctx.fillRect(qx + 2, qy, 2, 1);
      }
      // Corner rivets
      ctx.fillStyle = p.used ? "#3E3831" : "#7A4200";
      ctx.fillRect(px + 2, py + 2, 2, 2);
      ctx.fillRect(px + pw - 4, py + 2, 2, 2);
      ctx.fillRect(px + 2, py + ph - 4, 2, 2);
      ctx.fillRect(px + pw - 4, py + ph - 4, 2, 2);
      continue;
    }

    if (p.kind === "breakable") {
      ctx.fillStyle = "#8C4E20";
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = "#B87333";
      ctx.fillRect(px + 3, py + 3, Math.max(4, pw - 6), Math.max(4, ph - 6));
      ctx.fillStyle = "#D49557";
      ctx.fillRect(px + 3, py + 3, Math.max(4, pw - 6), 2);
      // Diagonal crate brace
      ctx.fillStyle = "#6E3A14";
      const steps = Math.max(4, Math.min(pw, ph) - 6);
      for (let d = 0; d < steps; d += 2) {
        const bx = px + 3 + Math.round((d * (pw - 8)) / steps);
        const by = py + 3 + Math.round((d * (ph - 8)) / steps);
        ctx.fillRect(bx, by, 3, 3);
      }
      continue;
    }

    // Solid, moving, or disappearing platform
    const isBlinking = p.kind === "disappearing" && p.blinkT > 0;
    renderTileBody16Bit(ctx, px, py, pw, ph, vs.tileStyle, isBlinking, vp);

    // 2px crisp drop shadow directly below the top ledge lip for 16-bit depth
    if (ph >= 8 && !isBlinking) {
      const lipShadowY = py + (ph >= 16 ? 6 : 4);
      if (lipShadowY + 2 < py + ph) {
        ctx.fillStyle = "rgba(10, 14, 22, 0.28)";
        ctx.fillRect(px + 2, lipShadowY, Math.max(0, pw - 4), 2);
      }
    }

    if (p.h < 14) {
      renderFloatingUnderside16Bit(ctx, px, py, pw, ph, vs.tileStyle, vp);
    }

    // Cracks & progressive crumble notches on disappearing platforms
    if (p.kind === "disappearing") {
      const prog = p.disappearProgress ?? 0;
      ctx.fillStyle = vp.platOutline;
      for (let kx = px + 8; kx < px + pw - 8; kx += 18) {
        ctx.fillRect(kx, py + 3, 2, 4);
        ctx.fillRect(kx + 2, py + 6, 2, 3);
        if (prog > 0.35) {
          ctx.fillRect(kx - 2, py + 2, 3, Math.min(ph - 4, 6));
        }
      }
      if (prog > 0.55) {
        ctx.fillStyle = "rgba(10, 14, 22, 0.52)";
        const step = prog > 0.8 ? 8 : 12;
        for (let cxPos = px + 4; cxPos < px + pw - 4; cxPos += step) {
          ctx.fillRect(cxPos, py + 1, 4, Math.max(4, ph - 2));
        }
      }
    }

    // Surface decor (books, lamps, torches, monitors, crystals, candy canes)
    renderPlatformDecor16Bit(
      ctx,
      p,
      px,
      py,
      pw,
      vs.propStyle,
      weather,
      vp,
      nowMs,
      occupiedPoints
    );
  }
}

/**
 * Subtle dark foreground parallax silhouettes along the very bottom edge (1.18x speed).
 */
export function renderForeground16Bit(
  ctx: CanvasRenderingContext2D,
  vs: ResolvedVisualStyle,
  vp: VisualPalette,
  cx: number
): void {
  const fgShift = Math.floor(cx * 1.18);
  const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
  ctx.globalAlpha = prevAlpha * 0.28;
  ctx.fillStyle = vp.platOutline;

  for (let i = 0; i < 6; i += 1) {
    const fx = ((i * 86 - fgShift) % 516 + 516) % 516 - 24;
    if (vs.bgMotif === "trees" || vs.propStyle === "flowers") {
      // Low grass / bush tufts
      ctx.fillRect(fx, RENDER_H - 7, 18, 7);
      ctx.fillRect(fx + 4, RENDER_H - 12, 10, 5);
    } else if (vs.backdrop === "indoor_wall") {
      // Subtle floorboard/desk edge corner silhouette
      ctx.fillRect(fx, RENDER_H - 6, 22, 6);
    } else if (vs.bgMotif === "lab_monitors" || vs.backdrop === "space") {
      // Pipe / cable brackets at bottom rim
      ctx.fillRect(fx, RENDER_H - 8, 16, 8);
      ctx.fillRect(fx + 5, RENDER_H - 12, 6, 4);
    } else {
      // Stone / rock parapet silhouette
      ctx.fillRect(fx, RENDER_H - 8, 20, 8);
      ctx.fillRect(fx + 4, RENDER_H - 12, 12, 4);
    }
  }

  ctx.globalAlpha = prevAlpha;
}

export function renderContactShadow16Bit(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  bottomY: number,
  width: number
): void {
  const w = Math.max(8, Math.round(width));
  const innerW = Math.max(4, Math.round(w * 0.6));
  const y = Math.round(bottomY - 1);
  ctx.fillStyle = "rgba(12, 16, 24, 0.28)";
  ctx.fillRect(Math.round(centerX - w / 2), y, w, 2);
  ctx.fillStyle = "rgba(10, 14, 22, 0.48)";
  ctx.fillRect(Math.round(centerX - innerW / 2), y, innerW, 2);
}

export function renderHudAndOverlays16Bit(
  ctx: CanvasRenderingContext2D,
  state: HudRenderState,
  def: GameDefinition,
  vp: VisualPalette,
  scaleX: number,
  scaleY: number,
  nowMs: number
): void {
  const s = Math.min(scaleX, scaleY);
  const fontStack = "ui-monospace, 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace";
  const measure = (text: string, fallbackCharW: number): number =>
    typeof ctx.measureText === "function"
      ? ctx.measureText(text).width
      : text.length * fallbackCharW;

  const drawFramedBox = (
    bx: number,
    by: number,
    bw: number,
    bh: number,
    borderColor: string
  ) => {
    ctx.fillStyle = "rgba(10, 16, 20, 0.82)";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = Math.max(1, Math.round(1.2 * s));
    ctx.strokeRect(bx, by, bw, bh);
  };

  // 1. Top-left GBA HUD pill with pixel coin + key icons
  const hudParts: string[] = [`${state.score}`];
  if (state.totalLevels > 1) {
    hudParts.push(`L${state.levelIndex + 1}/${state.totalLevels}`);
  }
  const hudText = hudParts.join(" ");
  ctx.font = `700 ${Math.round(6 * s)}px ${fontStack}`;
  const iconSize = Math.max(1, Math.round(0.85 * s));
  const coinW = 8 * iconSize;
  const keyText = state.totalKeys > 0 ? `${state.keysCollected}/${state.totalKeys}` : "";
  const keyTextW = keyText ? measure(keyText, 4 * s) : 0;
  const keySectionW = state.totalKeys > 0 ? coinW + keyTextW + 8 * scaleX : 0;
  const hudTextW = measure(hudText, 4 * s);
  const hudW = Math.min(
    102 * scaleX,
    Math.max(44 * scaleX, coinW + hudTextW + keySectionW + 12 * scaleX)
  );
  const hudH = 12 * scaleY;
  drawFramedBox(3 * scaleX, 3 * scaleY, hudW, hudH, vp.accentDark);

  // Coin pixel icon (150ms bounce on pickup)
  const coinBounceOffset =
    state.coinBounceT && state.coinBounceT > 0
      ? Math.round(Math.sin(Math.min(1, state.coinBounceT / 0.15) * Math.PI) * 3)
      : 0;
  drawPixelSprite(
    ctx,
    HUD_COIN_MATRIX,
    6 * scaleX,
    5 * scaleY - coinBounceOffset * scaleY * 0.65,
    vp.accentLight,
    vp.accentDark,
    false,
    iconSize
  );

  ctx.fillStyle = "#F7F4E8";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const textStartX = 6 * scaleX + coinW + 3.5 * scaleX;
  ctx.fillText(hudText, textStartX, 9 * scaleY);

  if (state.totalKeys > 0) {
    const keyIconX = textStartX + hudTextW + 5 * scaleX;
    const keyBounceOffset =
      state.keyBounceT && state.keyBounceT > 0
        ? Math.round(Math.sin(Math.min(1, state.keyBounceT / 0.15) * Math.PI) * 3)
        : 0;
    drawPixelSprite(
      ctx,
      HUD_KEY_MATRIX,
      keyIconX,
      5 * scaleY - keyBounceOffset * scaleY * 0.65,
      "#F2C94C",
      "#8C6514",
      false,
      iconSize
    );
    ctx.fillStyle = "#FFF4C2";
    ctx.fillText(
      keyText,
      keyIconX + coinW + 2 * scaleX,
      9 * scaleY
    );
  }

  // 2. Bottom-center GBA Mini-Boss HP bar when boss is active (never overlaps top HUD)
  if (state.boss && state.boss.alive && state.boss.maxHp > 0) {
    const barBoxW = 72 * scaleX;
    const barBoxH = 11 * scaleY;
    const barBoxX = Math.round((160 * scaleX - barBoxW) / 2);
    const barBoxY = 106 * scaleY;
    drawFramedBox(barBoxX, barBoxY, barBoxW, barBoxH, "#C9483B");
    drawPixelSprite(
      ctx,
      HUD_BOSS_MATRIX,
      barBoxX + 3 * scaleX,
      barBoxY + 2 * scaleY,
      "#E25A48",
      "#F2C94C",
      false,
      iconSize
    );
    const innerX = barBoxX + 3 * scaleX + coinW + 3 * scaleX;
    const innerW = barBoxW - (innerX - barBoxX) - 4 * scaleX;
    const innerY = barBoxY + 3.5 * scaleY;
    const innerH = 4 * scaleY;
    ctx.fillStyle = "#181C20";
    ctx.fillRect(innerX, innerY, innerW, innerH);
    const ratio = Math.max(0, Math.min(1, state.boss.hp / state.boss.maxHp));
    const ghostVal = Math.max(state.boss.hp, state.boss.ghostHp ?? state.boss.hp);
    const ghostRatio = Math.max(0, Math.min(1, ghostVal / state.boss.maxHp));
    if (ghostRatio > ratio) {
      ctx.fillStyle = "#FFF9E6";
      ctx.fillRect(innerX, innerY, Math.round(innerW * ghostRatio), innerH);
    }
    ctx.fillStyle = ratio > 0.4 ? "#D9483B" : "#F2C94C";
    ctx.fillRect(innerX, innerY, Math.round(innerW * ratio), innerH);
  }

  // 3. Top-right power-up badges with timer bar
  let badgeX = 160 * scaleX - 14 * scaleX;
  const drawBadge = (letter: string, bg: string, ratio: number | null) => {
    const bw = 11 * scaleX;
    const bh = 12 * scaleY;
    drawFramedBox(badgeX, 3 * scaleY, bw, bh, bg);
    ctx.fillStyle = bg;
    ctx.fillRect(badgeX + 1 * scaleX, 4 * scaleY, bw - 2 * scaleX, bh - 3 * scaleY);
    ctx.fillStyle = "#121820";
    ctx.font = `700 ${Math.round(6 * s)}px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letter, badgeX + bw / 2, 8.2 * scaleY);
    if (ratio !== null) {
      ctx.fillStyle = "#121820";
      ctx.fillRect(badgeX + 1 * scaleX, 12.2 * scaleY, bw - 2 * scaleX, 1.8 * scaleY);
      ctx.fillStyle = "#FFF7D6";
      ctx.fillRect(
        badgeX + 1 * scaleX,
        12.2 * scaleY,
        Math.round((bw - 2 * scaleX) * Math.max(0, Math.min(1, ratio))),
        1.8 * scaleY
      );
    }
    badgeX -= 13 * scaleX;
  };
  if (state.shieldActive) drawBadge("S", "#50B7F9", null);
  if (state.superJumpT > 0) drawBadge("J", "#6AA332", state.superJumpT / 8);
  if (state.magnetT > 0) drawBadge("M", "#C9483B", state.magnetT / 8);
  if (state.speedT > 0) drawBadge("V", "#F2C94C", state.speedT / 8);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // 4. Toast message
  if (state.toastT > 0 && state.toastText && !state.won && state.levelTransitionT <= 0) {
    ctx.font = `700 ${Math.round(6.5 * s)}px ${fontStack}`;
    const toastW = Math.min(
      148 * scaleX,
      Math.max(76 * scaleX, measure(state.toastText, 4.5 * s) + 16 * scaleX)
    );
    const toastX = (160 * scaleX - toastW) / 2;
    drawFramedBox(toastX, 19 * scaleY, toastW, 13 * scaleY, vp.accent);
    ctx.fillStyle = vp.accentLight;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.toastText, 80 * scaleX, 25.5 * scaleY);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  // 5. Level transition: Phase 1 (Iris Close) -> Phase 2 (Route Map) -> Phase 3 (Iris Open + Intro Banner)
  const activeLevels: LevelDef[] =
    def.levels && def.levels.length > 0 ? def.levels : def.level ? [def.level] : [];
  renderLevelTransition16Bit(ctx, {
    state,
    nodes: activeLevels.map((l) => ({
      name: l.name,
      hasBoss: def.subgenre !== "runner" && Boolean(l.boss),
    })),
    heroSprite: def.hero.sprite,
    vp,
    score: state.score,
    levelCoinsGotCount: state.levelCoinsGotCount,
    levelCoinsTotal: state.levelCoinsTotal,
    heroScreenX: state.heroScreenX,
    heroScreenY: state.heroScreenY,
    won: state.won,
    scaleX,
    scaleY,
    nowMs,
    fontStack,
  });

  // 5b. Story intro card before Level 1
  if (state.introCardActive && !state.won && def.introLine) {
    renderStoryIntroCard16Bit(ctx, {
      vp,
      title: def.title,
      introLine: def.introLine,
      hero: def.hero,
      elapsedSec: state.introCardElapsed ?? 0,
      scaleX,
      scaleY,
      nowMs,
      fontStack,
    });
  }

  // 6. Win overlay
  if (state.won) {
    renderVictoryScreen16Bit(ctx, {
      vp,
      score: state.score,
      coinsCollected: state.coinsCollected,
      totalCoins: state.totalGameCoins ?? 0,
      elapsedSec: state.elapsed,
      winTimeSec: state.winElapsed ?? 1,
      hero: def.hero,
      victoryLine: def.victoryLine,
      scaleX,
      scaleY,
      nowMs,
      fontStack,
    });
  }
}
