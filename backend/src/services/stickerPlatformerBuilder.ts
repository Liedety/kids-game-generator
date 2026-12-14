import {
  STICKER_BOSS_PATTERNS,
  type StickerActBlueprint,
  type StickerActDef,
  type StickerAmbient,
  type StickerBiome,
  type StickerChest,
  type StickerEnemy,
  type StickerEnemyBehavior,
  type StickerGameDef,
  type StickerHazard,
  type StickerItem,
  type StickerKey,
  type StickerPlatform,
  type StickerPlatformerBlueprint,
  type StickerSprites,
  type StickerSwitch,
  type StickerTrap,
  type StickerTwist,
  type StickerUpdraft,
} from "@kids-game/shared";

export const STICKER_BIOME_PALETTES: Record<
  StickerBiome,
  {
    skyTop: string;
    skyBottom: string;
    groundTop: string;
    groundBody: string;
    platColor: string;
  }
> = {
  sky: {
    skyTop: "#7DD3FC",
    skyBottom: "#E0F2FE",
    groundTop: "#22C55E",
    groundBody: "#B45309",
    platColor: "#F59E0B",
  },
  forest: {
    skyTop: "#BAE6FD",
    skyBottom: "#ECFDF5",
    groundTop: "#10B981",
    groundBody: "#78350F",
    platColor: "#14B8A6",
  },
  candy: {
    skyTop: "#FBCFE8",
    skyBottom: "#FFF1F2",
    groundTop: "#F472B6",
    groundBody: "#9D174D",
    platColor: "#FB7185",
  },
  space: {
    skyTop: "#1E1B4B",
    skyBottom: "#312E81",
    groundTop: "#38BDF8",
    groundBody: "#1E293B",
    platColor: "#818CF8",
  },
  desert: {
    skyTop: "#FDE68A",
    skyBottom: "#FFFBEB",
    groundTop: "#F59E0B",
    groundBody: "#92400E",
    platColor: "#D97706",
  },
  snow: {
    skyTop: "#93C5FD",
    skyBottom: "#F0F9FF",
    groundTop: "#E0F2FE",
    groundBody: "#475569",
    platColor: "#38BDF8",
  },
  castle: {
    skyTop: "#CBD5E1",
    skyBottom: "#F1F5F9",
    groundTop: "#64748B",
    groundBody: "#334155",
    platColor: "#94A3B8",
  },
  underwater: {
    skyTop: "#0EA5E9",
    skyBottom: "#BAE6FD",
    groundTop: "#14B8A6",
    groundBody: "#0F766E",
    platColor: "#06B6D4",
  },
};

interface ResolvedPhysics {
  speed: number;
  jumpPower: number;
  gravity: number;
}

function createRng(seed: number): () => number {
  let s = (seed >>> 0) || 123456789;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function resolveActPalette(actBp: StickerActBlueprint) {
  const base = STICKER_BIOME_PALETTES[actBp.biome] ?? STICKER_BIOME_PALETTES.sky;
  return {
    skyTop: actBp.skyTop ?? base.skyTop,
    skyBottom: actBp.skyBottom ?? base.skyBottom,
    groundTop: actBp.groundTop ?? base.groundTop,
    groundBody: actBp.groundBody ?? base.groundBody,
    platColor: actBp.platColor ?? base.platColor,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getPlatformSweepBounds(p: StickerPlatform): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const rx = p.kind === "moving" && p.moveAxis === "x" ? (p.moveRange ?? 60) : 0;
  const ry = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 48) : 0;
  return {
    left: p.x - rx,
    right: p.x + p.w + rx,
    top: p.y - ry,
    bottom: p.y + p.h + ry,
  };
}

function boxOverlapsPlatform(
  x: number,
  y: number,
  w: number,
  h: number,
  p: StickerPlatform,
  padX = 8,
  padY = 8
): boolean {
  const b = getPlatformSweepBounds(p);
  return x + w + padX > b.left && x - padX < b.right && y + h + padY > b.top && y - padY < b.bottom;
}

function boxOverlapsAnyPlatform(
  x: number,
  y: number,
  w: number,
  h: number,
  platforms: readonly StickerPlatform[],
  padX = 8,
  padY = 8,
  ignoreId?: string
): boolean {
  return platforms.some((p) => p.id !== ignoreId && boxOverlapsPlatform(x, y, w, h, p, padX, padY));
}

function boxOverlapsAnyUpdraft(
  x: number,
  y: number,
  w: number,
  h: number,
  updrafts: readonly StickerUpdraft[],
  padX = 14,
  padY = 14
): boolean {
  return updrafts.some(
    (up) => x + w + padX > up.x && x - padX < up.x + up.w && y + h + padY > up.y && y - padY < up.y + up.h
  );
}

/**
 * Post-build geometric sanitizer guaranteeing zero ?-blocks near spawn,
 * zero ?-block/platform overlaps, and zero updraft/platform intersections.
 */
function sanitizeActGeometry(params: {
  platforms: StickerPlatform[];
  updrafts: StickerUpdraft[];
  checkpoints: Array<{ id: string; x: number; y: number }>;
  spawn: { x: number; y: number };
  goal: { x: number; y: number };
  worldWidth: number;
}): void {
  const { platforms, updrafts, checkpoints, spawn, goal, worldWidth } = params;

  // 1. De-conflict updrafts from solid/moving/crumbling/qblock/breakable/bridge platforms, spawn, and checkpoints
  for (let i = updrafts.length - 1; i >= 0; i -= 1) {
    const up = updrafts[i]!;
    const collides = (ux: number, uy: number, uw: number, uh: number) => {
      const hitsSpawn =
        ux + uw + 28 > spawn.x &&
        ux - 28 < spawn.x + 34 &&
        uy + uh + 12 > spawn.y &&
        uy - 12 < spawn.y + 48;
      if (hitsSpawn) return true;
      const hitsGoal =
        ux + uw + 20 > goal.x &&
        ux - 20 < goal.x + 36 &&
        uy + uh + 12 > goal.y &&
        uy - 12 < goal.y + 52;
      if (hitsGoal) return true;
      const hitsCheckpoint = checkpoints.some(
        (cp) =>
          ux + uw + 20 > cp.x - 10 &&
          ux - 20 < cp.x + 26 &&
          uy + uh + 10 > cp.y - 52 &&
          uy - 10 < cp.y + 8
      );
      if (hitsCheckpoint) return true;
      return platforms.some(
        (p) =>
          p.kind !== "bounce" &&
          p.kind !== "boost" &&
          boxOverlapsPlatform(ux, uy, uw, uh, p, 8, 4)
      );
    };
    if (!collides(up.x, up.y, up.w, up.h)) continue;

    let fixed = false;
    const offsets = [24, -24, 48, -48, 72, -72, 100, -100, 140, -140, 180, -180, 240, -240];
    for (const dx of offsets) {
      const nx = clamp(up.x + dx, 24, worldWidth - up.w - 24);
      if (!collides(nx, up.y, up.w, up.h)) {
        up.x = nx;
        fixed = true;
        break;
      }
    }
    if (!fixed) {
      updrafts.splice(i, 1);
    }
  }

  // 2. Remove any ?-block too close to spawn, overlapping another platform/updraft, or hanging right over a checkpoint
  for (let i = platforms.length - 1; i >= 0; i -= 1) {
    const p = platforms[i]!;
    if (p.kind !== "qblock") continue;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const nearSpawn =
      Math.hypot(cx - (spawn.x + 17), cy - (spawn.y + 22)) < 175 ||
      (p.x < spawn.x + 130 && Math.abs(cy - spawn.y) < 160);
    const nearGoal = Math.hypot(cx - (goal.x + 12), cy - (goal.y + 22)) < 90;
    const hitsPlat = boxOverlapsAnyPlatform(p.x, p.y, p.w, p.h, platforms, 6, 6, p.id);
    const hitsUpdraft = boxOverlapsAnyUpdraft(p.x, p.y, p.w, p.h, updrafts, 12, 12);
    const overCheckpoint = checkpoints.some(
      (cp) =>
        Math.abs(cx - (cp.x + 6)) < 36 &&
        p.y < cp.y &&
        cp.y - (p.y + p.h) <= 105
    );
    if (nearSpawn || nearGoal || hitsPlat || hitsUpdraft || overCheckpoint) {
      platforms.splice(i, 1);
    }
  }
}

function getPendulumZone(tr: StickerTrap): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const len = tr.length ?? 92;
  const reach = Math.sin(tr.swingAngle ?? 0.75) * len + 22;
  return {
    left: tr.x - reach,
    right: tr.x + reach,
    top: tr.y - 10,
    bottom: tr.y + len + 28,
  };
}

function placeEnemiesCleanly(params: {
  actIndex: number;
  platforms: StickerPlatform[];
  spawnX: number;
  spawnY: number;
  goalX: number;
  goalY: number;
  worldWidth: number;
  worldHeight: number;
  enemyCount: number;
  difficulty: "easy" | "normal" | "hard";
  behavior?: StickerEnemyBehavior;
  secondaryBehavior?: StickerEnemyBehavior;
  checkpoints?: Array<{ x: number; y: number }>;
  switches?: StickerSwitch[];
  chests?: StickerChest[];
  traps?: StickerTrap[];
  hazards?: StickerHazard[];
  updrafts?: StickerUpdraft[];
  rng: () => number;
}): StickerEnemy[] {
  const {
    actIndex,
    platforms,
    spawnX,
    spawnY,
    goalX,
    goalY,
    worldWidth,
    worldHeight,
    enemyCount,
    difficulty,
    behavior,
    secondaryBehavior,
    checkpoints,
    switches,
    chests,
    traps,
    hazards,
    updrafts,
    rng,
  } = params;
  if (enemyCount <= 0) {
    return [];
  }
  const w = 48;
  const h = 48;
  const speedBase = difficulty === "easy" ? 60 : difficulty === "hard" ? 96 : 78;
  const enemies: StickerEnemy[] = [];
  const defaultBehavior: StickerEnemyBehavior = behavior ?? "patrol";
  const altBehavior: StickerEnemyBehavior | undefined =
    secondaryBehavior && secondaryBehavior !== defaultBehavior
      ? secondaryBehavior
      : actIndex >= 1 && defaultBehavior === "patrol"
        ? "hop"
        : undefined;

  if (defaultBehavior !== "fly") {
    const candidates = platforms.filter((p) => {
      if (p.kind !== "solid" || p.w < 150) return false;
      if (p.id.includes("-gate") || p.id.includes("-tgate")) return false;
      if (Math.abs(p.x - spawnX) < 160 && p.x <= spawnX + 95) return false;
      if (p.x <= goalX + 60 && p.x + p.w >= goalX - 75) return false;
      const hasCheckpoint = (checkpoints ?? []).some(
        (cp) =>
          cp.x >= p.x - 16 &&
          cp.x <= p.x + p.w + 16 &&
          Math.abs(cp.y - p.y) <= 24
      );
      if (hasCheckpoint) return false;
      const hasInteractive =
        (switches ?? []).some(
          (sw) => sw.x >= p.x - 12 && sw.x <= p.x + p.w + 12 && Math.abs(sw.y - p.y) <= 24
        ) ||
        (chests ?? []).some(
          (ch) => ch.x >= p.x - 12 && ch.x <= p.x + p.w + 12 && Math.abs(ch.y - p.y) <= 24
        );
      if (hasInteractive) return false;

      const hasTrap = (traps ?? []).some((tr) => {
        if (tr.kind === "pendulum") {
          const zone = getPendulumZone(tr);
          return (
            p.x < zone.right + 16 &&
            p.x + p.w > zone.left - 16 &&
            p.y >= tr.y &&
            p.y <= zone.bottom + 70
          );
        }
        return (
          p.x < tr.x + (tr.w ?? 52) + 24 &&
          p.x + p.w > tr.x - 24 &&
          Math.abs(tr.y - p.y) <= 30
        );
      });
      if (hasTrap) return false;

      const hasHazard = (hazards ?? []).some(
        (hz) =>
          hz.x + hz.w > p.x - 12 &&
          hz.x < p.x + p.w + 12 &&
          Math.abs(hz.y + hz.h - p.y) <= 24
      );
      if (hasHazard) return false;

      const hasOverlay = platforms.some(
        (o) =>
          (o.kind === "bounce" || o.kind === "boost" || o.kind === "breakable") &&
          o.x + o.w > p.x - 8 &&
          o.x < p.x + p.w + 8 &&
          Math.abs(o.y + o.h - p.y) <= 20
      );
      if (hasOverlay) return false;

      const blockedAbove = platforms.some(
        (other) =>
          other.id !== p.id &&
          other.x < p.x + p.w - 16 &&
          other.x + other.w > p.x + 16 &&
          other.y + other.h > p.y - 68 &&
          other.y < p.y
      );
      return !blockedAbove;
    });

    const shuffled = shuffleInPlace([...candidates], rng);
    const groundTarget =
      altBehavior === "fly" && enemyCount >= 3 ? enemyCount - 1 : enemyCount;

    for (const host of shuffled) {
      if (enemies.length >= groundTarget) break;
      const minLeft = host.x + 10;
      const maxLeft = host.x + host.w - w - 10;
      if (maxLeft <= minLeft + 16) continue;
      const centerX = Math.floor((minLeft + maxLeft) / 2);
      const maxSafeRange = Math.max(12, Math.floor((maxLeft - minLeft) / 2));
      const range = Math.min(68, maxSafeRange);

      const useAlt = Boolean(
        altBehavior && altBehavior !== "fly" && enemies.length % 2 === 1
      );

      enemies.push({
        id: `a${actIndex}-e${enemies.length}`,
        x: centerX,
        y: host.y - h,
        w,
        h,
        speed: speedBase + Math.floor(rng() * 12),
        range,
        fly: false,
        behavior: useAlt ? altBehavior! : defaultBehavior,
      });
    }
  }

  let flyTries = 0;
  const minFlyX = 60;
  const maxFlyX = Math.max(minFlyX + 40, worldWidth - w - 60);
  const maxFlyY = Math.max(300, worldHeight - 160);

  while (enemies.length < enemyCount && flyTries < 24) {
    flyTries += 1;
    const refIdx = Math.min(
      platforms.length - 1,
      Math.max(1, Math.floor(((flyTries - 1) / 24) * platforms.length) || (flyTries % platforms.length))
    );
    const refPlat = platforms[refIdx];
    if (!refPlat) break;
    const rawFx = Math.floor(refPlat.x + refPlat.w * 0.5 - w / 2 + (rng() - 0.5) * 90);
    const fx = clamp(rawFx, minFlyX, maxFlyX);
    const fy = clamp(refPlat.y - 105, 70, maxFlyY);

    if (Math.hypot(fx - spawnX, fy - spawnY) < 175) continue;
    if (Math.hypot(fx - goalX, fy - goalY) < 110) continue;
    if (
      (checkpoints ?? []).some(
        (cp) => Math.hypot(fx - cp.x, fy - (cp.y - 36)) < 120
      )
    ) {
      continue;
    }

    const overlapsUpdraft = (updrafts ?? []).some(
      (up) =>
        fx + w + 12 > up.x &&
        fx - 12 < up.x + up.w &&
        fy + h + 12 > up.y &&
        fy - 12 < up.y + up.h
    );
    if (overlapsUpdraft) continue;

    const overlapsTrap = (traps ?? []).some((tr) => {
      if (tr.kind === "pendulum") {
        const zone = getPendulumZone(tr);
        return (
          fx + w + 12 > zone.left &&
          fx - 12 < zone.right &&
          fy + h + 12 > zone.top &&
          fy - 12 < zone.bottom
        );
      }
      return (
        fx + w + 16 > tr.x &&
        fx - 16 < tr.x + (tr.w ?? 52) &&
        fy + h + 16 > tr.y - 20 &&
        fy - 16 < tr.y + (tr.h ?? 24)
      );
    });
    if (overlapsTrap) continue;

    const overlapsPlat = platforms.some(
      (p) =>
        fx + w + 12 > p.x &&
        fx - 12 < p.x + p.w &&
        fy + h + 18 > p.y &&
        fy - 18 < p.y + p.h
    );
    const overlapsEnemy = enemies.some((e) => Math.hypot(e.x - fx, e.y - fy) < 110);
    if (!overlapsPlat && !overlapsEnemy) {
      enemies.push({
        id: `a${actIndex}-ef${enemies.length}`,
        x: fx,
        y: fy,
        w,
        h,
        speed: speedBase,
        range: clamp(56, 20, Math.max(20, Math.min(fx - 16, worldWidth - w - fx - 16))),
        fly: true,
        behavior: defaultBehavior === "shooter" ? "shooter" : "fly",
      });
    }
  }

  return enemies;
}

function tryPickSafeCheckpointX(
  plat: StickerPlatform,
  hazards: StickerHazard[],
  platforms: StickerPlatform[],
  switches: StickerSwitch[] = [],
  chests: StickerChest[] = [],
  traps: StickerTrap[] = [],
  updrafts: StickerUpdraft[] = []
): number | null {
  if (plat.kind !== "solid" || plat.w < 110) {
    return null;
  }
  const hasCannonOnPlat = traps.some(
    (tr) =>
      tr.kind === "cannon" &&
      tr.x >= plat.x - 24 &&
      tr.x <= plat.x + plat.w + 24 &&
      Math.abs(tr.y - plat.y) <= 28
  );
  if (hasCannonOnPlat) {
    return null;
  }
  const minX = plat.x + 20;
  const maxX = Math.max(minX, plat.x + plat.w - 38);
  const candidates = [0.45, 0.22, 0.78, 0.16, 0.84].map((r) =>
    clamp(Math.floor(plat.x + plat.w * r), minX, maxX)
  );
  const hasHazardAt = (cx: number): boolean =>
    hazards.some(
      (hz) =>
        cx > hz.x - 28 &&
        cx < hz.x + hz.w + 28 &&
        Math.abs(hz.y + hz.h - plat.y) <= 24
    ) ||
    traps.some((tr) => {
      if (tr.kind === "pendulum") {
        const zone = getPendulumZone(tr);
        return (
          cx >= zone.left - 24 &&
          cx <= zone.right + 24 &&
          plat.y >= tr.y &&
          plat.y <= zone.bottom + 75
        );
      }
      if (tr.kind === "cannon") {
        const laneLeft = tr.dir === 1 ? tr.x - 36 : tr.x - 160;
        const laneRight = tr.dir === 1 ? tr.x + 160 : tr.x + 36;
        return (
          cx >= laneLeft &&
          cx <= laneRight &&
          Math.abs(tr.y - plat.y) <= 28
        );
      }
      return (
        cx > tr.x - 36 &&
        cx < tr.x + (tr.w ?? 48) + 36 &&
        Math.abs(tr.y - plat.y) <= 28
      );
    });
  const hasInteractiveAt = (cx: number): boolean =>
    switches.some((sw) => Math.abs(sw.x - cx) < 42 && Math.abs(sw.y - plat.y) <= 24) ||
    chests.some((ch) => Math.abs(ch.x - cx) < 44 && Math.abs(ch.y - plat.y) <= 24) ||
    updrafts.some(
      (up) =>
        cx >= up.x - 26 &&
        cx <= up.x + up.w + 26 &&
        plat.y >= up.y - 24 &&
        plat.y <= up.y + up.h + 24
    ) ||
    platforms.some(
      (o) =>
        (o.kind === "breakable" || o.kind === "bounce" || o.kind === "boost") &&
        cx > o.x - 28 &&
        cx < o.x + o.w + 28 &&
        Math.abs(o.y + o.h - plat.y) <= 24
    );
  const hasLowQblockAbove = (cx: number): boolean =>
    platforms.some(
      (qb) =>
        qb.kind === "qblock" &&
        cx > qb.x - 20 &&
        cx < qb.x + qb.w + 20 &&
        qb.y < plat.y &&
        plat.y - (qb.y + qb.h) <= 115
    );
  return (
    candidates.find((cx) => !hasHazardAt(cx) && !hasInteractiveAt(cx) && !hasLowQblockAbove(cx)) ??
    candidates.find((cx) => !hasHazardAt(cx) && !hasInteractiveAt(cx)) ??
    candidates.find((cx) => !hasHazardAt(cx)) ??
    null
  );
}

function pickSafeCheckpointX(
  plat: StickerPlatform,
  hazards: StickerHazard[],
  platforms: StickerPlatform[],
  switches: StickerSwitch[] = [],
  chests: StickerChest[] = [],
  traps: StickerTrap[] = [],
  updrafts: StickerUpdraft[] = []
): number {
  const safeX = tryPickSafeCheckpointX(
    plat,
    hazards,
    platforms,
    switches,
    chests,
    traps,
    updrafts
  );
  if (safeX !== null) return safeX;
  const minX = plat.x + 20;
  const maxX = Math.max(minX, plat.x + plat.w - 38);
  return clamp(Math.floor(plat.x + plat.w * 0.45), minX, maxX);
}

function collectCleanItems(
  actIndex: number,
  platforms: StickerPlatform[],
  hazards: StickerHazard[],
  spawn: { x: number; y: number },
  goal: { x: number; y: number },
  targetCount: number,
  keys: StickerKey[] = [],
  checkpoints: Array<{ x: number; y: number }> = [],
  switches: StickerSwitch[] = [],
  chests: StickerChest[] = [],
  traps: StickerTrap[] = [],
  updrafts: StickerUpdraft[] = [],
  enemies: StickerEnemy[] = []
): StickerItem[] {
  const candidates: Array<{ x: number; y: number }> = [];

  const canPlace = (ix: number, iy: number, minItemDist = 64): boolean => {
    if (Math.hypot(ix - (spawn.x + 17), iy - (spawn.y + 22)) < 90) return false;
    if (Math.hypot(ix - (goal.x + 12), iy - (goal.y + 22)) < 96) return false;

    if (
      updrafts.some(
        (up) =>
          ix >= up.x - 28 &&
          ix <= up.x + up.w + 28 &&
          iy >= up.y - 28 &&
          iy <= up.y + up.h + 28
      )
    ) {
      return false;
    }

    const overlapsPlat = platforms.some((o) => {
      if (o.kind === "moving") {
        const rx = o.moveAxis === "x" ? (o.moveRange ?? 60) : 0;
        const ry = o.moveAxis === "y" ? (o.moveRange ?? 48) : 0;
        return (
          ix > o.x - rx - 20 &&
          ix < o.x + o.w + rx + 20 &&
          iy > o.y - ry - 24 &&
          iy < o.y + o.h + ry + 24
        );
      }
      if (o.kind === "qblock") {
        return (
          ix > o.x - 28 &&
          ix < o.x + o.w + 28 &&
          iy > o.y - 40 &&
          iy < o.y + o.h + 48
        );
      }
      if (o.kind === "bounce" || o.kind === "boost") {
        return (
          ix > o.x - 28 &&
          ix < o.x + o.w + 28 &&
          iy > o.y - 68 &&
          iy < o.y + o.h + 20
        );
      }
      if (o.kind === "breakable") {
        return (
          ix > o.x - 26 &&
          ix < o.x + o.w + 26 &&
          iy > o.y - 34 &&
          iy < o.y + o.h + 20
        );
      }
      if (o.kind === "bridge") {
        return (
          ix > o.x - 24 &&
          ix < o.x + o.w + 24 &&
          iy > o.y - 54 &&
          iy < o.y + o.h + 44
        );
      }
      return (
        ix > o.x - 20 &&
        ix < o.x + o.w + 20 &&
        iy > o.y - 20 &&
        iy < o.y + o.h + 20
      );
    });
    if (overlapsPlat) return false;

    const overlapsHazard = hazards.some(
      (hz) =>
        ix > hz.x - 26 &&
        ix < hz.x + hz.w + 26 &&
        iy > hz.y - 52 &&
        iy < hz.y + hz.h + 16
    );
    if (overlapsHazard) return false;

    const overlapsTrap = traps.some((tr) => {
      if (tr.kind === "pendulum") {
        const zone = getPendulumZone(tr);
        return (
          ix >= zone.left - 28 &&
          ix <= zone.right + 28 &&
          iy >= zone.top - 28 &&
          iy <= zone.bottom + 28
        );
      }
      if (tr.kind === "cannon") {
        const dir = tr.dir ?? -1;
        const muzzleLeft = dir < 0 ? tr.x - 108 : tr.x - 42;
        const muzzleRight = dir > 0 ? tr.x + 108 : tr.x + 42;
        return (
          ix >= muzzleLeft &&
          ix <= muzzleRight &&
          iy >= tr.y - 56 &&
          iy <= tr.y + 18
        );
      }
      return (
        ix > tr.x - 28 &&
        ix < tr.x + (tr.w ?? 52) + 28 &&
        iy > tr.y - 54 &&
        iy < tr.y + (tr.h ?? 18) + 16
      );
    });
    if (overlapsTrap) return false;

    const overlapsEnemy = enemies.some((en) => {
      if (en.fly) {
        return (
          ix >= en.x - en.range - 16 &&
          ix <= en.x + en.w + en.range + 16 &&
          iy >= en.y - 30 &&
          iy <= en.y + en.h + 30
        );
      }
      return (
        ix >= en.x - en.range - 18 &&
        ix <= en.x + en.w + en.range + 18 &&
        iy >= en.y - 24 &&
        iy <= en.y + en.h + 14
      );
    });
    if (overlapsEnemy) return false;

    if (keys.some((k) => Math.hypot(k.x - ix, k.y - iy) < 68)) return false;
    if (switches.some((sw) => Math.hypot(sw.x - ix, sw.y - 10 - iy) < 68)) return false;
    if (chests.some((ch) => Math.hypot(ch.x - ix, ch.y - 14 - iy) < 72)) return false;
    if (
      checkpoints.some(
        (cp) => Math.abs(ix - (cp.x + 8)) < 68 && iy >= cp.y - 84 && iy <= cp.y + 16
      )
    ) {
      return false;
    }

    return candidates.every((it) => Math.hypot(it.x - ix, it.y - iy) >= minItemDist);
  };

  for (const p of platforms) {
    if (p.kind !== "solid" && p.kind !== "crumbling") continue;
    if (p.id.includes("-gate") || p.id.includes("-tgate")) continue;
    if (p.w < 84) continue;
    if (p.x + p.w < spawn.x + 90) continue;
    if (p.x > goal.x - 60) continue;

    const iy = Math.max(60, p.y - 34);
    const minX = p.x + 28;
    const maxX = p.x + p.w - 28;
    if (maxX < minX) continue;

    const ratios = p.w >= 150 ? [0.5, 0.25, 0.75, 0.38, 0.62] : [0.5, 0.35, 0.65];
    for (const ratio of ratios) {
      const ix = clamp(Math.floor(p.x + p.w * ratio), minX, maxX);
      const hasCeiling = platforms.some(
        (other) =>
          other.id !== p.id &&
          other.x < ix + 18 &&
          other.x + other.w > ix - 18 &&
          other.y + other.h > iy - 34 &&
          other.y < p.y - 4
      );
      if (!hasCeiling && canPlace(ix, iy)) {
        candidates.push({ x: ix, y: iy });
        break;
      }
    }
  }

  const limit = Math.max(1, targetCount);
  if (candidates.length <= limit) {
    return candidates.map((c, idx) => ({ id: `a${actIndex}-i${idx}`, x: c.x, y: c.y }));
  }

  // Evenly subsample across the full act width so coins don't cluster in the first half
  const selected: StickerItem[] = [];
  for (let i = 0; i < limit; i += 1) {
    const idx = Math.min(
      candidates.length - 1,
      Math.floor((i * candidates.length) / limit)
    );
    const c = candidates[idx]!;
    selected.push({ id: `a${actIndex}-i${i}`, x: c.x, y: c.y });
  }
  return selected;
}

type ChunkKind =
  | "meadow_steps"
  | "qblock_plaza"
  | "speed_ramp"
  | "wind_bridge"
  | "bounce_canyon"
  | "moving_ferry"
  | "crumble_dash"
  | "split_route"
  | "pillar_hops"
  | "elevator_lift"
  | "zig_stairs"
  | "double_bounce_sky"
  | "pendulum_corridor"
  | "qblock_gauntlet"
  | "ice_slalom"
  | "bubble_ascent"
  | "treasure_vault"
  | "spike_bridge_rush"
  | "switch_bridge_gap"
  | "crate_vault_run"
  | "sky_fork_chest"
  | "pendulum_gauntlet"
  | "cannon_alley"
  | "spike_rhythm_deck"
  | "turbo_bounce_launch"
  | "cascade_plunge"
  | "updraft_slalom"
  | "crumble_turbo_rush"
  | "moving_staircase"
  | "canyon_wall_pillars"
  | "wall_chimney_climb"
  | "crate_slam_bridge"
  | "swing_bouncer_alley"
  | "dive_superbounce_spire"
  | "dive_crate_drop"
  | "dash_express_skyway"
  | "wall_kick_canyon";

function getBiomePreferredChunks(biome: StickerBiome): ChunkKind[] {
  switch (biome) {
    case "underwater":
      return ["updraft_slalom", "bubble_ascent", "dive_superbounce_spire", "wall_kick_canyon", "swing_bouncer_alley"];
    case "candy":
      return ["turbo_bounce_launch", "dive_superbounce_spire", "dash_express_skyway", "dive_crate_drop", "cascade_plunge"];
    case "space":
      return ["dash_express_skyway", "moving_staircase", "wall_kick_canyon", "dive_superbounce_spire", "turbo_bounce_launch"];
    case "snow":
      return ["cascade_plunge", "dash_express_skyway", "wall_kick_canyon", "dive_crate_drop", "crumble_turbo_rush"];
    case "castle":
      return ["wall_chimney_climb", "wall_kick_canyon", "dive_crate_drop", "crate_slam_bridge", "canyon_wall_pillars"];
    case "desert":
      return ["canyon_wall_pillars", "wall_kick_canyon", "dive_crate_drop", "dash_express_skyway", "turbo_bounce_launch"];
    case "forest":
      return ["wall_kick_canyon", "dive_superbounce_spire", "updraft_slalom", "swing_bouncer_alley", "dive_crate_drop"];
    case "sky":
    default:
      return ["dive_superbounce_spire", "dash_express_skyway", "wall_chimney_climb", "turbo_bounce_launch", "wind_bridge"];
  }
}

const MACRO_ELEVATION_PROFILES: readonly number[][] = [
  [540, 465, 375, 470, 355, 445, 515, 415], // 0: rolling_hills
  [545, 485, 425, 365, 315, 280, 325, 285], // 1: high_ascent
  [495, 415, 340, 435, 525, 550, 460, 380], // 2: sky_plunge
  [540, 425, 535, 395, 505, 360, 475, 395], // 3: canyon_coaster
  [540, 460, 370, 355, 365, 445, 515, 445], // 4: plateau_run
];

function buildModularRunOrObbyAct(
  index: 0 | 1 | 2,
  archetype: "run" | "obby",
  actBp: StickerActBlueprint,
  difficulty: "easy" | "normal" | "hard",
  phys: ResolvedPhysics,
  rng: () => number,
  seed: number
): StickerActDef {
  const pal = resolveActPalette(actBp);
  const worldHeight = 640;
  const groundY = archetype === "obby" ? 545 : 560;
  const isObby = archetype === "obby";
  const elevationProfileIdx = Math.abs(seed + index * 11 + actBp.biome.charCodeAt(0)) % MACRO_ELEVATION_PROFILES.length;
  const elevationTargets = MACRO_ELEVATION_PROFILES[elevationProfileIdx]!;

  const platforms: StickerPlatform[] = [
    {
      id: `a${index}-start`,
      x: 0,
      y: groundY,
      w: isObby ? 260 : 340,
      h: isObby ? 48 : 80,
      kind: "solid",
    },
  ];
  const hazards: StickerHazard[] = [];
  const checkpoints: Array<{ id: string; x: number; y: number }> = [];
  const updrafts: StickerUpdraft[] = [];
  const keys: StickerKey[] = [];
  const switches: StickerSwitch[] = [];
  const chests: StickerChest[] = [];
  const traps: StickerTrap[] = [];
  const protectedPlatformIds = new Set<string>([`a${index}-start`]);

  let curX = isObby ? 260 : 340;
  let lastY = groundY;

  const allChunks: ChunkKind[] = [
    "qblock_plaza",
    "speed_ramp",
    "wind_bridge",
    "meadow_steps",
    "bounce_canyon",
    "moving_ferry",
    "crumble_dash",
    "split_route",
    "pillar_hops",
    "elevator_lift",
    "zig_stairs",
    "double_bounce_sky",
    "pendulum_corridor",
    "qblock_gauntlet",
    "ice_slalom",
    "bubble_ascent",
    "treasure_vault",
    "spike_bridge_rush",
    "switch_bridge_gap",
    "crate_vault_run",
    "sky_fork_chest",
    "pendulum_gauntlet",
    "cannon_alley",
    "spike_rhythm_deck",
    "turbo_bounce_launch",
    "cascade_plunge",
    "updraft_slalom",
    "crumble_turbo_rush",
    "moving_staircase",
    "canyon_wall_pillars",
    "wall_chimney_climb",
    "crate_slam_bridge",
    "swing_bouncer_alley",
    "dive_superbounce_spire",
    "dive_crate_drop",
    "dash_express_skyway",
    "wall_kick_canyon",
  ];

  const chunkCount = 7 + (index % 2);
  const isTrampolineChaos = actBp.twist === "trampoline_chaos";
  const isMandatoryParkour = index >= 1;
  let prevChunk: ChunkKind | null = null;
  const usedChunks = new Set<ChunkKind>();
  let prevWasPoi = false;
  let keyPlaced = false;
  let switchChunksUsed = 0;
  let crateChunksUsed = 0;
  let trapChunksUsed = 0;
  let bounceChunksUsed = 0;
  let usedWallChunk = false;
  let usedDiveChunk = false;
  let usedDashChunk = false;
  let usedKineticChunk = false;
  const biomePreferred = getBiomePreferredChunks(actBp.biome);
  const allowSwitches = actBp.hasSwitches !== false;
  const allowBreakables = actBp.hasBreakables !== false;
  const allowChests = actBp.hasChests !== false;
  const allowTraps = actBp.hasTraps !== false;

  const BOUNCE_CHUNKS: ChunkKind[] = [
    "bounce_canyon",
    "double_bounce_sky",
    "sky_fork_chest",
    "turbo_bounce_launch",
    "cascade_plunge",
    "dive_superbounce_spire",
    "dive_crate_drop",
    "crate_slam_bridge",
    "swing_bouncer_alley",
  ];
  const WALL_CHUNKS: ChunkKind[] = isMandatoryParkour
    ? ["wall_chimney_climb", "wall_kick_canyon"]
    : ["wall_chimney_climb", "wall_kick_canyon", "canyon_wall_pillars"];
  const DIVE_CHUNKS: ChunkKind[] = isMandatoryParkour
    ? actBp.hasBounce && allowBreakables
      ? ["dive_superbounce_spire", "dive_crate_drop"]
      : actBp.hasBounce
        ? ["dive_superbounce_spire"]
        : ["dive_crate_drop", "crate_slam_bridge"]
    : ["dive_superbounce_spire", "dive_crate_drop", "crate_slam_bridge"];
  const KINETIC_CHUNKS: ChunkKind[] = [
    "dash_express_skyway",
    "turbo_bounce_launch",
    "crumble_turbo_rush",
    "cascade_plunge",
    "speed_ramp",
    "crate_slam_bridge",
  ];

  const BREATHER_CHUNKS: ChunkKind[] = [
    "meadow_steps",
    "pillar_hops",
    "zig_stairs",
    "split_route",
    "moving_ferry",
    "moving_staircase",
    "crumble_dash",
    "crumble_turbo_rush",
    "speed_ramp",
    "ice_slalom",
    "elevator_lift",
    "bounce_canyon",
    "double_bounce_sky",
    "turbo_bounce_launch",
    "cascade_plunge",
    "wind_bridge",
    "bubble_ascent",
    "updraft_slalom",
    "canyon_wall_pillars",
    "wall_chimney_climb",
    "wall_kick_canyon",
    "dash_express_skyway",
    "dive_superbounce_spire",
    "swing_bouncer_alley",
  ];
  const POI_CHUNKS: ChunkKind[] = [
    "switch_bridge_gap",
    "crate_vault_run",
    "crate_slam_bridge",
    "dive_crate_drop",
    "sky_fork_chest",
    "treasure_vault",
    "qblock_plaza",
    "qblock_gauntlet",
    "pendulum_gauntlet",
    "cannon_alley",
    "spike_rhythm_deck",
    "spike_bridge_rush",
  ];

  const exitPlats: StickerPlatform[] = [];

  for (let c = 0; (c < chunkCount || curX < 3120) && curX < 3950 && c < 10; c += 1) {
    let pool = allChunks.filter((k) => k !== prevChunk);
    const freshPool = pool.filter((k) => !usedChunks.has(k));
    if (freshPool.length >= 4) {
      pool = freshPool;
    }
    if (!actBp.hasBounce) {
      pool = pool.filter(
        (k) =>
          k !== "bounce_canyon" &&
          k !== "double_bounce_sky" &&
          k !== "sky_fork_chest" &&
          k !== "turbo_bounce_launch" &&
          k !== "cascade_plunge" &&
          k !== "crate_slam_bridge" &&
          k !== "dive_superbounce_spire" &&
          k !== "swing_bouncer_alley"
      );
    }
    if (!actBp.hasMoving) {
      pool = pool.filter(
        (k) =>
          k !== "moving_ferry" &&
          k !== "elevator_lift" &&
          k !== "pendulum_corridor" &&
          k !== "moving_staircase" &&
          k !== "swing_bouncer_alley"
      );
    }
    if (!actBp.hasCrumbling) {
      pool = pool.filter((k) => k !== "crumble_dash" && k !== "crumble_turbo_rush");
    }
    if (!allowSwitches || switchChunksUsed >= 1 || curX > 3500) {
      pool = pool.filter((k) => k !== "switch_bridge_gap");
    }
    if (!allowBreakables || crateChunksUsed >= 2) {
      pool = pool.filter(
        (k) =>
          k !== "crate_vault_run" &&
          k !== "crate_slam_bridge" &&
          k !== "dive_crate_drop"
      );
    }
    if (!allowChests || chests.length >= 2) {
      pool = pool.filter((k) => k !== "sky_fork_chest");
    }
    if (!allowTraps || trapChunksUsed >= 2) {
      pool = pool.filter(
        (k) =>
          k !== "pendulum_gauntlet" &&
          k !== "cannon_alley" &&
          k !== "spike_rhythm_deck" &&
          k !== "swing_bouncer_alley"
      );
    }
    if (
      (!isTrampolineChaos && bounceChunksUsed >= 2 && usedDiveChunk) ||
      (isTrampolineChaos && bounceChunksUsed >= 5)
    ) {
      const nonBounce = pool.filter((k) => !BOUNCE_CHUNKS.includes(k));
      if (nonBounce.length > 0) {
        pool = nonBounce;
      }
    }
    if (pool.length === 0) {
      pool = ["meadow_steps", "pillar_hops", "zig_stairs", "speed_ramp", "wall_kick_canyon"];
    }

    // Dynamic Pacing Director: 6 varied openers, guaranteed movement-mechanic showcases, no back-to-back POIs
    let kind: ChunkKind;
    const pickRandom = (arr: readonly ChunkKind[]) => arr[Math.floor(rng() * arr.length)]!;
    const wallCandidates = pool.filter((k) => WALL_CHUNKS.includes(k));
    const diveCandidates = pool.filter((k) => DIVE_CHUNKS.includes(k));
    const kineticCandidates = pool.filter((k) => KINETIC_CHUNKS.includes(k));
    const filterExcessBounce = (arr: readonly ChunkKind[]): readonly ChunkKind[] => {
      if (isTrampolineChaos || bounceChunksUsed === 0) return arr;
      if (bounceChunksUsed >= 2 || rng() < 0.08) {
        const filtered = arr.filter((k) => !BOUNCE_CHUNKS.includes(k));
        if (filtered.length > 0) return filtered;
      }
      return arr;
    };

    if (c === 0) {
      const openerList = isTrampolineChaos
        ? [
            "meadow_steps",
            "qblock_plaza",
            "speed_ramp",
            "bounce_canyon",
            "cascade_plunge",
            "canyon_wall_pillars",
          ]
        : [
            "meadow_steps",
            "qblock_plaza",
            "speed_ramp",
            "canyon_wall_pillars",
            "pillar_hops",
            "zig_stairs",
          ];
      const openers = pool.filter((k) => openerList.includes(k));
      const preferredOpeners = openers.filter((k) => biomePreferred.includes(k));
      const pickPool =
        preferredOpeners.length > 0 && rng() < 0.45
          ? preferredOpeners
          : openers.length > 0
            ? openers
            : pool;
      kind = pickRandom(pickPool);
    } else if (c === 1) {
      const midOpenerList = isMandatoryParkour
        ? [
            "updraft_slalom",
            "moving_staircase",
            "crumble_turbo_rush",
            "crate_vault_run",
            "treasure_vault",
            "switch_bridge_gap",
            ...(isTrampolineChaos ? ["turbo_bounce_launch", "sky_fork_chest"] : []),
          ]
        : [
            "dash_express_skyway",
            "turbo_bounce_launch",
            "dive_superbounce_spire",
            "dive_crate_drop",
            "sky_fork_chest",
            "crate_vault_run",
            "treasure_vault",
            "updraft_slalom",
            "moving_staircase",
            "crumble_turbo_rush",
            "switch_bridge_gap",
          ];
      const midOpeners = pool.filter((k) => midOpenerList.includes(k));
      const cleanMid =
        !isTrampolineChaos && (bounceChunksUsed >= 1 || rng() < 0.75)
          ? midOpeners.filter((k) => !BOUNCE_CHUNKS.includes(k))
          : midOpeners;
      const midPool = cleanMid.length > 0 ? cleanMid : midOpeners.length > 0 ? midOpeners : pool;
      kind = pickRandom(midPool);
    } else if (!usedWallChunk && (c === 2 || c === 3) && wallCandidates.length > 0) {
      kind = pickRandom(wallCandidates);
    } else if (!usedDiveChunk && (c === 3 || c === 4) && diveCandidates.length > 0) {
      kind = pickRandom(diveCandidates);
    } else if (
      isMandatoryParkour &&
      !usedDashChunk &&
      (c === 4 || c === 5) &&
      pool.includes("dash_express_skyway")
    ) {
      kind = "dash_express_skyway";
    } else if (!usedKineticChunk && (c === 4 || c === chunkCount - 1) && kineticCandidates.length > 0) {
      kind = pickRandom(filterExcessBounce(kineticCandidates));
    } else if (c === 2 || c === Math.max(4, chunkCount - 2)) {
      const breathers = pool.filter((k) => BREATHER_CHUNKS.includes(k));
      kind = pickRandom(filterExcessBounce(breathers.length > 0 ? breathers : pool));
    } else if (c === chunkCount - 1) {
      const climax = pool.filter((k) =>
        prevWasPoi
          ? [
              "dash_express_skyway",
              "turbo_bounce_launch",
              "dive_superbounce_spire",
              "speed_ramp",
              "bounce_canyon",
              "double_bounce_sky",
              "wind_bridge",
              "updraft_slalom",
              "cascade_plunge",
            ].includes(k)
          : [
              "dash_express_skyway",
              "turbo_bounce_launch",
              "dive_superbounce_spire",
              "speed_ramp",
              "bounce_canyon",
              "double_bounce_sky",
              "wind_bridge",
              "updraft_slalom",
              "sky_fork_chest",
              "switch_bridge_gap",
            ].includes(k)
      );
      const chaosClimax =
        isTrampolineChaos && bounceChunksUsed < 4
          ? climax.filter((k) => BOUNCE_CHUNKS.includes(k))
          : [];
      kind = pickRandom(
        chaosClimax.length > 0
          ? chaosClimax
          : filterExcessBounce(climax.length > 0 ? climax : pool)
      );
    } else {
      const candidates = prevWasPoi
        ? pool.filter((k) => BREATHER_CHUNKS.includes(k))
        : pool;
      const effectivePool = filterExcessBounce(candidates.length > 0 ? candidates : pool);
      const chaosPool =
        isTrampolineChaos && bounceChunksUsed < 4 && rng() < 0.75
          ? effectivePool.filter((k) => BOUNCE_CHUNKS.includes(k))
          : [];
      const finalPool = chaosPool.length > 0 ? chaosPool : effectivePool;
      const preferredInPool = finalPool.filter((k) => biomePreferred.includes(k));
      kind =
        preferredInPool.length > 0 && rng() < 0.6
          ? pickRandom(preferredInPool)
          : pickRandom(finalPool);
    }
    prevChunk = kind;
    usedChunks.add(kind);
    prevWasPoi = POI_CHUNKS.includes(kind);
    if (WALL_CHUNKS.includes(kind)) usedWallChunk = true;
    if (DIVE_CHUNKS.includes(kind)) usedDiveChunk = true;
    if (kind === "dash_express_skyway") usedDashChunk = true;
    if (KINETIC_CHUNKS.includes(kind)) usedKineticChunk = true;
    if (BOUNCE_CHUNKS.includes(kind)) bounceChunksUsed += 1;
    if (kind === "switch_bridge_gap") switchChunksUsed += 1;
    if (kind === "crate_vault_run" || kind === "crate_slam_bridge" || kind === "dive_crate_drop") {
      crateChunksUsed += 1;
    }
    if (
      kind === "pendulum_gauntlet" ||
      kind === "cannon_alley" ||
      kind === "spike_rhythm_deck" ||
      kind === "swing_bouncer_alley"
    ) {
      trapChunksUsed += 1;
    }

    const chunkStartIdx = platforms.length;
    const uid = `a${index}-c${c}`;
    const macroTargetY = elevationTargets[c % elevationTargets.length] ?? groundY;
    const rawStepDelta = macroTargetY - lastY;
    const smoothDelta = clamp(rawStepDelta, -72, 108);
    const safeEntryY = clamp(
      Math.round(lastY + smoothDelta + (rng() - 0.5) * 24),
      260,
      groundY
    );
    const deckH = (yVal: number): number => (!isObby && yVal >= groundY - 12 ? 70 : 26);
    let mainExitPlat: StickerPlatform;

    if (kind === "qblock_plaza") {
      const segW = 330;
      const yBase = clamp(safeEntryY, 340, groundY);
      mainExitPlat = { id: `${uid}-g`, x: curX + 65, y: yBase, w: segW, h: deckH(yBase), kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-qb1`, x: curX + 140, y: yBase - 102, w: 46, h: 36, kind: "qblock", qReward: "coins" });
      platforms.push({
        id: `${uid}-qb2`,
        x: curX + 245,
        y: yBase - 102,
        w: 46,
        h: 36,
        kind: "qblock",
        qReward: rng() < 0.55 ? "shield" : "heart",
      });
      platforms.push({ id: `${uid}-top`, x: curX + 165, y: yBase - 180, w: 140, h: 22, kind: "solid" });
      if ((isObby || index === 1) && !keyPlaced && c >= 1) {
        keys.push({ id: `${uid}-k`, x: curX + 235, y: yBase - 224 });
        keyPlaced = true;
      }
      curX += 65 + segW;
      lastY = yBase;
    } else if (kind === "speed_ramp") {
      const y1 = safeEntryY;
      const y2 = clamp(y1 - 24, 240, groundY);
      platforms.push({ id: `${uid}-launch`, x: curX + 65, y: y1, w: 200, h: 26, kind: "solid" });
      platforms.push({ id: `${uid}-boost`, x: curX + 125, y: y1 - 14, w: 96, h: 14, kind: "boost" });
      mainExitPlat = { id: `${uid}-land`, x: curX + 345, y: y2, w: 210, h: 28, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 555;
      lastY = y2;
    } else if (kind === "wind_bridge") {
      const yLow = safeEntryY;
      const yHigh = clamp(yLow - 135, 165, 290);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: yLow, w: 155, h: 26, kind: "solid" });
      updrafts.push({
        id: `${uid}-up`,
        x: curX + 228,
        y: yHigh - 20,
        w: 76,
        h: Math.max(120, yLow - yHigh + 85),
        power: 1520,
      });
      platforms.push({ id: `${uid}-sky`, x: curX + 320, y: yHigh, w: 175, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-out`, x: curX + 550, y: clamp(yHigh + 75, 270, groundY), w: 165, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      if ((isObby || index === 1) && !keyPlaced) {
        keys.push({ id: `${uid}-k`, x: curX + 405, y: yHigh - 42 });
        keyPlaced = true;
      }
      curX += 715;
      lastY = mainExitPlat.y;
    } else if (kind === "meadow_steps") {
      const segW = 310 + Math.floor(rng() * 70);
      if (!isObby) {
        const yBase = clamp(safeEntryY, 330, groundY);
        mainExitPlat = { id: `${uid}-g`, x: curX + 80, y: yBase, w: segW, h: deckH(yBase), kind: "solid" };
        platforms.push(mainExitPlat);
        platforms.push({ id: `${uid}-top`, x: curX + 160, y: yBase - 82, w: 150, h: 22, kind: "solid" });
        curX += 80 + segW;
        lastY = yBase;
      } else {
        const y1 = clamp(lastY - 54, 260, groundY);
        const y2 = clamp(y1 - 58, 210, groundY - 40);
        platforms.push({ id: `${uid}-p1`, x: curX + 85, y: y1, w: 140, h: 22, kind: "solid" });
        mainExitPlat = { id: `${uid}-p2`, x: curX + 310, y: y2, w: 165, h: 24, kind: "solid" };
        platforms.push(mainExitPlat);
        curX += 475;
        lastY = y2;
      }
    } else if (kind === "bounce_canyon") {
      const yPad = safeEntryY;
      const yHigh = clamp(yPad - 135, 165, groundY - 120);
      platforms.push({ id: `${uid}-padbase`, x: curX + 60, y: yPad, w: 140, h: 28, kind: "solid" });
      platforms.push({ id: `${uid}-bnc`, x: curX + 100, y: yPad - 16, w: 66, h: 16, kind: "bounce" });
      mainExitPlat = { id: `${uid}-high`, x: curX + 250, y: yHigh, w: 175, h: 22, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 425;
      lastY = yHigh;
    } else if (kind === "moving_ferry") {
      const yPlat = clamp(safeEntryY, Math.max(250, lastY - 72), groundY - 20);
      platforms.push({ id: `${uid}-l`, x: curX + 60, y: yPlat, w: 130, h: 22, kind: "solid" });
      platforms.push({
        id: `${uid}-mov`,
        x: curX + 250,
        y: yPlat - 10,
        w: 145,
        h: 22,
        kind: "moving",
        moveAxis: "x",
        moveRange: 52,
        moveSpeed: 64,
      });
      mainExitPlat = { id: `${uid}-r`, x: curX + 465, y: yPlat, w: 165, h: 24, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 630;
      lastY = yPlat;
    } else if (kind === "crumble_dash") {
      const y1 = safeEntryY;
      const y2 = clamp(y1 - 35, 250, groundY - 35);
      const y3 = clamp(y2 + 25, 265, groundY - 25);
      platforms.push({ id: `${uid}-cr1`, x: curX + 85, y: y1, w: 130, h: 22, kind: "crumbling" });
      platforms.push({ id: `${uid}-cr2`, x: curX + 305, y: y2, w: 130, h: 22, kind: "crumbling" });
      mainExitPlat = { id: `${uid}-land`, x: curX + 525, y: y3, w: 165, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 690;
      lastY = y3;
    } else if (kind === "split_route") {
      const botW = 360;
      const yBot = clamp(safeEntryY, 340, groundY);
      mainExitPlat = { id: `${uid}-bot`, x: curX + 80, y: yBot, w: botW, h: deckH(yBot), kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-u1`, x: curX + 120, y: yBot - 78, w: 125, h: 22, kind: "solid" });
      platforms.push({ id: `${uid}-u2`, x: curX + 290, y: yBot - 148, w: 135, h: 22, kind: "solid" });
      if (difficulty !== "easy" && !isObby) {
        hazards.push({ x: curX + 240, y: yBot - 18, w: 54, h: 18 });
      }
      curX += 80 + botW;
      lastY = yBot;
    } else if (kind === "pillar_hops") {
      const y1 = clamp(safeEntryY, Math.max(270, lastY - 72), groundY - 20);
      const y2 = clamp(y1 - 45, 225, groundY - 60);
      const y3 = clamp(y2 + 25, 255, groundY - 35);
      platforms.push({ id: `${uid}-ph1`, x: curX + 85, y: y1, w: 120, h: 105, kind: "solid" });
      platforms.push({ id: `${uid}-ph2`, x: curX + 295, y: y2, w: 120, h: 140, kind: "solid" });
      mainExitPlat = { id: `${uid}-ph3`, x: curX + 505, y: y3, w: 165, h: 125, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 670;
      lastY = y3;
    } else if (kind === "elevator_lift") {
      const yIn = clamp(safeEntryY, Math.max(290, lastY - 72), groundY - 20);
      const yOut = clamp(yIn - 85, 210, groundY - 90);
      platforms.push({ id: `${uid}-entry`, x: curX + 80, y: yIn, w: 135, h: 24, kind: "solid" });
      platforms.push({
        id: `${uid}-elev`,
        x: curX + 285,
        y: Math.round((yIn + yOut) / 2),
        w: 135,
        h: 22,
        kind: "moving",
        moveAxis: "y",
        moveRange: 48,
        moveSpeed: 56,
      });
      mainExitPlat = { id: `${uid}-exit`, x: curX + 490, y: yOut, w: 170, h: 24, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 660;
      lastY = yOut;
    } else if (kind === "zig_stairs") {
      const y1 = clamp(safeEntryY - 24, Math.max(240, lastY - 72), groundY - 20);
      const y2 = clamp(y1 - 52, 190, groundY - 70);
      const y3 = clamp(y2 + 65, 260, groundY - 25);
      platforms.push({ id: `${uid}-z1`, x: curX + 80, y: y1, w: 135, h: 22, kind: "solid" });
      platforms.push({ id: `${uid}-z2`, x: curX + 295, y: y2, w: 135, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-z3`, x: curX + 510, y: y3, w: 170, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 680;
      lastY = y3;
    } else if (kind === "double_bounce_sky") {
      const y1 = safeEntryY;
      const yPeak = clamp(y1 - 140, 165, y1 - 110);
      const yOut = clamp(y1 - 40, 240, groundY);
      platforms.push({ id: `${uid}-db1`, x: curX + 60, y: y1, w: 135, h: 24, kind: "solid" });
      platforms.push({ id: `${uid}-b1`, x: curX + 95, y: y1 - 16, w: 62, h: 16, kind: "bounce" });
      platforms.push({ id: `${uid}-sky`, x: curX + 235, y: yPeak, w: 145, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-out`, x: curX + 435, y: yOut, w: 175, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 610;
      lastY = yOut;
    } else if (kind === "pendulum_corridor") {
      const yMid = clamp(safeEntryY, Math.max(260, lastY - 72), groundY - 20);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: yMid, w: 130, h: 24, kind: "solid" });
      platforms.push({
        id: `${uid}-mx`,
        x: curX + 245,
        y: yMid - 12,
        w: 130,
        h: 22,
        kind: "moving",
        moveAxis: "x",
        moveRange: 44,
        moveSpeed: 58,
      });
      platforms.push({
        id: `${uid}-my`,
        x: curX + 435,
        y: yMid - 28,
        w: 130,
        h: 22,
        kind: "moving",
        moveAxis: "y",
        moveRange: 38,
        moveSpeed: 52,
      });
      mainExitPlat = { id: `${uid}-out`, x: curX + 620, y: yMid, w: 165, h: 24, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 785;
      lastY = yMid;
    } else if (kind === "qblock_gauntlet") {
      const yBase = clamp(safeEntryY, 320, groundY);
      mainExitPlat = { id: `${uid}-g`, x: curX + 65, y: yBase, w: 380, h: deckH(yBase), kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-qb1`, x: curX + 125, y: yBase - 102, w: 46, h: 36, kind: "qblock", qReward: "coins" });
      platforms.push({ id: `${uid}-qb2`, x: curX + 225, y: yBase - 102, w: 46, h: 36, kind: "qblock", qReward: "shield" });
      platforms.push({ id: `${uid}-qb3`, x: curX + 325, y: yBase - 102, w: 46, h: 36, kind: "qblock", qReward: "heart" });
      curX += 445;
      lastY = yBase;
    } else if (kind === "ice_slalom") {
      const y1 = safeEntryY;
      const y2 = clamp(y1 - 30, 240, groundY - 20);
      const y3 = clamp(y2 + 25, 255, groundY);
      platforms.push({ id: `${uid}-s1`, x: curX + 60, y: y1, w: 165, h: 24, kind: "solid" });
      platforms.push({ id: `${uid}-sb`, x: curX + 100, y: y1 - 14, w: 86, h: 14, kind: "boost" });
      platforms.push({ id: `${uid}-s2`, x: curX + 285, y: y2, w: 145, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-s3`, x: curX + 490, y: y3, w: 170, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 660;
      lastY = y3;
    } else if (kind === "bubble_ascent") {
      const yLow = safeEntryY;
      const yHigh = clamp(yLow - 135, 165, 285);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: yLow, w: 145, h: 26, kind: "solid" });
      updrafts.push({
        id: `${uid}-up1`,
        x: curX + 218,
        y: yHigh - 10,
        w: 74,
        h: Math.max(120, yLow - yHigh + 80),
        power: 1500,
      });
      platforms.push({ id: `${uid}-mid`, x: curX + 308, y: yHigh, w: 145, h: 22, kind: "solid" });
      updrafts.push({
        id: `${uid}-up2`,
        x: curX + 468,
        y: yHigh - 30,
        w: 74,
        h: 150,
        power: 1480,
      });
      mainExitPlat = { id: `${uid}-out`, x: curX + 558, y: clamp(yHigh + 45, 235, groundY), w: 175, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 733;
      lastY = mainExitPlat.y;
    } else if (kind === "treasure_vault") {
      const yBot = clamp(safeEntryY, 370, groundY);
      mainExitPlat = { id: `${uid}-bot`, x: curX + 65, y: yBot, w: 335, h: deckH(yBot), kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-step`, x: curX + 95, y: yBot - 68, w: 115, h: 22, kind: "solid" });
      platforms.push({ id: `${uid}-vault`, x: curX + 230, y: yBot - 134, w: 168, h: 22, kind: "solid" });
      platforms.push({ id: `${uid}-qb`, x: curX + 245, y: yBot - 238, w: 46, h: 36, kind: "qblock", qReward: "shield" });
      if ((isObby || index === 1) && !keyPlaced) {
        keys.push({ id: `${uid}-k`, x: curX + 358, y: yBot - 176 });
        keyPlaced = true;
      }
      curX += 400;
      lastY = yBot;
    } else if (kind === "switch_bridge_gap") {
      // Wide unskippable canyon chasm (385px gap) + overhead lintel gate with ZERO bypass platforms:
      // pressing the switch on the entry deck extends the 375px energy bridge to walk cleanly under the gate!
      const y1 = clamp(safeEntryY, groundY - 35, groundY - 20);
      const yOut = y1;
      const trig = `${uid}-br`;
      const bridgeW = 375;
      const brX = curX + 255;
      const gateW = 210;
      const gateX = brX + Math.round((bridgeW - gateW) / 2);
      platforms.push({ id: `${uid}-in`, x: curX + 65, y: y1, w: 185, h: 24, kind: "solid" });
      switches.push({ id: `${uid}-sw`, x: curX + 125, y: y1, targetId: trig });
      platforms.push({ id: `${uid}-bridge`, x: brX, y: y1, w: bridgeW, h: 22, kind: "bridge", triggerId: trig });
      let gateY = y1 - 92 - 56;
      let gateIdx = 0;
      let prevGateTop = y1 - 92;
      while (gateY >= -38) {
        platforms.push({ id: `${uid}-gate${gateIdx}`, x: gateX, y: gateY, w: gateW, h: 56, kind: "solid" });
        prevGateTop = gateY;
        gateY -= 58;
        gateIdx += 1;
      }
      if (prevGateTop - 2 - (-38) >= 44) {
        platforms.push({
          id: `${uid}-gate${gateIdx}`,
          x: gateX,
          y: -38,
          w: gateW,
          h: Math.min(56, prevGateTop - 2 - (-38)),
          kind: "solid",
        });
      }
      mainExitPlat = { id: `${uid}-out`, x: brX + bridgeW + 5, y: yOut, w: 185, h: 24, kind: "solid" };
      platforms.push(mainExitPlat);
      if (allowChests && chests.length < 2) {
        platforms.push({ id: `${uid}-top`, x: brX + bridgeW + 30, y: yOut - 88, w: 135, h: 22, kind: "solid" });
        chests.push({
          id: `${uid}-ch`,
          x: brX + bridgeW + 97,
          y: yOut - 88,
          reward: rng() < 0.5 ? "shield" : "boost",
        });
      }
      curX += 255 + bridgeW + 5 + 185;
      lastY = yOut;
    } else if (kind === "crate_vault_run") {
      const yBase = clamp(safeEntryY, 310, groundY);
      mainExitPlat = { id: `${uid}-g`, x: curX + 60, y: yBase, w: 380, h: deckH(yBase), kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-cr1`, x: curX + 145, y: yBase - 36, w: 36, h: 36, kind: "breakable", qReward: "coins" });
      platforms.push({ id: `${uid}-cr2`, x: curX + 185, y: yBase - 36, w: 36, h: 36, kind: "breakable", qReward: "boost" });
      platforms.push({ id: `${uid}-cr3`, x: curX + 165, y: yBase - 74, w: 36, h: 36, kind: "breakable", qReward: "shield" });
      platforms.push({ id: `${uid}-top`, x: curX + 255, y: yBase - 115, w: 145, h: 22, kind: "solid" });
      if (allowChests && chests.length < 2) {
        chests.push({
          id: `${uid}-ch`,
          x: curX + 328,
          y: yBase - 115,
          reward: rng() < 0.5 ? "heart" : "coins",
        });
      }
      curX += 440;
      lastY = yBase;
    } else if (kind === "sky_fork_chest") {
      const yBot = clamp(safeEntryY, 370, groundY);
      const yMid = clamp(yBot - 115, 220, yBot - 90);
      const ySky = clamp(yBot - 210, 145, yMid - 80);
      mainExitPlat = { id: `${uid}-bot`, x: curX + 60, y: yBot, w: 420, h: deckH(yBot), kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-bnc`, x: curX + 100, y: yBot - 16, w: 62, h: 16, kind: "bounce" });
      platforms.push({ id: `${uid}-mid`, x: curX + 185, y: yMid, w: 120, h: 22, kind: "solid" });
      platforms.push({ id: `${uid}-sky`, x: curX + 325, y: ySky, w: 155, h: 22, kind: "solid" });
      if (allowChests && chests.length < 2) {
        chests.push({
          id: `${uid}-ch`,
          x: curX + 402,
          y: ySky,
          reward: rng() < 0.5 ? "shield" : "heart",
        });
      }
      curX += 480;
      lastY = yBot;
    } else if (kind === "pendulum_gauntlet") {
      const y1 = clamp(safeEntryY, 310, groundY);
      const y2 = clamp(y1 - 24, 310, groundY);
      const isCpChunk = c === 2 || c === Math.max(4, chunkCount - 2);
      platforms.push({ id: `${uid}-d1`, x: curX + 60, y: y1, w: 220, h: 26, kind: "solid" });
      mainExitPlat = { id: `${uid}-d2`, x: curX + 335, y: y2, w: 220, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      traps.push({
        id: `${uid}-p1`,
        kind: "pendulum",
        x: curX + 170,
        y: Math.max(95, y1 - 125),
        length: 84,
        swingAngle: difficulty === "easy" ? 0.58 : difficulty === "hard" ? 0.84 : 0.72,
        period: difficulty === "easy" ? 3.5 : difficulty === "hard" ? 2.5 : 3.0,
        phase: 0,
      });
      if (difficulty !== "easy" && !isCpChunk) {
        traps.push({
          id: `${uid}-p2`,
          kind: "pendulum",
          x: curX + 445,
          y: Math.max(95, y2 - 125),
          length: 84,
          swingAngle: difficulty === "hard" ? 0.84 : 0.72,
          period: difficulty === "hard" ? 2.5 : 3.0,
          phase: 1.5,
        });
      }
      curX += 555;
      lastY = y2;
    } else if (kind === "cannon_alley") {
      const y1 = clamp(safeEntryY, 310, groundY);
      const y2 = clamp(y1 - 45, 265, groundY - 30);
      const isCpChunk = c === 2 || c === Math.max(4, chunkCount - 2);
      const entryPlat: StickerPlatform = { id: `${uid}-in`, x: curX + 60, y: y1, w: 185, h: 26, kind: "solid" };
      platforms.push(entryPlat);
      platforms.push({ id: `${uid}-hi`, x: curX + 295, y: y2, w: 160, h: 24, kind: "solid" });
      const outPlat: StickerPlatform = { id: `${uid}-out`, x: curX + 510, y: y1, w: 185, h: 26, kind: "solid" };
      platforms.push(outPlat);
      mainExitPlat = isCpChunk ? entryPlat : outPlat;
      if (allowBreakables) {
        platforms.push({ id: `${uid}-cr1`, x: curX + 320, y: y2 - 36, w: 36, h: 36, kind: "breakable", qReward: "coins" });
      }
      traps.push({
        id: `${uid}-cn`,
        kind: "cannon",
        x: curX + 625,
        y: y1,
        dir: -1,
        period: difficulty === "easy" ? 3.6 : difficulty === "hard" ? 2.6 : 3.1,
        phase: 0,
      });
      curX += 695;
      lastY = y1;
    } else if (kind === "spike_rhythm_deck") {
      const yBase = clamp(safeEntryY, 320, groundY);
      mainExitPlat = { id: `${uid}-g`, x: curX + 60, y: yBase, w: 410, h: deckH(yBase), kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-top`, x: curX + 195, y: yBase - 98, w: 135, h: 22, kind: "solid" });
      if (allowBreakables) {
        platforms.push({ id: `${uid}-cr1`, x: curX + 245, y: yBase - 134, w: 36, h: 36, kind: "breakable", qReward: "boost" });
      }
      const period = difficulty === "easy" ? 3.6 : difficulty === "hard" ? 2.6 : 3.1;
      traps.push(
        { id: `${uid}-ts1`, kind: "timed_spikes", x: curX + 150, y: yBase - 18, w: 52, h: 18, period, phase: 0 },
        { id: `${uid}-ts2`, kind: "timed_spikes", x: curX + 315, y: yBase - 18, w: 52, h: 18, period, phase: 1.4 }
      );
      curX += 470;
      lastY = yBase;
    } else if (kind === "turbo_bounce_launch") {
      // High-energy kinetic combo: turbo strip straight into bounce pad -> soaring sky route + safe low route
      const y1 = clamp(safeEntryY, 320, groundY);
      const ySky = clamp(y1 - 132, 170, y1 - 92);
      const yLow = clamp(y1 + 22, 310, groundY);
      const yOut = clamp(y1 - 45, 240, groundY - 20);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: y1, w: 205, h: 26, kind: "solid" });
      platforms.push({ id: `${uid}-bst`, x: curX + 80, y: y1 - 14, w: 84, h: 14, kind: "boost" });
      platforms.push({ id: `${uid}-bnc`, x: curX + 190, y: y1 - 16, w: 62, h: 16, kind: "bounce" });
      platforms.push({ id: `${uid}-sky`, x: curX + 335, y: ySky, w: 180, h: 22, kind: "solid" });
      platforms.push({ id: `${uid}-low`, x: curX + 325, y: yLow, w: 155, h: 26, kind: "solid" });
      mainExitPlat = { id: `${uid}-out`, x: curX + 565, y: yOut, w: 175, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      if (allowChests && chests.length < 2) {
        chests.push({ id: `${uid}-ch`, x: curX + 425, y: ySky, reward: rng() < 0.5 ? "boost" : "coins" });
      }
      curX += 740;
      lastY = yOut;
    } else if (kind === "cascade_plunge") {
      // Thrilling downhill plunge into turbo valley + bounce rebound back up (with bounce launch if entering from low ground)
      let dxOff = 0;
      let yTop: number;
      if (lastY > 440) {
        const yEntry = clamp(lastY - 10, 420, groundY);
        platforms.push({ id: `${uid}-launch`, x: curX + 60, y: yEntry, w: 135, h: 26, kind: "solid" });
        if (isTrampolineChaos) {
          platforms.push({ id: `${uid}-lbnc`, x: curX + 100, y: yEntry - 16, w: 62, h: 16, kind: "bounce" });
          yTop = clamp(yEntry - 135, 235, 400);
        } else {
          yTop = clamp(yEntry - 96, 250, 400);
        }
        dxOff = 185;
      } else {
        yTop = clamp(lastY - 36, 235, Math.min(400, lastY - 8));
      }
      const yMid = clamp(yTop + 70, 305, groundY - 60);
      const yBot = clamp(yMid + 75, 390, groundY);
      const yOut = clamp(yBot - 115, 240, groundY - 50);
      platforms.push({ id: `${uid}-s1`, x: curX + dxOff + 60, y: yTop, w: 145, h: 24, kind: "solid" });
      platforms.push({ id: `${uid}-s2`, x: curX + dxOff + 245, y: yMid, w: 145, h: 24, kind: "solid" });
      platforms.push({ id: `${uid}-s3`, x: curX + dxOff + 430, y: yBot, w: 225, h: deckH(yBot), kind: "solid" });
      platforms.push({ id: `${uid}-bst`, x: curX + dxOff + 455, y: yBot - 14, w: 84, h: 14, kind: "boost" });
      platforms.push({ id: `${uid}-bnc`, x: curX + dxOff + 575, y: yBot - 16, w: 62, h: 16, kind: "bounce" });
      mainExitPlat = { id: `${uid}-out`, x: curX + dxOff + 705, y: yOut, w: 175, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += dxOff + 880;
      lastY = yOut;
    } else if (kind === "updraft_slalom") {
      // Twin-stage aerial updraft glide with zero platform overlap
      const yLow = clamp(safeEntryY, 360, groundY);
      const yMid = clamp(yLow - 125, 220, yLow - 95);
      const yPeak = clamp(yMid - 70, 160, yMid - 40);
      const yOut = clamp(yPeak + 100, 260, groundY - 20);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: yLow, w: 145, h: 26, kind: "solid" });
      updrafts.push({
        id: `${uid}-up1`,
        x: curX + 220,
        y: yMid - 12,
        w: 74,
        h: Math.max(125, yLow - yMid + 72),
        power: 1540,
      });
      platforms.push({ id: `${uid}-mid`, x: curX + 312, y: yMid, w: 150, h: 22, kind: "solid" });
      updrafts.push({
        id: `${uid}-up2`,
        x: curX + 478,
        y: yPeak - 14,
        w: 74,
        h: Math.max(130, yMid - yPeak + 88),
        power: 1520,
      });
      platforms.push({ id: `${uid}-pk`, x: curX + 570, y: yPeak, w: 155, h: 22, kind: "solid" });
      if ((isObby || index === 1) && !keyPlaced) {
        keys.push({ id: `${uid}-k`, x: curX + 648, y: yPeak - 42 });
        keyPlaced = true;
      }
      mainExitPlat = { id: `${uid}-out`, x: curX + 780, y: yOut, w: 170, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 950;
      lastY = yOut;
    } else if (kind === "crumble_turbo_rush") {
      // Fast boost sprint across 3 crumbling tiles
      const y1 = clamp(safeEntryY, 270, groundY - 20);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: y1, w: 175, h: 26, kind: "solid" });
      platforms.push({ id: `${uid}-bst`, x: curX + 105, y: y1 - 14, w: 86, h: 14, kind: "boost" });
      platforms.push({ id: `${uid}-cr1`, x: curX + 290, y: y1 - 12, w: 118, h: 22, kind: "crumbling" });
      platforms.push({ id: `${uid}-cr2`, x: curX + 462, y: clamp(y1 - 28, 220, groundY - 30), w: 118, h: 22, kind: "crumbling" });
      platforms.push({ id: `${uid}-cr3`, x: curX + 634, y: clamp(y1 - 10, 230, groundY - 20), w: 118, h: 22, kind: "crumbling" });
      mainExitPlat = { id: `${uid}-out`, x: curX + 806, y: y1, w: 175, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 981;
      lastY = y1;
    } else if (kind === "moving_staircase") {
      // Rhythmic X -> Y -> X moving deck climb with strict sweep clearance
      const y1 = clamp(safeEntryY, 310, groundY - 20);
      const y2 = clamp(y1 - 54, 230, groundY - 60);
      const y3 = clamp(y1 - 82, 200, groundY - 85);
      const yOut = clamp(y1 - 68, 215, groundY - 65);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: y1, w: 130, h: 24, kind: "solid" });
      platforms.push({
        id: `${uid}-mx1`,
        x: curX + 250,
        y: y1 - 12,
        w: 120,
        h: 22,
        kind: "moving",
        moveAxis: "x",
        moveRange: 44,
        moveSpeed: 64,
      });
      platforms.push({
        id: `${uid}-my1`,
        x: curX + 440,
        y: y2,
        w: 125,
        h: 22,
        kind: "moving",
        moveAxis: "y",
        moveRange: 40,
        moveSpeed: 56,
      });
      platforms.push({
        id: `${uid}-mx2`,
        x: curX + 635,
        y: y3,
        w: 120,
        h: 22,
        kind: "moving",
        moveAxis: "x",
        moveRange: 44,
        moveSpeed: 68,
      });
      mainExitPlat = { id: `${uid}-out`, x: curX + 820, y: yOut, w: 175, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 995;
      lastY = yOut;
    } else if (kind === "canyon_wall_pillars") {
      // Tall wall-jumpable / parkour canyon pillars (also comfortably passable by standard jumps)
      const y1 = clamp(safeEntryY, Math.max(330, lastY - 72), groundY - 20);
      const y2 = clamp(y1 - 58, 250, groundY - 70);
      const y3 = clamp(y2 - 54, 195, groundY - 120);
      const yOut = clamp(y1 - 40, 260, groundY - 25);
      platforms.push({ id: `${uid}-p1`, x: curX + 65, y: y1, w: 125, h: 120, kind: "solid" });
      platforms.push({ id: `${uid}-p2`, x: curX + 250, y: y2, w: 112, h: 145, kind: "solid" });
      platforms.push({ id: `${uid}-p3`, x: curX + 422, y: y3, w: 120, h: 170, kind: "solid" });
      mainExitPlat = { id: `${uid}-out`, x: curX + 605, y: yOut, w: 180, h: 115, kind: "solid" };
      platforms.push(mainExitPlat);
      if (allowChests && chests.length < 2) {
        chests.push({ id: `${uid}-ch`, x: curX + 482, y: y3, reward: rng() < 0.5 ? "shield" : "heart" });
      }
      curX += 785;
      lastY = yOut;
    } else if (kind === "wall_chimney_climb") {
      // Twin-Wall Parkour Chimney (116px shaft): mandatory chimney climb in Acts 2-3, gentler in Act 1
      if (isMandatoryParkour) {
        const yBase = clamp(safeEntryY, Math.max(410, lastY - 72), groundY);
        const yCrown = clamp(yBase - 180, 175, yBase - 165);
        platforms.push({ id: `${uid}-in`, x: curX + 60, y: yBase, w: 135, h: deckH(yBase), kind: "solid" });
        platforms.push({ id: `${uid}-floor`, x: curX + 205, y: yBase + 18, w: 195, h: 26, kind: "solid" });
        platforms.push({ id: `${uid}-wl`, x: curX + 240, y: yCrown - 42, w: 46, h: 175, kind: "solid" });
        platforms.push({ id: `${uid}-wr`, x: curX + 402, y: yCrown, w: 46, h: 200, kind: "solid" });
        mainExitPlat = { id: `${uid}-out`, x: curX + 495, y: yCrown + 12, w: 185, h: 26, kind: "solid" };
        platforms.push(mainExitPlat);
        if (allowChests && chests.length < 2) {
          chests.push({ id: `${uid}-ch`, x: curX + 585, y: yCrown + 12, reward: rng() < 0.5 ? "shield" : "boost" });
        }
        curX += 680;
        lastY = yCrown + 12;
      } else {
        const yBase = clamp(safeEntryY, Math.max(395, lastY - 72), groundY);
        const yCrown = clamp(yBase - 135, 220, yBase - 120);
        const yOut = clamp(yBase - 36, 310, groundY - 20);
        platforms.push({ id: `${uid}-in`, x: curX + 60, y: yBase, w: 145, h: deckH(yBase), kind: "solid" });
        platforms.push({ id: `${uid}-wl`, x: curX + 244, y: yBase - 132, w: 46, h: 100, kind: "solid" });
        platforms.push({ id: `${uid}-floor`, x: curX + 296, y: yBase + 18, w: 100, h: 26, kind: "solid" });
        platforms.push({ id: `${uid}-wr`, x: curX + 402, y: yCrown, w: 46, h: Math.min(200, yBase - yCrown + 16), kind: "solid" });
        platforms.push({ id: `${uid}-crown`, x: curX + 498, y: yCrown, w: 140, h: 22, kind: "solid" });
        mainExitPlat = { id: `${uid}-out`, x: curX + 510, y: yOut, w: 185, h: 26, kind: "solid" };
        platforms.push(mainExitPlat);
        if (allowChests && chests.length < 2) {
          chests.push({ id: `${uid}-ch`, x: curX + 568, y: yCrown, reward: rng() < 0.5 ? "shield" : "boost" });
        }
        curX += 695;
        lastY = yOut;
      }
    } else if (kind === "dive_superbounce_spire") {
      // Air-Dive onto bounce pad (+24% Super-Bounce) reaches sky spire (mandatory in Acts 2-3; kid-safe mid route in Act 1)
      if (isMandatoryParkour) {
        const yBase = clamp(safeEntryY, Math.max(400, lastY - 72), groundY);
        const ySky = isTrampolineChaos
          ? clamp(yBase - 236, 150, yBase - 228)
          : clamp(yBase - 204, 150, yBase - 196);
        platforms.push({ id: `${uid}-in`, x: curX + 60, y: yBase, w: 185, h: deckH(yBase), kind: "solid" });
        platforms.push({ id: `${uid}-bnc`, x: curX + 150, y: yBase - 16, w: 64, h: 16, kind: "bounce" });
        platforms.push({ id: `${uid}-sky`, x: curX + 275, y: ySky, w: 165, h: 22, kind: "solid" });
        if (allowChests && chests.length < 2) {
          chests.push({ id: `${uid}-ch`, x: curX + 357, y: ySky, reward: rng() < 0.5 ? "heart" : "boost" });
        } else if (allowBreakables) {
          platforms.push({ id: `${uid}-skycr`, x: curX + 339, y: ySky - 36, w: 36, h: 36, kind: "breakable", qReward: "boost" });
        }
        mainExitPlat = { id: `${uid}-out`, x: curX + 495, y: ySky + 18, w: 185, h: 26, kind: "solid" };
        platforms.push(mainExitPlat);
        if (allowBreakables) {
          platforms.push({ id: `${uid}-outcr`, x: curX + 575, y: ySky - 18, w: 36, h: 36, kind: "breakable", qReward: "coins" });
        }
        curX += 680;
        lastY = ySky + 18;
      } else {
        const yBase = clamp(safeEntryY, Math.max(380, lastY - 72), groundY);
        const yMid = clamp(yBase - 110, 250, yBase - 95);
        const ySky = clamp(yBase - 215, 130, yMid - 85);
        const yOut = clamp(yBase - 50, 270, groundY - 25);
        platforms.push({ id: `${uid}-in`, x: curX + 60, y: yBase, w: 175, h: deckH(yBase), kind: "solid" });
        platforms.push({ id: `${uid}-bnc`, x: curX + 145, y: yBase - 16, w: 64, h: 16, kind: "bounce" });
        platforms.push({ id: `${uid}-mid`, x: curX + 275, y: yMid, w: 155, h: 22, kind: "solid" });
        platforms.push({ id: `${uid}-sky`, x: curX + 275, y: ySky, w: 155, h: 22, kind: "solid" });
        if (allowChests && chests.length < 2) {
          chests.push({ id: `${uid}-ch`, x: curX + 352, y: ySky, reward: rng() < 0.5 ? "heart" : "boost" });
        } else if (allowBreakables) {
          platforms.push({ id: `${uid}-skycr`, x: curX + 334, y: ySky - 36, w: 36, h: 36, kind: "breakable", qReward: "boost" });
        }
        mainExitPlat = { id: `${uid}-out`, x: curX + 495, y: yOut, w: 185, h: 26, kind: "solid" };
        platforms.push(mainExitPlat);
        if (allowBreakables) {
          platforms.push({ id: `${uid}-outcr`, x: curX + 575, y: yOut - 36, w: 36, h: 36, kind: "breakable", qReward: "coins" });
        }
        curX += 680;
        lastY = yOut;
      }
    } else if (kind === "dive_crate_drop") {
      // High overlook -> Air-Dive slam through breakable crates -> bounce launch out
      if (isMandatoryParkour && allowBreakables) {
        const yHigh = clamp(safeEntryY - 25, Math.max(245, lastY - 72), Math.min(340, groundY - 175));
        const yPit = clamp(yHigh + 155, 415, groundY);
        const yOut = actBp.hasBounce
          ? clamp(yPit - 88, 270, groundY - 40)
          : clamp(yPit - 62, 270, groundY - 40);
        platforms.push({ id: `${uid}-in`, x: curX + 60, y: yHigh, w: 140, h: 24, kind: "solid" });
        platforms.push({ id: `${uid}-cr1`, x: curX + 210, y: yHigh, w: 36, h: 36, kind: "breakable", qReward: "coins" });
        platforms.push({ id: `${uid}-cr2`, x: curX + 252, y: yHigh, w: 36, h: 36, kind: "breakable", qReward: "boost" });
        platforms.push({ id: `${uid}-wall`, x: curX + 298, y: yHigh - 172, w: 46, h: 200, kind: "solid" });
        platforms.push({ id: `${uid}-pit`, x: curX + 205, y: yPit, w: 335, h: deckH(yPit), kind: "solid" });
        if (actBp.hasBounce) {
          platforms.push({ id: `${uid}-bnc`, x: curX + 462, y: yPit - 16, w: 62, h: 16, kind: "bounce" });
        }
        mainExitPlat = { id: `${uid}-out`, x: curX + 595, y: yOut, w: 180, h: 26, kind: "solid" };
        platforms.push(mainExitPlat);
        curX += 775;
        lastY = yOut;
      } else {
        const yHigh = clamp(safeEntryY - 35, Math.max(255, lastY - 72), Math.min(390, groundY - 125));
        const yPit = clamp(yHigh + 125, 395, groundY);
        const yOut = actBp.hasBounce
          ? clamp(yPit - 88, 270, groundY - 40)
          : clamp(yPit - 62, 270, groundY - 40);
        platforms.push({ id: `${uid}-in`, x: curX + 60, y: yHigh, w: 150, h: 24, kind: "solid" });
        platforms.push({ id: `${uid}-pit`, x: curX + 218, y: yPit, w: 325, h: deckH(yPit), kind: "solid" });
        if (allowBreakables) {
          platforms.push({ id: `${uid}-cr1`, x: curX + 270, y: yPit - 36, w: 36, h: 36, kind: "breakable", qReward: "coins" });
          platforms.push({ id: `${uid}-cr2`, x: curX + 310, y: yPit - 36, w: 36, h: 36, kind: "breakable", qReward: "boost" });
          platforms.push({ id: `${uid}-cr3`, x: curX + 350, y: yPit - 36, w: 36, h: 36, kind: "breakable", qReward: "coins" });
          platforms.push({ id: `${uid}-cr4`, x: curX + 310, y: yPit - 74, w: 36, h: 36, kind: "breakable", qReward: "shield" });
        }
        if (actBp.hasBounce) {
          platforms.push({ id: `${uid}-bnc`, x: curX + 462, y: yPit - 16, w: 62, h: 16, kind: "bounce" });
        }
        mainExitPlat = { id: `${uid}-out`, x: curX + 595, y: yOut, w: 180, h: 26, kind: "solid" };
        platforms.push(mainExitPlat);
        curX += 775;
        lastY = yOut;
      }
    } else if (kind === "dash_express_skyway") {
      // Boost + Dash-Jump highway (mandatory in Acts 2-3 without low1/low2 bypass; calm lower route in Act 1)
      if (isMandatoryParkour) {
        const yBase = clamp(safeEntryY, Math.max(365, lastY - 72), groundY);
        const ySky = clamp(yBase - 72, 235, yBase - 68);
        const ySky2 = clamp(ySky - 14, 200, ySky);
        platforms.push({ id: `${uid}-in`, x: curX + 60, y: yBase, w: 200, h: 26, kind: "solid" });
        platforms.push({ id: `${uid}-bst`, x: curX + 150, y: yBase - 14, w: 96, h: 14, kind: "boost" });
        platforms.push({ id: `${uid}-sky1`, x: curX + 432, y: ySky, w: 210, h: 22, kind: "solid" });
        if (allowBreakables) {
          platforms.push({ id: `${uid}-cr1`, x: curX + 452, y: ySky - 36, w: 36, h: 36, kind: "breakable", qReward: "coins" });
          platforms.push({ id: `${uid}-cr2`, x: curX + 452, y: ySky - 74, w: 36, h: 36, kind: "breakable", qReward: "boost" });
        }
        platforms.push({ id: `${uid}-bst2`, x: curX + 536, y: ySky - 14, w: 86, h: 14, kind: "boost" });
        platforms.push({ id: `${uid}-sky2`, x: curX + 847, y: ySky2, w: 145, h: 22, kind: "solid" });
        if (allowChests && chests.length < 2) {
          chests.push({ id: `${uid}-ch`, x: curX + 919, y: ySky2, reward: rng() < 0.5 ? "shield" : "heart" });
        }
        mainExitPlat = { id: `${uid}-out`, x: curX + 1045, y: yBase - 16, w: 185, h: 26, kind: "solid" };
        platforms.push(mainExitPlat);
        curX += 1230;
        lastY = yBase - 16;
      } else {
        const yBase = clamp(safeEntryY, Math.max(365, lastY - 72), groundY);
        const ySky = clamp(yBase - 96, 220, yBase - 86);
        const ySky2 = clamp(ySky - 16, 195, ySky);
        const yLow1 = Math.min(groundY, yBase + 12);
        const yLow2 = Math.min(groundY, yBase + 6);
        platforms.push({ id: `${uid}-in`, x: curX + 60, y: yBase, w: 200, h: 26, kind: "solid" });
        platforms.push({ id: `${uid}-bst`, x: curX + 125, y: yBase - 14, w: 88, h: 14, kind: "boost" });
        platforms.push({ id: `${uid}-sky1`, x: curX + 345, y: ySky, w: 185, h: 22, kind: "solid" });
        if (allowBreakables) {
          platforms.push({ id: `${uid}-cr1`, x: curX + 422, y: ySky - 36, w: 36, h: 36, kind: "breakable", qReward: "coins" });
          platforms.push({ id: `${uid}-cr2`, x: curX + 422, y: ySky - 74, w: 36, h: 36, kind: "breakable", qReward: "boost" });
        }
        platforms.push({ id: `${uid}-sky2`, x: curX + 615, y: ySky2, w: 145, h: 22, kind: "solid" });
        if (allowChests && chests.length < 2) {
          chests.push({ id: `${uid}-ch`, x: curX + 688, y: ySky2, reward: rng() < 0.5 ? "shield" : "heart" });
        }
        platforms.push({ id: `${uid}-low1`, x: curX + 325, y: yLow1, w: 145, h: 22, kind: "solid" });
        platforms.push({ id: `${uid}-low2`, x: curX + 545, y: yLow2, w: 145, h: 22, kind: "solid" });
        mainExitPlat = { id: `${uid}-out`, x: curX + 765, y: yBase, w: 185, h: 26, kind: "solid" };
        platforms.push(mainExitPlat);
        curX += 950;
        lastY = yBase;
      }
    } else if (kind === "wall_kick_canyon") {
      // Staggered climbable parkour monoliths (mandatory wall-kick in Acts 2-3; gentler in Act 1)
      if (isMandatoryParkour) {
        const y1 = clamp(safeEntryY, Math.max(400, lastY - 72), groundY - 20);
        platforms.push({ id: `${uid}-in`, x: curX + 60, y: y1, w: 135, h: 26, kind: "solid" });
        platforms.push({ id: `${uid}-w1`, x: curX + 245, y: y1 - 38, w: 52, h: 165, kind: "solid" });
        platforms.push({ id: `${uid}-floor`, x: curX + 302, y: y1 + 35, w: 108, h: 24, kind: "solid" });
        platforms.push({ id: `${uid}-w2`, x: curX + 415, y: y1 - 198, w: 54, h: 200, kind: "solid" });
        platforms.push({ id: `${uid}-w3`, x: curX + 545, y: y1 - 135, w: 54, h: 170, kind: "solid" });
        mainExitPlat = { id: `${uid}-out`, x: curX + 675, y: y1 - 75, w: 185, h: 26, kind: "solid" };
        platforms.push(mainExitPlat);
        if (allowChests && chests.length < 2) {
          chests.push({ id: `${uid}-ch`, x: curX + 442, y: y1 - 198, reward: rng() < 0.5 ? "shield" : "boost" });
        }
        curX += 860;
        lastY = y1 - 75;
      } else {
        const y1 = clamp(safeEntryY, Math.max(335, lastY - 72), groundY - 25);
        const w1Y = clamp(y1 - 42, 240, groundY - 60);
        const w2Y = clamp(y1 - 88, 195, groundY - 105);
        const w3Y = clamp(y1 - 46, 235, groundY - 65);
        platforms.push({ id: `${uid}-in`, x: curX + 60, y: y1, w: 140, h: 26, kind: "solid" });
        platforms.push({ id: `${uid}-w1`, x: curX + 275, y: w1Y, w: 58, h: 155, kind: "solid" });
        platforms.push({ id: `${uid}-w2`, x: curX + 418, y: w2Y, w: 62, h: 185, kind: "solid" });
        platforms.push({ id: `${uid}-w3`, x: curX + 565, y: w3Y, w: 58, h: 160, kind: "solid" });
        mainExitPlat = { id: `${uid}-out`, x: curX + 705, y: y1, w: 185, h: 26, kind: "solid" };
        platforms.push(mainExitPlat);
        if (allowChests && chests.length < 2) {
          chests.push({ id: `${uid}-ch`, x: curX + 449, y: w2Y, reward: rng() < 0.5 ? "shield" : "boost" });
        }
        curX += 890;
        lastY = y1;
      }
    } else if (kind === "crate_slam_bridge") {
      // Elevated dive perch above breakable crate stacks + turbo strip exit (made for Air-Dive / Spin-Dash)
      const yBase = clamp(safeEntryY, Math.max(340, lastY - 72), groundY);
      const yPerch = clamp(yBase - 108, 220, yBase - 85);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: yBase, w: 135, h: deckH(yBase), kind: "solid" });
      platforms.push({ id: `${uid}-bnc`, x: curX + 115, y: yBase - 16, w: 60, h: 16, kind: "bounce" });
      platforms.push({ id: `${uid}-perch`, x: curX + 220, y: yPerch, w: 135, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-deck`, x: curX + 245, y: yBase, w: 390, h: deckH(yBase), kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-cr1`, x: curX + 365, y: yBase - 36, w: 36, h: 36, kind: "breakable", qReward: "coins" });
      platforms.push({ id: `${uid}-cr2`, x: curX + 405, y: yBase - 36, w: 36, h: 36, kind: "breakable", qReward: "boost" });
      platforms.push({ id: `${uid}-cr3`, x: curX + 385, y: yBase - 74, w: 36, h: 36, kind: "breakable", qReward: "shield" });
      platforms.push({ id: `${uid}-bst`, x: curX + 475, y: yBase - 14, w: 84, h: 14, kind: "boost" });
      curX += 635;
      lastY = yBase;
    } else if (kind === "swing_bouncer_alley") {
      // Rhythmic bounce-pad -> moving ferry -> pendulum dodge -> landing deck
      const y1 = clamp(safeEntryY, Math.max(310, lastY - 72), groundY - 20);
      const yMid = clamp(y1 - 115, 200, y1 - 85);
      const yOut = clamp(y1 - 30, 260, groundY - 20);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: y1, w: 145, h: 26, kind: "solid" });
      platforms.push({ id: `${uid}-b1`, x: curX + 115, y: y1 - 16, w: 62, h: 16, kind: "bounce" });
      platforms.push({
        id: `${uid}-mov`,
        x: curX + 280,
        y: yMid,
        w: 145,
        h: 22,
        kind: "moving",
        moveAxis: "x",
        moveRange: 44,
        moveSpeed: 62,
      });
      mainExitPlat = { id: `${uid}-out`, x: curX + 515, y: yOut, w: 195, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      traps.push({
        id: `${uid}-p1`,
        kind: "pendulum",
        x: curX + 612,
        y: Math.max(90, yOut - 126),
        length: 82,
        swingAngle: difficulty === "easy" ? 0.56 : 0.72,
        period: difficulty === "easy" ? 3.5 : 3.0,
        phase: 0.4,
      });
      curX += 710;
      lastY = yOut;
    } else {
      // spike_bridge_rush
      const yBase = clamp(safeEntryY, 310, groundY);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: yBase, w: 185, h: deckH(yBase), kind: "solid" });
      platforms.push({ id: `${uid}-b`, x: curX + 115, y: yBase - 14, w: 80, h: 14, kind: "boost" });
      platforms.push({ id: `${uid}-mid`, x: curX + 300, y: clamp(yBase - 42, 230, groundY - 25), w: 120, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-out`, x: curX + 475, y: yBase, w: 185, h: deckH(yBase), kind: "solid" };
      platforms.push(mainExitPlat);
      if (difficulty !== "easy") {
        hazards.push({ x: curX + 530, y: yBase - 18, w: 46, h: 18 });
      }
      curX += 660;
      lastY = yBase;
    }

    exitPlats.push(mainExitPlat);
    const shouldPlaceFirstCp = checkpoints.length === 0 && (c >= 2 || curX >= 1950);
    const shouldPlaceSecondCp =
      checkpoints.length === 1 &&
      mainExitPlat.x - checkpoints[0]!.x >= 520 &&
      (c >= Math.max(4, chunkCount - 2) || curX >= 3350);
    if (shouldPlaceFirstCp || shouldPlaceSecondCp) {
      const candidateHosts = [
        mainExitPlat,
        ...platforms
          .slice(chunkStartIdx)
          .filter((p) => p.kind === "solid" && p.w >= 110 && p.id !== mainExitPlat.id),
      ];
      for (const host of candidateHosts) {
        if (
          checkpoints.length >= 1 &&
          host.x - checkpoints[checkpoints.length - 1]!.x < 520
        ) {
          continue;
        }
        const safeX = tryPickSafeCheckpointX(
          host,
          hazards,
          platforms,
          switches,
          chests,
          traps,
          updrafts
        );
        if (safeX !== null) {
          protectedPlatformIds.add(host.id);
          checkpoints.push({
            id: `a${index}-cp${checkpoints.length + 1}`,
            x: safeX,
            y: host.y,
          });
          break;
        }
      }
    }
  }

  // Guarantee at least 2 well-spaced, trap-free checkpoints even when wider/trapped chunks finish the loop
  if (checkpoints.length < 2) {
    const fallbackPool = [
      ...exitPlats.slice().reverse(),
      ...platforms
        .filter(
          (p) =>
            p.kind === "solid" &&
            p.w >= 110 &&
            p.id !== `a${index}-start` &&
            !exitPlats.includes(p)
        )
        .reverse(),
    ];
    for (const host of fallbackPool) {
      if (checkpoints.length >= 2) break;
      const safeX = tryPickSafeCheckpointX(
        host,
        hazards,
        platforms,
        switches,
        chests,
        traps,
        updrafts
      );
      if (safeX === null) continue;
      if (checkpoints.some((cp) => Math.abs(cp.x - safeX) < 260)) continue;
      protectedPlatformIds.add(host.id);
      checkpoints.push({
        id: `a${index}-cp${checkpoints.length + 1}`,
        x: safeX,
        y: host.y,
      });
    }
  }

  // Final finish plateau (always at comfortable reachable height)
  const finishX = curX + 70;
  const finishY = clamp(lastY + 15, 220, groundY);
  const finishW = 300;
  const goalPlat: StickerPlatform = {
    id: `a${index}-goalplat`,
    x: finishX,
    y: finishY,
    w: finishW,
    h: finishY >= groundY - 12 ? 80 : 32,
    kind: "solid",
  };
  protectedPlatformIds.add(goalPlat.id);
  platforms.push(goalPlat);
  const worldWidth = finishX + finishW;
  const goalX = finishX + finishW - 115;

  const spawn = { x: 75, y: groundY - 60 };
  const goal = { x: goalX, y: finishY - 64 };

  sanitizeActGeometry({
    platforms,
    updrafts,
    checkpoints,
    spawn,
    goal,
    worldWidth,
  });

  const isPlatformClearForTwist = (p: StickerPlatform): boolean => {
    if (p.kind !== "solid" || p.h >= 60 || protectedPlatformIds.has(p.id)) return false;
    if (p.id.includes("-gate") || p.id.includes("-tgate")) return false;
    if (/-sky\d*$/.test(p.id)) return false;
    if (switches.some((sw) => sw.x >= p.x - 12 && sw.x <= p.x + p.w + 12 && Math.abs(sw.y - p.y) <= 24)) return false;
    if (chests.some((ch) => ch.x >= p.x - 12 && ch.x <= p.x + p.w + 12 && Math.abs(ch.y - p.y) <= 24)) return false;
    if (keys.some((k) => k.x >= p.x - 12 && k.x <= p.x + p.w + 12 && k.y <= p.y && p.y - k.y <= 70)) return false;
    if (checkpoints.some((cp) => cp.x >= p.x - 16 && cp.x <= p.x + p.w + 16 && Math.abs(cp.y - p.y) <= 24)) return false;
    if (hazards.some((hz) => hz.x + hz.w > p.x - 12 && hz.x < p.x + p.w + 12 && Math.abs(hz.y + hz.h - p.y) <= 24)) return false;
    if (
      traps.some((tr) => {
        if (tr.kind === "pendulum") {
          const zone = getPendulumZone(tr);
          return p.x < zone.right + 16 && p.x + p.w > zone.left - 16 && p.y >= tr.y && p.y <= zone.bottom + 70;
        }
        return p.x < tr.x + (tr.w ?? 52) + 24 && p.x + p.w > tr.x - 24 && Math.abs(tr.y - p.y) <= 28;
      })
    ) {
      return false;
    }
    if (
      platforms.some(
        (o) =>
          o.id !== p.id &&
          (o.kind === "bounce" || o.kind === "boost" || o.kind === "breakable" || o.kind === "qblock") &&
          o.x + o.w > p.x - 8 &&
          o.x < p.x + p.w + 8 &&
          Math.abs(o.y + o.h - p.y) <= 24
      )
    ) {
      return false;
    }
    return true;
  };

  // Apply trampoline_chaos & speed_chase BEFORE placing enemies so enemies never patrol on bounce pads!
  if (actBp.twist === "trampoline_chaos") {
    let totalBounces = platforms.filter((p) => p.kind === "bounce").length;
    let converted = 0;
    for (let i = 1; i < platforms.length - 1 && totalBounces < 8; i += 1) {
      if (totalBounces >= 5 && converted >= 4) break;
      const p = platforms[i]!;
      if (
        isPlatformClearForTwist(p) &&
        p.w <= 185 &&
        i % 2 === 1
      ) {
        platforms[i] = { ...p, kind: "bounce" };
        converted += 1;
        totalBounces += 1;
      }
    }
    if (totalBounces < 5 || (converted < 4 && totalBounces < 8)) {
      for (let i = 1; i < platforms.length - 1 && totalBounces < 8; i += 1) {
        if (totalBounces >= 5 && converted >= 4) break;
        const p = platforms[i]!;
        const maxW = totalBounces < 5 ? 240 : 195;
        if (isPlatformClearForTwist(p) && p.w <= maxW) {
          platforms[i] = { ...p, kind: "bounce" };
          converted += 1;
          totalBounces += 1;
        }
      }
    }
    if (totalBounces < 5) {
      for (let i = 1; i < platforms.length - 1 && totalBounces < 5; i += 1) {
        const p = platforms[i]!;
        if (p.kind !== "solid" || p.h >= 60 || p.w < 115 || p.id.includes("-gate") || p.id.includes("-tgate")) continue;
        const padW = 62;
        const ratios = p.w >= 240 ? [0.5, 0.22, 0.78] : [0.5, 0.3, 0.7];
        for (const ratio of ratios) {
          const padX = Math.max(p.x + 8, Math.min(p.x + p.w - padW - 8, Math.round(p.x + p.w * ratio - padW / 2)));
          const cx = padX + padW / 2;
          const nearInteractive =
            switches.some((sw) => Math.abs(sw.x - cx) < 52 && Math.abs(sw.y - p.y) <= 24) ||
            chests.some((ch) => Math.abs(ch.x - cx) < 52 && Math.abs(ch.y - p.y) <= 24) ||
            checkpoints.some((cp) => Math.abs(cp.x - cx) < 52 && Math.abs(cp.y - p.y) <= 24) ||
            hazards.some((hz) => hz.x + hz.w > padX - 18 && hz.x < padX + padW + 18 && Math.abs(hz.y + hz.h - p.y) <= 24) ||
            traps.some((tr) => tr.x + (tr.w ?? 52) > padX - 28 && tr.x < padX + padW + 28 && Math.abs(tr.y - p.y) <= 32) ||
            platforms.some(
              (o) =>
                o.id !== p.id &&
                (o.kind === "bounce" || o.kind === "boost" || o.kind === "breakable" || o.kind === "qblock") &&
                o.x + o.w > padX - 16 &&
                o.x < padX + padW + 16 &&
                Math.abs(o.y + o.h - p.y) <= 24
            );
          if (!nearInteractive) {
            platforms.push({
              id: `a${index}-chpad${i}`,
              x: padX,
              y: p.y - 16,
              w: padW,
              h: 16,
              kind: "bounce",
            });
            totalBounces += 1;
            break;
          }
        }
      }
    }
  } else if (actBp.twist === "speed_chase") {
    for (let i = 1; i < platforms.length - 1; i += 1) {
      const p = platforms[i]!;
      if (isPlatformClearForTwist(p) && p.w >= 170 && i % 3 === 1) {
        platforms.push({
          id: `a${index}-chb${i}`,
          x: p.x + Math.floor(p.w * 0.35),
          y: p.y - 14,
          w: 84,
          h: 14,
          kind: "boost",
        });
      }
    }
  }

  const enemies = placeEnemiesCleanly({
    actIndex: index,
    platforms,
    spawnX: spawn.x,
    spawnY: spawn.y,
    goalX: goal.x,
    goalY: goal.y,
    worldWidth,
    worldHeight,
    enemyCount: actBp.enemyCount,
    difficulty,
    behavior: actBp.enemyBehavior,
    secondaryBehavior: actBp.secondaryEnemyBehavior,
    checkpoints,
    switches,
    chests,
    traps,
    hazards,
    updrafts,
    rng,
  });

  const items = collectCleanItems(
    index,
    platforms,
    hazards,
    spawn,
    goal,
    Math.max(10, Math.min(actBp.itemCount + 2, 16)),
    keys,
    checkpoints,
    switches,
    chests,
    traps,
    updrafts,
    enemies
  );

  const twist = actBp.twist ?? "classic";
  return {
    index,
    title: actBp.title,
    introLine: actBp.introLine,
    archetype,
    biome: actBp.biome,
    twist,
    storyBubble: (actBp.storyBubble ?? actBp.introLine).slice(0, 88),
    ...(actBp.meteors ? { meteors: true } : {}),
    ...(twist === "speed_chase"
      ? { chaseSpeed: difficulty === "easy" ? 95 : difficulty === "hard" ? 145 : 118 }
      : {}),
    ...pal,
    worldWidth,
    worldHeight,
    spawn: { x: 75, y: groundY - 60 },
    goal: { x: goalX, y: finishY - 64 },
    platforms,
    hazards,
    enemies,
    items,
    checkpoints,
    ...(updrafts.length > 0 ? { updrafts } : {}),
    ...(keys.length > 0 ? { keys } : {}),
    ...(switches.length > 0 ? { switches } : {}),
    ...(chests.length > 0 ? { chests } : {}),
    ...(traps.length > 0 ? { traps } : {}),
  };
}

function buildTowerAct(
  index: 0 | 1 | 2,
  actBp: StickerActBlueprint,
  difficulty: "easy" | "normal" | "hard",
  phys: ResolvedPhysics,
  rng: () => number,
  seed: number
): StickerActDef {
  const pal = resolveActPalette(actBp);
  const worldWidth = 1120;
  const effectiveG =
    actBp.twist === "low_gravity"
      ? Math.max(840, phys.gravity * 0.72)
      : phys.gravity;
  const apex = (phys.jumpPower * phys.jumpPower) / (2 * effectiveG);
  const stepDy = clamp(Math.floor(apex * 0.85), 98, 112);
  const stepCount = 13 + (index % 2);
  const startLeft = rng() >= 0.4;
  const rawVariant = Math.abs(seed + index + actBp.biome.charCodeAt(0)) % 5;
  const variant = rawVariant === 4 && actBp.hasSwitches === false ? 0 : rawVariant;
  const isTrampolineChaos = actBp.twist === "trampoline_chaos";
  const isMandatoryParkour = index >= 1;
  const wallFromIdx = variant === 4 ? 8 : 3;
  const wallToIdx = wallFromIdx + 1;
  const diveFromIdx = variant === 4 ? 1 : 6;
  const diveToIdx = diveFromIdx + 1;

  const singleMaxRise = apex * 1.18;
  const kickApex = ((phys.jumpPower * 0.96) ** 2) / (2 * effectiveG);
  const djApex = ((phys.jumpPower * 0.9) ** 2) / (2 * effectiveG);
  const wallKickMaxRise = (kickApex + djApex) * 0.78;
  const wallStepRise = isMandatoryParkour
    ? Math.max(
        stepDy,
        clamp(
          Math.floor(singleMaxRise + 12),
          stepDy,
          Math.floor(wallKickMaxRise * 0.94)
        )
      )
    : stepDy;

  const desiredBounceH = isTrampolineChaos ? 260 : 215;
  const normBounceV0 = Math.min(
    Math.sqrt(2 * effectiveG * 310),
    Math.max(640, Math.sqrt(2 * effectiveG * desiredBounceH))
  );
  const normBounceMax = ((normBounceV0 * normBounceV0) / (2 * effectiveG)) * 0.84;
  const superBounceV0 = Math.min(
    Math.sqrt(2 * effectiveG * 360),
    Math.max(720, Math.sqrt(2 * effectiveG * (desiredBounceH * 1.24)))
  );
  const superBounceMax = ((superBounceV0 * superBounceV0) / (2 * effectiveG)) * 0.84;
  const diveStepRise =
    isMandatoryParkour && actBp.hasBounce
      ? Math.max(stepDy + 48, Math.round((normBounceMax + superBounceMax) * 0.5))
      : stepDy;

  let cumRise = 0;
  const stepRises: number[] = [];
  for (let s = 0; s < stepCount; s += 1) {
    if (s === 0) {
      cumRise += stepDy;
    } else if (isMandatoryParkour && s === wallToIdx) {
      cumRise += wallStepRise;
    } else if (isMandatoryParkour && s === diveToIdx) {
      cumRise += diveStepRise;
    } else {
      cumRise += stepDy;
    }
    stepRises.push(cumRise);
  }
  const totalRise = cumRise + stepDy;
  const worldHeight = Math.min(2340, Math.max(1680, totalRise + 260));
  const baseY = worldHeight - 80;

  const platforms: StickerPlatform[] = [
    { id: `a${index}-base`, x: 0, y: baseY, w: worldWidth, h: 80, kind: "solid" },
  ];
  const stepPlatforms: StickerPlatform[] = [];
  const switches: StickerSwitch[] = [];
  const chests: StickerChest[] = [];
  const traps: StickerTrap[] = [];

  // 5 distinct architectural layouts across 1120px width:
  // 0: grand_zigzag (boost ramps)
  // 1: wall_shaft_wings (twin wings + tall wall-jump columns)
  // 2: wind_chimney (open central updraft shaft [522..598])
  // 3: spring_spiral (multi-bounce trampoline tower)
  // 4: drawbridge_citadel (left climb -> mandatory 320px drawbridge at s=6 -> right citadel climb!)
  const variantCenters: number[][] = [
    [220, 500, 780, 510, 230, 500, 790, 520, 240, 520, 790, 510, 260, 530], // 0: grand_zigzag
    [200, 460, 210, 470, 750, 880, 720, 460, 710, 450, 720, 460, 700, 470], // 1: wall_shaft_wings
    [220, 450, 690, 450, 230, 460, 520, 340, 780, 340, 780, 340, 560, 340], // 2: wind_chimney
    [240, 520, 800, 520, 240, 520, 780, 500, 250, 520, 790, 510, 270, 540], // 3: spring_spiral
    [180, 320, 180, 310, 175, 165, 172, 920, 720, 920, 720, 920, 730, 540], // 4: drawbridge_citadel
  ];
  const mandatoryUpperCenters: Record<number, Record<number, number>> = {
    0: { 11: 760, 12: 362, 13: 530 },
    1: { 11: 385, 12: 780, 13: 470 },
    2: { 11: 340, 12: 735, 13: 480 },
    3: { 11: 760, 12: 362, 13: 540 },
    4: { 11: 920, 12: 525, 13: 540 },
  };
  const centers = variantCenters[variant]!;
  let towerBounces = 0;

  for (let s = 0; s < stepCount; s += 1) {
    const stepW = s === 0 || s === 2 ? 210 : 185;
    const rawCenter =
      (isMandatoryParkour ? mandatoryUpperCenters[variant]?.[s] : undefined) ??
      centers[s] ??
      (s % 2 === 0 ? 320 : 620);
    const pxRaw = startLeft ? rawCenter - stepW / 2 : worldWidth - rawCenter - stepW / 2;
    const px = clamp(Math.round(pxRaw), 70, worldWidth - stepW - 70);
    const py = baseY - stepRises[s]!;
    const isMoving =
      actBp.hasMoving &&
      ((s === 5 && variant !== 2 && variant !== 4) ||
        (variant === 1 && s === 9) ||
        (variant === 4 && s === 10));
    const isCrumble =
      actBp.hasCrumbling &&
      ((s === 7 && variant !== 2 && variant !== 4) || (variant === 3 && s === 8));

    const stepPlat: StickerPlatform = {
      id: `a${index}-t${s}`,
      x: px,
      y: py,
      w: stepW,
      h: 22,
      kind: isMoving ? "moving" : isCrumble ? "crumbling" : "solid",
      ...(isMoving ? { moveAxis: "x" as const, moveRange: 48, moveSpeed: 62 } : {}),
    };
    platforms.push(stepPlat);
    stepPlatforms.push(stepPlat);

    const isNormalBounceSlot =
      actBp.hasBounce &&
      ((s === diveFromIdx && isMandatoryParkour) ||
        (!isMandatoryParkour && s === 6 && variant !== 4) ||
        (!isMandatoryParkour && variant === 4 && s === 3) ||
        (variant === 3 && s === 10));
    const isMandatoryBoostSlot = isMandatoryParkour && s === 11;

    if (isNormalBounceSlot && stepPlat.kind === "solid") {
      platforms.push({
        id: `a${index}-tb${s}`,
        x: px + Math.round((stepW - 62) / 2),
        y: py - 16,
        w: 62,
        h: 16,
        kind: "bounce",
      });
      towerBounces += 1;
    } else if ((isMandatoryBoostSlot || (variant === 0 && s === 5)) && stepPlat.kind === "solid") {
      platforms.push({
        id: `a${index}-tbst${s}`,
        x: px + Math.round((stepW - 84) / 2),
        y: py - 14,
        w: 84,
        h: 14,
        kind: "boost",
      });
    }
  }

  if (isTrampolineChaos && actBp.hasBounce) {
    const targetChaosBounces = variant === 3 ? 5 : 4;
    const chaosSafeSlots = [0, 1, 3, 5, 6, 7, 10, 13];
    for (const s of chaosSafeSlots) {
      if (towerBounces >= targetChaosBounces) break;
      const stepPlat = stepPlatforms[s];
      if (!stepPlat || stepPlat.kind !== "solid") continue;
      if (isMandatoryParkour && (s === wallFromIdx || s === 11)) continue;
      if (variant === 4 && s === 6) continue;
      const alreadyHasPad = platforms.some(
        (p) =>
          (p.kind === "bounce" || p.kind === "boost") &&
          p.x >= stepPlat.x &&
          p.x <= stepPlat.x + stepPlat.w &&
          Math.abs(p.y + p.h - stepPlat.y) <= 4
      );
      if (alreadyHasPad) continue;
      platforms.push({
        id: `a${index}-tbc${s}`,
        x: stepPlat.x + Math.round((stepPlat.w - 62) / 2),
        y: stepPlat.y - 16,
        w: 62,
        h: 16,
        kind: "bounce",
      });
      towerBounces += 1;
    }
  }

  // Mandatory twin-wall chimney on wallFromIdx -> wallToIdx in Acts 2-3
  if (isMandatoryParkour) {
    const sFrom = stepPlatforms[wallFromIdx]!;
    const sTo = stepPlatforms[wallToIdx]!;
    const wallW = 44;
    const wallY = sTo.y - 14;
    const wallMaxBot = sFrom.y - 46;
    const wallH = clamp(wallMaxBot - wallY, 68, 128);
    const sToLeftOfSFrom = sTo.x + sTo.w / 2 < sFrom.x + sFrom.w / 2;
    let twm0X: number;
    let twm1X: number;
    if (sToLeftOfSFrom) {
      twm0X = clamp(Math.max(sFrom.x + 8, sTo.x + sTo.w + 16), 36, worldWidth - wallW * 2 - 128);
      twm1X = clamp(twm0X + wallW + 90, twm0X + wallW + 64, worldWidth - wallW - 36);
    } else {
      twm1X = clamp(
        Math.min(sFrom.x + sFrom.w - wallW - 8, sTo.x - wallW - 16),
        wallW + 128,
        worldWidth - wallW - 36
      );
      twm0X = clamp(twm1X - wallW - 90, 36, twm1X - wallW - 64);
    }
    platforms.push(
      { id: `a${index}-twm0`, x: twm0X, y: wallY, w: wallW, h: wallH, kind: "solid" },
      { id: `a${index}-twm1`, x: twm1X, y: wallY, w: wallW, h: wallH, kind: "solid" }
    );
  }

  const lastStep = stepPlatforms[stepCount - 1]!;
  const topY = Math.max(150, baseY - totalRise);
  const topW = 340;
  const lastStepCx = lastStep.x + lastStep.w / 2;
  const topX = clamp(
    Math.round(lastStepCx < worldWidth / 2 ? lastStep.x + lastStep.w + 45 : lastStep.x - topW - 45),
    70,
    worldWidth - topW - 70
  );
  platforms.push({ id: `a${index}-top`, x: topX, y: topY, w: topW, h: 26, kind: "solid" });

  // Dedicated spaced-out floor roles across stepPlatforms[0..12/13]
  const cratePlat = stepPlatforms[2]!;
  const midPlat1 = stepPlatforms[4]!;
  const keyPlat = stepPlatforms[8]!;
  const midPlat2 = stepPlatforms[9]!;
  const trapPlat = stepPlatforms[12]!;

  // Place updraft strictly in a verified 100%-clear vertical shaft (ZERO platform overlap!)
  const updrafts: StickerUpdraft[] = [];
  if (variant === 2) {
    const step12 = stepPlatforms[12]!;
    const step7 = stepPlatforms[7]!;
    const upY = step12.y + 42;
    const upH = clamp(step7.y - upY + 20, 220, 475);
    const upX = Math.round(worldWidth / 2 - 38);
    if (!boxOverlapsAnyPlatform(upX, upY, 76, upH, platforms, 10, 6)) {
      updrafts.push({
        id: `a${index}-tup1`,
        x: upX,
        y: upY,
        w: 76,
        h: upH,
        power: 1520,
      });
    }
  }
  if (updrafts.length === 0) {
    const upY = Math.max(180, topY + stepDy * 2);
    const upH = Math.min(360, stepDy * 3 + 40);
    const laneCandidates = startLeft
      ? [worldWidth - 104, 28, worldWidth - 148, 72]
      : [28, worldWidth - 104, 72, worldWidth - 148];
    const clearLaneX = laneCandidates.find(
      (ux) => !boxOverlapsAnyPlatform(ux, upY, 76, upH, platforms, 12, 8)
    );
    if (clearLaneX !== undefined) {
      updrafts.push({
        id: `a${index}-tup1`,
        x: clearLaneX,
        y: upY,
        w: 76,
        h: upH,
        power: 1520,
      });
    }
  }

  // Variant 4 (drawbridge_citadel): MANDATORY 385px sky-bridge + overhead lintel gate spanning the tower chasm at floor s=6.
  // Placed BEFORE ?-block wing & wall-jump express columns so nothing intrudes into the gate column or bypasses the drawbridge!
  // Other tower variants stay clean without redundant dead-end stub bridges.
  if (variant === 4) {
    const hostPlat = stepPlatforms[6]!;
    const trig = `a${index}-tbr1`;
    const bridgeW = 375;
    const farDeckW = 160;
    const goRight = startLeft;
    const brX = goRight ? hostPlat.x + hostPlat.w + 5 : hostPlat.x - 5 - bridgeW;
    const farX = goRight ? brX + bridgeW + 5 : brX - 5 - farDeckW;
    const swX = goRight ? hostPlat.x + 48 : hostPlat.x + hostPlat.w - 48;
    const gateW = 210;
    const gateX = brX + Math.round((bridgeW - gateW) / 2);

    switches.push({ id: `a${index}-tsw1`, x: swX, y: hostPlat.y, targetId: trig });
    platforms.push({
      id: trig,
      x: brX,
      y: hostPlat.y,
      w: bridgeW,
      h: 22,
      kind: "bridge",
      triggerId: trig,
    });
    const nonGatePlats = platforms.filter((p) => !p.id.includes("-tgate"));
    const gateTopLimit = Math.max(-38, hostPlat.y - 680);
    let prevGateTop = hostPlat.y - 92;
    let gateIdx = 0;
    for (let gy = hostPlat.y - 92 - 56; gy >= gateTopLimit; gy -= 58, gateIdx += 1) {
      if (
        boxOverlapsAnyPlatform(gateX, gy, gateW, 56, nonGatePlats, 4, 4) ||
        boxOverlapsAnyUpdraft(gateX, gy, gateW, 56, updrafts, 4, 4)
      ) {
        break;
      }
      platforms.push({
        id: `a${index}-tgate${gateIdx}`,
        x: gateX,
        y: gy,
        w: gateW,
        h: 56,
        kind: "solid",
      });
      prevGateTop = gy;
    }
    if (prevGateTop - 2 - gateTopLimit >= 44) {
      const remH = Math.min(56, prevGateTop - 2 - gateTopLimit);
      const remY = prevGateTop - 2 - remH;
      if (
        !boxOverlapsAnyPlatform(gateX, remY, gateW, remH, nonGatePlats, 4, 4) &&
        !boxOverlapsAnyUpdraft(gateX, remY, gateW, remH, updrafts, 4, 4)
      ) {
        platforms.push({
          id: `a${index}-tgate${gateIdx}`,
          x: gateX,
          y: remY,
          w: gateW,
          h: remH,
          kind: "solid",
        });
      }
    }
    platforms.push({
      id: `a${index}-talc1`,
      x: farX,
      y: hostPlat.y,
      w: farDeckW,
      h: 22,
      kind: "solid",
    });
    if (actBp.hasChests !== false) {
      chests.push({
        id: `a${index}-tch1`,
        x: farX + Math.round(farDeckW / 2),
        y: hostPlat.y,
        reward: rng() < 0.5 ? "shield" : "heart",
      });
    }
  }

  // Place optional ?-block wing AFTER all steps, updrafts & Variant 4 drawbridge so it NEVER clips or bypasses!
  const wingW = 145;
  let qblockWingPlaced = false;
  const qblockFloorOrder = variant === 4 ? [9] : isMandatoryParkour ? [5, 1, 8] : [3, 5, 1];
  for (const sIdx of qblockFloorOrder) {
    if (qblockWingPlaced) break;
    const host = stepPlatforms[sIdx];
    if (!host || host.kind !== "solid") continue;
    const rightWingX = host.x + host.w + 95;
    const leftWingX = host.x - wingW - 95;
    const sideCandidates =
      host.x + host.w / 2 < worldWidth / 2
        ? [rightWingX, leftWingX]
        : [leftWingX, rightWingX];
    for (const wx of sideCandidates) {
      if (wx < 48 || wx + wingW > worldWidth - 48) continue;
      const wy = host.y - 12;
      const qx = wx + Math.round((wingW - 46) / 2);
      const qy = host.y - 114;
      const wingClear =
        !boxOverlapsAnyPlatform(wx, wy, wingW, 22, platforms, 18, 16) &&
        !boxOverlapsAnyUpdraft(wx, wy, wingW, 22, updrafts, 18, 18);
      const qbClear =
        !boxOverlapsAnyPlatform(qx, qy, 46, 36, platforms, 20, 18) &&
        !boxOverlapsAnyUpdraft(qx, qy, 46, 36, updrafts, 18, 18);
      if (wingClear && qbClear) {
        platforms.push({
          id: `a${index}-tw${sIdx}`,
          x: wx,
          y: wy,
          w: wingW,
          h: 22,
          kind: "solid",
        });
        platforms.push({
          id: `a${index}-tqb1`,
          x: qx,
          y: qy,
          w: 46,
          h: 36,
          kind: "qblock",
          qReward: "shield",
        });
        qblockWingPlaced = true;
        break;
      }
    }
  }

  // Add 1-2 tall wall-jump express columns across ALL 5 tower variants (kept clear of Variant 4 drawbridge s=6..7!)
  const wallFloorPairs: Array<{ sIdx: number; h: number }> =
    variant === 4
      ? [
          { sIdx: 2, h: 175 },
          { sIdx: 10, h: 185 },
        ]
      : isMandatoryParkour
        ? [
            { sIdx: 8, h: 175 },
            { sIdx: 10, h: 185 },
          ]
        : [
            { sIdx: 3, h: 175 },
            { sIdx: 9, h: 185 },
          ];
  wallFloorPairs.forEach((wf, wi) => {
    const host = stepPlatforms[wf.sIdx];
    if (!host) return;
    const wallW = 44;
    const wallY = Math.max(150, host.y - wf.h + 48);
    const leftX = host.x - wallW - 76;
    const rightX = host.x + host.w + 76;
    const candidates =
      host.x + host.w / 2 < worldWidth / 2 ? [leftX, rightX] : [rightX, leftX];
    // Also check outer tower lane edges so there is always a clean parkour wall
    candidates.push(startLeft ? 32 : worldWidth - 76, startLeft ? worldWidth - 76 : 32);
    for (const wx of candidates) {
      if (wx < 24 || wx + wallW > worldWidth - 24) continue;
      if (
        !boxOverlapsAnyPlatform(wx, wallY, wallW, wf.h, platforms, 16, 12) &&
        !boxOverlapsAnyUpdraft(wx, wallY, wallW, wf.h, updrafts, 16, 12)
      ) {
        platforms.push({
          id: `a${index}-twall${wi}`,
          x: wx,
          y: wallY,
          w: wallW,
          h: wf.h,
          kind: "solid",
        });
        break;
      }
    }
  });

  if (actBp.hasBreakables !== false) {
    platforms.push(
      { id: `a${index}-tcr1`, x: cratePlat.x + 28, y: cratePlat.y - 36, w: 36, h: 36, kind: "breakable", qReward: "coins" },
      { id: `a${index}-tcr2`, x: cratePlat.x + 68, y: cratePlat.y - 36, w: 36, h: 36, kind: "breakable", qReward: "boost" }
    );
  }

  if (actBp.hasTraps !== false && difficulty !== "easy") {
    if (actBp.biome === "space" || actBp.biome === "underwater") {
      traps.push({
        id: `a${index}-ttr1`,
        kind: "cannon",
        x: trapPlat.x + trapPlat.w - 30,
        y: trapPlat.y,
        dir: -1,
        period: difficulty === "hard" ? 2.7 : 3.3,
        phase: 0,
      });
    } else {
      traps.push({
        id: `a${index}-ttr1`,
        kind: "pendulum",
        x: trapPlat.x + Math.round(trapPlat.w * 0.5),
        y: Math.max(60, trapPlat.y - 102),
        length: 74,
        swingAngle: 0.65,
        period: difficulty === "hard" ? 2.6 : 3.2,
        phase: 0.5,
      });
    }
  }

  const keyCandidates = [0.5, 0.25, 0.75].map((r) => Math.round(keyPlat.x + keyPlat.w * r));
  const safeKeyX =
    keyCandidates.find(
      (kx) =>
        !updrafts.some(
          (up) =>
            kx >= up.x - 24 &&
            kx <= up.x + up.w + 24 &&
            keyPlat.y - 42 >= up.y - 24 &&
            keyPlat.y - 42 <= up.y + up.h + 24
        )
    ) ?? keyCandidates[0]!;

  const keys: StickerKey[] = [
    { id: `a${index}-tk1`, x: safeKeyX, y: keyPlat.y - 42 },
  ];

  const spawnX = startLeft ? 95 : worldWidth - 135;
  const spawnY = baseY - 60;
  const goalX = topX + Math.round(topW * 0.56);
  const goalY = topY - 64;

  const pickTowerCp = (
    preferred: StickerPlatform,
    backups: StickerPlatform[],
    id: string
  ): { id: string; x: number; y: number } => {
    for (const host of [preferred, ...backups]) {
      const safeX = tryPickSafeCheckpointX(host, [], platforms, switches, chests, traps, updrafts);
      if (safeX !== null) {
        return { id, x: safeX, y: host.y };
      }
    }
    return {
      id,
      x: pickSafeCheckpointX(preferred, [], platforms, switches, chests, traps, updrafts),
      y: preferred.y,
    };
  };

  const checkpoints = [
    pickTowerCp(midPlat1, [stepPlatforms[5]!, stepPlatforms[3]!], `a${index}-tcp1`),
    pickTowerCp(
      midPlat2.kind === "solid" ? midPlat2 : stepPlatforms[10]!,
      [stepPlatforms[10]!, stepPlatforms[11]!, stepPlatforms[8]!],
      `a${index}-tcp2`
    ),
  ];

  sanitizeActGeometry({
    platforms,
    updrafts,
    checkpoints,
    spawn: { x: spawnX, y: spawnY },
    goal: { x: goalX, y: goalY },
    worldWidth,
  });

  const enemies = placeEnemiesCleanly({
    actIndex: index,
    platforms,
    spawnX,
    spawnY,
    goalX,
    goalY,
    worldWidth,
    worldHeight,
    enemyCount: Math.min(actBp.enemyCount, 4),
    difficulty,
    behavior: actBp.enemyBehavior,
    secondaryBehavior: actBp.secondaryEnemyBehavior,
    checkpoints,
    switches,
    chests,
    traps,
    hazards: [],
    updrafts,
    rng,
  });

  const items = collectCleanItems(
    index,
    platforms,
    [],
    { x: spawnX, y: spawnY },
    { x: goalX, y: goalY },
    Math.max(8, Math.min(actBp.itemCount + 2, 14)),
    keys,
    checkpoints,
    switches,
    chests,
    traps,
    updrafts,
    enemies
  );

  const twist = actBp.twist ?? "classic";
  return {
    index,
    title: actBp.title,
    introLine: actBp.introLine,
    archetype: "tower",
    biome: actBp.biome,
    twist,
    storyBubble: (actBp.storyBubble ?? actBp.introLine).slice(0, 88),
    ...(actBp.meteors ? { meteors: true } : {}),
    ...(twist === "floor_is_lava"
      ? { lavaSpeed: difficulty === "easy" ? 16 : difficulty === "hard" ? 28 : 21 }
      : {}),
    ...pal,
    worldWidth,
    worldHeight,
    spawn: { x: spawnX, y: spawnY },
    goal: { x: goalX, y: goalY },
    platforms,
    hazards: [],
    enemies,
    items,
    checkpoints,
    updrafts,
    keys,
    ...(switches.length > 0 ? { switches } : {}),
    ...(chests.length > 0 ? { chests } : {}),
    ...(traps.length > 0 ? { traps } : {}),
  };
}

function inferDefaultAmbient(biome: StickerBiome, twist: StickerTwist): StickerAmbient {
  if (twist === "floor_is_lava") return "volcano";
  if (twist === "dark_lantern") return "night";
  if (twist === "low_gravity" || biome === "space") return "space";
  if (biome === "underwater") return "ocean";
  if (biome === "candy") return "candy";
  if (twist === "boss_rush") return "boss";
  return "adventure";
}

function buildBossAct(
  index: 0 | 1 | 2,
  actBp: StickerActBlueprint,
  difficulty: "easy" | "normal" | "hard",
  fallbackBossName: string,
  rng: () => number,
  seed: number
): StickerActDef {
  const pal = resolveActPalette(actBp);
  const worldWidth = 1120;
  const worldHeight = 480;
  const groundY = 420;
  const hp = difficulty === "easy" ? 6 : difficulty === "hard" ? 10 : 8;

  const biomeBias = actBp.biome.charCodeAt(0) + actBp.biome.length;
  const arenaVariant = Math.abs(seed + biomeBias + index) % 5;
  const platforms: StickerPlatform[] = [];
  const hazards: StickerHazard[] = [];
  const updrafts: StickerUpdraft[] = [];

  if (arenaVariant === 1) {
    // 3 solid islands with narrow canyon gaps + bounce bridges (no vertical wall pillars)
    platforms.push(
      { id: `a${index}-i1`, x: 0, y: groundY, w: 320, h: 60, kind: "solid" },
      { id: `a${index}-i2`, x: 375, y: groundY, w: 340, h: 60, kind: "solid" },
      { id: `a${index}-i3`, x: 770, y: groundY, w: 350, h: 60, kind: "solid" },
      { id: `a${index}-ml`, x: 205, y: 310, w: 155, h: 22, kind: "solid" },
      { id: `a${index}-mr`, x: 640, y: 310, w: 155, h: 22, kind: "solid" },
      { id: `a${index}-b1`, x: 245, y: groundY - 16, w: 58, h: 16, kind: "bounce" },
      { id: `a${index}-b2`, x: 790, y: groundY - 16, w: 58, h: 16, kind: "bounce" }
    );
    hazards.push(
      { x: 324, y: 454, w: 48, h: 26 },
      { x: 719, y: 454, w: 48, h: 26 }
    );
  } else if (arenaVariant === 2) {
    // Updraft twin-ledges for smooth aerial boss stomps (kept far away from spawn & checkpoint!)
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-ul`, x: 145, y: 310, w: 170, h: 22, kind: "solid" },
      { id: `a${index}-ur`, x: 685, y: 310, w: 170, h: 22, kind: "solid" },
      { id: `a${index}-uc`, x: 430, y: 214, w: 160, h: 22, kind: "solid" }
    );
    updrafts.push(
      { id: `a${index}-u1`, x: 336, y: 175, w: 72, h: 235, power: 1480 },
      { id: `a${index}-u2`, x: 882, y: 175, w: 72, h: 235, power: 1480 }
    );
  } else if (arenaVariant === 3) {
    // Moving decks arena + central bounce pad for aerial dive-stomps (no vertical wall pillars)
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-md1`, x: 200, y: 310, w: 150, h: 22, kind: "moving", moveAxis: "x", moveRange: 48, moveSpeed: 58 },
      { id: `a${index}-md2`, x: 660, y: 256, w: 150, h: 22, kind: "moving", moveAxis: "y", moveRange: 34, moveSpeed: 52 },
      { id: `a${index}-mb`, x: 480, y: groundY - 16, w: 62, h: 16, kind: "bounce" }
    );
  } else if (arenaVariant === 4) {
    // Sky terraces with clean elevated ?-block above right terrace (far away from spawn/checkpoint!)
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-tl`, x: 130, y: 310, w: 165, h: 22, kind: "solid" },
      { id: `a${index}-tc`, x: 425, y: 214, w: 170, h: 22, kind: "solid" },
      { id: `a${index}-tr`, x: 700, y: 310, w: 165, h: 22, kind: "solid" },
      { id: `a${index}-qb1`, x: 758, y: 204, w: 46, h: 36, kind: "qblock", qReward: "heart" }
    );
  } else {
    // Variant 0: Classic wide stair arena + 2 side bounces
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-bl`, x: 120, y: 310, w: 160, h: 22, kind: "solid" },
      { id: `a${index}-bm`, x: 420, y: 214, w: 180, h: 22, kind: "solid" },
      { id: `a${index}-br`, x: 705, y: 310, w: 160, h: 22, kind: "solid" },
      { id: `a${index}-bb1`, x: 310, y: groundY - 16, w: 58, h: 16, kind: "bounce" },
      { id: `a${index}-bb2`, x: 642, y: groundY - 16, w: 58, h: 16, kind: "bounce" }
    );
  }

  const spawn = { x: 70, y: groundY - 60 };
  const goal = { x: 1010, y: groundY - 64 };
  const checkpoints: Array<{ id: string; x: number; y: number }> = [];

  sanitizeActGeometry({
    platforms,
    updrafts,
    checkpoints,
    spawn,
    goal,
    worldWidth,
  });

  return {
    index,
    title: actBp.title,
    introLine: actBp.introLine,
    archetype: "boss",
    biome: actBp.biome,
    twist: actBp.twist ?? "boss_rush",
    storyBubble: (actBp.storyBubble ?? actBp.introLine).slice(0, 88),
    ...(actBp.meteors ? { meteors: true } : {}),
    ...pal,
    worldWidth,
    worldHeight,
    spawn,
    goal,
    platforms,
    hazards,
    enemies: [],
    items: [],
    checkpoints,
    ...(updrafts.length > 0 ? { updrafts } : {}),
    boss: {
      name: (actBp.bossName?.trim() || `Босс ${fallbackBossName}`).slice(0, 40),
      x: 720,
      y: groundY - 78,
      w: 78,
      h: 78,
      hp,
      pattern:
        actBp.bossPattern ??
        STICKER_BOSS_PATTERNS[Math.floor(rng() * STICKER_BOSS_PATTERNS.length)]!,
    },
  };
}

/**
 * Builds a complete 3-act StickerGameDef deterministically from an LLM blueprint,
 * pre-generated sticker SVGs, and a numeric seed.
 */
export function buildStickerPlatformer(
  blueprint: StickerPlatformerBlueprint,
  sprites: StickerSprites,
  seed = 12345
): StickerGameDef {
  const rng = createRng(seed);
  const diff = blueprint.difficulty ?? "normal";
  const hasBounce = blueprint.acts.some((a) => a.twist === "trampoline_chaos");

  const speed = blueprint.speed ?? (diff === "easy" ? 255 : diff === "hard" ? 280 : 265);
  const jumpPower = blueprint.jumpPower ?? (hasBounce ? 605 : diff === "easy" ? 575 : 562);
  const gravity = blueprint.gravity ?? (diff === "easy" ? 1240 : 1280);
  const lives = diff === "easy" ? 4 : 3;
  const phys: ResolvedPhysics = { speed, jumpPower, gravity };

  const acts = blueprint.acts.slice(0, 3).map((actBp, rawIdx) => {
    const idx = rawIdx as 0 | 1 | 2;
    const effectiveArch: StickerActBlueprint["archetype"] =
      actBp.archetype === "boss" && idx === 2
        ? "boss"
        : actBp.twist === "floor_is_lava"
          ? "tower"
          : actBp.twist === "speed_chase"
            ? "run"
            : actBp.twist === "boss_rush" && idx === 2
              ? "boss"
              : actBp.archetype;

    switch (effectiveArch) {
      case "tower":
        return buildTowerAct(idx, { ...actBp, archetype: "tower" }, diff, phys, rng, seed);
      case "obby":
        return buildModularRunOrObbyAct(idx, "obby", { ...actBp, archetype: "obby" }, diff, phys, rng, seed);
      case "boss":
        return buildBossAct(idx, { ...actBp, archetype: "boss" }, diff, blueprint.enemyName, rng, seed);
      case "run":
      default:
        return buildModularRunOrObbyAct(idx, "run", { ...actBp, archetype: "run" }, diff, phys, rng, seed);
    }
  });

  const primaryTwist: StickerTwist = acts.find((a) => a.twist && a.twist !== "classic")?.twist ?? "classic";
  const ambient: StickerAmbient =
    blueprint.ambient ?? inferDefaultAmbient(acts[0]!.biome, primaryTwist);

  return {
    version: 2,
    heroName: blueprint.heroName.slice(0, 40),
    ability: blueprint.ability,
    speed,
    jumpPower,
    gravity,
    ...(blueprint.heroScale ? { heroScale: blueprint.heroScale } : {}),
    levelSeed: seed,
    twist: primaryTwist,
    ambient,
    lives,
    victoryLine: blueprint.victoryLine.slice(0, 110),
    sprites,
    acts,
  };
}
