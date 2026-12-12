import type { EnemySpriteId } from "@kids-game/shared";
import { renderPixelGlow16Bit } from "./pixelRenderer16Bit.ts";
import { drawPixelSprite16Bit, ENEMY_MATRICES } from "./pixelSprites.ts";

export type DeathEffectKind = "enemy_stomp" | "enemy_blast" | "boss";

export interface DeathEffect {
  x: number;
  y: number;
  sprite: EnemySpriteId;
  kind: DeathEffectKind;
  age: number;
  duration: number;
  scale: number;
  flipX: boolean;
  primary: string;
  primaryLight: string;
  primaryDark: string;
  accent: string;
  outline: string;
  scoreLabel?: string;
}

export interface CreateDeathEffectOptions {
  x: number;
  y: number;
  sprite: EnemySpriteId;
  kind: DeathEffectKind;
  scale?: number;
  flipX?: boolean;
  primary: string;
  primaryLight: string;
  primaryDark: string;
  accent: string;
  outline: string;
  scoreLabel?: string;
}

const BOSS_BLAST_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-0.22, -0.18],
  [0.24, -0.12],
  [-0.14, 0.2],
  [0.18, 0.16],
  [0.0, -0.26],
  [0.04, 0.04],
];

export function createDeathEffect(opts: CreateDeathEffectOptions): DeathEffect {
  const duration = opts.kind === "boss" ? 1.15 : 0.42;
  return {
    x: opts.x,
    y: opts.y,
    sprite: opts.sprite,
    kind: opts.kind,
    age: 0,
    duration,
    scale: opts.scale ?? (opts.kind === "boss" ? 3 : 2),
    flipX: opts.flipX ?? false,
    primary: opts.primary,
    primaryLight: opts.primaryLight,
    primaryDark: opts.primaryDark,
    accent: opts.accent,
    outline: opts.outline,
    scoreLabel: opts.scoreLabel,
  };
}

export function stepDeathEffects(
  effects: DeathEffect[],
  dt: number
): DeathEffect[] {
  if (effects.length === 0) return effects;
  const next: DeathEffect[] = [];
  for (let i = 0; i < effects.length; i += 1) {
    const fx = effects[i];
    const age = fx.age + dt;
    if (age < fx.duration) {
      fx.age = age;
      next.push(fx);
    }
  }
  return next;
}

function drawMiniExplosion16Bit(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  progress: number,
  radius: number,
  coreColor: string,
  ringColor: string,
  smokeColor: string
): void {
  const p = Math.max(0, Math.min(1, progress));
  if (p < 0.32) {
    const r = Math.max(3, Math.round(radius * (0.45 + p * 1.4)));
    renderPixelGlow16Bit(ctx, cx, cy, r + 4, coreColor, 0.32 * (1 - p));
    ctx.fillStyle = ringColor;
    ctx.fillRect(Math.round(cx - r), Math.round(cy - r * 0.8), r * 2, Math.round(r * 1.6));
    ctx.fillStyle = coreColor;
    const ir = Math.max(2, Math.round(r * 0.6));
    ctx.fillRect(Math.round(cx - ir), Math.round(cy - ir), ir * 2, ir * 2);
    return;
  }

  const ringP = (p - 0.32) / 0.68;
  const ringR = Math.round(radius * (0.55 + ringP * 0.95));
  const dot = Math.max(2, Math.round((1 - ringP) * 5));
  const alpha = Math.max(0, 1 - ringP);
  ctx.globalAlpha = alpha;

  for (let i = 0; i < 8; i += 1) {
    const ang = (Math.PI * 2 * i) / 8 + 0.35;
    const px = Math.round(cx + Math.cos(ang) * ringR);
    const py = Math.round(cy + Math.sin(ang) * ringR);
    ctx.fillStyle = i % 2 === 0 ? ringColor : smokeColor;
    ctx.fillRect(px - Math.floor(dot / 2), py - Math.floor(dot / 2), dot, dot);
  }
  ctx.fillStyle = coreColor;
  const core = Math.max(2, Math.round((1 - ringP) * 4));
  ctx.fillRect(Math.round(cx - core / 2), Math.round(cy - core / 2), core, core);
  ctx.globalAlpha = 1;
}

function drawScorePopup(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  label: string,
  progress: number,
  color: string,
  sizePx: number
): void {
  const alpha = Math.max(0, Math.min(1, 1 - Math.max(0, progress - 0.35) / 0.65));
  const prevAlign = ctx.textAlign;
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.font = `700 ${sizePx}px "JetBrains Mono", monospace`;
  ctx.fillStyle = "#101418";
  ctx.fillText(label, Math.round(cx) + 1, Math.round(y) + 1);
  ctx.fillStyle = color;
  ctx.fillText(label, Math.round(cx), Math.round(y));
  ctx.textAlign = prevAlign;
  ctx.globalAlpha = 1;
}

/**
 * Renders 16-bit enemy stomp/blast puffs and boss cascading explosions.
 * Strictly avoids ctx.save() / ctx.restore() so engines keep exact save/restore = 1.
 */
export function renderDeathEffects16Bit(
  ctx: CanvasRenderingContext2D,
  effects: readonly DeathEffect[],
  camX: number,
  camY: number,
  coordScale = 2
): void {
  if (effects.length === 0) return;

  for (let i = 0; i < effects.length; i += 1) {
    const fx = effects[i];
    const p = Math.max(0, Math.min(1, fx.age / fx.duration));
    const matrix = ENEMY_MATRICES[fx.sprite] ?? ENEMY_MATRICES.slime;
    const drawW = 12 * fx.scale;
    const drawH = 12 * fx.scale;
    const sx = (fx.x - camX) * coordScale;
    const sy = (fx.y - camY) * coordScale;
    const cx = sx + drawW * 0.5;
    const cy = sy + drawH * 0.5;

    if (fx.kind === "enemy_stomp") {
      if (fx.age < 0.14) {
        const flashWhite = Math.floor(fx.age * 28) % 2 === 0;
        drawPixelSprite16Bit(ctx, matrix, sx, sy + drawH * 0.28, {
          primary: fx.primary,
          primaryLight: fx.primaryLight,
          primaryDark: fx.primaryDark,
          accent: fx.accent,
          outline: fx.outline,
          flipX: fx.flipX,
          scale: fx.scale,
          squashX: 1.35,
          squashY: 0.45,
          flashWhite,
        });
      } else {
        const puffP = (fx.age - 0.14) / (fx.duration - 0.14);
        drawMiniExplosion16Bit(
          ctx,
          cx,
          cy,
          puffP,
          12,
          "#FFFFFF",
          "#FDE68A",
          "#CBD5E1"
        );
      }
      if (fx.scoreLabel) {
        drawScorePopup(ctx, cx, sy - p * 14, fx.scoreLabel, p, "#FFF4C2", 9);
      }
      continue;
    }

    if (fx.kind === "enemy_blast") {
      if (fx.age < 0.12) {
        const jitterX = Math.floor(fx.age * 60) % 2 === 0 ? -2 : 2;
        drawPixelSprite16Bit(ctx, matrix, sx + jitterX, sy, {
          primary: fx.primary,
          primaryLight: fx.primaryLight,
          primaryDark: fx.primaryDark,
          accent: fx.accent,
          outline: fx.outline,
          flipX: fx.flipX,
          scale: fx.scale,
          flashWhite: true,
        });
      } else {
        const blastP = (fx.age - 0.12) / (fx.duration - 0.12);
        drawMiniExplosion16Bit(
          ctx,
          cx,
          cy,
          blastP,
          14,
          "#FFFFFF",
          fx.accent,
          "#F97316"
        );
      }
      if (fx.scoreLabel) {
        drawScorePopup(ctx, cx, sy - p * 16, fx.scoreLabel, p, "#FDE68A", 9);
      }
      continue;
    }

    // Boss cascading explosion sequence (0..0.85s shake + 6 bursts, 0.85..1.15s grand finale)
    if (fx.age < 0.85) {
      const flickerOn = fx.age < 0.5 || Math.floor(fx.age * 24) % 2 === 0;
      if (flickerOn) {
        const jx = Math.round(Math.sin(fx.age * 70) * 3);
        const jy = Math.round(Math.cos(fx.age * 55) * 1.5);
        const flashWhite = Math.floor(fx.age * 16) % 2 === 0;
        drawPixelSprite16Bit(ctx, matrix, sx + jx, sy + jy, {
          primary: fx.primary,
          primaryLight: fx.primaryLight,
          primaryDark: fx.primaryDark,
          accent: fx.accent,
          outline: fx.outline,
          flipX: fx.flipX,
          scale: fx.scale,
          flashWhite,
          crown: true,
        });
      }

      for (let b = 0; b < BOSS_BLAST_OFFSETS.length; b += 1) {
        const startT = b * 0.12;
        const localT = fx.age - startT;
        if (localT >= 0 && localT <= 0.36) {
          const [ox, oy] = BOSS_BLAST_OFFSETS[b];
          drawMiniExplosion16Bit(
            ctx,
            cx + ox * drawW,
            cy + oy * drawH,
            localT / 0.36,
            15,
            "#FFFFFF",
            "#FBBF24",
            "#EF4444"
          );
        }
      }
    } else {
      const finP = (fx.age - 0.85) / (fx.duration - 0.85);
      drawMiniExplosion16Bit(
        ctx,
        cx,
        cy,
        finP,
        Math.round(drawW * 0.68),
        "#FFFFFF",
        "#FDE68A",
        "#F97316"
      );

      // Extra star shards radiating out on finale
      const alpha = Math.max(0, 1 - finP);
      ctx.globalAlpha = alpha;
      for (let s = 0; s < 12; s += 1) {
        const ang = (Math.PI * 2 * s) / 12;
        const dist = 10 + finP * drawW * 0.9;
        const px = Math.round(cx + Math.cos(ang) * dist);
        const py = Math.round(cy + Math.sin(ang) * dist);
        ctx.fillStyle = s % 2 === 0 ? "#FFFFFF" : fx.accent;
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
    }

    if (fx.scoreLabel) {
      drawScorePopup(ctx, cx, sy - 6 - p * 18, fx.scoreLabel, p, "#FDE68A", 12);
    }
  }
}
