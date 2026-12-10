import {
  ENEMY_SPRITES,
  GOAL_SPRITES,
  HERO_SPRITES,
  ITEM_SPRITES,
} from "@kids-game/shared";
import type { FacingDirection } from "./types.ts";

export const OUTLINE_COLOR = "#1E293B";

export const ALL_SPRITE_IDS = [
  ...HERO_SPRITES,
  ...ENEMY_SPRITES,
  ...ITEM_SPRITES,
  ...GOAL_SPRITES,
] as const;

export type SpriteCategory = "hero" | "enemy" | "item" | "goal";

export interface DrawSpriteOptions {
  x: number;
  y: number;
  size: number;
  color?: string;
  facing?: FacingDirection;
  time?: number;
  hitFlash?: boolean;
  frozen?: boolean;
  shielded?: boolean;
  category?: SpriteCategory;
}

const DEFAULT_COLORS: Record<string, string> = {
  robot: "#4C97FF",
  cat: "#FFAB19",
  astronaut: "#F8FAFC",
  knight: "#94A3B8",
  fox: "#F97316",
  dino: "#38B764",
  pirate: "#E54B4B",
  wizard: "#6366F1",

  slime: "#38B764",
  ghost: "#E2E8F0",
  dragon: "#E54B4B",
  ufo: "#38BDF8",
  spider: "#475569",
  meteor: "#B45309",
  crab: "#EF4444",
  crab_bot: "#64748B",

  star: "#FFAB19",
  crystal: "#38BDF8",
  key: "#F59E0B",
  coin: "#FBBF24",
  battery: "#38B764",
  pizza: "#F59E0B",
  scroll: "#FDE68A",
  shell: "#FB7185",

  portal: "#4C97FF",
  rocket: "#F8FAFC",
  chest: "#D97706",
  castle_gate: "#94A3B8",
  planet: "#38BDF8",
  flag: "#38B764",
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function shadeHex(hex: string, amount: number): string {
  const clean = hex.trim();
  const match = /^#([0-9a-fA-F]{6})$/.exec(clean);
  if (!match) {
    return hex;
  }
  const raw = parseInt(match[1], 16);
  const r = clamp(((raw >> 16) & 0xff) + amount, 0, 255);
  const g = clamp(((raw >> 8) & 0xff) + amount, 0, 255);
  const b = clamp((raw & 0xff) + amount, 0, 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillAndStroke(
  ctx: CanvasRenderingContext2D,
  fill: string,
  lineWidth = 2
): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<readonly [number, number]>
): void {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.closePath();
}

function drawStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  spikes = 5
): void {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / spikes) * i - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
}

function normalizeFacing(facing?: FacingDirection): FacingDirection {
  if (!facing) return { dx: 1, dy: 0 };
  const len = Math.hypot(facing.dx, facing.dy);
  if (len < 0.001) return { dx: 1, dy: 0 };
  return { dx: facing.dx / len, dy: facing.dy / len };
}

function drawEyes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spread: number,
  radius: number,
  facing: FacingDirection,
  angry = false
): void {
  const dir = normalizeFacing(facing);
  const pupilR = Math.max(1.5, radius * 0.52);
  const shiftX = dir.dx * (radius * 0.35);
  const shiftY = dir.dy * (radius * 0.3);

  for (const side of [-1, 1] as const) {
    const ex = cx + side * spread;
    ctx.beginPath();
    ctx.arc(ex, cy, radius, 0, Math.PI * 2);
    fillAndStroke(ctx, "#FFFFFF", 1.5);

    ctx.beginPath();
    ctx.arc(ex + shiftX, cy + shiftY, pupilR, 0, Math.PI * 2);
    ctx.fillStyle = OUTLINE_COLOR;
    ctx.fill();

    if (angry) {
      ctx.beginPath();
      ctx.moveTo(ex - side * radius * 0.9, cy - radius * 1.1);
      ctx.lineTo(ex + side * radius * 0.8, cy - radius * 0.65);
      ctx.lineWidth = 2;
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.stroke();
    }
  }
}

function inferCategory(spriteId: string): SpriteCategory {
  if ((HERO_SPRITES as readonly string[]).includes(spriteId)) return "hero";
  if ((ENEMY_SPRITES as readonly string[]).includes(spriteId)) return "enemy";
  if ((ITEM_SPRITES as readonly string[]).includes(spriteId)) return "item";
  if ((GOAL_SPRITES as readonly string[]).includes(spriteId)) return "goal";
  return "item";
}

function drawRobot(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  const dark = shadeHex(color, -32);
  // Antenna
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.58);
  ctx.lineTo(0, -r * 0.88);
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -r * 0.92, r * 0.14, 0, Math.PI * 2);
  fillAndStroke(ctx, "#FFAB19");

  // Legs
  roundedRectPath(ctx, -r * 0.42, r * 0.55, r * 0.3, r * 0.3, r * 0.08);
  fillAndStroke(ctx, dark);
  roundedRectPath(ctx, r * 0.12, r * 0.55, r * 0.3, r * 0.3, r * 0.08);
  fillAndStroke(ctx, dark);

  // Body + Head block
  roundedRectPath(ctx, -r * 0.65, -r * 0.6, r * 1.3, r * 1.22, r * 0.28);
  fillAndStroke(ctx, color);

  // Chest panel
  roundedRectPath(ctx, -r * 0.38, r * 0.14, r * 0.76, r * 0.32, r * 0.1);
  fillAndStroke(ctx, "#E2E8F0", 1.5);

  drawEyes(ctx, 0, -r * 0.2, r * 0.26, r * 0.16, facing);
}

function drawCat(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  const light = shadeHex(color, 38);
  // Tail
  ctx.beginPath();
  ctx.moveTo(-r * 0.55, r * 0.42);
  ctx.quadraticCurveTo(-r * 0.98, r * 0.15, -r * 0.82, -r * 0.25);
  ctx.lineWidth = 5;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = color;
  ctx.stroke();

  // Ears
  drawPolygon(ctx, [
    [-r * 0.56, -r * 0.28],
    [-r * 0.62, -r * 0.88],
    [-r * 0.12, -r * 0.56],
  ]);
  fillAndStroke(ctx, color);

  drawPolygon(ctx, [
    [r * 0.56, -r * 0.28],
    [r * 0.62, -r * 0.88],
    [r * 0.12, -r * 0.56],
  ]);
  fillAndStroke(ctx, color);

  // Head + body
  ctx.beginPath();
  ctx.arc(0, r * 0.05, r * 0.66, 0, Math.PI * 2);
  fillAndStroke(ctx, color);

  // Snout patch
  ctx.beginPath();
  ctx.ellipse(0, r * 0.24, r * 0.32, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fillStyle = light;
  ctx.fill();

  // Nose
  drawPolygon(ctx, [
    [-r * 0.08, r * 0.14],
    [r * 0.08, r * 0.14],
    [0, r * 0.24],
  ]);
  ctx.fillStyle = "#1E293B";
  ctx.fill();

  // Whiskers
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = OUTLINE_COLOR;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.34, r * 0.16);
    ctx.lineTo(side * r * 0.72, r * 0.08);
    ctx.moveTo(side * r * 0.34, r * 0.26);
    ctx.lineTo(side * r * 0.72, r * 0.32);
    ctx.stroke();
  }

  drawEyes(ctx, 0, -r * 0.08, r * 0.24, r * 0.14, facing);
}

function drawAstronaut(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // Backpack
  roundedRectPath(ctx, -r * 0.78, -r * 0.22, r * 0.36, r * 0.72, r * 0.12);
  fillAndStroke(ctx, "#94A3B8");

  // Suit body
  roundedRectPath(ctx, -r * 0.48, r * 0.16, r * 0.96, r * 0.64, r * 0.22);
  fillAndStroke(ctx, color);

  // Helmet
  ctx.beginPath();
  ctx.arc(0, -r * 0.18, r * 0.64, 0, Math.PI * 2);
  fillAndStroke(ctx, color);

  // Visor
  roundedRectPath(ctx, -r * 0.44, -r * 0.44, r * 0.88, r * 0.5, r * 0.22);
  fillAndStroke(ctx, "#38BDF8");

  drawEyes(ctx, 0, -r * 0.19, r * 0.2, r * 0.12, facing);
}

function drawKnight(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // Plume crest
  drawPolygon(ctx, [
    [-r * 0.16, -r * 0.58],
    [-r * 0.32, -r * 0.94],
    [r * 0.22, -r * 0.86],
    [r * 0.14, -r * 0.58],
  ]);
  fillAndStroke(ctx, "#E54B4B");

  // Armor body
  roundedRectPath(ctx, -r * 0.54, r * 0.2, r * 1.08, r * 0.58, r * 0.16);
  fillAndStroke(ctx, shadeHex(color, -24));

  // Helmet
  roundedRectPath(ctx, -r * 0.58, -r * 0.62, r * 1.16, r * 0.94, r * 0.28);
  fillAndStroke(ctx, color);

  // Visor opening
  roundedRectPath(ctx, -r * 0.42, -r * 0.28, r * 0.84, r * 0.32, r * 0.1);
  fillAndStroke(ctx, "#334155");

  drawEyes(ctx, 0, -r * 0.12, r * 0.2, r * 0.11, facing);
}

function drawFox(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // Bushy tail
  ctx.beginPath();
  ctx.ellipse(-r * 0.56, r * 0.36, r * 0.38, r * 0.22, -0.45, 0, Math.PI * 2);
  fillAndStroke(ctx, color);

  // Tall ears
  drawPolygon(ctx, [
    [-r * 0.56, -r * 0.2],
    [-r * 0.62, -r * 0.92],
    [-r * 0.1, -r * 0.54],
  ]);
  fillAndStroke(ctx, color);
  drawPolygon(ctx, [
    [r * 0.56, -r * 0.2],
    [r * 0.62, -r * 0.92],
    [r * 0.1, -r * 0.54],
  ]);
  fillAndStroke(ctx, color);

  // Head
  drawPolygon(ctx, [
    [-r * 0.66, -r * 0.24],
    [0, -r * 0.62],
    [r * 0.66, -r * 0.24],
    [r * 0.52, r * 0.38],
    [0, r * 0.68],
    [-r * 0.52, r * 0.38],
  ]);
  fillAndStroke(ctx, color);

  // White cheek/snout mask
  drawPolygon(ctx, [
    [-r * 0.48, r * 0.14],
    [0, r * 0.04],
    [r * 0.48, r * 0.14],
    [0, r * 0.66],
  ]);
  ctx.fillStyle = "#FFF7ED";
  ctx.fill();

  // Nose
  ctx.beginPath();
  ctx.arc(0, r * 0.38, r * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = OUTLINE_COLOR;
  ctx.fill();

  drawEyes(ctx, 0, -r * 0.06, r * 0.24, r * 0.13, facing);
}

function drawDino(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  const spikeColor = "#FFAB19";
  // Dorsal ridge triangles
  for (const offsetY of [-r * 0.64, -r * 0.28, r * 0.08]) {
    drawPolygon(ctx, [
      [-r * 0.52, offsetY - r * 0.12],
      [-r * 0.84, offsetY],
      [-r * 0.52, offsetY + r * 0.14],
    ]);
    fillAndStroke(ctx, spikeColor);
  }

  // Tail
  drawPolygon(ctx, [
    [-r * 0.42, r * 0.28],
    [-r * 0.88, r * 0.54],
    [-r * 0.36, r * 0.62],
  ]);
  fillAndStroke(ctx, color);

  // Rounded body + snout
  roundedRectPath(ctx, -r * 0.55, -r * 0.66, r * 1.18, r * 1.38, r * 0.42);
  fillAndStroke(ctx, color);

  // Belly patch
  roundedRectPath(ctx, -r * 0.24, r * 0.1, r * 0.62, r * 0.48, r * 0.2);
  ctx.fillStyle = shadeHex(color, 44);
  ctx.fill();

  drawEyes(ctx, r * 0.08, -r * 0.24, r * 0.22, r * 0.14, facing);
}

function drawPirate(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // Face
  ctx.beginPath();
  ctx.arc(0, r * 0.12, r * 0.62, 0, Math.PI * 2);
  fillAndStroke(ctx, "#FDE68A");

  // Tricorn hat
  drawPolygon(ctx, [
    [-r * 0.82, -r * 0.24],
    [-r * 0.42, -r * 0.84],
    [0, -r * 0.72],
    [r * 0.42, -r * 0.84],
    [r * 0.82, -r * 0.24],
  ]);
  fillAndStroke(ctx, color);

  // Hat band
  roundedRectPath(ctx, -r * 0.58, -r * 0.34, r * 1.16, r * 0.16, r * 0.05);
  fillAndStroke(ctx, "#FFAB19");

  // Eyepatch strap + patch on left eye
  ctx.beginPath();
  ctx.moveTo(-r * 0.56, -r * 0.16);
  ctx.lineTo(r * 0.48, r * 0.02);
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-r * 0.22, r * 0.02, r * 0.15, 0, Math.PI * 2);
  fillAndStroke(ctx, OUTLINE_COLOR);

  // Live right eye
  const dir = normalizeFacing(facing);
  ctx.beginPath();
  ctx.arc(r * 0.24, r * 0.02, r * 0.15, 0, Math.PI * 2);
  fillAndStroke(ctx, "#FFFFFF", 1.5);
  ctx.beginPath();
  ctx.arc(r * 0.24 + dir.dx * r * 0.05, r * 0.02 + dir.dy * r * 0.04, r * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = OUTLINE_COLOR;
  ctx.fill();

  // Smile
  ctx.beginPath();
  ctx.arc(0, r * 0.28, r * 0.22, 0.15, Math.PI - 0.15);
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();
}

function drawWizard(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // Robe
  drawPolygon(ctx, [
    [-r * 0.5, r * 0.14],
    [r * 0.5, r * 0.14],
    [r * 0.64, r * 0.78],
    [-r * 0.64, r * 0.78],
  ]);
  fillAndStroke(ctx, color);

  // Face
  ctx.beginPath();
  ctx.arc(0, r * 0.04, r * 0.44, 0, Math.PI * 2);
  fillAndStroke(ctx, "#FDE68A");

  // Beard
  drawPolygon(ctx, [
    [-r * 0.34, r * 0.18],
    [r * 0.34, r * 0.18],
    [0, r * 0.68],
  ]);
  fillAndStroke(ctx, "#F8FAFC");

  // Pointed hat + brim
  drawPolygon(ctx, [
    [-r * 0.48, -r * 0.24],
    [0, -r * 0.96],
    [r * 0.48, -r * 0.24],
  ]);
  fillAndStroke(ctx, color);

  roundedRectPath(ctx, -r * 0.74, -r * 0.3, r * 1.48, r * 0.18, r * 0.08);
  fillAndStroke(ctx, shadeHex(color, -25));

  // Star emblem on hat
  drawStarPath(ctx, 0, -r * 0.54, r * 0.16, r * 0.07, 5);
  ctx.fillStyle = "#FFAB19";
  ctx.fill();

  drawEyes(ctx, 0, -r * 0.02, r * 0.18, r * 0.12, facing);
}

function drawSlime(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, r * 0.48);
  ctx.quadraticCurveTo(-r * 0.82, -r * 0.62, 0, -r * 0.62);
  ctx.quadraticCurveTo(r * 0.82, -r * 0.62, r * 0.78, r * 0.48);
  ctx.quadraticCurveTo(0, r * 0.68, -r * 0.78, r * 0.48);
  ctx.closePath();
  fillAndStroke(ctx, color);

  // Flat highlight pill
  roundedRectPath(ctx, -r * 0.38, -r * 0.42, r * 0.32, r * 0.12, r * 0.06);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();

  drawEyes(ctx, 0, -r * 0.02, r * 0.26, r * 0.15, facing, true);
}

function drawGhost(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  ctx.beginPath();
  ctx.arc(0, -r * 0.14, r * 0.64, Math.PI, 0);
  ctx.lineTo(r * 0.64, r * 0.58);
  ctx.quadraticCurveTo(r * 0.44, r * 0.38, r * 0.22, r * 0.58);
  ctx.quadraticCurveTo(0, r * 0.38, -r * 0.22, r * 0.58);
  ctx.quadraticCurveTo(-r * 0.44, r * 0.38, -r * 0.64, r * 0.58);
  ctx.closePath();
  fillAndStroke(ctx, color);

  drawEyes(ctx, 0, -r * 0.14, r * 0.24, r * 0.15, facing);

  ctx.beginPath();
  ctx.ellipse(0, r * 0.18, r * 0.14, r * 0.18, 0, 0, Math.PI * 2);
  ctx.fillStyle = OUTLINE_COLOR;
  ctx.fill();
}

function drawDragon(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // Wings
  drawPolygon(ctx, [
    [-r * 0.3, -r * 0.1],
    [-r * 0.94, -r * 0.58],
    [-r * 0.76, r * 0.18],
  ]);
  fillAndStroke(ctx, "#FFAB19");

  drawPolygon(ctx, [
    [r * 0.3, -r * 0.1],
    [r * 0.94, -r * 0.58],
    [r * 0.76, r * 0.18],
  ]);
  fillAndStroke(ctx, "#FFAB19");

  // Horns
  drawPolygon(ctx, [
    [-r * 0.36, -r * 0.44],
    [-r * 0.52, -r * 0.88],
    [-r * 0.12, -r * 0.54],
  ]);
  fillAndStroke(ctx, "#FDE68A");

  drawPolygon(ctx, [
    [r * 0.36, -r * 0.44],
    [r * 0.52, -r * 0.88],
    [r * 0.12, -r * 0.54],
  ]);
  fillAndStroke(ctx, "#FDE68A");

  // Head/body
  roundedRectPath(ctx, -r * 0.56, -r * 0.56, r * 1.12, r * 1.14, r * 0.36);
  fillAndStroke(ctx, color);

  drawEyes(ctx, 0, -r * 0.12, r * 0.24, r * 0.14, facing, true);

  // Fangs
  drawPolygon(ctx, [
    [-r * 0.22, r * 0.26],
    [-r * 0.14, r * 0.42],
    [-r * 0.06, r * 0.26],
  ]);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  drawPolygon(ctx, [
    [r * 0.06, r * 0.26],
    [r * 0.14, r * 0.42],
    [r * 0.22, r * 0.26],
  ]);
  ctx.fill();
}

function drawUfo(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // Cockpit dome
  ctx.beginPath();
  ctx.arc(0, -r * 0.08, r * 0.48, Math.PI, 0);
  ctx.closePath();
  fillAndStroke(ctx, "#BAE6FD");

  // Saucer disc
  ctx.beginPath();
  ctx.ellipse(0, r * 0.12, r * 0.88, r * 0.3, 0, 0, Math.PI * 2);
  fillAndStroke(ctx, color);

  // 3 solid lights
  for (const dx of [-r * 0.44, 0, r * 0.44]) {
    ctx.beginPath();
    ctx.arc(dx, r * 0.14, r * 0.1, 0, Math.PI * 2);
    fillAndStroke(ctx, "#FFAB19", 1.5);
  }

  drawEyes(ctx, 0, -r * 0.26, r * 0.16, r * 0.1, facing);
}

function drawSpider(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // 6 bent geometric legs
  ctx.lineWidth = 3;
  ctx.strokeStyle = OUTLINE_COLOR;
  for (const side of [-1, 1] as const) {
    for (const yOff of [-r * 0.22, 0, r * 0.22]) {
      ctx.beginPath();
      ctx.moveTo(side * r * 0.4, yOff);
      ctx.lineTo(side * r * 0.72, yOff - r * 0.16);
      ctx.lineTo(side * r * 0.9, yOff + r * 0.18);
      ctx.stroke();
    }
  }

  // Body
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
  fillAndStroke(ctx, color);

  drawEyes(ctx, 0, -r * 0.06, r * 0.2, r * 0.13, facing, true);
}

function drawMeteor(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // Crisp speed lines behind meteor
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#FFAB19";
  ctx.beginPath();
  ctx.moveTo(-r * 0.35, -r * 0.78);
  ctx.lineTo(-r * 0.75, -r * 0.92);
  ctx.moveTo(r * 0.35, -r * 0.78);
  ctx.lineTo(r * 0.75, -r * 0.92);
  ctx.stroke();

  drawPolygon(ctx, [
    [-r * 0.65, -r * 0.3],
    [-r * 0.22, -r * 0.74],
    [r * 0.42, -r * 0.64],
    [r * 0.76, -r * 0.1],
    [r * 0.54, r * 0.56],
    [-r * 0.18, r * 0.74],
    [-r * 0.7, r * 0.34],
  ]);
  fillAndStroke(ctx, color);

  // Craters
  ctx.beginPath();
  ctx.arc(-r * 0.24, r * 0.26, r * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = shadeHex(color, -35);
  ctx.fill();

  drawEyes(ctx, 0, -r * 0.08, r * 0.22, r * 0.12, facing, true);
}

function drawCrab(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // Pincers
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.arc(side * r * 0.7, -r * 0.32, r * 0.24, 0.2, Math.PI * 1.7);
    ctx.lineTo(side * r * 0.7, -r * 0.32);
    ctx.closePath();
    fillAndStroke(ctx, color);
  }

  // Legs
  ctx.lineWidth = 3;
  ctx.strokeStyle = OUTLINE_COLOR;
  for (const side of [-1, 1] as const) {
    for (const dy of [r * 0.16, r * 0.36]) {
      ctx.beginPath();
      ctx.moveTo(side * r * 0.56, dy);
      ctx.lineTo(side * r * 0.86, dy + r * 0.18);
      ctx.stroke();
    }
  }

  // Wide shell
  ctx.beginPath();
  ctx.ellipse(0, r * 0.16, r * 0.68, r * 0.44, 0, 0, Math.PI * 2);
  fillAndStroke(ctx, color);

  drawEyes(ctx, 0, -r * 0.24, r * 0.22, r * 0.13, facing, true);
}

function drawCrabBot(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection
): void {
  // Mechanical claws
  for (const side of [-1, 1] as const) {
    roundedRectPath(ctx, side * r * 0.68 - r * 0.16, -r * 0.54, r * 0.32, r * 0.42, r * 0.08);
    fillAndStroke(ctx, "#FFAB19");
  }

  // Antenna
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.38);
  ctx.lineTo(0, -r * 0.78);
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  // Angular chassis
  roundedRectPath(ctx, -r * 0.68, -r * 0.36, r * 1.36, r * 0.84, r * 0.18);
  fillAndStroke(ctx, color);

  // Visor
  roundedRectPath(ctx, -r * 0.44, -r * 0.2, r * 0.88, r * 0.32, r * 0.08);
  fillAndStroke(ctx, "#1E293B");

  drawEyes(ctx, 0, -r * 0.04, r * 0.2, r * 0.11, facing, true);
}

function drawStarItem(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  drawStarPath(ctx, 0, 0, r * 0.82, r * 0.38, 5);
  fillAndStroke(ctx, color);

  drawStarPath(ctx, 0, 0, r * 0.36, r * 0.17, 5);
  ctx.fillStyle = shadeHex(color, 45);
  ctx.fill();
}

function drawCrystalItem(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  drawPolygon(ctx, [
    [0, -r * 0.84],
    [r * 0.58, -r * 0.18],
    [r * 0.34, r * 0.78],
    [-r * 0.34, r * 0.78],
    [-r * 0.58, -r * 0.18],
  ]);
  fillAndStroke(ctx, color);

  drawPolygon(ctx, [
    [0, -r * 0.62],
    [r * 0.26, -r * 0.16],
    [0, r * 0.56],
    [-r * 0.26, -r * 0.16],
  ]);
  ctx.fillStyle = shadeHex(color, 45);
  ctx.fill();
}

function drawKeyItem(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  // Shaft + teeth
  roundedRectPath(ctx, -r * 0.1, -r * 0.1, r * 0.82, r * 0.22, r * 0.08);
  fillAndStroke(ctx, color);

  roundedRectPath(ctx, r * 0.28, r * 0.08, r * 0.16, r * 0.26, r * 0.04);
  fillAndStroke(ctx, color);
  roundedRectPath(ctx, r * 0.52, r * 0.08, r * 0.16, r * 0.32, r * 0.04);
  fillAndStroke(ctx, color);

  // Bow ring
  ctx.beginPath();
  ctx.arc(-r * 0.36, 0, r * 0.36, 0, Math.PI * 2);
  fillAndStroke(ctx, color);

  ctx.beginPath();
  ctx.arc(-r * 0.36, 0, r * 0.14, 0, Math.PI * 2);
  fillAndStroke(ctx, "#FAFAF7", 1.5);
}

function drawCoinItem(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  fillAndStroke(ctx, color);

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = shadeHex(color, -45);
  ctx.stroke();

  roundedRectPath(ctx, -r * 0.1, -r * 0.28, r * 0.2, r * 0.56, r * 0.06);
  ctx.fillStyle = shadeHex(color, 45);
  ctx.fill();
}

function drawBatteryItem(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  // Terminal cap
  roundedRectPath(ctx, -r * 0.22, -r * 0.82, r * 0.44, r * 0.18, r * 0.05);
  fillAndStroke(ctx, "#94A3B8");

  // Body
  roundedRectPath(ctx, -r * 0.46, -r * 0.64, r * 0.92, r * 1.32, r * 0.16);
  fillAndStroke(ctx, color);

  // Charge bars
  roundedRectPath(ctx, -r * 0.26, -r * 0.36, r * 0.52, r * 0.24, r * 0.06);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  roundedRectPath(ctx, -r * 0.26, r * 0.04, r * 0.52, r * 0.24, r * 0.06);
  ctx.fill();
}

function drawPizzaItem(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  drawPolygon(ctx, [
    [-r * 0.68, -r * 0.48],
    [r * 0.68, -r * 0.48],
    [0, r * 0.8],
  ]);
  fillAndStroke(ctx, color);

  // Crust
  roundedRectPath(ctx, -r * 0.72, -r * 0.62, r * 1.44, r * 0.24, r * 0.1);
  fillAndStroke(ctx, "#D97706");

  // Pepperoni dots
  for (const [px, py] of [
    [-r * 0.2, -r * 0.12],
    [r * 0.18, -r * 0.06],
    [0, r * 0.28],
  ] as const) {
    ctx.beginPath();
    ctx.arc(px, py, r * 0.12, 0, Math.PI * 2);
    fillAndStroke(ctx, "#E54B4B", 1.5);
  }
}

function drawScrollItem(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  roundedRectPath(ctx, -r * 0.48, -r * 0.54, r * 0.96, r * 1.08, r * 0.1);
  fillAndStroke(ctx, color);

  // Top & bottom wooden rolls
  roundedRectPath(ctx, -r * 0.64, -r * 0.66, r * 1.28, r * 0.24, r * 0.1);
  fillAndStroke(ctx, "#D97706");
  roundedRectPath(ctx, -r * 0.64, r * 0.42, r * 1.28, r * 0.24, r * 0.1);
  fillAndStroke(ctx, "#D97706");

  // Crisp lines
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.beginPath();
  ctx.moveTo(-r * 0.26, -r * 0.14);
  ctx.lineTo(r * 0.26, -r * 0.14);
  ctx.moveTo(-r * 0.26, r * 0.1);
  ctx.lineTo(r * 0.18, r * 0.1);
  ctx.stroke();
}

function drawShellItem(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  // Base hinge
  roundedRectPath(ctx, -r * 0.28, r * 0.34, r * 0.56, r * 0.24, r * 0.08);
  fillAndStroke(ctx, shadeHex(color, -24));

  // Fan dome
  ctx.beginPath();
  ctx.arc(0, r * 0.34, r * 0.74, Math.PI, 0);
  ctx.closePath();
  fillAndStroke(ctx, color);

  // Rib lines
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = OUTLINE_COLOR;
  for (const dx of [-r * 0.32, 0, r * 0.32]) {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.34);
    ctx.lineTo(dx, -r * 0.28);
    ctx.stroke();
  }
}

function drawPortalGoal(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  time: number
): void {
  // Outer ring
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.72, r * 0.88, 0, 0, Math.PI * 2);
  fillAndStroke(ctx, shadeHex(color, -35));

  // Inner vortex
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.48, r * 0.62, 0, 0, Math.PI * 2);
  fillAndStroke(ctx, "#BAE6FD");

  // Rotating inner diamond
  ctx.save();
  ctx.rotate(time * 2.2);
  drawPolygon(ctx, [
    [0, -r * 0.34],
    [r * 0.26, 0],
    [0, r * 0.34],
    [-r * 0.26, 0],
  ]);
  fillAndStroke(ctx, "#FFAB19", 1.5);
  ctx.restore();
}

function drawRocketGoal(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  // Side fins
  drawPolygon(ctx, [
    [-r * 0.32, r * 0.2],
    [-r * 0.74, r * 0.68],
    [-r * 0.22, r * 0.56],
  ]);
  fillAndStroke(ctx, "#E54B4B");
  drawPolygon(ctx, [
    [r * 0.32, r * 0.2],
    [r * 0.74, r * 0.68],
    [r * 0.22, r * 0.56],
  ]);
  fillAndStroke(ctx, "#E54B4B");

  // Thruster flame triangle
  drawPolygon(ctx, [
    [-r * 0.2, r * 0.56],
    [r * 0.2, r * 0.56],
    [0, r * 0.92],
  ]);
  fillAndStroke(ctx, "#FFAB19");

  // Fuselage
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.92);
  ctx.quadraticCurveTo(r * 0.54, -r * 0.2, r * 0.36, r * 0.58);
  ctx.lineTo(-r * 0.36, r * 0.58);
  ctx.quadraticCurveTo(-r * 0.54, -r * 0.2, 0, -r * 0.92);
  ctx.closePath();
  fillAndStroke(ctx, color);

  // Porthole
  ctx.beginPath();
  ctx.arc(0, -r * 0.14, r * 0.2, 0, Math.PI * 2);
  fillAndStroke(ctx, "#4C97FF");
}

function drawChestGoal(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  // Base box
  roundedRectPath(ctx, -r * 0.76, -r * 0.14, r * 1.52, r * 0.82, r * 0.12);
  fillAndStroke(ctx, color);

  // Lid
  roundedRectPath(ctx, -r * 0.8, -r * 0.6, r * 1.6, r * 0.5, r * 0.2);
  fillAndStroke(ctx, shadeHex(color, 25));

  // Metal trim + lock clasp
  roundedRectPath(ctx, -r * 0.76, -r * 0.18, r * 1.52, r * 0.16, r * 0.04);
  fillAndStroke(ctx, "#FFAB19");
  roundedRectPath(ctx, -r * 0.18, -r * 0.26, r * 0.36, r * 0.34, r * 0.08);
  fillAndStroke(ctx, "#FBBF24");
}

function drawCastleGateGoal(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  // Battlements
  for (const dx of [-r * 0.62, -r * 0.16, r * 0.3]) {
    roundedRectPath(ctx, dx, -r * 0.8, r * 0.32, r * 0.32, r * 0.05);
    fillAndStroke(ctx, color);
  }

  // Keep body
  roundedRectPath(ctx, -r * 0.72, -r * 0.54, r * 1.44, r * 1.24, r * 0.12);
  fillAndStroke(ctx, color);

  // Arched wooden door
  ctx.beginPath();
  ctx.arc(0, r * 0.12, r * 0.36, Math.PI, 0);
  ctx.lineTo(r * 0.36, r * 0.7);
  ctx.lineTo(-r * 0.36, r * 0.7);
  ctx.closePath();
  fillAndStroke(ctx, "#B45309");
}

function drawPlanetGoal(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
  fillAndStroke(ctx, color);

  // Craters
  ctx.beginPath();
  ctx.arc(-r * 0.18, -r * 0.18, r * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = shadeHex(color, -35);
  ctx.fill();

  // Tilted ring
  ctx.save();
  ctx.rotate(-0.35);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.92, r * 0.24, 0, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#FFAB19";
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();
  ctx.restore();
}

function drawFlagGoal(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  // Base
  roundedRectPath(ctx, -r * 0.56, r * 0.54, r * 0.58, r * 0.22, r * 0.08);
  fillAndStroke(ctx, "#64748B");

  // Pole
  roundedRectPath(ctx, -r * 0.34, -r * 0.84, r * 0.14, r * 1.44, r * 0.06);
  fillAndStroke(ctx, "#E2E8F0");

  // Pennant
  drawPolygon(ctx, [
    [-r * 0.2, -r * 0.78],
    [r * 0.78, -r * 0.42],
    [-r * 0.2, -r * 0.06],
  ]);
  fillAndStroke(ctx, color);
}

function drawFallbackSprite(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  facing: FacingDirection,
  category: SpriteCategory
): void {
  roundedRectPath(ctx, -r * 0.64, -r * 0.64, r * 1.28, r * 1.28, r * 0.32);
  fillAndStroke(ctx, color);

  if (category === "hero" || category === "enemy") {
    drawEyes(ctx, 0, -r * 0.08, r * 0.22, r * 0.13, facing, category === "enemy");
  } else {
    drawStarPath(ctx, 0, 0, r * 0.34, r * 0.16, 4);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
  }
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  spriteId: string,
  opts: DrawSpriteOptions
): void {
  const {
    x,
    y,
    size,
    color = DEFAULT_COLORS[spriteId] ?? "#4C97FF",
    facing = { dx: 1, dy: 0 },
    time = 0,
    hitFlash = false,
    frozen = false,
    shielded = false,
    category = inferCategory(spriteId),
  } = opts;

  const r = size * 0.5;
  const fillColor = hitFlash ? "#FFFFFF" : color;

  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  switch (spriteId) {
    // HEROES
    case "robot":
      drawRobot(ctx, r, fillColor, facing);
      break;
    case "cat":
      drawCat(ctx, r, fillColor, facing);
      break;
    case "astronaut":
      drawAstronaut(ctx, r, fillColor, facing);
      break;
    case "knight":
      drawKnight(ctx, r, fillColor, facing);
      break;
    case "fox":
      drawFox(ctx, r, fillColor, facing);
      break;
    case "dino":
      drawDino(ctx, r, fillColor, facing);
      break;
    case "pirate":
      drawPirate(ctx, r, fillColor, facing);
      break;
    case "wizard":
      drawWizard(ctx, r, fillColor, facing);
      break;

    // ENEMIES
    case "slime":
      drawSlime(ctx, r, fillColor, facing);
      break;
    case "ghost":
      drawGhost(ctx, r, fillColor, facing);
      break;
    case "dragon":
      drawDragon(ctx, r, fillColor, facing);
      break;
    case "ufo":
      drawUfo(ctx, r, fillColor, facing);
      break;
    case "spider":
      drawSpider(ctx, r, fillColor, facing);
      break;
    case "meteor":
      drawMeteor(ctx, r, fillColor, facing);
      break;
    case "crab":
      drawCrab(ctx, r, fillColor, facing);
      break;
    case "crab_bot":
      drawCrabBot(ctx, r, fillColor, facing);
      break;

    // ITEMS
    case "star":
      drawStarItem(ctx, r, fillColor);
      break;
    case "crystal":
      drawCrystalItem(ctx, r, fillColor);
      break;
    case "key":
      drawKeyItem(ctx, r, fillColor);
      break;
    case "coin":
      drawCoinItem(ctx, r, fillColor);
      break;
    case "battery":
      drawBatteryItem(ctx, r, fillColor);
      break;
    case "pizza":
      drawPizzaItem(ctx, r, fillColor);
      break;
    case "scroll":
      drawScrollItem(ctx, r, fillColor);
      break;
    case "shell":
      drawShellItem(ctx, r, fillColor);
      break;

    // GOALS
    case "portal":
      drawPortalGoal(ctx, r, fillColor, time);
      break;
    case "rocket":
      drawRocketGoal(ctx, r, fillColor);
      break;
    case "chest":
      drawChestGoal(ctx, r, fillColor);
      break;
    case "castle_gate":
      drawCastleGateGoal(ctx, r, fillColor);
      break;
    case "planet":
      drawPlanetGoal(ctx, r, fillColor);
      break;
    case "flag":
      drawFlagGoal(ctx, r, fillColor);
      break;

    default:
      drawFallbackSprite(ctx, r, fillColor, facing, category);
      break;
  }

  if (frozen) {
    roundedRectPath(ctx, -r * 0.85, -r * 0.85, r * 1.7, r * 1.7, r * 0.24);
    ctx.fillStyle = "rgba(186, 230, 253, 0.55)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#0284C7";
    ctx.stroke();

    drawPolygon(ctx, [
      [0, -r * 0.42],
      [r * 0.28, 0],
      [0, r * 0.42],
      [-r * 0.28, 0],
    ]);
    fillAndStroke(ctx, "#E0F2FE", 1.5);
  }

  if (shielded) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#4C97FF";
    ctx.stroke();
  }

  ctx.restore();
}
