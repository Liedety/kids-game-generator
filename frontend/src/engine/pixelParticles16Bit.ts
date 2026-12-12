export type ParticleKind =
  | "dust"
  | "spark"
  | "splash"
  | "star"
  | "slide"
  | "goal_lock"
  | "undo_spark";

export interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  colorAlt?: string;
  kind: ParticleKind;
  gravity: number;
}

export interface SpawnParticleOptions {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size?: number;
  color: string;
  colorAlt?: string;
  kind: ParticleKind;
  gravity?: number;
}

export const MAX_PARTICLES = 64;

export function createParticlePool(): PixelParticle[] {
  return [];
}

function enforceCap(pool: PixelParticle[]): void {
  if (pool.length > MAX_PARTICLES) {
    pool.splice(0, pool.length - MAX_PARTICLES);
  }
}

export function spawnParticles16Bit(
  pool: PixelParticle[],
  items: SpawnParticleOptions | readonly SpawnParticleOptions[]
): void {
  const list = Array.isArray(items) ? items : [items];
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    pool.push({
      x: item.x,
      y: item.y,
      vx: item.vx,
      vy: item.vy,
      age: 0,
      life: Math.max(0.04, item.life),
      size: Math.max(1, Math.round(item.size ?? 2)),
      color: item.color,
      colorAlt: item.colorAlt,
      kind: item.kind,
      gravity: item.gravity ?? 0,
    });
  }
  enforceCap(pool);
}

/**
 * Dust puff for run start, sharp direction turn, landing, or crate push.
 */
export function emitDustBurst16Bit(
  pool: PixelParticle[],
  x: number,
  y: number,
  color = "#E4DCC8",
  count = 4,
  dirX = 0
): void {
  const clamped = Math.max(1, Math.min(8, count));
  for (let i = 0; i < clamped; i += 1) {
    const spread = clamped === 1 ? 0 : (i / (clamped - 1) - 0.5) * 2;
    const vx = spread * 18 + dirX * 12 + ((i % 2) * 2 - 1) * 3;
    const vy = -8 - (i % 3) * 6;
    spawnParticles16Bit(pool, {
      x: x + spread * 2,
      y,
      vx,
      vy,
      life: 0.24 + (i % 3) * 0.05,
      size: i % 2 === 0 ? 2 : 1,
      color,
      kind: "dust",
      gravity: 16,
    });
  }
}

/**
 * Sharp spark burst for block shatter, enemy hit, or boss hit.
 */
export function emitSparkBurst16Bit(
  pool: PixelParticle[],
  x: number,
  y: number,
  color = "#FFE066",
  colorAlt = "#FFF9E6",
  count = 6
): void {
  const clamped = Math.max(1, Math.min(12, count));
  for (let i = 0; i < clamped; i += 1) {
    const ang = (Math.PI * 2 * i) / clamped + (i % 2) * 0.25;
    const speed = 26 + (i % 3) * 14;
    spawnParticles16Bit(pool, {
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed - 8,
      life: 0.22 + (i % 2) * 0.08,
      size: i % 2 === 0 ? 2 : 1,
      color: i % 2 === 0 ? color : colorAlt,
      colorAlt,
      kind: "spark",
      gravity: 48,
    });
  }
}

/**
 * Upward droplet burst for water, lava, or hazard splash.
 */
export function emitSplashBurst16Bit(
  pool: PixelParticle[],
  x: number,
  y: number,
  color = "#6FD4FF",
  count = 5
): void {
  const clamped = Math.max(1, Math.min(10, count));
  for (let i = 0; i < clamped; i += 1) {
    const spread = clamped === 1 ? 0 : (i / (clamped - 1) - 0.5) * 2;
    spawnParticles16Bit(pool, {
      x: x + spread * 3,
      y,
      vx: spread * 24,
      vy: -36 - (i % 2) * 18,
      life: 0.34 + (i % 2) * 0.06,
      size: i % 2 === 0 ? 2 : 1,
      color,
      kind: "splash",
      gravity: 130,
    });
  }
}

/**
 * Crisp star burst for coin, key, or power-up pickups.
 */
export function emitStarBurst16Bit(
  pool: PixelParticle[],
  x: number,
  y: number,
  color = "#FFE066",
  count = 4
): void {
  const clamped = Math.max(1, Math.min(8, count));
  for (let i = 0; i < clamped; i += 1) {
    const ang = (Math.PI * 2 * i) / clamped + Math.PI / 4;
    const speed = 18 + (i % 2) * 10;
    spawnParticles16Bit(pool, {
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed - 6,
      life: 0.32 + (i % 2) * 0.06,
      size: 2,
      color,
      colorAlt: "#FFF9E6",
      kind: "star",
      gravity: 12,
    });
  }
}

/**
 * Compact trailing pixel for ice slide, dash, or shooter boost.
 */
export function emitSlideTrail16Bit(
  pool: PixelParticle[],
  x: number,
  y: number,
  color = "#C8ECFF"
): void {
  spawnParticles16Bit(pool, {
    x,
    y,
    vx: 0,
    vy: -4,
    life: 0.2,
    size: 2,
    color,
    kind: "slide",
    gravity: 0,
  });
}

/**
 * Celebratory spark flash when a puzzle crate locks onto a target plate.
 */
export function emitGoalLockBurst16Bit(
  pool: PixelParticle[],
  x: number,
  y: number,
  color = "#FFE066",
  colorAlt = "#7BF1A8"
): void {
  for (let i = 0; i < 8; i += 1) {
    const ang = (Math.PI * 2 * i) / 8;
    const speed = i % 2 === 0 ? 34 : 22;
    spawnParticles16Bit(pool, {
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      life: 0.34,
      size: i % 2 === 0 ? 2 : 1,
      color: i % 2 === 0 ? color : colorAlt,
      colorAlt: "#FFF9E6",
      kind: "goal_lock",
      gravity: 0,
    });
  }
}

/**
 * 2-3 grey trailing sparks emitted during a puzzle Undo rewind.
 */
export function emitUndoTrail16Bit(
  pool: PixelParticle[],
  x: number,
  y: number,
  dirX: number,
  dirY: number
): void {
  for (let i = 0; i < 3; i += 1) {
    const perp = (i - 1) * 3;
    spawnParticles16Bit(pool, {
      x: x + dirY * perp,
      y: y + dirX * perp,
      vx: -dirX * (16 + i * 6) + dirY * perp * 2,
      vy: -dirY * (16 + i * 6) + dirX * perp * 2,
      life: 0.18 + i * 0.03,
      size: i === 1 ? 2 : 1,
      color: i === 1 ? "#C7CCD4" : "#8F96A3",
      kind: "undo_spark",
      gravity: 0,
    });
  }
}

export function stepParticles16Bit(
  pool: PixelParticle[],
  dt: number
): PixelParticle[] {
  if (pool.length === 0) return pool;
  let writeIdx = 0;
  for (let i = 0; i < pool.length; i += 1) {
    const p = pool[i];
    const age = p.age + dt;
    if (age >= p.life) continue;
    p.age = age;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    pool[writeIdx] = p;
    writeIdx += 1;
  }
  pool.length = writeIdx;
  return pool;
}

/**
 * Renders 16-bit integer-snapped particles.
 * Strictly avoids ctx.save() / ctx.restore() so engines keep exact save/restore = 1.
 */
export function renderParticles16Bit(
  ctx: CanvasRenderingContext2D,
  pool: readonly PixelParticle[],
  camX: number,
  camY: number,
  coordScale = 2
): void {
  if (pool.length === 0) return;
  const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;

  for (let i = 0; i < pool.length; i += 1) {
    const p = pool[i];
    const t = Math.max(0, Math.min(1, p.age / p.life));
    const alpha = Math.max(0, 1 - t * t);
    const sx = Math.round((p.x - camX) * coordScale);
    const sy = Math.round((p.y - camY) * coordScale);
    const size = Math.max(1, Math.round(p.size * (t > 0.7 ? 0.6 : 1)));

    ctx.globalAlpha = prevAlpha * alpha;
    if (p.kind === "star" || p.kind === "goal_lock") {
      ctx.fillStyle = p.color;
      ctx.fillRect(sx - size, sy, size * 2 + 1, 1);
      ctx.fillRect(sx, sy - size, 1, size * 2 + 1);
      if (p.colorAlt && t < 0.55) {
        ctx.fillStyle = p.colorAlt;
        ctx.fillRect(sx, sy, 1, 1);
      }
    } else if (p.kind === "dust") {
      const dustSize = size + (t < 0.45 ? 1 : 0);
      ctx.fillStyle = p.color;
      ctx.fillRect(
        sx - Math.floor(dustSize / 2),
        sy - Math.floor(dustSize / 2),
        dustSize,
        dustSize
      );
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(
        sx - Math.floor(size / 2),
        sy - Math.floor(size / 2),
        size,
        size
      );
    }
  }

  ctx.globalAlpha = prevAlpha;
}
