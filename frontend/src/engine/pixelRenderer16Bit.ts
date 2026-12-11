import type {
  BiomeType,
  GameDefinition,
  LevelDef,
  PlatformTile,
  SwitchDef,
  WeatherType,
} from "@kids-game/shared";
import type { VisualPalette } from "./paletteShade.ts";
import {
  drawPixelSprite,
  HUD_BOSS_MATRIX,
  HUD_COIN_MATRIX,
  HUD_KEY_MATRIX,
} from "./pixelSprites.ts";

export const RENDER_W = 320;
export const RENDER_H = 240;

export interface HudRenderState {
  score: number;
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
  levelTransitionT: number;
  boss: {
    alive: boolean;
    hp: number;
    maxHp: number;
  } | null;
}

export function renderSkyAndParallax16Bit(
  ctx: CanvasRenderingContext2D,
  biome: BiomeType,
  vp: VisualPalette,
  cx: number,
  cy: number,
  nowMs: number
): void {
  // 1. 3-band sky gradient + 2px checkerboard dithering
  ctx.fillStyle = vp.skyTop;
  ctx.fillRect(0, 0, RENDER_W, 82);
  ctx.fillStyle = vp.skyMid;
  ctx.fillRect(0, 82, RENDER_W, 82);
  ctx.fillStyle = vp.skyBottom;
  ctx.fillRect(0, 164, RENDER_W, RENDER_H - 164);

  // Dither strip between skyTop and skyMid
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

  // 2. Celestial body / atmospheric backdrop
  const t = nowMs / 1000;
  const farShift = Math.floor(cx * 0.25);
  const midShift = Math.floor(cx * 0.52);

  if (biome === "space") {
    // Distant ringed planet + smaller moon
    const px = ((236 - Math.floor(cx * 0.14)) % 380 + 380) % 380 - 30;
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
  } else if (biome === "castle") {
    // Crescent moon
    const mx = ((248 - Math.floor(cx * 0.1)) % 360 + 360) % 360 - 20;
    ctx.fillStyle = vp.celestial;
    ctx.fillRect(mx, 22, 20, 20);
    ctx.fillStyle = vp.skyTop;
    ctx.fillRect(mx + 6, 20, 16, 16);
  } else if (biome === "lava") {
    // Volcanic horizon glow
    ctx.fillStyle = "rgba(240, 110, 48, 0.16)";
    ctx.fillRect(0, 176, RENDER_W, 64);
    ctx.fillStyle = "rgba(255, 168, 70, 0.14)";
    ctx.fillRect(0, 204, RENDER_W, 36);
  } else if (biome === "underwater") {
    // Diagonal light shafts from surface
    ctx.fillStyle = "rgba(180, 245, 245, 0.11)";
    for (let i = 0; i < 4; i += 1) {
      const rx = ((i * 88 + 20 - Math.floor(cx * 0.18 + Math.sin(t + i) * 4)) % 360 + 360) % 360 - 24;
      for (let step = 0; step < 8; step += 1) {
        ctx.fillRect(rx + step * 3, step * 22, 14, 22);
      }
    }
  } else {
    // Warm sun / bright moon disc
    const sx = ((254 - Math.floor(cx * 0.08)) % 360 + 360) % 360 - 20;
    ctx.fillStyle = "rgba(255, 248, 210, 0.18)";
    ctx.fillRect(sx - 4, 18, 28, 28);
    ctx.fillStyle = vp.celestial;
    ctx.fillRect(sx, 22, 20, 20);
  }

  // 3. Layer 1: Far silhouettes (320x240)
  ctx.fillStyle = vp.parallaxFar;
  if (biome === "forest") {
    for (let i = 0; i < 6; i += 1) {
      const hx = ((i * 68 - farShift) % 408 + 408) % 408 - 44;
      ctx.fillRect(hx, RENDER_H - 58, 62, 58);
      ctx.fillRect(hx + 8, RENDER_H - 70, 46, 12);
      ctx.fillRect(hx + 18, RENDER_H - 78, 26, 8);
    }
  } else if (biome === "snow") {
    for (let i = 0; i < 6; i += 1) {
      const mx = ((i * 64 - farShift) % 384 + 384) % 384 - 36;
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(mx, RENDER_H - 52, 52, 52);
      ctx.fillRect(mx + 8, RENDER_H - 74, 36, 22);
      ctx.fillRect(mx + 16, RENDER_H - 92, 20, 18);
      // Snow cap
      ctx.fillStyle = vp.platTopLight;
      ctx.fillRect(mx + 16, RENDER_H - 92, 20, 10);
      ctx.fillRect(mx + 12, RENDER_H - 82, 28, 6);
    }
  } else if (biome === "castle") {
    for (let i = 0; i < 7; i += 1) {
      const tx = ((i * 58 - farShift) % 406 + 406) % 406 - 36;
      const h = i % 2 === 0 ? 86 : 64;
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(tx, RENDER_H - h, 34, h);
      ctx.fillRect(tx, RENDER_H - h - 8, 9, 8);
      ctx.fillRect(tx + 25, RENDER_H - h - 8, 9, 8);
      // Warm lit window
      ctx.fillStyle = vp.accent;
      ctx.fillRect(tx + 14, RENDER_H - h + 16, 6, 8);
    }
  } else if (biome === "desert") {
    for (let i = 0; i < 4; i += 1) {
      const px = ((i * 96 - farShift) % 384 + 384) % 384 - 48;
      for (let step = 0; step < 9; step += 1) {
        ctx.fillStyle = vp.parallaxFar;
        ctx.fillRect(px + step * 4, RENDER_H - 22 - step * 6, 72 - step * 8, 6);
        // Shadowed right slope
        ctx.fillStyle = vp.parallaxMid;
        ctx.fillRect(px + 36, RENDER_H - 22 - step * 6, Math.max(0, 36 - step * 4), 6);
      }
    }
  } else if (biome === "lava") {
    for (let i = 0; i < 4; i += 1) {
      const vx = ((i * 94 - farShift) % 376 + 376) % 376 - 44;
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(vx, RENDER_H - 54, 66, 54);
      ctx.fillRect(vx + 12, RENDER_H - 82, 42, 28);
      ctx.fillStyle = vp.hazard;
      ctx.fillRect(vx + 24, RENDER_H - 82, 18, 6);
    }
  } else if (biome === "underwater") {
    for (let i = 0; i < 6; i += 1) {
      const rx = ((i * 66 - farShift) % 396 + 396) % 396 - 32;
      ctx.fillStyle = vp.parallaxFar;
      ctx.fillRect(rx, RENDER_H - 70, 14, 70);
      ctx.fillRect(rx + 26, RENDER_H - 58, 14, 58);
      ctx.fillRect(rx, RENDER_H - 74, 40, 10);
    }
  } else if (biome === "sky") {
    for (let i = 0; i < 5; i += 1) {
      const ix = ((i * 80 - farShift) % 400 + 400) % 400 - 40;
      const iy = 86 + (i % 2) * 30;
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect(ix, iy, 52, 12);
      ctx.fillRect(ix + 10, iy - 8, 32, 8);
    }
  } else {
    // space far asteroids
    for (let i = 0; i < 7; i += 1) {
      const ax = ((i * 58 - farShift) % 406 + 406) % 406 - 24;
      const ay = ((i * 41 - Math.floor(cy * 0.35)) % RENDER_H + RENDER_H) % RENDER_H;
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(ax, ay, 14, 10);
      ctx.fillRect(ax + 3, ay - 2, 8, 14);
    }
  }

  // 4. Layer 2: Mid-ground silhouettes (320x240)
  ctx.fillStyle = vp.parallaxMid;
  if (biome === "forest" || biome === "snow") {
    for (let i = 0; i < 9; i += 1) {
      const tx = ((i * 44 - midShift) % 396 + 396) % 396 - 28;
      ctx.fillStyle = vp.parallaxMid;
      ctx.fillRect(tx + 9, RENDER_H - 42, 6, 42);
      ctx.fillRect(tx, RENDER_H - 40, 24, 16);
      ctx.fillRect(tx + 4, RENDER_H - 54, 16, 14);
      ctx.fillRect(tx + 8, RENDER_H - 64, 8, 10);
      if (biome === "snow") {
        ctx.fillStyle = vp.platTopLight;
        ctx.fillRect(tx + 8, RENDER_H - 64, 8, 4);
      }
    }
  } else if (biome === "desert") {
    for (let i = 0; i < 7; i += 1) {
      const dx = ((i * 56 - midShift) % 392 + 392) % 392 - 24;
      ctx.fillRect(dx + 6, RENDER_H - 36, 6, 36);
      ctx.fillRect(dx, RENDER_H - 26, 6, 8);
      ctx.fillRect(dx + 12, RENDER_H - 30, 6, 8);
    }
  } else if (biome === "underwater") {
    for (let i = 0; i < 10; i += 1) {
      const kx = ((i * 38 - midShift) % 380 + 380) % 380 - 16;
      const sway = Math.round(Math.sin(t * 2 + i) * 2);
      ctx.fillRect(kx, RENDER_H - 40, 5, 40);
      ctx.fillRect(kx + sway, RENDER_H - 56, 5, 18);
    }
  } else if (biome === "lava" || biome === "castle") {
    for (let i = 0; i < 7; i += 1) {
      const px = ((i * 58 - midShift) % 406 + 406) % 406 - 24;
      ctx.fillStyle = vp.parallaxMid;
      ctx.fillRect(px, RENDER_H - 48, 14, 48);
      ctx.fillStyle = vp.accent;
      ctx.fillRect(px + 4, RENDER_H - 52, 6, 4);
    }
  } else if (biome === "sky") {
    ctx.fillStyle = "rgba(255,255,255,0.34)";
    for (let i = 0; i < 5; i += 1) {
      const sx = ((i * 76 - midShift) % 380 + 380) % 380 - 30;
      const sy = 150 + (i % 2) * 26;
      ctx.fillRect(sx, sy, 40, 10);
      ctx.fillRect(sx + 8, sy - 6, 24, 6);
    }
  } else {
    // space mid crystals/satellites
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    for (let i = 0; i < 8; i += 1) {
      const sx = ((i * 48 - midShift) % 384 + 384) % 384 - 20;
      const sy = ((i * 37 - Math.floor(cy * 0.5)) % RENDER_H + RENDER_H) % RENDER_H;
      ctx.fillRect(sx, sy, 8, 6);
    }
  }
}

export function renderWeather16Bit(
  ctx: CanvasRenderingContext2D,
  weather: WeatherType,
  cx: number,
  cy: number,
  nowMs: number
): void {
  if (weather === "none") return;
  const t = nowMs / 1000;

  if (weather === "stars") {
    for (let i = 0; i < 24; i += 1) {
      const sx = (i * 53 + 17) % RENDER_W;
      const sy = ((i * 71 - Math.floor(cy * 0.4)) % RENDER_H + RENDER_H) % RENDER_H;
      const phase = Math.floor(t * 2.5 + i) % 4;
      ctx.fillStyle = phase === 0 ? "rgba(255,255,255,0.85)" : "rgba(220,235,255,0.45)";
      if (phase === 0) {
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
      ctx.fillStyle = i % 2 === 0 ? "rgba(248,178,66,0.86)" : "rgba(232,90,48,0.78)";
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
  biome: BiomeType,
  vp: VisualPalette,
  nowMs: number
): void {
  if (p.kind !== "solid" || pw < 28) return;
  const seed = Math.abs(Math.round(p.x * 7 + p.y * 13));
  const t = nowMs / 1000;

  if (biome === "forest") {
    // Grass tufts + occasional flower/mushroom
    for (let offset = 8; offset < pw - 12; offset += 24) {
      const gx = px + offset;
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(gx - 1, py - 5, 7, 5);
      ctx.fillStyle = vp.decorPrimary;
      ctx.fillRect(gx, py - 4, 2, 4);
      ctx.fillRect(gx + 3, py - 3, 2, 3);
      if ((seed + offset) % 48 === 0) {
        ctx.fillStyle = vp.decorAccent;
        ctx.fillRect(gx + 1, py - 6, 3, 2);
      }
    }
  } else if (biome === "castle" || biome === "lava") {
    // Flickering torch on wider platforms
    if (pw >= 48 && seed % 2 === 0) {
      const tx = px + Math.floor(pw / 2) - 2;
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(tx - 1, py - 10, 6, 10);
      ctx.fillStyle = "#5C4033";
      ctx.fillRect(tx, py - 6, 4, 6);
      const flicker = Math.floor(t * 8 + seed) % 2 === 0;
      ctx.fillStyle = vp.hazard;
      ctx.fillRect(tx - 1, py - 10, 6, 4);
      ctx.fillStyle = flicker ? "#FFF1A8" : vp.accent;
      ctx.fillRect(tx, py - (flicker ? 11 : 10), 4, 3);
    }
  } else if (biome === "snow") {
    // Small snow mound
    if (pw >= 40) {
      const sx = px + 10 + (seed % Math.max(8, pw - 26));
      ctx.fillStyle = vp.platTopLight;
      ctx.fillRect(sx, py - 3, 10, 3);
      ctx.fillRect(sx + 2, py - 5, 6, 2);
    }
  } else if (biome === "desert") {
    // Mini pixel cactus
    if (pw >= 44 && seed % 3 !== 0) {
      const cx = px + 12 + (seed % Math.max(8, pw - 26));
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(cx - 1, py - 10, 6, 10);
      ctx.fillStyle = vp.decorPrimary;
      ctx.fillRect(cx, py - 9, 4, 9);
      ctx.fillRect(cx - 3, py - 7, 3, 3);
      ctx.fillRect(cx + 4, py - 6, 3, 3);
    }
  } else if (biome === "underwater") {
    // Swaying mini coral/kelp
    const cx = px + 8 + (seed % Math.max(6, pw - 20));
    const sway = Math.round(Math.sin(t * 2.5 + seed) * 1);
    ctx.fillStyle = vp.decorPrimary;
    ctx.fillRect(cx, py - 6, 3, 6);
    ctx.fillRect(cx + sway, py - 10, 3, 4);
  } else if (biome === "space") {
    // Blinking tech beacon
    const bx = px + pw - 10;
    const on = Math.floor(t * 2 + seed) % 2 === 0;
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(bx - 1, py - 5, 5, 5);
    ctx.fillStyle = on ? vp.accentLight : vp.platBodyDark;
    ctx.fillRect(bx, py - 4, 3, 3);
  }
}

export function renderPlatformsAndDecor16Bit(
  ctx: CanvasRenderingContext2D,
  platforms: Array<PlatformTile & { visible: boolean; blinkT: number }>,
  switches: SwitchDef[],
  switchesActivated: boolean[],
  biome: BiomeType,
  vp: VisualPalette,
  cx: number,
  cy: number,
  nowMs: number
): void {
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
    if (!p.visible) continue;
    const px = Math.round((p.x - cx) * 2);
    const py = Math.round((p.y - cy) * 2);
    const pw = Math.round(p.w * 2);
    const ph = Math.max(10, Math.round(p.h * 2));
    if (px + pw < -12 || px > RENDER_W + 12 || py + ph < -12 || py > RENDER_H + 12) {
      continue;
    }

    if (p.kind === "hazard") {
      // 16-bit hazard: metallic spikes on dark base or glowing lava crest
      ctx.fillStyle = vp.platOutline;
      ctx.fillRect(px, py + 2, pw, ph - 2);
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
      continue;
    }

    // Outer 1px dark outline around platform
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(px - 1, py - 1, pw + 2, ph + 2);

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

    // Solid, moving, or disappearing platform
    const isBlinking = p.kind === "disappearing" && p.blinkT > 0;
    ctx.fillStyle = isBlinking ? vp.accentLight : vp.platBody;
    ctx.fillRect(px, py, pw, ph);

    // Bottom shadow & masonry lines
    ctx.fillStyle = vp.platBodyDark;
    ctx.fillRect(px, py + ph - 3, pw, 3);
    for (let mx = px + 10; mx < px + pw - 6; mx += 16) {
      ctx.fillRect(mx, py + 5, 1, Math.max(2, ph - 8));
    }
    if (ph >= 12) {
      ctx.fillRect(px + 2, py + Math.floor(ph / 2), pw - 4, 1);
    }

    // Top biome trim (grass, snow, stone, rivets)
    ctx.fillStyle = isBlinking ? "#FFF5C8" : vp.platTop;
    ctx.fillRect(px, py, pw, 4);
    ctx.fillStyle = vp.platTopLight;
    ctx.fillRect(px + 1, py, pw - 2, 2);

    // Overhanging organic/stone drips along bottom of top trim
    if (!isBlinking && (biome === "forest" || biome === "snow" || biome === "underwater")) {
      ctx.fillStyle = vp.platTop;
      for (let dx = px + 3; dx < px + pw - 4; dx += 10) {
        ctx.fillRect(dx, py + 4, 3, 2);
      }
    }

    // Cracks on disappearing platforms
    if (p.kind === "disappearing") {
      ctx.fillStyle = vp.platOutline;
      for (let kx = px + 8; kx < px + pw - 8; kx += 18) {
        ctx.fillRect(kx, py + 3, 2, 4);
        ctx.fillRect(kx + 2, py + 6, 2, 3);
      }
    }

    // Surface decor (grass tufts, torches, cacti, snow mounds, beacons)
    renderPlatformDecor16Bit(ctx, p, px, py, pw, biome, vp, nowMs);
  }
}

export function renderContactShadow16Bit(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  bottomY: number,
  width: number
): void {
  ctx.fillStyle = "rgba(10, 14, 20, 0.36)";
  const w = Math.max(8, Math.round(width));
  ctx.fillRect(Math.round(centerX - w / 2), Math.round(bottomY - 1), w, 2);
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

  // Coin pixel icon
  drawPixelSprite(
    ctx,
    HUD_COIN_MATRIX,
    6 * scaleX,
    5 * scaleY,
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
    drawPixelSprite(
      ctx,
      HUD_KEY_MATRIX,
      keyIconX,
      5 * scaleY,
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

  // 5. Level transition overlay
  const activeLevels: LevelDef[] =
    def.levels && def.levels.length > 0 ? def.levels : [def.level];
  if (state.levelTransitionT > 0 && !state.won) {
    const nextNum = Math.min(state.totalLevels, state.levelIndex + 2);
    const nextLevel = activeLevels[Math.min(activeLevels.length - 1, state.levelIndex + 1)];
    const boxX = 14 * scaleX;
    const boxY = 28 * scaleY;
    const boxW = 132 * scaleX;
    const boxH = 62 * scaleY;
    ctx.fillStyle = "rgba(10, 16, 20, 0.9)";
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = vp.accent;
    ctx.lineWidth = 2 * s;
    ctx.strokeRect(boxX + 1 * scaleX, boxY + 1 * scaleY, boxW - 2 * scaleX, boxH - 2 * scaleY);
    ctx.strokeStyle = vp.accentDark;
    ctx.lineWidth = 1 * s;
    ctx.strokeRect(boxX + 4 * scaleX, boxY + 4 * scaleY, boxW - 8 * scaleX, boxH - 8 * scaleY);

    ctx.textAlign = "center";
    ctx.fillStyle = vp.accentLight;
    ctx.font = `700 ${Math.round(9 * s)}px ${fontStack}`;
    ctx.fillText(`УРОВЕНЬ ${nextNum}/${state.totalLevels}`, 80 * scaleX, 48 * scaleY);

    ctx.fillStyle = "#F7F4E8";
    ctx.font = `700 ${Math.round(6.5 * s)}px ${fontStack}`;
    if (nextLevel?.name) {
      ctx.fillText(nextLevel.name.slice(0, 20), 80 * scaleX, 62 * scaleY);
    }
    ctx.fillText(`ОЧКИ: ${state.score}`, 80 * scaleX, 76 * scaleY);
    ctx.textAlign = "left";
  }

  // 6. Win overlay
  if (state.won) {
    const pulse = Math.floor(nowMs / 400) % 2 === 0;
    const boxX = 18 * scaleX;
    const boxY = 30 * scaleY;
    const boxW = 124 * scaleX;
    const boxH = 58 * scaleY;
    ctx.fillStyle = "rgba(10, 16, 20, 0.88)";
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = pulse ? vp.accentLight : vp.accent;
    ctx.lineWidth = 2 * s;
    ctx.strokeRect(boxX + 1 * scaleX, boxY + 1 * scaleY, boxW - 2 * scaleX, boxH - 2 * scaleY);
    ctx.strokeStyle = vp.accentDark;
    ctx.lineWidth = 1 * s;
    ctx.strokeRect(boxX + 4 * scaleX, boxY + 4 * scaleY, boxW - 8 * scaleX, boxH - 8 * scaleY);

    ctx.textAlign = "center";
    ctx.fillStyle = vp.accentLight;
    ctx.font = `700 ${Math.round(9 * s)}px ${fontStack}`;
    ctx.fillText("ПОБЕДА!", 80 * scaleX, 48 * scaleY);

    ctx.fillStyle = "#F7F4E8";
    ctx.font = `700 ${Math.round(6.5 * s)}px ${fontStack}`;
    ctx.fillText(`ОЧКИ: ${state.score}`, 80 * scaleX, 62 * scaleY);
    ctx.fillText("START — ЕЩЁ РАЗ", 80 * scaleX, 76 * scaleY);
    ctx.textAlign = "left";
  }
}
