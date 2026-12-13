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

function drawCloudsAndHills(
  ctx: CanvasRenderingContext2D,
  world: StickerWorldState,
  camX: number,
  viewW: number,
  offsetY: number
): void {
  const { act } = world;
  const isDarkSky =
    act.biome === "space" || act.biome === "castle";

  // Clouds / celestial blobs
  ctx.save();
  ctx.fillStyle = isDarkSky ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.72)";
  const spanW = viewW + 180;
  for (let i = 0; i < 7; i += 1) {
    const raw = (i * 230 - camX * 0.18) % spanW;
    const cx = (raw < 0 ? raw + spanW : raw) - 60;
    const cy = offsetY + 54 + (i % 3) * 38;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 24, cy + 5, 24, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26, cy + 5, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far parallax hills
  const horizonY = offsetY + STICKER_VIEW_H;
  ctx.fillStyle = isDarkSky ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.34)";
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
      for (let i = 0; i < 6; i += 1) {
        const x = ((i * 220 - camX * 0.36) % (viewW + 180) + (viewW + 180)) % (viewW + 180) - 60;
        const base = horizonY - 40;
        ctx.fillStyle = "#78350F";
        ctx.fillRect(x - 6, base - 26, 12, 30);
        ctx.fillStyle = "#10B981";
        ctx.beginPath();
        ctx.moveTo(x, base - 95);
        ctx.lineTo(x - 28, base - 38);
        ctx.lineTo(x + 28, base - 38);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x, base - 72);
        ctx.lineTo(x - 34, base - 20);
        ctx.lineTo(x + 34, base - 20);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "candy": {
      for (let i = 0; i < 5; i += 1) {
        const x = ((i * 250 - camX * 0.35) % (viewW + 180) + (viewW + 180)) % (viewW + 180) - 50;
        const topY = horizonY - 125 - (i % 2) * 25;
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x, horizonY);
        ctx.lineTo(x, topY + 18);
        ctx.stroke();
        ctx.fillStyle = i % 2 === 0 ? "#F472B6" : "#38BDF8";
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(x, topY, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, topY, 11, 0, Math.PI * 1.4);
        ctx.stroke();
      }
      break;
    }
    case "space": {
      ctx.fillStyle = "#FEF08A";
      for (let i = 0; i < 18; i += 1) {
        const sx = ((i * 113 - camX * 0.14) % (viewW + 60) + (viewW + 60)) % (viewW + 60) - 20;
        const sy = offsetY + 28 + ((i * 53) % 210);
        const tw = 1.6 + Math.sin(time * 3 + i) * 0.9;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.8, tw), 0, Math.PI * 2);
        ctx.fill();
      }
      const px = ((viewW * 0.78 - camX * 0.08) % (viewW + 220) + (viewW + 220)) % (viewW + 220) - 40;
      const py = offsetY + 95;
      ctx.fillStyle = "#F472B6";
      ctx.beginPath();
      ctx.arc(px, py, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(px, py, 44, 10, -0.22, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "underwater": {
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i += 1) {
        const bx = ((i * 140 - camX * 0.25) % (viewW + 80) + (viewW + 80)) % (viewW + 80);
        const by = horizonY - (((time * 38 + i * 47) % 340) + 20);
        ctx.beginPath();
        ctx.arc(bx, by, 4 + (i % 3) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case "desert": {
      ctx.fillStyle = "#FACC15";
      ctx.beginPath();
      ctx.arc(viewW - 95, offsetY + 75, 28, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 4; i += 1) {
        const x = ((i * 290 - camX * 0.28) % (viewW + 220) + (viewW + 220)) % (viewW + 220) - 80;
        ctx.fillStyle = "rgba(217, 119, 6, 0.35)";
        ctx.beginPath();
        ctx.moveTo(x, horizonY - 120);
        ctx.lineTo(x - 75, horizonY);
        ctx.lineTo(x + 75, horizonY);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "snow": {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let i = 0; i < 16; i += 1) {
        const sx = ((i * 97 - camX * 0.22 + Math.sin(time + i) * 12) % (viewW + 40) + (viewW + 40)) % (viewW + 40);
        const sy = offsetY + (((time * 42 + i * 37) % STICKER_VIEW_H));
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "castle": {
      for (let i = 0; i < 4; i += 1) {
        const x = ((i * 290 - camX * 0.32) % (viewW + 200) + (viewW + 200)) % (viewW + 200) - 60;
        ctx.fillStyle = "rgba(71, 85, 105, 0.28)";
        ctx.fillRect(x - 28, horizonY - 140, 56, 140);
        ctx.fillRect(x - 32, horizonY - 152, 14, 16);
        ctx.fillRect(x - 7, horizonY - 152, 14, 16);
        ctx.fillRect(x + 18, horizonY - 152, 14, 16);
      }
      break;
    }
    case "sky":
    default: {
      // Soft rainbow arc in background sky
      const rx = viewW * 0.55 - (camX * 0.06) % 240;
      const ry = horizonY - 40;
      const colors = ["rgba(255,90,54,0.22)", "rgba(250,204,21,0.22)", "rgba(0,168,150,0.22)"];
      for (let r = 0; r < colors.length; r += 1) {
        ctx.strokeStyle = colors[r]!;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(rx, ry, 180 - r * 11, Math.PI, 0);
        ctx.stroke();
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

  // Platforms
  for (const plat of world.platforms) {
    if (plat.crumbleState === "fallen") continue;
    const jitterX = plat.crumbleState === "shaking" ? (Math.random() - 0.5) * 4 : 0;
    const qBumpY = plat.qBumpTimer > 0 ? -Math.sin((plat.qBumpTimer / 0.24) * Math.PI) * 9 : 0;
    const px = plat.curX + jitterX;
    const py = plat.curY + qBumpY;
    const pw = plat.w;
    const ph = plat.h;

    if (px + pw < camX - offsetX - 60 || px > camX - offsetX + viewW + 60) continue;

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
  }

  // Hazards (stylized vector spikes)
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

  // Checkpoints
  for (const cp of world.checkpoints) {
    ctx.save();
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cp.x + 4, cp.y + 4);
    ctx.lineTo(cp.x + 4, cp.y - 38);
    ctx.stroke();

    ctx.fillStyle = cp.activated ? "#00A896" : "#CBD5E1";
    ctx.beginPath();
    ctx.moveTo(cp.x + 6, cp.y - 38);
    ctx.lineTo(cp.x + 28, cp.y - 28);
    ctx.lineTo(cp.x + 6, cp.y - 18);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Goal portal / rescue cage
  const bossLocked = Boolean(world.boss && world.boss.alive);
  const keyLocked = world.keys.some((k) => !k.collected);
  const goalLocked = bossLocked || keyLocked;
  const gx = act.goal.x + 12;
  const gy = act.goal.y + 22;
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

  // Collectible items
  for (const it of world.items) {
    if (it.collected) continue;
    const bobY = it.y + Math.sin(world.time * 4 + it.bobPhase) * 4;
    drawStickerOrFallback(ctx, game.sprites.itemSvg, it.x, bobY, 30, 30, "#FACC15");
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
  }

  // Boss
  if (world.boss && world.boss.alive) {
    const b = world.boss;
    ctx.fillStyle = "rgba(17,24,39,0.22)";
    ctx.beginPath();
    ctx.ellipse(b.x + b.w / 2, b.baseY + b.h + 2, b.w * 0.42, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    drawStickerOrFallback(
      ctx,
      game.sprites.enemySvg,
      b.x + b.w / 2,
      b.y + b.h / 2,
      b.w + 8,
      b.h + 8,
      "#DC2626",
      {
        flipX: b.dir < 0,
        alpha: b.hurtFlash > 0 ? 0.55 : 1,
        squashX: b.hurtFlash > 0 ? 1.12 : 1,
        squashY: b.hurtFlash > 0 ? 0.88 : 1,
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
  drawStickerOrFallback(
    ctx,
    game.sprites.heroSvg,
    player.x + player.w / 2,
    player.y + player.h / 2 - 2,
    46,
    46,
    "#FF5A36",
    {
      flipX: player.facing < 0,
      tilt: runTilt,
      squashX: player.squashX,
      squashY: player.squashY,
      alpha: blinkAlpha,
    }
  );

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

  ctx.restore(); // end camera transform

  // Boss HP Bar in screen space
  if (world.boss && world.boss.alive) {
    const b = world.boss;
    const barW = 190;
    const bx = viewW / 2 - barW / 2;
    const by = 48;
    drawRoundedRect(ctx, bx, by, barW, 20, 10);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK_COLOR;
    ctx.stroke();

    const fillW = Math.max(0, ((barW - 6) * b.hp) / b.maxHp);
    if (fillW > 0) {
      drawRoundedRect(ctx, bx + 3, by + 3, fillW, 14, 7);
      ctx.fillStyle = "#FF5A36";
      ctx.fill();
    }
    ctx.fillStyle = INK_COLOR;
    ctx.font = "800 11px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(b.name, viewW / 2, by + 34);
  }

  // Brief act intro / clear banner (sleek translucent toast, never collides with top HUD)
  if (world.status === "act_clear") {
    const cy = Math.max(58, offsetY + 62);
    drawRoundedRect(ctx, viewW / 2 - 130, cy, 260, 42, 16);
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#5EEAD4";
    ctx.font = "900 17px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Акт ${world.actIndex + 1} пройден!`, viewW / 2, cy + 27);
  } else if (world.actIntroTimer > 0) {
    const iy = Math.max(50, offsetY + 48);
    ctx.save();
    ctx.globalAlpha = Math.min(1, world.actIntroTimer * 1.4);
    drawRoundedRect(ctx, viewW / 2 - 130, iy, 260, 28, 14);
    ctx.fillStyle = "rgba(15, 23, 42, 0.56)";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 12.5px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Акт ${world.actIndex + 1}: ${act.title}`, viewW / 2, iy + 18.5);
    ctx.restore();
  }

  ctx.restore();
}
