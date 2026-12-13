import type {
  StickerActBlueprint,
  StickerActDef,
  StickerAmbient,
  StickerBiome,
  StickerChest,
  StickerEnemy,
  StickerEnemyBehavior,
  StickerGameDef,
  StickerHazard,
  StickerItem,
  StickerKey,
  StickerPlatform,
  StickerPlatformerBlueprint,
  StickerSprites,
  StickerSwitch,
  StickerTrap,
  StickerTwist,
  StickerUpdraft,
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

    for (const host of shuffled) {
      if (enemies.length >= enemyCount) break;
      const minLeft = host.x + 10;
      const maxLeft = host.x + host.w - w - 10;
      if (maxLeft <= minLeft + 16) continue;
      const centerX = Math.floor((minLeft + maxLeft) / 2);
      const maxSafeRange = Math.max(12, Math.floor((maxLeft - minLeft) / 2));
      const range = Math.min(68, maxSafeRange);

      const useAlt =
        Boolean(altBehavior && altBehavior !== "fly" && enemies.length === enemyCount - 1 && enemyCount >= 3);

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

function pickSafeCheckpointX(
  plat: StickerPlatform,
  hazards: StickerHazard[],
  platforms: StickerPlatform[],
  switches: StickerSwitch[] = [],
  chests: StickerChest[] = [],
  traps: StickerTrap[] = [],
  updrafts: StickerUpdraft[] = []
): number {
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
    candidates[0]!
  );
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
  | "spike_rhythm_deck";

function getBiomePreferredChunks(biome: StickerBiome): ChunkKind[] {
  switch (biome) {
    case "underwater":
      return ["bubble_ascent", "wind_bridge", "cannon_alley", "switch_bridge_gap", "moving_ferry"];
    case "candy":
      return ["bounce_canyon", "double_bounce_sky", "sky_fork_chest", "pendulum_gauntlet", "crate_vault_run"];
    case "space":
      return ["moving_ferry", "elevator_lift", "cannon_alley", "sky_fork_chest", "pendulum_corridor"];
    case "snow":
      return ["ice_slalom", "speed_ramp", "spike_rhythm_deck", "switch_bridge_gap", "zig_stairs"];
    case "castle":
      return ["pillar_hops", "crumble_dash", "spike_rhythm_deck", "treasure_vault", "crate_vault_run"];
    case "desert":
      return ["pillar_hops", "spike_bridge_rush", "spike_rhythm_deck", "switch_bridge_gap", "speed_ramp"];
    case "forest":
      return ["meadow_steps", "sky_fork_chest", "pendulum_gauntlet", "switch_bridge_gap", "treasure_vault"];
    case "sky":
    default:
      return ["qblock_plaza", "double_bounce_sky", "sky_fork_chest", "pendulum_gauntlet", "wind_bridge"];
  }
}

function buildModularRunOrObbyAct(
  index: 0 | 1 | 2,
  archetype: "run" | "obby",
  actBp: StickerActBlueprint,
  difficulty: "easy" | "normal" | "hard",
  phys: ResolvedPhysics,
  rng: () => number
): StickerActDef {
  const pal = resolveActPalette(actBp);
  const worldHeight = 640;
  const groundY = archetype === "obby" ? 545 : 560;
  const isObby = archetype === "obby";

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
  ];

  const chunkCount = 7 + (index % 2);
  let prevChunk: ChunkKind | null = null;
  let prevWasPoi = false;
  let keyPlaced = false;
  let switchChunksUsed = 0;
  let crateChunksUsed = 0;
  let trapChunksUsed = 0;
  const biomePreferred = getBiomePreferredChunks(actBp.biome);
  const allowSwitches = actBp.hasSwitches !== false;
  const allowBreakables = actBp.hasBreakables !== false;
  const allowChests = actBp.hasChests !== false;
  const allowTraps = actBp.hasTraps !== false;

  const BREATHER_CHUNKS: ChunkKind[] = [
    "meadow_steps",
    "pillar_hops",
    "zig_stairs",
    "split_route",
    "moving_ferry",
    "crumble_dash",
    "speed_ramp",
    "ice_slalom",
    "elevator_lift",
    "bounce_canyon",
    "double_bounce_sky",
    "wind_bridge",
    "bubble_ascent",
  ];
  const POI_CHUNKS: ChunkKind[] = [
    "switch_bridge_gap",
    "crate_vault_run",
    "sky_fork_chest",
    "treasure_vault",
    "qblock_plaza",
    "qblock_gauntlet",
    "pendulum_gauntlet",
    "cannon_alley",
    "spike_rhythm_deck",
    "spike_bridge_rush",
  ];

  for (let c = 0; c < chunkCount && curX < 4400; c += 1) {
    let pool = allChunks.filter((k) => k !== prevChunk);
    if (!actBp.hasBounce) {
      pool = pool.filter(
        (k) => k !== "bounce_canyon" && k !== "double_bounce_sky" && k !== "sky_fork_chest"
      );
    }
    if (!actBp.hasMoving) {
      pool = pool.filter(
        (k) => k !== "moving_ferry" && k !== "elevator_lift" && k !== "pendulum_corridor"
      );
    }
    if (!actBp.hasCrumbling) {
      pool = pool.filter((k) => k !== "crumble_dash");
    }
    if (!allowSwitches || switchChunksUsed >= 1) {
      pool = pool.filter((k) => k !== "switch_bridge_gap");
    }
    if (!allowBreakables || crateChunksUsed >= 1) {
      pool = pool.filter((k) => k !== "crate_vault_run");
    }
    if (!allowChests || chests.length >= 2) {
      pool = pool.filter((k) => k !== "sky_fork_chest");
    }
    if (!allowTraps || trapChunksUsed >= 2) {
      pool = pool.filter(
        (k) => k !== "pendulum_gauntlet" && k !== "cannon_alley" && k !== "spike_rhythm_deck"
      );
    }
    if (pool.length === 0) {
      pool = ["meadow_steps", "pillar_hops", "zig_stairs", "speed_ramp"];
    }

    // Spread-out Pacing Director: alternate calm traversal breathers and POIs (never 2 POIs in a row)
    let kind: ChunkKind;
    if (c === 0) {
      const openers = pool.filter((k) =>
        ["meadow_steps", "qblock_plaza"].includes(k)
      );
      kind =
        openers.length > 0
          ? openers[Math.floor(rng() * openers.length)]!
          : pool[0]!;
    } else if (c === 1) {
      const forks = pool.filter((k) =>
        ["switch_bridge_gap", "sky_fork_chest", "crate_vault_run", "treasure_vault"].includes(k)
      );
      kind =
        forks.length > 0
          ? forks[Math.floor(rng() * forks.length)]!
          : pool[Math.floor(rng() * pool.length)]!;
    } else if (c === 2 || c === Math.max(4, chunkCount - 2)) {
      const breathers = pool.filter((k) =>
        ["meadow_steps", "pillar_hops", "zig_stairs", "moving_ferry", "bounce_canyon", "wind_bridge"].includes(k)
      );
      kind =
        breathers.length > 0
          ? breathers[Math.floor(rng() * breathers.length)]!
          : pool[Math.floor(rng() * pool.length)]!;
    } else if (c === chunkCount - 1) {
      const climax = pool.filter((k) =>
        prevWasPoi
          ? ["speed_ramp", "bounce_canyon", "double_bounce_sky", "wind_bridge"].includes(k)
          : ["speed_ramp", "bounce_canyon", "double_bounce_sky", "wind_bridge", "sky_fork_chest"].includes(k)
      );
      kind =
        climax.length > 0
          ? climax[Math.floor(rng() * climax.length)]!
          : pool[Math.floor(rng() * pool.length)]!;
    } else {
      const candidates = prevWasPoi
        ? pool.filter((k) => BREATHER_CHUNKS.includes(k))
        : pool;
      const effectivePool = candidates.length > 0 ? candidates : pool;
      const preferredInPool = effectivePool.filter((k) => biomePreferred.includes(k));
      if (preferredInPool.length > 0 && rng() < 0.65) {
        kind = preferredInPool[Math.floor(rng() * preferredInPool.length)]!;
      } else {
        kind = effectivePool[Math.floor(rng() * effectivePool.length)]!;
      }
    }
    prevChunk = kind;
    prevWasPoi = POI_CHUNKS.includes(kind);
    if (kind === "switch_bridge_gap") switchChunksUsed += 1;
    if (kind === "crate_vault_run") crateChunksUsed += 1;
    if (kind === "pendulum_gauntlet" || kind === "cannon_alley" || kind === "spike_rhythm_deck") {
      trapChunksUsed += 1;
    }

    const uid = `a${index}-c${c}`;
    const safeEntryY = clamp(lastY - Math.floor(rng() * 34), 340, groundY);
    let mainExitPlat: StickerPlatform;

    if (kind === "qblock_plaza") {
      const segW = 330;
      const yBase = isObby ? safeEntryY : groundY;
      mainExitPlat = { id: `${uid}-g`, x: curX + 65, y: yBase, w: segW, h: isObby ? 26 : 70, kind: "solid" };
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
        x: curX + 225,
        y: yHigh - 20,
        w: 78,
        h: Math.max(120, yLow - yHigh + 85),
        power: 1520,
      });
      platforms.push({ id: `${uid}-sky`, x: curX + 315, y: yHigh, w: 175, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-out`, x: curX + 545, y: clamp(yHigh + 75, 270, groundY), w: 165, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      if ((isObby || index === 1) && !keyPlaced) {
        keys.push({ id: `${uid}-k`, x: curX + 400, y: yHigh - 42 });
        keyPlaced = true;
      }
      curX += 710;
      lastY = mainExitPlat.y;
    } else if (kind === "meadow_steps") {
      const segW = 310 + Math.floor(rng() * 70);
      if (!isObby) {
        mainExitPlat = { id: `${uid}-g`, x: curX + 85, y: groundY, w: segW, h: 70, kind: "solid" };
        platforms.push(mainExitPlat);
        platforms.push({ id: `${uid}-top`, x: curX + 165, y: groundY - 82, w: 150, h: 22, kind: "solid" });
        curX += 85 + segW;
        lastY = groundY;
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
      const yPlat = clamp(lastY - 35, 260, 365);
      platforms.push({ id: `${uid}-l`, x: curX + 60, y: yPlat, w: 130, h: 22, kind: "solid" });
      platforms.push({
        id: `${uid}-mov`,
        x: curX + 250,
        y: yPlat - 10,
        w: 145,
        h: 22,
        kind: "moving",
        moveAxis: "x",
        moveRange: 55,
        moveSpeed: 62,
      });
      mainExitPlat = { id: `${uid}-r`, x: curX + 465, y: yPlat, w: 165, h: 24, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 630;
      lastY = yPlat;
    } else if (kind === "crumble_dash") {
      const y1 = safeEntryY;
      const y2 = clamp(y1 - 35, 250, 355);
      const y3 = clamp(y2 + 25, 265, groundY - 25);
      platforms.push({ id: `${uid}-cr1`, x: curX + 85, y: y1, w: 130, h: 22, kind: "crumbling" });
      platforms.push({ id: `${uid}-cr2`, x: curX + 305, y: y2, w: 130, h: 22, kind: "crumbling" });
      mainExitPlat = { id: `${uid}-land`, x: curX + 525, y: y3, w: 165, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 690;
      lastY = y3;
    } else if (kind === "split_route") {
      const botW = 360;
      const yBot = isObby ? safeEntryY : groundY;
      mainExitPlat = { id: `${uid}-bot`, x: curX + 85, y: yBot, w: botW, h: isObby ? 28 : 70, kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-u1`, x: curX + 125, y: yBot - 78, w: 125, h: 22, kind: "solid" });
      platforms.push({ id: `${uid}-u2`, x: curX + 295, y: yBot - 148, w: 135, h: 22, kind: "solid" });
      if (difficulty !== "easy" && !isObby) {
        hazards.push({ x: curX + 245, y: yBot - 18, w: 54, h: 18 });
      }
      curX += 85 + botW;
      lastY = yBot;
    } else if (kind === "pillar_hops") {
      const y1 = clamp(lastY - 30, 270, 385);
      const y2 = clamp(y1 - 45, 225, 345);
      const y3 = clamp(y2 + 25, 255, 370);
      platforms.push({ id: `${uid}-ph1`, x: curX + 85, y: y1, w: 120, h: 105, kind: "solid" });
      platforms.push({ id: `${uid}-ph2`, x: curX + 295, y: y2, w: 120, h: 140, kind: "solid" });
      mainExitPlat = { id: `${uid}-ph3`, x: curX + 505, y: y3, w: 165, h: 125, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 670;
      lastY = y3;
    } else if (kind === "elevator_lift") {
      const yIn = clamp(lastY - 30, 290, 380);
      const yOut = clamp(yIn - 85, 220, 310);
      platforms.push({ id: `${uid}-entry`, x: curX + 85, y: yIn, w: 135, h: 24, kind: "solid" });
      platforms.push({
        id: `${uid}-elev`,
        x: curX + 295,
        y: Math.round((yIn + yOut) / 2),
        w: 135,
        h: 22,
        kind: "moving",
        moveAxis: "y",
        moveRange: 48,
        moveSpeed: 55,
      });
      mainExitPlat = { id: `${uid}-exit`, x: curX + 505, y: yOut, w: 170, h: 24, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 675;
      lastY = yOut;
    } else if (kind === "zig_stairs") {
      const y1 = clamp(lastY - 52, 250, 380);
      const y2 = clamp(y1 - 52, 195, 330);
      const y3 = clamp(y2 + 65, 270, groundY - 25);
      platforms.push({ id: `${uid}-z1`, x: curX + 85, y: y1, w: 135, h: 22, kind: "solid" });
      platforms.push({ id: `${uid}-z2`, x: curX + 305, y: y2, w: 135, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-z3`, x: curX + 525, y: y3, w: 170, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 695;
      lastY = y3;
    } else if (kind === "double_bounce_sky") {
      const y1 = safeEntryY;
      const yPeak = clamp(y1 - 140, 165, 280);
      const yOut = clamp(y1 - 40, 250, groundY);
      platforms.push({ id: `${uid}-db1`, x: curX + 60, y: y1, w: 135, h: 24, kind: "solid" });
      platforms.push({ id: `${uid}-b1`, x: curX + 95, y: y1 - 16, w: 62, h: 16, kind: "bounce" });
      platforms.push({ id: `${uid}-sky`, x: curX + 235, y: yPeak, w: 145, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-out`, x: curX + 435, y: yOut, w: 175, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 610;
      lastY = yOut;
    } else if (kind === "pendulum_corridor") {
      const yMid = clamp(lastY - 35, 260, 360);
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: yMid, w: 130, h: 24, kind: "solid" });
      platforms.push({
        id: `${uid}-mx`,
        x: curX + 245,
        y: yMid - 12,
        w: 130,
        h: 22,
        kind: "moving",
        moveAxis: "x",
        moveRange: 45,
        moveSpeed: 58,
      });
      platforms.push({
        id: `${uid}-my`,
        x: curX + 430,
        y: yMid - 28,
        w: 130,
        h: 22,
        kind: "moving",
        moveAxis: "y",
        moveRange: 38,
        moveSpeed: 52,
      });
      mainExitPlat = { id: `${uid}-out`, x: curX + 615, y: yMid, w: 165, h: 24, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 780;
      lastY = yMid;
    } else if (kind === "qblock_gauntlet") {
      const yBase = isObby ? safeEntryY : groundY;
      mainExitPlat = { id: `${uid}-g`, x: curX + 65, y: yBase, w: 380, h: isObby ? 28 : 70, kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-qb1`, x: curX + 125, y: yBase - 102, w: 46, h: 36, kind: "qblock", qReward: "coins" });
      platforms.push({ id: `${uid}-qb2`, x: curX + 225, y: yBase - 102, w: 46, h: 36, kind: "qblock", qReward: "shield" });
      platforms.push({ id: `${uid}-qb3`, x: curX + 325, y: yBase - 102, w: 46, h: 36, kind: "qblock", qReward: "heart" });
      curX += 445;
      lastY = yBase;
    } else if (kind === "ice_slalom") {
      const y1 = safeEntryY;
      const y2 = clamp(y1 - 30, 250, groundY - 20);
      const y3 = clamp(y2 + 25, 265, groundY);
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
        x: curX + 215,
        y: yHigh - 10,
        w: 76,
        h: Math.max(120, yLow - yHigh + 80),
        power: 1500,
      });
      platforms.push({ id: `${uid}-mid`, x: curX + 305, y: yHigh, w: 145, h: 22, kind: "solid" });
      updrafts.push({
        id: `${uid}-up2`,
        x: curX + 460,
        y: yHigh - 30,
        w: 76,
        h: 150,
        power: 1480,
      });
      mainExitPlat = { id: `${uid}-out`, x: curX + 550, y: clamp(yHigh + 45, 235, groundY), w: 175, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 725;
      lastY = mainExitPlat.y;
    } else if (kind === "treasure_vault") {
      const yBot = isObby ? safeEntryY : groundY;
      mainExitPlat = { id: `${uid}-bot`, x: curX + 65, y: yBot, w: 335, h: isObby ? 26 : 70, kind: "solid" };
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
      const y1 = safeEntryY;
      const yOut = y1;
      const trig = `${uid}-br`;
      platforms.push({ id: `${uid}-in`, x: curX + 75, y: y1, w: 165, h: 24, kind: "solid" });
      switches.push({ id: `${uid}-sw`, x: curX + 185, y: y1, targetId: trig });
      platforms.push({ id: `${uid}-bridge`, x: curX + 245, y: y1, w: 155, h: 22, kind: "bridge", triggerId: trig });
      mainExitPlat = { id: `${uid}-out`, x: curX + 405, y: yOut, w: 185, h: 24, kind: "solid" };
      platforms.push(mainExitPlat);
      if (allowChests && chests.length < 2) {
        platforms.push({ id: `${uid}-top`, x: curX + 255, y: y1 - 125, w: 135, h: 22, kind: "solid" });
        chests.push({
          id: `${uid}-ch`,
          x: curX + 322,
          y: y1 - 125,
          reward: rng() < 0.5 ? "shield" : "boost",
        });
      }
      curX += 590;
      lastY = yOut;
    } else if (kind === "crate_vault_run") {
      const yBase = isObby ? safeEntryY : groundY;
      mainExitPlat = { id: `${uid}-g`, x: curX + 60, y: yBase, w: 380, h: isObby ? 26 : 80, kind: "solid" };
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
      const yBot = isObby ? safeEntryY : groundY;
      const yMid = clamp(yBot - 115, 220, yBot - 90);
      const ySky = clamp(yBot - 210, 145, yMid - 80);
      mainExitPlat = { id: `${uid}-bot`, x: curX + 60, y: yBot, w: 420, h: isObby ? 26 : 80, kind: "solid" };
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
      const y1 = safeEntryY;
      const y2 = clamp(y1 - 24, 340, groundY);
      const isCpChunk = c === 1 || c === Math.max(3, chunkCount - 2);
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
      const y1 = safeEntryY;
      const y2 = clamp(y1 - 45, 320, groundY - 30);
      const isCpChunk = c === 1 || c === Math.max(3, chunkCount - 2);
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
      const yBase = isObby ? safeEntryY : groundY;
      mainExitPlat = { id: `${uid}-g`, x: curX + 60, y: yBase, w: 410, h: isObby ? 26 : 80, kind: "solid" };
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
    } else {
      // spike_bridge_rush
      const yBase = isObby ? safeEntryY : groundY;
      platforms.push({ id: `${uid}-in`, x: curX + 60, y: yBase, w: 185, h: isObby ? 26 : 70, kind: "solid" });
      platforms.push({ id: `${uid}-b`, x: curX + 115, y: yBase - 14, w: 80, h: 14, kind: "boost" });
      platforms.push({ id: `${uid}-mid`, x: curX + 300, y: clamp(yBase - 42, 230, groundY - 25), w: 120, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-out`, x: curX + 475, y: yBase, w: 185, h: isObby ? 26 : 70, kind: "solid" };
      platforms.push(mainExitPlat);
      if (difficulty !== "easy") {
        hazards.push({ x: curX + 530, y: yBase - 18, w: 46, h: 18 });
      }
      curX += 660;
      lastY = yBase;
    }

    if (c === 2 || c === Math.max(4, chunkCount - 2)) {
      protectedPlatformIds.add(mainExitPlat.id);
      checkpoints.push({
        id: `a${index}-cp${checkpoints.length + 1}`,
        x: pickSafeCheckpointX(mainExitPlat, hazards, platforms, switches, chests, traps, updrafts),
        y: mainExitPlat.y,
      });
    }
  }

  // Final finish plateau (always at comfortable reachable height)
  const finishX = curX + 70;
  const finishY = clamp(lastY + 15, 360, groundY);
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

  const isPlatformClearForTwist = (p: StickerPlatform): boolean => {
    if (p.kind !== "solid" || protectedPlatformIds.has(p.id)) return false;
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
    let converted = 0;
    for (let i = 1; i < platforms.length - 1; i += 1) {
      const p = platforms[i]!;
      if (
        isPlatformClearForTwist(p) &&
        p.w <= 185 &&
        converted < 4 &&
        i % 2 === 1
      ) {
        platforms[i] = { ...p, kind: "bounce" };
        converted += 1;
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

  const spawn = { x: 75, y: groundY - 60 };
  const goal = { x: goalX, y: finishY - 64 };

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
  const worldHeight = Math.min(2340, Math.max(1680, stepCount * stepDy + 420));
  const baseY = worldHeight - 80;
  const startLeft = rng() >= 0.4;
  const variant = Math.abs(seed + index + actBp.biome.charCodeAt(0)) % 5;

  const platforms: StickerPlatform[] = [
    { id: `a${index}-base`, x: 0, y: baseY, w: worldWidth, h: 80, kind: "solid" },
  ];
  const stepPlatforms: StickerPlatform[] = [];
  const switches: StickerSwitch[] = [];
  const chests: StickerChest[] = [];
  const traps: StickerTrap[] = [];

  // 5 spacious architectural layouts across 1120px width (min ~220px horizontal center separation)
  const variantCenters: number[][] = [
    [220, 480, 740, 490, 230, 470, 730, 480, 240, 500, 740, 490, 260, 520], // 0: grand_zigzag
    [180, 420, 190, 430, 680, 910, 670, 430, 650, 410, 660, 420, 640, 430], // 1: twin_wings
    [200, 440, 680, 430, 190, 450, 700, 460, 240, 480, 720, 490, 270, 510], // 2: wind_chimney
    [250, 510, 770, 520, 260, 510, 750, 500, 270, 530, 760, 510, 290, 540], // 3: spring_spiral
    [190, 450, 710, 470, 220, 480, 740, 500, 260, 520, 760, 520, 290, 540], // 4: split_citadel
  ];
  const centers = variantCenters[variant]!;

  for (let s = 0; s < stepCount; s += 1) {
    const stepW = s === 0 || s === 2 ? 210 : 185;
    const rawCenter = centers[s] ?? (s % 2 === 0 ? 320 : 620);
    const pxRaw = startLeft ? rawCenter - stepW / 2 : worldWidth - rawCenter - stepW / 2;
    const px = clamp(Math.round(pxRaw), 70, worldWidth - stepW - 70);
    const py = baseY - (s + 1) * stepDy;
    const isMoving = actBp.hasMoving && s === 5 && variant !== 2;
    const isCrumble = actBp.hasCrumbling && s === 7;

    const stepPlat: StickerPlatform = {
      id: `a${index}-t${s}`,
      x: px,
      y: py,
      w: stepW,
      h: 22,
      kind: isMoving ? "moving" : isCrumble ? "crumbling" : "solid",
      ...(isMoving ? { moveAxis: "x" as const, moveRange: 52, moveSpeed: 60 } : {}),
    };
    platforms.push(stepPlat);
    stepPlatforms.push(stepPlat);

    if (s === 3) {
      // Opposite-wing optional ?-block terrace (>= 240px clear of main floor)
      const wingW = 145;
      const wingX =
        px + stepW / 2 < worldWidth / 2
          ? Math.min(worldWidth - wingW - 70, px + stepW + 120)
          : Math.max(70, px - wingW - 120);
      platforms.push({
        id: `a${index}-tw3`,
        x: wingX,
        y: py - 12,
        w: wingW,
        h: 22,
        kind: "solid",
      });
      platforms.push({
        id: `a${index}-tqb1`,
        x: wingX + Math.round((wingW - 46) / 2),
        y: py - 114,
        w: 46,
        h: 36,
        kind: "qblock",
        qReward: "shield",
      });
    }

    if (actBp.hasBounce && (s === 6 || (variant === 3 && s === 1))) {
      platforms.push({
        id: `a${index}-tb${s}`,
        x: px + Math.round((stepW - 62) / 2),
        y: py - 16,
        w: 62,
        h: 16,
        kind: "bounce",
      });
    }
  }

  const lastStep = stepPlatforms[stepCount - 1]!;
  const topY = Math.max(150, baseY - (stepCount + 1) * stepDy);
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
  const switchPlat = stepPlatforms[10]!;
  const trapPlat = stepPlatforms[12]!;

  const updrafts: StickerUpdraft[] =
    variant === 2
      ? [
          {
            id: `a${index}-tup1`,
            x: Math.round(worldWidth / 2 - 38),
            y: Math.max(180, topY + stepDy * 2),
            w: 76,
            h: Math.min(360, stepDy * 3 + 40),
            power: 1520,
          },
        ]
      : [
          {
            id: `a${index}-tup1`,
            x: startLeft ? worldWidth - 134 : 58,
            y: Math.max(180, topY + stepDy * 2),
            w: 76,
            h: Math.min(360, stepDy * 3 + 40),
            power: 1520,
          },
        ];

  if (actBp.hasBreakables !== false) {
    platforms.push(
      { id: `a${index}-tcr1`, x: cratePlat.x + 28, y: cratePlat.y - 36, w: 36, h: 36, kind: "breakable", qReward: "coins" },
      { id: `a${index}-tcr2`, x: cratePlat.x + 68, y: cratePlat.y - 36, w: 36, h: 36, kind: "breakable", qReward: "boost" }
    );
  }

  if (actBp.hasSwitches !== false) {
    const trig = `a${index}-tbr1`;
    const overlapsUpdraft = (x0: number, x1: number, y: number): boolean =>
      updrafts.some(
        (up) => x1 > up.x - 16 && x0 < up.x + up.w + 16 && y >= up.y - 24 && y <= up.y + up.h + 24
      );
    const rightBrX = switchPlat.x + switchPlat.w + 5;
    const rightAlcX = rightBrX + 94 + 5;
    const leftBrX = switchPlat.x - 5 - 94;
    const leftAlcX = leftBrX - 5 - 90;

    const canRight =
      rightAlcX + 90 <= worldWidth - 20 && !overlapsUpdraft(rightBrX, rightAlcX + 90, switchPlat.y);
    const canLeft =
      leftAlcX >= 20 && !overlapsUpdraft(leftAlcX, switchPlat.x, switchPlat.y);

    if (canRight || canLeft) {
      const brX = canRight ? rightBrX : leftBrX;
      const alcX = canRight ? rightAlcX : leftAlcX;
      const preferredSwX = canRight
        ? [0.72, 0.28, 0.5, 0.18, 0.82]
        : [0.28, 0.72, 0.5, 0.18, 0.82];
      const swX = preferredSwX
        .map((r) => clamp(Math.round(switchPlat.x + switchPlat.w * r), switchPlat.x + 26, switchPlat.x + switchPlat.w - 26))
        .find((cx) => !overlapsUpdraft(cx - 22, cx + 22, switchPlat.y));

      if (swX !== undefined) {
        switches.push({ id: `a${index}-tsw1`, x: swX, y: switchPlat.y, targetId: trig });
        platforms.push({ id: trig, x: brX, y: switchPlat.y, w: 94, h: 22, kind: "bridge", triggerId: trig });
        platforms.push({ id: `a${index}-talc1`, x: alcX, y: switchPlat.y, w: 90, h: 22, kind: "solid" });
        if (actBp.hasChests !== false) {
          chests.push({ id: `a${index}-tch1`, x: alcX + 45, y: switchPlat.y, reward: rng() < 0.5 ? "shield" : "heart" });
        }
      }
    }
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

  const checkpoints = [
    {
      id: `a${index}-tcp1`,
      x: pickSafeCheckpointX(midPlat1, [], platforms, switches, chests, traps, updrafts),
      y: midPlat1.y,
    },
    {
      id: `a${index}-tcp2`,
      x: pickSafeCheckpointX(midPlat2, [], platforms, switches, chests, traps, updrafts),
      y: midPlat2.y,
    },
  ];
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
  const hp = difficulty === "easy" ? 3 : difficulty === "hard" ? 5 : 4;

  const biomeBias = actBp.biome.charCodeAt(0) + actBp.biome.length;
  const arenaVariant = Math.abs(seed + biomeBias + index) % 5;
  const platforms: StickerPlatform[] = [];
  const hazards: StickerHazard[] = [];
  const updrafts: StickerUpdraft[] = [];

  if (arenaVariant === 1) {
    // 3 solid islands with narrow canyon gaps + bounce bridges (wide room to dodge)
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
    // Updraft twin-ledges for smooth aerial boss stomps
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-ul`, x: 145, y: 310, w: 170, h: 22, kind: "solid" },
      { id: `a${index}-ur`, x: 685, y: 310, w: 170, h: 22, kind: "solid" },
      { id: `a${index}-uc`, x: 430, y: 214, w: 160, h: 22, kind: "solid" }
    );
    updrafts.push(
      { id: `a${index}-u1`, x: 58, y: 165, w: 72, h: 245, power: 1480 },
      { id: `a${index}-u2`, x: 874, y: 165, w: 72, h: 245, power: 1480 }
    );
  } else if (arenaVariant === 3) {
    // Moving decks arena for vertical & horizontal dodges
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-md1`, x: 200, y: 310, w: 150, h: 22, kind: "moving", moveAxis: "x", moveRange: 48, moveSpeed: 58 },
      { id: `a${index}-md2`, x: 660, y: 256, w: 150, h: 22, kind: "moving", moveAxis: "y", moveRange: 34, moveSpeed: 52 },
      { id: `a${index}-mb`, x: 480, y: groundY - 16, w: 62, h: 16, kind: "bounce" }
    );
  } else if (arenaVariant === 4) {
    // Sky terraces with clean side ?-blocks (never blocking mid-arena stomps)
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-tl`, x: 130, y: 310, w: 165, h: 22, kind: "solid" },
      { id: `a${index}-tc`, x: 425, y: 214, w: 170, h: 22, kind: "solid" },
      { id: `a${index}-tr`, x: 700, y: 310, w: 165, h: 22, kind: "solid" },
      { id: `a${index}-qb1`, x: 30, y: 294, w: 46, h: 36, kind: "qblock", qReward: "heart" }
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
    spawn: { x: 70, y: groundY - 60 },
    goal: { x: 1010, y: groundY - 64 },
    platforms,
    hazards,
    enemies: [],
    items: [],
    checkpoints: [{ id: `a${index}-bcp1`, x: 70, y: groundY }],
    ...(updrafts.length > 0 ? { updrafts } : {}),
    boss: {
      name: (actBp.bossName?.trim() || `Босс ${fallbackBossName}`).slice(0, 40),
      x: 720,
      y: groundY - 78,
      w: 78,
      h: 78,
      hp,
      pattern: actBp.bossPattern ?? (["hop", "charge", "shoot"] as const)[Math.floor(rng() * 3)],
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
        return buildModularRunOrObbyAct(idx, "obby", { ...actBp, archetype: "obby" }, diff, phys, rng);
      case "boss":
        return buildBossAct(idx, { ...actBp, archetype: "boss" }, diff, blueprint.enemyName, rng, seed);
      case "run":
      default:
        return buildModularRunOrObbyAct(idx, "run", { ...actBp, archetype: "run" }, diff, phys, rng);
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
