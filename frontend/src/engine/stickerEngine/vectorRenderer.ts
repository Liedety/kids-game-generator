import { getStickerImage } from "./svgCache.ts";
import {
  STICKER_VIEW_H,
  STICKER_VIEW_W,
  type StickerWorldState,
} from "./physics.ts";

const INK_COLOR = "#1F2329";

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawCartoonStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points = 5
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (Math.PI * i) / points - Math.PI / 2;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawCrumbleCracks(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  ph: number,
  intensity: number
): void {
  ctx.save();
  ctx.strokeStyle = `rgba(69, 26, 3, ${0.35 + intensity * 0.55})`;
  ctx.lineWidth = 1.6 + intensity * 1.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const cracks = [0.28, 0.55, 0.78];
  for (let i = 0; i < cracks.length; i += 1) {
    const cx = px + pw * cracks[i]!;
    ctx.beginPath();
    ctx.moveTo(cx, py + 2);
    ctx.lineTo(cx - 5, py + ph * 0.48);
    ctx.lineTo(cx + 4, py + ph * 0.72);
    ctx.lineTo(cx - 2, py + ph - 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStickerOrFallback(
  ctx: CanvasRenderingContext2D,
  svgMarkup: string,
  cx: number,
  cy: number,
  w: number,
  h: number,
  fallbackColor: string,
  opts?: {
    flipX?: boolean;
    tilt?: number;
    squashX?: number;
    squashY?: number;
    alpha?: number;
  }
): void {
  const img = getStickerImage(svgMarkup);
  ctx.save();
  ctx.translate(cx, cy);
  if (opts?.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  if (opts?.tilt) ctx.rotate(opts.tilt);
  ctx.scale(
    (opts?.flipX ? -1 : 1) * (opts?.squashX ?? 1),
    opts?.squashY ?? 1
  );

  if (img) {
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    drawRoundedRect(ctx, -w / 2, -h / 2, w, h, Math.min(w, h) * 0.34);
    ctx.fillStyle = fallbackColor;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(-w * 0.14, -h * 0.1, w * 0.1, 0, Math.PI * 2);
    ctx.arc(w * 0.14, -h * 0.1, w * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function wrapParallax(value: number, span: number): number {
  if (span <= 0) return 0;
  return ((value % span) + span) % span;
}

function isHexDark(hex: string): boolean {
  const trimmed = hex.trim();
  const shortMatch = /^#([0-9a-f]{3})$/i.exec(trimmed);
  const fullHex = shortMatch
    ? shortMatch[1]!.replace(/./g, (ch) => ch + ch)
    : /^#([0-9a-f]{6})$/i.exec(trimmed)?.[1];
  if (!fullHex) return false;
  const num = parseInt(fullHex, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.35;
}

function drawCloudsAndHills(
  ctx: CanvasRenderingContext2D,
  world: StickerWorldState,
  camX: number,
  viewW: number,
  offsetY: number
): void {
  const { act } = world;
  const isDarkSky = act.biome === "space" || isHexDark(act.skyTop);
  const isUnderwater = act.biome === "underwater";

  // Clouds / celestial blobs
  ctx.save();
  ctx.fillStyle = isDarkSky
    ? "rgba(255,255,255,0.12)"
    : isUnderwater
      ? "rgba(255,255,255,0.22)"
      : "rgba(255,255,255,0.72)";
  const spanW = viewW + 180;
  for (let i = 0; i < 7; i += 1) {
    const cx = wrapParallax(i * 230 - camX * 0.18, spanW) - 60;
    const cy = offsetY + 54 + (i % 3) * 38;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 24, cy + 5, 24, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26, cy + 5, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far parallax hills
  const horizonY = offsetY + STICKER_VIEW_H;
  ctx.fillStyle = isDarkSky
    ? "rgba(255,255,255,0.06)"
    : isUnderwater
      ? "rgba(255,255,255,0.16)"
      : "rgba(255,255,255,0.34)";
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  for (let x = 0; x <= viewW + 40; x += 40) {
    const wx = x + camX * 0.25;
    const hy = horizonY - 95 - Math.sin(wx * 0.008) * 32 - Math.cos(wx * 0.015) * 14;
    ctx.lineTo(x, hy);
  }
  ctx.lineTo(viewW + 40, horizonY);
  ctx.closePath();
  ctx.fill();

  // Near parallax hills tinted from ground color
  ctx.fillStyle = act.groundBody;
  ctx.globalAlpha = 0.22;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  for (let x = 0; x <= viewW + 32; x += 32) {
    const wx = x + camX * 0.45;
    const hy = horizonY - 52 - Math.sin(wx * 0.012 + 1.2) * 24;
    ctx.lineTo(x, hy);
  }
  ctx.lineTo(viewW + 32, horizonY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawBiomeDecor(ctx, world, camX, viewW, offsetY);
}

function drawBiomeDecor(
  ctx: CanvasRenderingContext2D,
  world: StickerWorldState,
  camX: number,
  viewW: number,
  offsetY: number
): void {
  const { act, time } = world;
  const horizonY = offsetY + STICKER_VIEW_H;
  ctx.save();

  switch (act.biome) {
    case "forest": {
      // Layer 1: Misty conifer treeline ridge + soft canopy sunbeams
      ctx.fillStyle = "rgba(16, 185, 129, 0.16)";
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let x = 0; x <= viewW + 28; x += 28) {
        const wx = x + camX * 0.18;
        const hy =
          horizonY -
          84 -
          Math.abs(Math.sin(wx * 0.018)) * 34 -
          Math.cos(wx * 0.007) * 8;
        ctx.lineTo(x, hy);
      }
      ctx.lineTo(viewW + 28, horizonY);
      ctx.closePath();
      ctx.fill();

      const beamSpan = viewW + 260;
      ctx.fillStyle = "rgba(255, 255, 255, 0.10)";
      for (let i = 0; i < 3; i += 1) {
        const sx = wrapParallax(i * 340 + 120 - camX * 0.1, beamSpan) - 90;
        ctx.beginPath();
        ctx.moveTo(sx - 20, offsetY);
        ctx.lineTo(sx + 22, offsetY);
        ctx.lineTo(sx + 88, horizonY);
        ctx.lineTo(sx + 28, horizonY);
        ctx.closePath();
        ctx.fill();
      }

      // Layer 2: Softened midground pines + drifting pollen motes
      const treeSpan = viewW + 180;
      for (let i = 0; i < 6; i += 1) {
        const x = wrapParallax(i * 220 - camX * 0.36, treeSpan) - 60;
        const base = horizonY - 40;
        ctx.fillStyle = "rgba(120, 53, 15, 0.34)";
        ctx.fillRect(x - 6, base - 26, 12, 30);
        ctx.fillStyle = "rgba(16, 185, 129, 0.32)";
        ctx.beginPath();
        ctx.moveTo(x, base - 95);
        ctx.lineTo(x - 28, base - 38);
        ctx.lineTo(x + 28, base - 38);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(5, 150, 105, 0.28)";
        ctx.beginPath();
        ctx.moveTo(x, base - 72);
        ctx.lineTo(x - 34, base - 20);
        ctx.lineTo(x + 34, base - 20);
        ctx.closePath();
        ctx.fill();
      }

      const moteSpan = viewW + 60;
      ctx.fillStyle = "rgba(254, 240, 138, 0.42)";
      for (let i = 0; i < 12; i += 1) {
        const mx = wrapParallax(i * 96 + time * 12 - camX * 0.24, moteSpan) - 20;
        const my = horizonY - 45 - ((i * 37) % 190) + Math.sin(time * 2 + i) * 7;
        ctx.beginPath();
        ctx.arc(mx, my, 2.2 + (i % 2) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "candy": {
      // Layer 1: Pastel frosting-wave ridge with soft cream trim
      ctx.fillStyle = "rgba(244, 114, 182, 0.14)";
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let x = 0; x <= viewW + 24; x += 24) {
        const wx = x + camX * 0.2;
        const hy = horizonY - 68 - Math.abs(Math.sin(wx * 0.022)) * 28;
        ctx.lineTo(x, hy);
      }
      ctx.lineTo(viewW + 24, horizonY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= viewW + 24; x += 24) {
        const wx = x + camX * 0.2;
        const hy = horizonY - 68 - Math.abs(Math.sin(wx * 0.022)) * 28;
        if (x === 0) ctx.moveTo(x, hy);
        else ctx.lineTo(x, hy);
      }
      ctx.stroke();

      // Layer 2: Softened lollipops (zero INK_COLOR stroke) + pastel sprinkle motes
      const lolliSpan = viewW + 180;
      for (let i = 0; i < 5; i += 1) {
        const x = wrapParallax(i * 250 - camX * 0.35, lolliSpan) - 50;
        const topY = horizonY - 125 - (i % 2) * 25;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.52)";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x, horizonY);
        ctx.lineTo(x, topY + 18);
        ctx.stroke();
        ctx.fillStyle =
          i % 2 === 0 ? "rgba(244, 114, 182, 0.30)" : "rgba(56, 189, 248, 0.26)";
        ctx.beginPath();
        ctx.arc(x, topY, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, topY, 11, 0, Math.PI * 1.4);
        ctx.stroke();
      }

      const sprinkleSpan = viewW + 60;
      for (let i = 0; i < 12; i += 1) {
        const sx = wrapParallax(i * 105 - camX * 0.18, sprinkleSpan) - 20;
        const sy = offsetY + 48 + ((i * 61) % 240) + Math.sin(time * 1.5 + i) * 5;
        ctx.fillStyle =
          i % 2 === 0 ? "rgba(255, 255, 255, 0.48)" : "rgba(244, 114, 182, 0.26)";
        ctx.beginPath();
        ctx.arc(sx, sy, 2.3 + (i % 2) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "space": {
      // Layer 1: Translucent nebula bands + distant cratered moon
      const nebulaSpan = viewW + 380;
      const nx1 = wrapParallax(viewW * 0.3 - camX * 0.05, nebulaSpan) - 120;
      const nx2 = wrapParallax(viewW * 0.72 - camX * 0.05, nebulaSpan) - 120;
      ctx.fillStyle = "rgba(129, 140, 248, 0.11)";
      ctx.beginPath();
      ctx.ellipse(nx1, offsetY + 115, 160, 42, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(56, 189, 248, 0.08)";
      ctx.beginPath();
      ctx.ellipse(nx2, offsetY + 180, 145, 36, 0.18, 0, Math.PI * 2);
      ctx.fill();

      const moonSpan = viewW + 240;
      const moonX = wrapParallax(viewW * 0.28 - camX * 0.1, moonSpan) - 60;
      const moonY = offsetY + 88;
      ctx.fillStyle = "rgba(226, 232, 240, 0.14)";
      ctx.beginPath();
      ctx.arc(moonX, moonY, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(30, 27, 75, 0.18)";
      ctx.beginPath();
      ctx.arc(moonX - 8, moonY - 6, 6, 0, Math.PI * 2);
      ctx.arc(moonX + 10, moonY + 7, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Layer 2: Twinkling stars, softened ringed planet, and slow stardust
      ctx.fillStyle = "#FEF08A";
      const starSpan = viewW + 60;
      for (let i = 0; i < 18; i += 1) {
        const sx = wrapParallax(i * 113 - camX * 0.14, starSpan) - 20;
        const sy = offsetY + 28 + ((i * 53) % 210);
        const tw = 1.6 + Math.sin(time * 3 + i) * 0.9;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.8, tw), 0, Math.PI * 2);
        ctx.fill();
      }

      const planetSpan = viewW + 220;
      const px = wrapParallax(viewW * 0.78 - camX * 0.08, planetSpan) - 40;
      const py = offsetY + 95;
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = "#F472B6";
      ctx.beginPath();
      ctx.arc(px, py, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(px, py, 44, 10, -0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const dustSpan = viewW + 60;
      ctx.fillStyle = "rgba(224, 242, 254, 0.28)";
      for (let i = 0; i < 12; i += 1) {
        const dx = wrapParallax(i * 102 - camX * 0.18 - time * 8, dustSpan) - 20;
        const dy = offsetY + 55 + ((i * 41) % 245);
        ctx.beginPath();
        ctx.arc(dx, dy, 1.5 + (i % 2) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "underwater": {
      // Layer 1: Sunlit caustic rays + swaying kelp & low coral silhouettes
      const raySpan = viewW + 260;
      ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
      for (let i = 0; i < 4; i += 1) {
        const rx = wrapParallax(i * 270 + 80 - camX * 0.08, raySpan) - 80;
        ctx.beginPath();
        ctx.moveTo(rx - 14, offsetY);
        ctx.lineTo(rx + 18, offsetY);
        ctx.lineTo(rx + 74, horizonY);
        ctx.lineTo(rx + 20, horizonY);
        ctx.closePath();
        ctx.fill();
      }

      const coralSpan = viewW + 220;
      ctx.fillStyle = "rgba(13, 148, 136, 0.16)";
      for (let i = 0; i < 4; i += 1) {
        const cx = wrapParallax(i * 270 + 90 - camX * 0.22, coralSpan) - 60;
        ctx.beginPath();
        ctx.ellipse(cx, horizonY - 12, 34, 24, 0, Math.PI, 0);
        ctx.fill();
      }

      const kelpSpan = viewW + 180;
      ctx.strokeStyle = "rgba(15, 118, 110, 0.20)";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      for (let i = 0; i < 6; i += 1) {
        const kx = wrapParallax(i * 195 + 40 - camX * 0.26, kelpSpan) - 40;
        const sway = Math.sin(time * 2 + i) * 12;
        const topY = horizonY - 82 - (i % 3) * 18;
        ctx.beginPath();
        ctx.moveTo(kx, horizonY);
        ctx.quadraticCurveTo(kx + sway, (horizonY + topY) * 0.5, kx + sway * 0.7, topY);
        ctx.stroke();
      }

      // Layer 2: Distant tiny fish silhouettes + rising bubble rings
      const fishSpan = viewW + 180;
      ctx.fillStyle = "rgba(14, 116, 144, 0.18)";
      for (let i = 0; i < 3; i += 1) {
        const fx = wrapParallax(i * 310 - camX * 0.18 - time * 14, fishSpan) - 40;
        const fy = offsetY + 125 + i * 54 + Math.sin(time * 1.8 + i) * 6;
        ctx.beginPath();
        ctx.ellipse(fx, fy, 11, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(fx + 9, fy);
        ctx.lineTo(fx + 16, fy - 5);
        ctx.lineTo(fx + 16, fy + 5);
        ctx.closePath();
        ctx.fill();
      }

      const bubbleSpan = viewW + 80;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.40)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i += 1) {
        const bx = wrapParallax(i * 140 - camX * 0.25, bubbleSpan);
        const by = horizonY - (wrapParallax(time * 38 + i * 47, 340) + 20);
        ctx.beginPath();
        ctx.arc(bx, by, 4 + (i % 3) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case "desert": {
      // Layer 1: Sun halo + softened sun + rolling sand dune ridge
      ctx.fillStyle = "rgba(250, 204, 21, 0.22)";
      ctx.beginPath();
      ctx.arc(viewW - 95, offsetY + 75, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(250, 204, 21, 0.75)";
      ctx.beginPath();
      ctx.arc(viewW - 95, offsetY + 75, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(217, 119, 6, 0.16)";
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let x = 0; x <= viewW + 32; x += 32) {
        const wx = x + camX * 0.16;
        const hy = horizonY - 58 - Math.sin(wx * 0.01) * 22 - Math.cos(wx * 0.018) * 12;
        ctx.lineTo(x, hy);
      }
      ctx.lineTo(viewW + 32, horizonY);
      ctx.closePath();
      ctx.fill();

      // Layer 2: Softened pyramids + sparse saguaro silhouettes + drifting sand motes
      const pyrSpan = viewW + 220;
      ctx.fillStyle = "rgba(217, 119, 6, 0.24)";
      for (let i = 0; i < 4; i += 1) {
        const x = wrapParallax(i * 290 - camX * 0.28, pyrSpan) - 80;
        ctx.beginPath();
        ctx.moveTo(x, horizonY - 120);
        ctx.lineTo(x - 75, horizonY);
        ctx.lineTo(x + 75, horizonY);
        ctx.closePath();
        ctx.fill();
      }

      const cactusSpan = viewW + 240;
      ctx.fillStyle = "rgba(180, 83, 9, 0.18)";
      for (let i = 0; i < 4; i += 1) {
        const cx = wrapParallax(i * 280 + 130 - camX * 0.36, cactusSpan) - 60;
        const base = horizonY - 16;
        ctx.fillRect(cx - 4, base - 46, 8, 46);
        ctx.fillRect(cx - 14, base - 34, 10, 6);
        ctx.fillRect(cx - 14, base - 44, 6, 16);
        ctx.fillRect(cx + 4, base - 28, 10, 6);
        ctx.fillRect(cx + 8, base - 38, 6, 16);
      }

      const sandSpan = viewW + 60;
      ctx.fillStyle = "rgba(254, 243, 199, 0.40)";
      for (let i = 0; i < 10; i += 1) {
        const sx = wrapParallax(i * 114 + time * 18 - camX * 0.22, sandSpan) - 20;
        const sy = horizonY - 30 - ((i * 29) % 150) + Math.sin(time * 2.2 + i) * 4;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.8 + (i % 2) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "snow": {
      // Layer 1: Alpine snow-capped mountain range
      ctx.fillStyle = "rgba(148, 163, 184, 0.22)";
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let x = 0; x <= viewW + 48; x += 48) {
        const wx = x + camX * 0.15;
        const peak = horizonY - 90 - Math.abs(Math.sin(wx * 0.014)) * 65;
        ctx.lineTo(x, peak);
      }
      ctx.lineTo(viewW + 48, horizonY);
      ctx.closePath();
      ctx.fill();

      const capSpan = viewW + 220;
      ctx.fillStyle = "rgba(255, 255, 255, 0.40)";
      for (let i = 0; i < 5; i += 1) {
        const px = wrapParallax(i * 230 + 60 - camX * 0.15, capSpan) - 60;
        const topY = horizonY - 146 - (i % 2) * 14;
        ctx.beginPath();
        ctx.moveTo(px, topY);
        ctx.lineTo(px - 22, topY + 26);
        ctx.lineTo(px + 22, topY + 26);
        ctx.closePath();
        ctx.fill();
      }

      // Layer 2: Faint frosted pine silhouettes + falling snow dots
      const pineSpan = viewW + 220;
      for (let i = 0; i < 5; i += 1) {
        const tx = wrapParallax(i * 225 - camX * 0.28, pineSpan) - 60;
        const base = horizonY - 22;
        ctx.fillStyle = "rgba(100, 116, 139, 0.16)";
        ctx.beginPath();
        ctx.moveTo(tx, base - 74);
        ctx.lineTo(tx - 24, base);
        ctx.lineTo(tx + 24, base);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
        ctx.beginPath();
        ctx.moveTo(tx, base - 74);
        ctx.lineTo(tx - 10, base - 46);
        ctx.lineTo(tx + 10, base - 46);
        ctx.closePath();
        ctx.fill();
      }

      const snowSpan = viewW + 40;
      ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
      for (let i = 0; i < 16; i += 1) {
        const sx = wrapParallax(
          i * 97 - camX * 0.22 + Math.sin(time + i) * 12,
          snowSpan
        );
        const sy = offsetY + wrapParallax(time * 42 + i * 37, STICKER_VIEW_H);
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "castle": {
      // Layer 1: Distant fortress wall & keep spires
      const wallSpan = viewW + 240;
      ctx.fillStyle = "rgba(71, 85, 105, 0.14)";
      for (let i = 0; i < 4; i += 1) {
        const wx = wrapParallax(i * 290 + 120 - camX * 0.18, wallSpan) - 70;
        ctx.fillRect(wx - 48, horizonY - 96, 96, 96);
        ctx.beginPath();
        ctx.moveTo(wx, horizonY - 156);
        ctx.lineTo(wx - 22, horizonY - 96);
        ctx.lineTo(wx + 22, horizonY - 96);
        ctx.closePath();
        ctx.fill();
      }

      // Layer 2: Softened battlement towers with warm arched windows + ember motes
      const towerSpan = viewW + 200;
      for (let i = 0; i < 4; i += 1) {
        const x = wrapParallax(i * 290 - camX * 0.32, towerSpan) - 60;
        ctx.fillStyle = "rgba(71, 85, 105, 0.22)";
        ctx.fillRect(x - 28, horizonY - 140, 56, 140);
        ctx.fillRect(x - 32, horizonY - 152, 14, 16);
        ctx.fillRect(x - 7, horizonY - 152, 14, 16);
        ctx.fillRect(x + 18, horizonY - 152, 14, 16);
        ctx.fillStyle = "rgba(250, 204, 21, 0.26)";
        ctx.beginPath();
        ctx.arc(x, horizonY - 102, 6, Math.PI, 0);
        ctx.lineTo(x + 6, horizonY - 84);
        ctx.lineTo(x - 6, horizonY - 84);
        ctx.closePath();
        ctx.fill();
      }

      const emberSpan = viewW + 60;
      ctx.fillStyle = "rgba(251, 146, 60, 0.30)";
      for (let i = 0; i < 10; i += 1) {
        const ex = wrapParallax(i * 116 - camX * 0.22 + Math.sin(time + i) * 8, emberSpan) - 20;
        const ey = horizonY - (wrapParallax(time * 24 + i * 43, 240) + 18);
        ctx.beginPath();
        ctx.arc(ex, ey, 2 + (i % 2) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "sky":
    default: {
      // Layer 1: Distant floating sky-islands
      const islandSpan = viewW + 260;
      for (let i = 0; i < 3; i += 1) {
        const ix = wrapParallax(i * 340 - camX * 0.12, islandSpan) - 80;
        const iy = horizonY - 158 - (i % 2) * 32;
        ctx.fillStyle = "rgba(125, 211, 252, 0.28)";
        ctx.beginPath();
        ctx.moveTo(ix - 36, iy);
        ctx.lineTo(ix + 36, iy);
        ctx.lineTo(ix + 12, iy + 22);
        ctx.lineTo(ix - 10, iy + 22);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.40)";
        ctx.beginPath();
        ctx.ellipse(ix, iy - 2, 42, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer 2: Wrapped soft rainbow arc + distant hot-air balloons + drifting sun motes
      const rx = wrapParallax(viewW * 0.55 - camX * 0.06, viewW + 440) - 220;
      const ry = horizonY - 40;
      const colors = [
        "rgba(255,90,54,0.20)",
        "rgba(250,204,21,0.20)",
        "rgba(0,168,150,0.20)",
      ];
      for (let r = 0; r < colors.length; r += 1) {
        ctx.strokeStyle = colors[r]!;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(rx, ry, 180 - r * 11, Math.PI, 0);
        ctx.stroke();
      }

      const balloonSpan = viewW + 280;
      for (let i = 0; i < 2; i += 1) {
        const bx = wrapParallax(i * 460 + 180 - camX * 0.1, balloonSpan) - 70;
        const by = offsetY + 95 + i * 38 + Math.sin(time * 1.1 + i * 2) * 5;
        ctx.fillStyle = "rgba(56, 189, 248, 0.20)";
        ctx.beginPath();
        ctx.ellipse(bx, by, 16, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
        ctx.beginPath();
        ctx.ellipse(bx, by, 6, 19, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(180, 83, 9, 0.22)";
        ctx.fillRect(bx - 5, by + 24, 10, 7);
      }

      const skyMoteSpan = viewW + 60;
      ctx.fillStyle = "rgba(255, 255, 255, 0.38)";
      for (let i = 0; i < 10; i += 1) {
        const mx = wrapParallax(i * 118 + time * 14 - camX * 0.16, skyMoteSpan) - 20;
        const my = offsetY + 42 + ((i * 59) % 240) + Math.sin(time * 1.4 + i) * 6;
        ctx.beginPath();
        ctx.arc(mx, my, 2.2 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}

export function renderStickerWorld(
  ctx: CanvasRenderingContext2D,
  world: StickerWorldState,
  cssW: number,
  cssH: number
): void {
  const viewRatio = STICKER_VIEW_W / STICKER_VIEW_H;
  const screenRatio = cssW / Math.max(1, cssH);
  const scale = screenRatio >= viewRatio ? cssH / STICKER_VIEW_H : cssW / STICKER_VIEW_W;
  const viewW = cssW / scale;
  const viewH = cssH / scale;
  const offsetX = (viewW - STICKER_VIEW_W) * 0.5;
  const offsetY = (viewH - STICKER_VIEW_H) * 0.5;

  ctx.save();
  ctx.scale(scale, scale);

  const { act, game, player } = world;

  // Sky gradient filling entire viewport
  const skyGrad = ctx.createLinearGradient(0, 0, 0, viewH);
  skyGrad.addColorStop(0, act.skyTop);
  skyGrad.addColorStop(1, act.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  // Camera shake offset
  const shakeX = world.shakeTime > 0 ? (Math.random() - 0.5) * 8 : 0;
  const shakeY = world.shakeTime > 0 ? (Math.random() - 0.5) * 6 : 0;
  const camX = world.cameraX + shakeX;
  const camY = world.cameraY + shakeY;

  drawCloudsAndHills(ctx, world, camX, viewW, offsetY);

  if (viewH > STICKER_VIEW_H + offsetY) {
    ctx.fillStyle = act.groundBody;
    ctx.fillRect(0, offsetY + STICKER_VIEW_H - 2, viewW, viewH - (offsetY + STICKER_VIEW_H) + 4);
  }

  ctx.save();
  ctx.translate(offsetX - camX, offsetY - camY);

  // Updraft wind columns
  for (const up of world.updrafts) {
    ctx.save();
    const grad = ctx.createLinearGradient(up.x, up.y + up.h, up.x, up.y);
    grad.addColorStop(0, "rgba(255,255,255,0.28)");
    grad.addColorStop(1, "rgba(255,255,255,0.03)");
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, up.x, up.y, up.w, up.h, 16);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.72)";
    ctx.lineWidth = 2.4;
    for (let s = 0; s < 3; s += 1) {
      const lx = up.x + 14 + s * ((up.w - 28) / 2);
      const phase = ((world.time * 95 + s * 45) % up.h);
      const ly = up.y + up.h - phase;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx, Math.max(up.y + 6, ly - 26));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Energy wires connecting switches to their bridges
  for (const sw of world.switches) {
    for (const plat of world.platforms) {
      if (plat.kind !== "bridge" || plat.triggerId !== sw.targetId) continue;
      const bx = plat.curX + plat.w / 2;
      const by = plat.curY + plat.h / 2;
      const midX = (sw.x + bx) / 2;
      const midY = Math.max(sw.y, by) + 26;
      ctx.save();
      ctx.strokeStyle = sw.pressed ? "rgba(0, 168, 150, 0.72)" : "rgba(255, 90, 54, 0.45)";
      ctx.lineWidth = sw.pressed ? 3 : 2.2;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -world.time * (sw.pressed ? 42 : 18);
      ctx.beginPath();
      ctx.moveTo(sw.x, sw.y - 4);
      ctx.quadraticCurveTo(midX, midY, bx, by);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Platforms
  const gateGroups = new Map<string, typeof world.platforms>();
  for (const plat of world.platforms) {
    if (plat.broken) continue;
    const gateMatch = plat.id.match(/^(.*-(?:t)?gate)\d+$/);
    if (gateMatch) {
      const prefix = gateMatch[1]!;
      const group = gateGroups.get(prefix);
      if (group) {
        group.push(plat);
      } else {
        gateGroups.set(prefix, [plat]);
      }
      continue;
    }
    const pw = plat.w;
    const ph = plat.h;
    if (plat.curX + pw < camX - offsetX - 80 || plat.curX > camX - offsetX + viewW + 80) continue;

    if (plat.kind === "bridge") {
      if (!plat.bridgeOpen) {
        ctx.save();
        ctx.globalAlpha = 0.28 + Math.sin(world.time * 4) * 0.08;
        ctx.setLineDash([7, 5]);
        drawRoundedRect(ctx, plat.curX, plat.curY, pw, ph, 8);
        ctx.fillStyle = "rgba(0, 168, 150, 0.2)";
        ctx.fill();
        ctx.strokeStyle = "#00A896";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#475569";
        drawRoundedRect(ctx, plat.curX - 2, plat.curY + 3, 5, Math.max(8, ph - 6), 2);
        ctx.fill();
        drawRoundedRect(ctx, plat.curX + pw - 3, plat.curY + 3, 5, Math.max(8, ph - 6), 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      const bt = Math.max(0, Math.min(1, plat.bridgeAnim));
      const easeW = Math.min(1, 1 + 1.3 * Math.pow(bt - 1, 3) + 0.3 * Math.pow(bt - 1, 2));
      const drawW = Math.max(18, pw * easeW);
      ctx.save();
      drawRoundedRect(ctx, plat.curX, plat.curY, drawW, ph, 8);
      ctx.fillStyle = "#00A896";
      ctx.fill();
      drawRoundedRect(ctx, plat.curX, plat.curY, drawW, Math.min(8, ph * 0.42), 7);
      ctx.fillStyle = "#5EEAD4";
      ctx.fill();
      drawRoundedRect(ctx, plat.curX, plat.curY, drawW, ph, 8);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();
      // Mechanical dock caps at both ends of the flush bridge
      ctx.fillStyle = "#475569";
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 1.8;
      drawRoundedRect(ctx, plat.curX - 2, plat.curY + 2, 5, Math.max(8, ph - 4), 2);
      ctx.fill();
      ctx.stroke();
      drawRoundedRect(ctx, plat.curX + drawW - 3, plat.curY + 2, 5, Math.max(8, ph - 4), 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FACC15";
      for (let rx = plat.curX + 12; rx < plat.curX + drawW - 10; rx += 26) {
        ctx.beginPath();
        ctx.arc(rx, plat.curY + ph * 0.62, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (plat.kind === "breakable") {
      ctx.save();
      drawRoundedRect(ctx, plat.curX, plat.curY, pw, ph, 7);
      ctx.fillStyle = "#D97706";
      ctx.fill();
      drawRoundedRect(ctx, plat.curX + 3, plat.curY + 3, pw - 6, ph - 6, 5);
      ctx.fillStyle = "#F59E0B";
      ctx.fill();
      ctx.strokeStyle = "#92400E";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(plat.curX + 5, plat.curY + 5);
      ctx.lineTo(plat.curX + pw - 5, plat.curY + ph - 5);
      ctx.moveTo(plat.curX + pw - 5, plat.curY + 5);
      ctx.lineTo(plat.curX + 5, plat.curY + ph - 5);
      ctx.stroke();
      drawRoundedRect(ctx, plat.curX, plat.curY, pw, ph, 7);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (plat.crumbleState === "fallen") {
      const soon = plat.crumbleTimer > 0 && plat.crumbleTimer < 0.72;
      const pulse = soon ? 0.34 + Math.sin(world.time * 22) * 0.22 : 0.22;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.setLineDash([6, 5]);
      drawRoundedRect(ctx, plat.curX, plat.curY, pw, ph, 9);
      ctx.fillStyle = soon ? "rgba(254, 243, 199, 0.35)" : "rgba(229, 169, 109, 0.16)";
      ctx.fill();
      ctx.strokeStyle = soon ? "#FEF3C7" : "#E5A96D";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      if (plat.crumbleFallAnim > 0) {
        const t = Math.max(0, Math.min(1, 1 - plat.crumbleFallAnim / 0.36));
        ctx.save();
        ctx.translate(plat.curX + pw / 2, plat.curY + ph / 2 + t * t * 48);
        ctx.rotate(t * 0.16 * (plat.phase % 2 > 1 ? 1 : -1));
        ctx.scale(1 - t * 0.14, 1 - t * 0.14);
        ctx.globalAlpha = Math.max(0, 1 - t * 1.12);
        drawRoundedRect(ctx, -pw / 2, -ph / 2, pw, ph, 9);
        ctx.fillStyle = "#E5A96D";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = INK_COLOR;
        ctx.stroke();
        drawCrumbleCracks(ctx, -pw / 2, -ph / 2, pw, ph, 1);
        ctx.restore();
      }
      continue;
    }

    const shakeU =
      plat.crumbleState === "shaking"
        ? Math.max(0, Math.min(1, 1 - plat.crumbleTimer / 0.5))
        : 0;
    const jitterX =
      plat.crumbleState === "shaking"
        ? Math.sin(world.time * 68 + plat.phase) * (2.5 + shakeU * 4.5)
        : 0;
    const jitterY =
      plat.crumbleState === "shaking"
        ? Math.cos(world.time * 54 + plat.phase) * (0.8 + shakeU * 1.8)
        : 0;
    const qBumpY = plat.qBumpTimer > 0 ? -Math.sin((plat.qBumpTimer / 0.24) * Math.PI) * 9 : 0;
    const px = plat.curX + jitterX;
    const py = plat.curY + jitterY + qBumpY;

    const hasRespawnScale = plat.crumbleRespawnAnim > 0;
    const hasBounceScale = plat.kind === "bounce" && plat.bounceAnimTimer > 0;
    if (hasRespawnScale || hasBounceScale) {
      ctx.save();
      if (hasRespawnScale) {
        const t = Math.max(0, Math.min(1, 1 - plat.crumbleRespawnAnim / 0.34));
        const s = Math.max(
          0.25,
          1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2)
        );
        ctx.translate(px + pw / 2, py + ph / 2);
        ctx.scale(s, s);
        ctx.globalAlpha = Math.min(1, t * 1.45);
        ctx.translate(-(px + pw / 2), -(py + ph / 2));
      } else if (hasBounceScale) {
        const t = Math.max(0, Math.min(1, 1 - plat.bounceAnimTimer / 0.24));
        const spring = Math.sin(t * Math.PI * 2) * (1 - t);
        const scaleY = 1 + spring * 0.34;
        const scaleX = 1 - spring * 0.16;
        ctx.translate(px + pw / 2, py + ph);
        ctx.scale(scaleX, scaleY);
        ctx.translate(-(px + pw / 2), -(py + ph));
      }
    }

    // Platform body
    const isGround = ph >= 40;
    drawRoundedRect(ctx, px, py, pw, ph, isGround ? 12 : 9);
    ctx.fillStyle =
      plat.kind === "bounce"
        ? "#FACC15"
        : plat.kind === "boost"
          ? "#FF5A36"
          : plat.kind === "qblock"
            ? plat.qUsed
              ? "#B45309"
              : "#FACC15"
            : plat.kind === "crumbling"
              ? "#E5A96D"
              : isGround
                ? act.groundBody
                : act.platColor;
    ctx.fill();

    // Top turf / cap strip
    if (plat.kind !== "qblock") {
      drawRoundedRect(ctx, px, py, pw, Math.min(10, ph * 0.45), 8);
      ctx.fillStyle =
        plat.kind === "bounce"
          ? "#FEF08A"
          : plat.kind === "boost"
            ? "#FDE047"
            : plat.kind === "moving"
              ? "#00A896"
              : isGround
                ? act.groundTop
                : "#FFFFFF";
      ctx.globalAlpha =
        plat.kind === "moving" || isGround || plat.kind === "bounce" || plat.kind === "boost"
          ? 1
          : 0.28;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Sticker ink outline
    drawRoundedRect(ctx, px, py, pw, ph, isGround ? 12 : 9);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();

    // Climbable wall-jump visual affordance (crisp side grip rails & notches on tall parkour walls)
    if (plat.kind === "solid" && ph >= 60 && pw <= 130) {
      ctx.save();
      const topPad = 14;
      const botPad = 10;
      const railH = Math.max(20, ph - topPad - botPad);
      ctx.fillStyle = "rgba(34, 211, 238, 0.55)";
      drawRoundedRect(ctx, px + 3, py + topPad, 4, railH, 2);
      ctx.fill();
      drawRoundedRect(ctx, px + pw - 7, py + topPad, 4, railH, 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      for (let ny = py + topPad + 8; ny <= py + ph - botPad - 6; ny += 20) {
        ctx.beginPath();
        ctx.moveTo(px + 4, ny);
        ctx.lineTo(px + 10, ny - 4);
        ctx.moveTo(px + pw - 4, ny);
        ctx.lineTo(px + pw - 10, ny - 4);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (plat.kind === "crumbling") {
      drawCrumbleCracks(
        ctx,
        px,
        py,
        pw,
        ph,
        plat.crumbleState === "shaking" ? 0.35 + shakeU * 0.65 : 0.22
      );
    }

    // Ice sheen on ice_slip acts
    const actTwist = act.twist ?? game.twist ?? "classic";
    if (actTwist === "ice_slip" && plat.kind === "solid") {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 2.2;
      for (let ix = px + 14; ix < px + pw - 14; ix += 28) {
        ctx.beginPath();
        ctx.moveTo(ix, py + 4);
        ctx.lineTo(ix + 10, py + 12);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (plat.kind === "bounce") {
      ctx.fillStyle = INK_COLOR;
      ctx.beginPath();
      ctx.moveTo(px + pw / 2, py + 4);
      ctx.lineTo(px + pw / 2 - 7, py + 12);
      ctx.lineTo(px + pw / 2 + 7, py + 12);
      ctx.closePath();
      ctx.fill();
    } else if (plat.kind === "boost") {
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2.4;
      const shift = (world.time * 32) % 18;
      for (let ax = px + 14 + shift; ax < px + pw - 12; ax += 22) {
        ctx.beginPath();
        ctx.moveTo(ax - 5, py + 4);
        ctx.lineTo(ax + 1, py + ph / 2);
        ctx.lineTo(ax - 5, py + ph - 4);
        ctx.stroke();
      }
    } else if (plat.kind === "qblock") {
      ctx.fillStyle = plat.qUsed ? "#E2E8F0" : INK_COLOR;
      ctx.font = "900 18px Nunito, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(plat.qUsed ? "-" : "?", px + pw / 2, py + ph / 2 + 6);
    }

    if (hasRespawnScale || hasBounceScale) {
      ctx.restore();
    }
  }

  // Overhead bridge gates (-gateN / -tgateN) rendered as one seamless gatehouse/portcullis
  for (const group of gateGroups.values()) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const seg of group) {
      minX = Math.min(minX, seg.curX);
      minY = Math.min(minY, seg.curY);
      maxX = Math.max(maxX, seg.curX + seg.w);
      maxY = Math.max(maxY, seg.curY + seg.h);
    }
    const gx = minX;
    const gy = minY;
    const gw = maxX - minX;
    const gh = maxY - minY;
    if (gw <= 0 || gh <= 0) continue;
    if (gx + gw < camX - offsetX - 80 || gx > camX - offsetX + viewW + 80) continue;

    ctx.save();
    drawRoundedRect(ctx, gx, gy, gw, gh, 10);
    ctx.fillStyle = "rgba(30, 41, 59, 0.78)";
    ctx.fill();

    // Portcullis vertical bars & horizontal cross-ties
    const lintelH = Math.min(18, gh);
    const frameW = Math.min(16, gw * 0.25);
    const innerLeft = gx + frameW + 8;
    const innerRight = gx + gw - frameW - 8;
    const innerBottom = gy + gh - lintelH;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.48)";
    ctx.lineWidth = 3;
    for (let bx = innerLeft; bx <= innerRight; bx += 26) {
      ctx.beginPath();
      ctx.moveTo(bx, gy + 6);
      ctx.lineTo(bx, innerBottom);
      ctx.stroke();
    }
    for (let ty = gy + 48; ty < innerBottom - 16; ty += 96) {
      ctx.beginPath();
      ctx.moveTo(gx + frameW, ty);
      ctx.lineTo(gx + gw - frameW, ty);
      ctx.stroke();
    }

    // Left & right vertical stone/metal side frames
    ctx.fillStyle = "#334155";
    drawRoundedRect(ctx, gx, gy, frameW, gh, 8);
    ctx.fill();
    drawRoundedRect(ctx, gx + gw - frameW, gy, frameW, gh, 8);
    ctx.fill();
    ctx.fillStyle = "#475569";
    drawRoundedRect(ctx, gx + 3, gy + 4, Math.max(4, frameW - 6), Math.max(8, gh - 8), 4);
    ctx.fill();
    drawRoundedRect(ctx, gx + gw - frameW + 3, gy + 4, Math.max(4, frameW - 6), Math.max(8, gh - 8), 4);
    ctx.fill();

    // Solid bottom lintel beam with archway indicator accent
    ctx.fillStyle = "#334155";
    drawRoundedRect(ctx, gx, gy + gh - lintelH, gw, lintelH, 8);
    ctx.fill();
    const accentW = Math.min(72, Math.max(24, gw * 0.34));
    ctx.fillStyle = "#00A896";
    drawRoundedRect(ctx, gx + (gw - accentW) / 2, gy + gh - 8, accentW, 4, 2);
    ctx.fill();

    // Crisp outer ink outline around merged gatehouse
    drawRoundedRect(ctx, gx, gy, gw, gh, 10);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();
    ctx.restore();
  }

  // Hazards (stylized vector spikes, skipped on flat boss arenas)
  if (act.archetype !== "boss") {
    for (const hz of act.hazards) {
      const spikeW = 14;
      const count = Math.max(1, Math.floor(hz.w / spikeW));
      ctx.fillStyle = "#EF4444";
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 2;
      for (let i = 0; i < count; i += 1) {
        const sx = hz.x + i * spikeW;
        ctx.beginPath();
        ctx.moveTo(sx, hz.y + hz.h);
        ctx.lineTo(sx + spikeW / 2, hz.y);
        ctx.lineTo(sx + spikeW, hz.y + hz.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  // Rhythm Traps (timed_spikes, pendulum, cannon)
  for (const trap of world.traps) {
    if (trap.kind === "timed_spikes") {
      const tw = trap.w ?? 52;
      const th = trap.h ?? 18;
      ctx.save();
      drawRoundedRect(ctx, trap.x, trap.y + th - 5, tw, 6, 3);
      ctx.fillStyle = trap.state === "warn" ? "#FACC15" : "#475569";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();

      const spikeScale =
        trap.state === "active"
          ? 1
          : trap.state === "warn"
            ? 0.28 + Math.sin(world.time * 28) * 0.08
            : 0;
      if (spikeScale > 0.05) {
        const spikeW = 13;
        const count = Math.max(1, Math.floor(tw / spikeW));
        ctx.fillStyle = trap.state === "warn" ? "#FB923C" : "#EF4444";
        for (let i = 0; i < count; i += 1) {
          const sx = trap.x + i * spikeW;
          const topY = trap.y + th - th * spikeScale;
          ctx.beginPath();
          ctx.moveTo(sx, trap.y + th - 3);
          ctx.lineTo(sx + spikeW / 2, topY);
          ctx.lineTo(sx + spikeW, trap.y + th - 3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    } else if (trap.kind === "pendulum") {
      ctx.save();
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(trap.x, trap.y);
      ctx.lineTo(trap.ballX, trap.ballY);
      ctx.stroke();

      ctx.fillStyle = "#64748B";
      ctx.beginPath();
      ctx.arc(trap.x, trap.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.translate(trap.ballX, trap.ballY);
      ctx.rotate(world.time * 2.5);
      ctx.fillStyle = "#EF4444";
      for (let s = 0; s < 6; s += 1) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * s) / 6);
        ctx.beginPath();
        ctx.moveTo(-4, -10);
        ctx.lineTo(0, -17);
        ctx.lineTo(4, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = "#1E293B";
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FACC15";
      ctx.beginPath();
      ctx.arc(-3, -3, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (trap.kind === "cannon") {
      const dir = trap.dir ?? -1;
      const swell = trap.state === "warn" ? 1 + trap.anim * 0.2 : 1;
      ctx.save();
      ctx.translate(trap.x, trap.y - 15);
      ctx.scale(dir * swell, swell);
      drawRoundedRect(ctx, -13, -11, 30, 22, 7);
      ctx.fillStyle = trap.state === "warn" ? "#EA580C" : "#475569";
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();

      // Bright trim stripe so cannon reads clearly on dark/night backgrounds
      drawRoundedRect(ctx, -8, -7, 16, 4, 2);
      ctx.fillStyle = trap.state === "warn" ? "#FEF08A" : "#F59E0B";
      ctx.fill();

      drawRoundedRect(ctx, 11, -8, 12, 16, 4);
      ctx.fillStyle = "#334155";
      ctx.fill();
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Always-visible glowing muzzle core (brightens during warn)
      ctx.fillStyle = trap.state === "warn" ? "#FEF08A" : "#FB923C";
      ctx.beginPath();
      ctx.arc(22, 0, trap.state === "warn" ? 4.5 + trap.anim * 3 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, trap.x - 15, trap.y - 6, 30, 7, 3);
      ctx.fillStyle = "#94A3B8";
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Pressure Switches
  for (const sw of world.switches) {
    ctx.save();
    const capH = sw.pressed ? 4 : 10;
    drawRoundedRect(ctx, sw.x - 12, sw.y - 4 - capH, 24, capH + 2, 5);
    ctx.fillStyle = sw.pressed ? "#00A896" : sw.color;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();

    drawRoundedRect(ctx, sw.x - 16, sw.y - 5, 32, 6, 3);
    ctx.fillStyle = "#475569";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Secret Treasure Chests
  for (const ch of world.chests) {
    const onClosedBridge = world.platforms.some(
      (p) =>
        p.kind === "bridge" &&
        !p.bridgeOpen &&
        ch.x >= p.x - 10 &&
        ch.x <= p.x + p.w + 10 &&
        Math.abs(ch.y - p.y) <= 10
    );
    ctx.save();
    if (onClosedBridge) {
      ctx.globalAlpha = 0.25;
    }
    const openBounce = ch.openAnim > 0 ? 1 + Math.sin((1 - ch.openAnim / 0.55) * Math.PI) * 0.22 : 1;
    ctx.translate(ch.x, ch.y);
    ctx.scale(openBounce, openBounce);

    if (!ch.opened) {
      ctx.fillStyle = `rgba(250, 204, 21, ${(0.18 + Math.sin(world.time * 4) * 0.08).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, -14, 24, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(250, 204, 21, 0.34)";
      ctx.beginPath();
      ctx.arc(0, -18, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chest base
    drawRoundedRect(ctx, -17, -18, 34, 18, 5);
    ctx.fillStyle = "#B45309";
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();

    // Lid
    ctx.save();
    if (ch.opened) {
      ctx.translate(-17, -18);
      ctx.rotate(-0.62);
      drawRoundedRect(ctx, 0, -11, 34, 12, 6);
    } else {
      drawRoundedRect(ctx, -18, -28, 36, 12, 6);
    }
    ctx.fillStyle = "#F59E0B";
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Golden clasp
    if (!ch.opened) {
      drawRoundedRect(ctx, -4, -20, 8, 8, 2);
      ctx.fillStyle = "#FACC15";
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Checkpoints (grounded at cp.y, animated flagpole extending upward)
  for (const cp of world.checkpoints) {
    ctx.save();
    const animT = cp.activateAnim > 0 ? 1 - cp.activateAnim / 0.48 : 1;
    const pop = cp.activateAnim > 0 ? 1 + Math.sin(animT * Math.PI) * 0.28 : 1;

    if (cp.activated && cp.activateAnim > 0) {
      ctx.fillStyle = `rgba(0, 168, 150, ${(0.32 * (1 - animT)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(cp.x + 4, cp.y - 34, 20 + animT * 14, 0, Math.PI * 2);
      ctx.fill();
    }

    const flagTopY = cp.activated
      ? cp.y - 22 - 22 * Math.min(1, animT * 1.35)
      : cp.y - 32;
    const wave = cp.activated
      ? Math.sin(world.time * 7 + cp.x * 0.05) * 3.5
      : Math.sin(world.time * 3 + cp.x * 0.05) * 1.2;

    // Draw pennant first flush to flagpole centerline so there is zero gap
    ctx.save();
    ctx.translate(cp.x + 4.5, flagTopY + 10);
    ctx.scale(pop, pop);
    ctx.translate(-(cp.x + 4.5), -(flagTopY + 10));
    ctx.fillStyle = cp.activated ? "#00A896" : "#CBD5E1";
    ctx.beginPath();
    ctx.moveTo(cp.x + 4.5, flagTopY);
    ctx.lineTo(cp.x + 28, flagTopY + 10 + wave);
    ctx.lineTo(cp.x + 4.5, flagTopY + 20);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();
    ctx.restore();

    // Flagpole over the pennant seam
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cp.x + 4, cp.y - 3);
    ctx.lineTo(cp.x + 4, cp.y - 44);
    ctx.stroke();

    // Base pedestal seated flush onto the platform top border
    ctx.fillStyle = cp.activated ? "#00A896" : "#94A3B8";
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, cp.x - 4, cp.y - 5, 16, 6, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = cp.activated ? "#FACC15" : "#94A3B8";
    ctx.beginPath();
    ctx.arc(cp.x + 4, cp.y - 44, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();
    ctx.restore();
  }

  // Goal portal / rescue cage (hidden in boss arenas since boss defeat auto-completes the fight)
  if (!(act.archetype === "boss" && world.boss)) {
    const bossLocked = Boolean(world.boss && (world.boss.alive || world.boss.dying));
    const keyLocked = world.keys.some((k) => !k.collected);
    const goalLocked = bossLocked || keyLocked;
    const gx = act.goal.x + 12;
    let goalGroundY = act.goal.y + 64;
    for (const p of world.platforms) {
      if (
        p.kind === "solid" &&
        p.curX - 12 <= gx &&
        gx <= p.curX + p.w + 12 &&
        p.curY >= act.goal.y &&
        p.curY <= act.goal.y + 96
      ) {
        goalGroundY = Math.min(goalGroundY, p.curY);
      }
    }
    const gy = goalGroundY - 22;
    ctx.save();
    ctx.fillStyle = goalLocked ? "rgba(100,116,139,0.24)" : "rgba(0,168,150,0.25)";
    ctx.beginPath();
    ctx.arc(gx, gy, 30 + Math.sin(world.time * 4) * 3, 0, Math.PI * 2);
    ctx.fill();
    drawStickerOrFallback(
      ctx,
      game.sprites.goalSvg,
      gx,
      gy,
      52,
      52,
      "#00A896",
      { alpha: goalLocked ? 0.55 : 1 }
    );
    if (goalLocked) {
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, gx - 26, gy - 26, 52, 54, 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx - 10, gy - 26);
      ctx.lineTo(gx - 10, gy + 28);
      ctx.moveTo(gx + 10, gy - 26);
      ctx.lineTo(gx + 10, gy + 28);
      ctx.stroke();
      ctx.fillStyle = INK_COLOR;
      ctx.font = "900 11px Nunito, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(bossLocked ? "БОСС!" : "КЛЮЧ!", gx, gy - 33);
    }
    ctx.restore();
  }

  // Collectible items
  for (const it of world.items) {
    if (it.collected) continue;
    const bobY = it.y + Math.sin(world.time * 4 + it.bobPhase) * 4;
    drawStickerOrFallback(ctx, game.sprites.itemSvg, it.x, bobY, 34, 34, "#FACC15");
  }

  // Golden Keys
  for (const k of world.keys) {
    if (k.collected) continue;
    const ky = k.y + Math.sin(world.time * 4.5) * 4;
    ctx.save();
    ctx.fillStyle = "rgba(250, 204, 21, 0.28)";
    ctx.beginPath();
    ctx.arc(k.x, ky, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FACC15";
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(k.x - 6, ky, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(k.x, ky - 2.5, 13, 5);
    ctx.strokeRect(k.x, ky - 2.5, 13, 5);
    ctx.fillRect(k.x + 8, ky + 2.5, 4, 4);
    ctx.restore();
  }

  // Enemies
  for (const en of world.enemies) {
    if (!en.alive) continue;
    ctx.fillStyle = "rgba(17,24,39,0.18)";
    ctx.beginPath();
    ctx.ellipse(en.x + en.w / 2, en.y + en.h + 1, en.w * 0.38, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    drawStickerOrFallback(
      ctx,
      game.sprites.enemySvg,
      en.x + en.w / 2,
      en.y + en.h / 2,
      en.w + 4,
      en.h + 4,
      "#8B5CF6",
      {
        flipX: en.dir < 0,
        tilt: Math.sin(world.time * 8 + en.bobPhase) * 0.06,
      }
    );

    // Readable side-mounted blaster on shooter enemies so kids immediately see who shoots
    if (en.behavior === "shooter") {
      const aimDir = world.player.x < en.x ? -1 : 1;
      const chargeWarn = en.actionTimer <= 0.5;
      ctx.save();
      ctx.translate(en.x + en.w / 2 + aimDir * (en.w * 0.36), en.y + en.h * 0.48);
      ctx.scale(aimDir, 1);
      drawRoundedRect(ctx, -4, -6, 16, 12, 4);
      ctx.fillStyle = chargeWarn ? "#EA580C" : "#475569";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();
      ctx.fillStyle = chargeWarn ? "#FEF08A" : "#FB923C";
      ctx.beginPath();
      ctx.arc(12, 0, chargeWarn ? 4.2 : 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Telegraphed & Active Boss Special Attacks (drawn cleanly with crisp dark-ink vector markers)
  for (const hz of world.bossHazards) {
    ctx.save();
    const isWarn = hz.warnTimer > 0;
    const warnProgress = isWarn
      ? 1 - Math.max(0, Math.min(1, hz.warnTimer / Math.max(0.01, hz.maxWarnTime)))
      : 1;
    const pulse = 0.5 + 0.5 * Math.sin(world.time * (14 + warnProgress * 16));

    if (hz.kind === "ceiling_laser") {
      const groundY = hz.targetY ?? hz.y + hz.h;
      const midX = hz.x + hz.w / 2;
      if (isWarn) {
        ctx.fillStyle =
          hz.color === "#22D3EE"
            ? `rgba(34, 211, 238, ${0.12 + pulse * 0.14})`
            : `rgba(239, 68, 68, ${0.12 + pulse * 0.14})`;
        ctx.fillRect(hz.x, hz.y, hz.w, groundY - hz.y);

        ctx.strokeStyle = hz.color;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(hz.x + 2, hz.y);
        ctx.lineTo(hz.x + 2, groundY);
        ctx.moveTo(hz.x + hz.w - 2, hz.y);
        ctx.lineTo(hz.x + hz.w - 2, groundY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Center focusing line tightening before blast
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 1.5 + warnProgress * 2.5;
        ctx.globalAlpha = 0.55 + warnProgress * 0.4;
        ctx.beginPath();
        ctx.moveTo(midX, hz.y);
        ctx.lineTo(midX, groundY);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Top warning badge & ground impact target ring
        const badgeY = Math.max(camY + 46, 22);
        ctx.fillStyle = hz.color;
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(midX, badgeY + 14);
        ctx.lineTo(midX - 11, badgeY - 6);
        ctx.lineTo(midX + 11, badgeY - 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = hz.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(midX, groundY, hz.w * (0.58 - warnProgress * 0.15), 7, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const fade = Math.min(1, hz.activeTimer / Math.max(0.08, hz.maxActiveTime * 0.35));
        const bw = hz.w * (0.86 + 0.14 * Math.sin(world.time * 42));
        ctx.globalAlpha = fade;
        ctx.fillStyle = hz.color;
        ctx.fillRect(midX - bw / 2, hz.y, bw, groundY - hz.y);
        ctx.fillStyle = "#FEF08A";
        ctx.fillRect(midX - bw * 0.28, hz.y, bw * 0.56, groundY - hz.y);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(midX - bw * 0.13, hz.y, bw * 0.26, groundY - hz.y);
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(midX - bw / 2, hz.y);
        ctx.lineTo(midX - bw / 2, groundY);
        ctx.moveTo(midX + bw / 2, hz.y);
        ctx.lineTo(midX + bw / 2, groundY);
        ctx.stroke();

        // Floor blast dome
        ctx.fillStyle = "#FEF08A";
        ctx.beginPath();
        ctx.ellipse(midX, groundY, bw * 0.72, 11, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (hz.kind === "floor_geyser") {
      const groundY = hz.targetY ?? hz.y + hz.h;
      const midX = hz.x + hz.w / 2;
      if (isWarn) {
        ctx.fillStyle = `rgba(249, 115, 22, ${0.14 + pulse * 0.14})`;
        ctx.fillRect(hz.x, hz.y, hz.w, hz.h);

        ctx.strokeStyle = "#F97316";
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 5]);
        ctx.strokeRect(hz.x + 2, hz.y + 2, hz.w - 4, hz.h - 4);
        ctx.setLineDash([]);

        // Glowing floor fissure & rising warning chevrons
        drawRoundedRect(ctx, hz.x - 4, groundY - 7, hz.w + 8, 10, 5);
        ctx.fillStyle = pulse > 0.5 ? "#EF4444" : "#FACC15";
        ctx.fill();
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.strokeStyle = "#FACC15";
        ctx.lineWidth = 2.8;
        ctx.lineCap = "round";
        for (let k = 0; k < 2; k += 1) {
          const cy = groundY - 22 - k * 24 - warnProgress * 18;
          ctx.beginPath();
          ctx.moveTo(midX - 11, cy + 7);
          ctx.lineTo(midX, cy - 3);
          ctx.lineTo(midX + 11, cy + 7);
          ctx.stroke();
        }
      } else {
        const rise = Math.min(1, (hz.maxActiveTime - hz.activeTimer) / 0.1 + 0.35);
        const fade = Math.min(1, hz.activeTimer / Math.max(0.08, hz.maxActiveTime * 0.35));
        const curH = hz.h * rise;
        const curY = groundY - curH;
        ctx.globalAlpha = fade;
        drawRoundedRect(ctx, hz.x + 2, curY, hz.w - 4, curH + 4, 16);
        ctx.fillStyle = "#FF5A36";
        ctx.fill();
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        drawRoundedRect(ctx, hz.x + 11, curY + 10, Math.max(8, hz.w - 22), Math.max(12, curH - 8), 10);
        ctx.fillStyle = "#FACC15";
        ctx.fill();
        drawRoundedRect(ctx, midX - 5, curY + 18, 10, Math.max(8, curH - 18), 5);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
      }
    } else if (hz.kind === "aimed_laser") {
      const midY = hz.targetY ?? hz.y + hz.h / 2;
      const emitterX =
        hz.targetX ??
        (world.boss && world.boss.x + world.boss.w / 2 > hz.x + hz.w / 2
          ? hz.x + hz.w
          : hz.x);
      if (isWarn) {
        ctx.fillStyle = `rgba(239, 68, 68, ${0.12 + pulse * 0.12})`;
        ctx.fillRect(hz.x, hz.y, hz.w, hz.h);

        ctx.strokeStyle = "#EF4444";
        ctx.lineWidth = 2 + warnProgress * 1.5;
        ctx.setLineDash([12, 7]);
        ctx.beginPath();
        ctx.moveTo(hz.x, midY);
        ctx.lineTo(hz.x + hz.w, midY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Tightening upper/lower lock rails
        const spread = (1 - warnProgress) * (hz.h * 0.45);
        ctx.strokeStyle = "rgba(250, 204, 21, 0.85)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(hz.x, midY - spread);
        ctx.lineTo(hz.x + hz.w, midY - spread);
        ctx.moveTo(hz.x, midY + spread);
        ctx.lineTo(hz.x + hz.w, midY + spread);
        ctx.stroke();

        // Charging emitter core anchored right on the boss edge
        ctx.fillStyle = pulse > 0.5 ? "#FEF08A" : "#EF4444";
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(emitterX, midY, 6 + warnProgress * 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Targeting diamond reticle near player X
        const retMin = hz.x + Math.min(24, hz.w * 0.25);
        const retMax = hz.x + hz.w - Math.min(24, hz.w * 0.25);
        const retX = Math.max(retMin, Math.min(retMax, player.x + player.w / 2));
        const rSize = 11 + (1 - warnProgress) * 5;
        ctx.strokeStyle = "#EF4444";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(retX, midY - rSize);
        ctx.lineTo(retX + rSize, midY);
        ctx.lineTo(retX, midY + rSize);
        ctx.lineTo(retX - rSize, midY);
        ctx.closePath();
        ctx.stroke();
      } else {
        const fade = Math.min(1, hz.activeTimer / Math.max(0.08, hz.maxActiveTime * 0.35));
        const bh = hz.h * (0.88 + 0.12 * Math.sin(world.time * 46));
        ctx.globalAlpha = fade;
        ctx.fillStyle = "#EF4444";
        ctx.fillRect(hz.x, midY - bh / 2, hz.w, bh);
        ctx.fillStyle = "#FACC15";
        ctx.fillRect(hz.x, midY - bh * 0.3, hz.w, bh * 0.6);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(hz.x, midY - bh * 0.14, hz.w, bh * 0.28);
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hz.x, midY - bh / 2);
        ctx.lineTo(hz.x + hz.w, midY - bh / 2);
        ctx.moveTo(hz.x, midY + bh / 2);
        ctx.lineTo(hz.x + hz.w, midY + bh / 2);
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(emitterX, midY, bh * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (hz.kind === "energy_bomb") {
      const tx = hz.targetX ?? hz.x + hz.w / 2;
      const ty = hz.targetY ?? act.worldHeight - 60;
      if (isWarn) {
        // Target ring on arena floor
        ctx.strokeStyle = "#EF4444";
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.ellipse(tx, ty - 2, 26, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = `rgba(249, 115, 22, ${0.22 + warnProgress * 0.34})`;
        ctx.beginPath();
        ctx.ellipse(tx, ty - 2, 6 + warnProgress * 20, 2 + warnProgress * 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Faint drop guide line
        ctx.strokeStyle = "rgba(249, 115, 22, 0.35)";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(tx, hz.y + hz.h / 2);
        ctx.lineTo(tx, ty - 4);
        ctx.stroke();
        ctx.setLineDash([]);

        // Descending cartoon energy bomb orb
        const orbY = hz.y + hz.h / 2;
        ctx.fillStyle = "#F97316";
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(tx, orbY, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#FEF08A";
        ctx.beginPath();
        ctx.arc(tx - 3, orbY - 3, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const fade = Math.max(0, hz.activeTimer / Math.max(0.05, hz.maxActiveTime));
        const r = 18 + (1 - fade) * 24;
        ctx.globalAlpha = fade;
        ctx.fillStyle = "#FF5A36";
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(tx, ty - 6, r, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#FEF08A";
        ctx.beginPath();
        ctx.arc(tx, ty - 6, r * 0.56, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
      }
    } else if (hz.kind === "shockwave") {
      const groundY = hz.targetY ?? hz.y + hz.h;
      const dir = (hz.vx ?? 1) >= 0 ? 1 : -1;
      const midX = hz.x + hz.w / 2;
      if (isWarn) {
        const trackEndX = Math.max(24, Math.min(act.worldWidth - 24, midX + dir * 115));
        ctx.strokeStyle = hz.color;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([9, 6]);
        ctx.beginPath();
        ctx.moveTo(midX, groundY - 12);
        ctx.lineTo(trackEndX, groundY - 12);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = pulse > 0.5 ? "#FEF08A" : hz.color;
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        for (let c = 0; c < 2; c += 1) {
          const shift = dir * (10 + c * 32 + pulse * 12);
          ctx.beginPath();
          ctx.moveTo(midX + shift - dir * 8, groundY - 22);
          ctx.lineTo(midX + shift + dir * 6, groundY - 12);
          ctx.lineTo(midX + shift - dir * 8, groundY - 2);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = hz.color;
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(midX - dir * 16, groundY);
        ctx.quadraticCurveTo(midX + dir * 2, groundY - hz.h * 1.15, midX + dir * 16, groundY - 5);
        ctx.lineTo(midX + dir * 12, groundY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(midX + dir * 4, groundY - hz.h * 0.55, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Boss
  if (world.boss && world.boss.alive) {
    const b = world.boss;
    const bCx = b.x + b.w / 2;
    const bCy = b.y + b.h / 2;
    const groundY = b.baseY + b.h;

    // Charge-ram horizontal lane telegraph preview
    if (b.state === "telegraph" && b.attackSubKind === "charge_ram") {
      const laneStartX = b.dir > 0 ? b.x + b.w : b.x;
      const laneEndX = b.dir > 0 ? act.worldWidth - 44 : 44;
      const laneY = groundY - 22;
      ctx.save();
      ctx.strokeStyle = "#EF4444";
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 7]);
      ctx.beginPath();
      ctx.moveTo(laneStartX, laneY);
      ctx.lineTo(laneEndX, laneY);
      ctx.stroke();
      ctx.setLineDash([]);
      // Directional chevrons along charge track
      const step = 95;
      const dist = Math.abs(laneEndX - laneStartX);
      for (let d = 55; d < dist - 20; d += step) {
        const ax = laneStartX + b.dir * d;
        ctx.beginPath();
        ctx.moveTo(ax - b.dir * 8, laneY - 8);
        ctx.lineTo(ax + b.dir * 5, laneY);
        ctx.lineTo(ax - b.dir * 8, laneY + 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Swoop-dive curved path telegraph preview
    if (b.state === "telegraph" && b.attackSubKind === "swoop_dive") {
      const sx = b.swoopStartX + b.w / 2;
      const tx = b.swoopTargetX + b.w / 2;
      const midX = (sx + tx) / 2;
      const lowY = groundY - 24;
      ctx.save();
      ctx.strokeStyle = "#F97316";
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, bCy);
      ctx.quadraticCurveTo(midX, lowY + 26, tx, groundY - b.h * 0.55);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#FACC15";
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, groundY - b.h * 0.55, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (b.enraged || b.phase === 2) {
      ctx.save();
      ctx.fillStyle = "rgba(239, 68, 68, 0.24)";
      ctx.beginPath();
      ctx.arc(bCx, bCy, b.w * 0.66 + Math.sin(world.time * 10) * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (b.teleportFlash > 0) {
      const tf = Math.min(1, b.teleportFlash / 0.45);
      ctx.save();
      ctx.globalAlpha = tf * 0.65;
      ctx.fillStyle = "#A855F7";
      ctx.fillRect(b.x - 8, 0, b.w + 16, groundY);
      ctx.restore();
    }

    if (b.state === "telegraph") {
      ctx.save();
      ctx.strokeStyle = "#FF5A36";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(bCx, bCy, b.w * 0.62 + Math.sin(world.time * 18) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const heightFactor = Math.max(0.45, Math.min(1, 1 - (b.baseY - b.y) / 360));
    ctx.fillStyle = "rgba(17,24,39,0.22)";
    ctx.beginPath();
    ctx.ellipse(bCx, groundY + 2, b.w * 0.42 * heightFactor, 6 * heightFactor, 0, 0, Math.PI * 2);
    ctx.fill();

    drawStickerOrFallback(
      ctx,
      game.sprites.bossSvg ?? game.sprites.enemySvg,
      bCx,
      bCy,
      b.w + 8,
      b.h + 8,
      "#DC2626",
      {
        flipX: b.dir < 0,
        alpha: b.hurtFlash > 0 ? 0.55 : 1,
        tilt: b.stunTimer > 0 ? Math.sin(world.time * 14) * 0.14 : 0,
        squashX: b.hurtFlash > 0 || b.state === "telegraph" ? 1.14 : b.stunTimer > 0 ? 1.08 : 1,
        squashY: b.hurtFlash > 0 || b.state === "telegraph" ? 0.86 : b.stunTimer > 0 ? 0.92 : 1,
      }
    );

    // Energy Shield Dome Aura (Storm Boss Phase 2; broken by Air-Dive or drops on stun)
    if (b.shieldActive) {
      const shieldR = b.w * 0.68 + Math.sin(world.time * 7) * 2.5;
      ctx.save();
      ctx.fillStyle =
        b.shieldFlash > 0 ? "rgba(255, 255, 255, 0.36)" : "rgba(34, 211, 238, 0.22)";
      ctx.strokeStyle = b.shieldFlash > 0 ? "#FFFFFF" : "#06B6D4";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(bCx, bCy, shieldR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating cyan energy arcs around shield perimeter
      ctx.strokeStyle = "#22D3EE";
      ctx.lineWidth = 2.6;
      const rot = world.time * 2.4;
      for (let a = 0; a < 3; a += 1) {
        const start = rot + (a * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(bCx, bCy, shieldR + 4, start, start + 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Orbiting Stun Stars above boss head (signals Dash B & crit Air-Dive window!)
    if (b.stunTimer > 0) {
      const haloY = b.y - 10;
      const orbitRx = b.w * 0.38;
      const orbitRy = 8;
      ctx.save();
      ctx.strokeStyle = "rgba(250, 204, 21, 0.6)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(bCx, haloY, orbitRx, orbitRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      for (let s = 0; s < 3; s += 1) {
        const ang = world.time * 5.2 + (s * Math.PI * 2) / 3;
        const sx = bCx + Math.cos(ang) * orbitRx;
        const sy = haloY + Math.sin(ang) * orbitRy;
        const starScale = 0.85 + 0.25 * Math.sin(ang);
        ctx.fillStyle = "#FACC15";
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 1.6;
        drawCartoonStar(ctx, sx, sy, 8.5 * starScale, 4.2 * starScale, 5);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Boss Russian Taunt Speech Bubble (short punchy lines, zero emojis)
    if (b.tauntTimer > 0 && b.tauntText.trim().length > 0 && world.status === "playing") {
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.tauntTimer * 2.4);
      ctx.font = "800 11.5px Nunito, sans-serif";
      const text = b.tauntText.trim();
      const textW = ctx.measureText(text).width;
      const boxW = Math.min(232, Math.max(82, Math.ceil(textW) + 22));
      const boxH = 26;
      const worldMinX = camX - offsetX + 12;
      const worldMaxX = camX - offsetX + viewW - boxW - 12;
      const bx = Math.max(worldMinX, Math.min(worldMaxX, bCx - boxW / 2));
      const worldMinY = camY - offsetY + (world.actIntroTimer > 0.15 ? 94 : 56);
      const extraOffset = b.stunTimer > 0 ? 28 : 14;
      const by = Math.max(worldMinY, b.y - boxH - extraOffset);

      drawRoundedRect(ctx, bx, by, boxW, boxH, 11);
      ctx.fillStyle = b.phase === 2 ? "#FEF2F2" : "#FFFBEB";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();

      const tailX = Math.max(bx + 14, Math.min(bx + boxW - 14, bCx));
      ctx.beginPath();
      ctx.moveTo(tailX - 5, by + boxH - 1);
      ctx.lineTo(tailX, by + boxH + 6);
      ctx.lineTo(tailX + 5, by + boxH - 1);
      ctx.closePath();
      ctx.fillStyle = b.phase === 2 ? "#FEF2F2" : "#FFFBEB";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tailX - 5, by + boxH);
      ctx.lineTo(tailX, by + boxH + 6);
      ctx.lineTo(tailX + 5, by + boxH);
      ctx.stroke();

      ctx.fillStyle = INK_COLOR;
      ctx.textAlign = "center";
      ctx.fillText(text, bx + boxW / 2, by + 17);
      ctx.restore();
    }
  } else if (world.boss && world.boss.dying) {
    const b = world.boss;
    const progress = 1 - Math.max(0, Math.min(1, b.deathTimer / 1.65));
    const bCx = b.x + b.w / 2;
    const bCy = b.y + b.h / 2;

    if (progress < 0.66) {
      const p1 = progress / 0.66;
      const shakeAmp = 3 + p1 * 12;
      const jx = Math.sin(world.time * 74) * shakeAmp;
      const jy = Math.cos(world.time * 62) * (shakeAmp * 0.55);

      ctx.save();
      const glowGrad = ctx.createRadialGradient(bCx, bCy, 8, bCx, bCy, b.w * (0.72 + p1 * 0.48));
      glowGrad.addColorStop(0, `rgba(250, 204, 21, ${0.42 + p1 * 0.35})`);
      glowGrad.addColorStop(1, "rgba(255, 90, 54, 0)");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(bCx, bCy, b.w * (0.72 + p1 * 0.48), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawStickerOrFallback(
        ctx,
        game.sprites.bossSvg ?? game.sprites.enemySvg,
        bCx + jx,
        bCy + jy,
        b.w + 8,
        b.h + 8,
        "#DC2626",
        {
          flipX: b.dir < 0,
          tilt: Math.sin(progress * 22) * 0.24,
          squashX: 1 + Math.sin(progress * 28) * 0.18 + p1 * 0.14,
          squashY: 1 - Math.sin(progress * 28) * 0.14 + p1 * 0.1,
          alpha: Math.floor(world.time * 24) % 2 === 0 ? 0.96 : 0.62,
        }
      );
    } else {
      const p2 = (progress - 0.66) / 0.34;
      if (p2 < 0.55) {
        const flashR = b.w * (0.55 + p2 * 2.1);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p2 / 0.55) * 0.72;
        ctx.fillStyle = "#FEF08A";
        ctx.beginPath();
        ctx.arc(bCx, bCy, flashR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const scale = Math.max(0, 1.15 * (1 - p2 * p2));
      if (scale > 0.03) {
        drawStickerOrFallback(
          ctx,
          game.sprites.bossSvg ?? game.sprites.enemySvg,
          bCx,
          bCy - p2 * 44,
          b.w + 8,
          b.h + 8,
          "#DC2626",
          {
            flipX: b.dir < 0,
            tilt: p2 * Math.PI * 3.5,
            squashX: scale,
            squashY: scale,
            alpha: Math.max(0, 1 - p2),
          }
        );
      }
    }
  }

  // Double-jump & bounce shockwave rings
  for (const ring of world.rings) {
    const alpha = Math.max(0, ring.life / ring.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = Math.max(1.5, 4 * alpha);
    ctx.beginPath();
    ctx.ellipse(ring.x, ring.y, ring.radius, ring.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Hero motion afterimages during double jump / dash
  const spriteSize = Math.round(48 * (game.heroScale ?? 1));
  for (const img of world.afterimages) {
    const alpha = Math.max(0, (img.life / img.maxLife) * 0.34);
    drawStickerOrFallback(
      ctx,
      game.sprites.heroSvg,
      img.x,
      img.y,
      spriteSize,
      spriteSize,
      "#22D3EE",
      {
        flipX: img.facing < 0,
        tilt: img.tilt,
        alpha,
      }
    );
  }

  // Hero drop shadow & sticker sprite
  const blinkAlpha =
    player.invulnTime > 0 && Math.floor(world.time * 16) % 2 === 0 ? 0.45 : 1;
  ctx.fillStyle = "rgba(17,24,39,0.2)";
  ctx.beginPath();
  ctx.ellipse(player.x + player.w / 2, player.y + player.h + 1, 15, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const runTilt =
    player.onGround && Math.abs(player.vx) > 30
      ? Math.sin(player.walkCycle) * 0.09
      : 0;
  const wallTilt =
    !player.onGround && player.wallSlideDir !== 0 ? -player.wallSlideDir * 0.16 : 0;
  const spinProgress =
    player.spinTimer > 0 && player.spinDuration > 0
      ? 1 - player.spinTimer / player.spinDuration
      : 0;
  const spinEased = 1 - Math.pow(1 - spinProgress, 3);
  const spinAngle = player.spinTimer > 0 ? spinEased * Math.PI * 2 * player.spinDir : 0;

  // Wall-slide friction grip lines
  if (!player.onGround && player.wallSlideDir !== 0) {
    const edgeX = player.wallSlideDir > 0 ? player.x + player.w + 2 : player.x - 2;
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    const drift = (world.time * 48) % 14;
    for (let s = 0; s < 2; s += 1) {
      const sy = player.y + 8 + s * 16 - drift * 0.4;
      ctx.beginPath();
      ctx.moveTo(edgeX, sy);
      ctx.lineTo(edgeX, sy - 9);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Air-dive speed lines & slam chevron
  if (player.diving) {
    const cx = player.x + player.w / 2;
    ctx.save();
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    for (const dx of [-14, 14]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx, player.y - 12);
      ctx.lineTo(cx + dx, player.y + 8);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - 10, player.y + player.h + 2);
    ctx.lineTo(cx, player.y + player.h + 10);
    ctx.lineTo(cx + 10, player.y + player.h + 2);
    ctx.stroke();
    ctx.restore();
  }

  drawStickerOrFallback(
    ctx,
    game.sprites.heroSvg,
    player.x + player.w / 2,
    player.y + player.h / 2 - 2,
    spriteSize,
    spriteSize,
    "#FF5A36",
    {
      flipX: player.facing < 0,
      tilt: runTilt + wallTilt + spinAngle,
      squashX: player.squashX,
      squashY: player.squashY,
      alpha: blinkAlpha,
    }
  );

  // Fitted multi-line cartoon speech bubble above hero on act start
  if (world.actIntroTimer > 0 && world.status === "playing") {
    const bubbleText = (act.storyBubble || act.introLine || "").trim();
    if (bubbleText.length > 0) {
      const elapsed = Math.max(0, 2.6 - world.actIntroTimer);
      const popIn = elapsed < 0.24 ? Math.min(1, elapsed / 0.24) : 1;
      const bubbleScale =
        popIn < 1
          ? 0.68 +
            0.32 * (1 + 1.8 * Math.pow(popIn - 1, 3) + 0.8 * Math.pow(popIn - 1, 2))
          : 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, popIn * 1.5, world.actIntroTimer * 2);
      ctx.font = "800 12px Nunito, sans-serif";

      const maxLineW = 185;
      const words = bubbleText.split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let current = "";

      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxLineW) {
          current = candidate;
        } else {
          if (current) lines.push(current);
          current = word;
          if (lines.length >= 1) break;
        }
      }
      if (current && lines.length < 2) {
        lines.push(current);
      }

      const fittedLines = lines.slice(0, 2).map((ln) => {
        let s = ln;
        if (ctx.measureText(s).width <= maxLineW) return s;
        while (s.length > 3 && ctx.measureText(`${s}...`).width > maxLineW) {
          s = s.slice(0, -1);
        }
        return `${s}...`;
      });

      const measuredW = fittedLines.reduce(
        (acc, ln) => Math.max(acc, ctx.measureText(ln).width),
        0
      );
      const boxW = Math.max(76, Math.ceil(measuredW) + 26);
      const lineH = 15;
      const boxH = fittedLines.length * lineH + 14;

      const worldMinX = camX - offsetX + 10;
      const worldMaxX = camX - offsetX + viewW - boxW - 10;
      const anchorX = player.x + player.w / 2;
      const bx = Math.max(worldMinX, Math.min(worldMaxX, anchorX - boxW / 2));
      const worldMinY = camY - offsetY + 48;
      const by = Math.max(worldMinY, player.y - boxH - 12);

      if (bubbleScale !== 1) {
        ctx.translate(anchorX, by + boxH + 6);
        ctx.scale(bubbleScale, bubbleScale);
        ctx.translate(-anchorX, -(by + boxH + 6));
      }

      drawRoundedRect(ctx, bx, by, boxW, boxH, 12);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK_COLOR;
      ctx.stroke();

      // Tail pointing toward hero
      const tailX = Math.max(bx + 14, Math.min(bx + boxW - 14, anchorX));
      ctx.beginPath();
      ctx.moveTo(tailX - 5, by + boxH - 1);
      ctx.lineTo(tailX, by + boxH + 7);
      ctx.lineTo(tailX + 5, by + boxH - 1);
      ctx.closePath();
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tailX - 5, by + boxH);
      ctx.lineTo(tailX, by + boxH + 7);
      ctx.lineTo(tailX + 5, by + boxH);
      ctx.stroke();

      ctx.fillStyle = INK_COLOR;
      ctx.textAlign = "center";
      fittedLines.forEach((ln, idx) => {
        ctx.fillText(ln, bx + boxW / 2, by + 18 + idx * lineH);
      });
      ctx.restore();
    }
  }

  if (world.respawnFreezeTimer > 0) {
    const pulse = Math.sin(world.time * 12) * 3;
    ctx.save();
    ctx.strokeStyle = "rgba(0, 168, 150, 0.78)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(player.x + player.w / 2, player.y + player.h / 2 - 1, 26 + pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (player.hasShield) {
    ctx.save();
    ctx.strokeStyle = "#00A896";
    ctx.fillStyle = "rgba(0, 168, 150, 0.16)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(player.x + player.w / 2, player.y + player.h / 2 - 1, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Projectiles
  for (const pr of world.projectiles) {
    ctx.save();
    ctx.fillStyle = pr.fromPlayer ? "#00A896" : "#DC2626";
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Particles
  for (const pt of world.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Floating combo & bonus popups
  for (const pp of world.popups) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (pp.life / pp.maxLife) * 1.4);
    ctx.font = "900 13px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FFFFFF";
    ctx.strokeText(pp.text, pp.x, pp.y);
    ctx.fillStyle = pp.color;
    ctx.fillText(pp.text, pp.x, pp.y);
    ctx.restore();
  }

  // Twists visuals in world coordinates: Rising Lava, Chase Storm, Meteors
  const worldTwist = act.twist ?? game.twist ?? "classic";
  if (worldTwist === "floor_is_lava" && world.lavaY < act.worldHeight + 35) {
    ctx.save();
    ctx.fillStyle = "rgba(249, 115, 22, 0.85)";
    ctx.beginPath();
    ctx.moveTo(0, act.worldHeight + 120);
    ctx.lineTo(0, world.lavaY);
    for (let lx = 0; lx <= act.worldWidth; lx += 32) {
      ctx.lineTo(lx, world.lavaY + Math.sin(lx * 0.04 + world.time * 5) * 6);
    }
    ctx.lineTo(act.worldWidth, act.worldHeight + 120);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#FDE047";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  if (worldTwist === "speed_chase" && world.chaseX > -60) {
    const leftEdge = Math.min(-240, camX - offsetX - 120);
    if (world.chaseX + 22 > leftEdge) {
      ctx.save();
      const gradStart = Math.max(leftEdge, world.chaseX - 140);
      if (gradStart > leftEdge) {
        ctx.fillStyle = "rgba(185, 28, 28, 0.86)";
        ctx.fillRect(leftEdge, -60, gradStart - leftEdge + 2, act.worldHeight + 140);
      }
      const grad = ctx.createLinearGradient(gradStart, 0, world.chaseX + 20, 0);
      grad.addColorStop(0, "rgba(185, 28, 28, 0.86)");
      grad.addColorStop(0.65, "rgba(239, 68, 68, 0.65)");
      grad.addColorStop(1, "rgba(255, 90, 54, 0.16)");
      ctx.fillStyle = grad;
      ctx.fillRect(gradStart, -60, world.chaseX + 20 - gradStart, act.worldHeight + 140);

      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let ly = -40; ly <= act.worldHeight + 60; ly += 24) {
        const wx = world.chaseX + Math.sin(ly * 0.05 + world.time * 9) * 5;
        if (ly === -40) ctx.moveTo(wx, ly);
        else ctx.lineTo(wx, ly);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  for (const mt of world.meteors) {
    ctx.save();
    if (mt.warnTimer > 0) {
      ctx.fillStyle = "#EF4444";
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mt.x, world.cameraY + 34, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = "#F97316";
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(mt.x, mt.y, mt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore(); // end camera transform

  // Dark Lantern twist screen-space spotlight mask
  if (worldTwist === "dark_lantern") {
    const heroScreenX = offsetX + (player.x + player.w / 2 - camX);
    const heroScreenY = offsetY + (player.y + player.h / 2 - camY);
    ctx.save();
    const maskGrad = ctx.createRadialGradient(
      heroScreenX,
      heroScreenY,
      85,
      heroScreenX,
      heroScreenY,
      250
    );
    maskGrad.addColorStop(0, "rgba(10, 14, 26, 0)");
    maskGrad.addColorStop(0.65, "rgba(10, 14, 26, 0.72)");
    maskGrad.addColorStop(1, "rgba(10, 14, 26, 0.94)");
    ctx.fillStyle = maskGrad;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }

  // Boss HP Bar in screen space (stays visible and fades out smoothly during boss death)
  if (world.boss && (world.boss.alive || world.boss.dying)) {
    const b = world.boss;
    const barW = 196;
    const bx = viewW / 2 - barW / 2;
    const bossBarY = Math.max(14, offsetY + 14);
    const barAlpha = b.dying && b.deathTimer < 0.55 ? Math.max(0, b.deathTimer / 0.55) : 1;
    ctx.save();
    ctx.globalAlpha = barAlpha;
    if (b.shieldActive || b.stunTimer > 0) {
      drawRoundedRect(ctx, bx - 3, bossBarY - 3, barW + 6, 24, 12);
      ctx.strokeStyle = b.shieldActive ? "#22D3EE" : "#FACC15";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    drawRoundedRect(ctx, bx, bossBarY, barW, 18, 9);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();

    const fillW = Math.max(0, ((barW - 6) * b.hp) / b.maxHp);
    if (fillW > 0) {
      drawRoundedRect(ctx, bx + 3, bossBarY + 3, fillW, 12, 6);
      ctx.fillStyle = b.phase === 2 ? "#DC2626" : "#FF5A36";
      ctx.fill();
    }
    if (b.maxHp > 1) {
      const phaseTick = Math.ceil(b.maxHp / 2);
      for (let seg = 1; seg < b.maxHp; seg += 1) {
        const sx = bx + 3 + ((barW - 6) * seg) / b.maxHp;
        ctx.strokeStyle = seg === phaseTick ? "rgba(17, 24, 39, 0.55)" : "rgba(17, 24, 39, 0.22)";
        ctx.lineWidth = seg === phaseTick ? 2.2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, bossBarY + 3.5);
        ctx.lineTo(sx, bossBarY + 14.5);
        ctx.stroke();
      }
    }
    ctx.font = "800 11px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FFFFFF";
    ctx.strokeText(b.name, viewW / 2, bossBarY + 31);
    ctx.fillStyle = INK_COLOR;
    ctx.fillText(b.name, viewW / 2, bossBarY + 31);
    ctx.restore();
  } else {
    // Compact top-center Act Progress Strip (horizontal for run/obby, altitude for tower)
    const rawPct =
      act.archetype === "tower"
        ? (act.spawn.y - world.player.y) / Math.max(80, act.spawn.y - act.goal.y)
        : (world.player.x - act.spawn.x) / Math.max(120, act.goal.x - act.spawn.x);
    const pct = Math.max(0.04, Math.min(1, rawPct));
    const barW = 144;
    const bx = viewW / 2 - barW / 2;
    const by = 14;
    drawRoundedRect(ctx, bx, by, barW, 10, 5);
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();

    drawRoundedRect(ctx, bx + 2, by + 2, Math.max(6, (barW - 4) * pct), 6, 3);
    ctx.fillStyle = "#00A896";
    ctx.fill();
  }

  // Off-screen uncollected key pointer
  const nextKey = world.keys.find((k) => !k.collected);
  if (nextKey) {
    const kScreenX = nextKey.x - world.cameraX;
    const kScreenY = nextKey.y - world.cameraY;
    const offscreen =
      kScreenX < 18 || kScreenX > viewW - 18 || kScreenY < 18 || kScreenY > viewH - 18;
    if (offscreen) {
      const indX = Math.max(26, Math.min(viewW - 26, kScreenX));
      const indY = Math.max(62, Math.min(viewH - 36, kScreenY));
      const ang = Math.atan2(kScreenY - indY, kScreenX - indX);
      ctx.save();
      ctx.translate(indX, indY);
      ctx.rotate(ang);
      ctx.fillStyle = "#FACC15";
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Smooth in-canvas Curtain Transition between Act 1 -> 2 -> 3
  if (world.status === "act_clear") {
    const progress = 1 - Math.max(0, Math.min(1, world.actClearTimer / 1.55));
    const bellAlpha =
      progress < 0.32
        ? progress / 0.32
        : progress > 0.68
          ? (1 - progress) / 0.32
          : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, bellAlpha));
    ctx.fillStyle = "#FAF9F6";
    ctx.fillRect(0, 0, viewW, viewH);

    const cardW = 290;
    const cardH = 84;
    const cx = viewW / 2 - cardW / 2;
    const cy = viewH / 2 - cardH / 2;
    let cardScale = 1;
    let cardDy = 0;
    if (progress < 0.32) {
      const t = progress / 0.32;
      cardScale = 0.84 + 0.16 * (1 - Math.pow(1 - t, 3));
      cardDy = (1 - t) * 14;
    } else if (progress > 0.68) {
      const t = (progress - 0.68) / 0.32;
      cardScale = 1 - t * 0.06;
      cardDy = -t * 10;
    }

    ctx.save();
    ctx.translate(viewW / 2, viewH / 2 + cardDy);
    ctx.scale(cardScale, cardScale);
    ctx.translate(-viewW / 2, -viewH / 2);

    drawRoundedRect(ctx, cx, cy, cardW, cardH, 22);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();

    ctx.fillStyle = "#FF5A36";
    ctx.font = "900 13px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      world.actTransitionSwapped
        ? `Акт ${world.actIndex + 1} из ${world.game.acts.length}`
        : `Акт ${world.actIndex + 1} пройден!`,
      viewW / 2,
      cy + 32
    );

    ctx.fillStyle = INK_COLOR;
    ctx.font = "900 18px Nunito, sans-serif";
    ctx.fillText(act.title, viewW / 2, cy + 59);
    ctx.restore();
    ctx.restore();
  } else if (world.actIntroTimer > 0) {
    const iy =
      world.boss && world.boss.alive
        ? Math.max(60, offsetY + 60)
        : Math.max(44, offsetY + 42);
    const elapsed = Math.max(0, 2.6 - world.actIntroTimer);
    const enterT = Math.min(1, elapsed / 0.26);
    const slideY = 1 - Math.pow(1 - enterT, 3);
    const pillY = iy - (1 - slideY) * 14;
    const label = `Акт ${world.actIndex + 1}: ${act.title}`;
    ctx.save();
    ctx.globalAlpha = Math.min(1, enterT * 1.4, world.actIntroTimer * 1.4);
    ctx.font = "800 12.5px Nunito, sans-serif";
    const pillW = Math.min(
      viewW - 40,
      Math.max(180, Math.ceil(ctx.measureText(label).width) + 34)
    );
    drawRoundedRect(ctx, viewW / 2 - pillW / 2, pillY, pillW, 28, 14);
    ctx.fillStyle = "rgba(15, 23, 42, 0.56)";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.fillText(label, viewW / 2, pillY + 18.5);
    ctx.restore();
  }

  // Victory Confetti Overlay
  for (const cf of world.confetti) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, cf.life / cf.maxLife));
    ctx.translate(cf.x - world.cameraX, cf.y - world.cameraY);
    ctx.rotate(cf.rot);
    ctx.fillStyle = cf.color;
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.2;
    ctx.fillRect(-cf.size / 2, -cf.size * 0.35, cf.size, cf.size * 0.7);
    ctx.strokeRect(-cf.size / 2, -cf.size * 0.35, cf.size, cf.size * 0.7);
    ctx.restore();
  }

  ctx.restore();
}
