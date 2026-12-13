import type {
  StickerActBlueprint,
  StickerActDef,
  StickerAmbient,
  StickerBiome,
  StickerEnemy,
  StickerEnemyBehavior,
  StickerGameDef,
  StickerHazard,
  StickerItem,
  StickerKey,
  StickerPlatform,
  StickerPlatformerBlueprint,
  StickerSprites,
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
  platforms: StickerPlatform[]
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
    candidates.find((cx) => !hasHazardAt(cx) && !hasLowQblockAbove(cx)) ??
    candidates.find((cx) => !hasHazardAt(cx)) ??
    candidates[0]!
  );
}

function collectCleanItems(
  actIndex: number,
  platforms: StickerPlatform[],
  hazards: StickerHazard[],
  spawnX: number,
  goalX: number,
  targetCount: number,
  keys: StickerKey[] = [],
  checkpoints: Array<{ x: number; y: number }> = []
): StickerItem[] {
  const items: StickerItem[] = [];
  const cap = Math.min(12, targetCount + 2);

  const canPlace = (ix: number, iy: number): boolean => {
    const overlapsPlat = platforms.some(
      (o) =>
        ix > o.x - 16 &&
        ix < o.x + o.w + 16 &&
        iy > o.y - 22 &&
        iy < o.y + o.h + 16
    );
    if (overlapsPlat) return false;
    const overlapsQblock = platforms.some(
      (o) =>
        o.kind === "qblock" &&
        ix > o.x - 24 &&
        ix < o.x + o.w + 24 &&
        iy > o.y - 36 &&
        iy < o.y + o.h + 44
    );
    if (overlapsQblock) return false;
    const overlapsHazard = hazards.some(
      (hz) => ix > hz.x - 14 && ix < hz.x + hz.w + 14 && iy > hz.y - 36 && iy < hz.y + hz.h + 12
    );
    if (overlapsHazard) return false;
    if (keys.some((k) => Math.hypot(k.x - ix, k.y - iy) < 58)) return false;
    if (
      checkpoints.some(
        (cp) => Math.abs(ix - cp.x) < 48 && iy >= cp.y - 68 && iy <= cp.y + 12
      )
    ) {
      return false;
    }
    return items.every((it) => Math.hypot(it.x - ix, it.y - iy) >= 72);
  };

  for (const p of platforms) {
    if (items.length >= targetCount) break;
    if (p.kind === "bounce" || p.kind === "boost" || p.kind === "qblock") continue;
    if (p.x < spawnX + 120) continue;
    if (p.x > goalX - 80) continue;

    const ratios = p.w >= 130 ? [0.5, 0.26, 0.74] : [0.5];
    const iy = Math.max(60, p.y - 42);
    for (const ratio of ratios) {
      const ix = Math.floor(p.x + p.w * ratio);
      if (canPlace(ix, iy)) {
        items.push({ id: `a${actIndex}-i${items.length}`, x: ix, y: iy });
        break;
      }
    }
  }

  // Add a graceful 2-coin jump arc above bounce pads if capacity remains
  for (const p of platforms) {
    if (items.length >= cap) break;
    if (p.kind !== "bounce") continue;
    if (p.x < spawnX + 100 || p.x > goalX - 100) continue;
    const ax = Math.floor(p.x + p.w * 0.5);
    const ay = Math.max(60, p.y - 95);
    if (canPlace(ax, ay)) {
      items.push({ id: `a${actIndex}-i${items.length}`, x: ax, y: ay });
    }
  }

  return items;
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
  | "spike_bridge_rush";

function getBiomePreferredChunks(biome: StickerBiome): ChunkKind[] {
  switch (biome) {
    case "underwater":
      return ["bubble_ascent", "wind_bridge", "qblock_plaza", "moving_ferry"];
    case "candy":
      return ["bounce_canyon", "double_bounce_sky", "qblock_gauntlet", "meadow_steps"];
    case "space":
      return ["moving_ferry", "elevator_lift", "pendulum_corridor", "wind_bridge"];
    case "snow":
      return ["ice_slalom", "speed_ramp", "zig_stairs", "split_route"];
    case "castle":
      return ["pillar_hops", "crumble_dash", "treasure_vault", "qblock_gauntlet"];
    case "desert":
      return ["pillar_hops", "spike_bridge_rush", "speed_ramp", "bounce_canyon"];
    case "forest":
      return ["meadow_steps", "split_route", "wind_bridge", "treasure_vault"];
    case "sky":
    default:
      return ["qblock_plaza", "double_bounce_sky", "wind_bridge", "zig_stairs"];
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
  const worldHeight = 490;
  const groundY = archetype === "obby" ? 405 : 420;
  const isObby = archetype === "obby";

  const platforms: StickerPlatform[] = [
    {
      id: `a${index}-start`,
      x: 0,
      y: groundY,
      w: isObby ? 260 : 340,
      h: isObby ? 48 : 70,
      kind: "solid",
    },
  ];
  const hazards: StickerHazard[] = [];
  const checkpoints: Array<{ id: string; x: number; y: number }> = [];
  const updrafts: StickerUpdraft[] = [];
  const keys: StickerKey[] = [];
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
  ];

  const chunkCount = 4 + (index % 2);
  let prevChunk: ChunkKind | null = null;
  let keyPlaced = false;
  const biomePreferred = getBiomePreferredChunks(actBp.biome);

  for (let c = 0; c < chunkCount && curX < 2380; c += 1) {
    let pool = allChunks.filter((k) => k !== prevChunk);
    if (!actBp.hasBounce) {
      pool = pool.filter((k) => k !== "bounce_canyon" && k !== "double_bounce_sky");
    }
    if (!actBp.hasMoving) {
      pool = pool.filter(
        (k) => k !== "moving_ferry" && k !== "elevator_lift" && k !== "pendulum_corridor"
      );
    }
    if (!actBp.hasCrumbling) {
      pool = pool.filter((k) => k !== "crumble_dash");
    }
    if (pool.length === 0) {
      pool = ["qblock_plaza", "speed_ramp", "wind_bridge", "meadow_steps"];
    }

    // Pacing curve: welcoming hook -> biome signature -> climax
    let kind: ChunkKind;
    if (c === 0 && index === 0 && rng() < 0.55) {
      kind = pool.includes("qblock_plaza") ? "qblock_plaza" : pool[0]!;
    } else if (c === chunkCount - 1) {
      const climax = pool.filter((k) =>
        ["speed_ramp", "bounce_canyon", "double_bounce_sky", "wind_bridge", "treasure_vault", "spike_bridge_rush"].includes(k)
      );
      kind = climax.length > 0
        ? climax[Math.floor(rng() * climax.length)]!
        : pool[Math.floor(rng() * pool.length)]!;
    } else {
      const preferredInPool = pool.filter((k) => biomePreferred.includes(k));
      if (preferredInPool.length > 0 && rng() < 0.55) {
        kind = preferredInPool[Math.floor(rng() * preferredInPool.length)]!;
      } else {
        kind = pool[Math.floor(rng() * pool.length)]!;
      }
    }
    prevChunk = kind;

    const uid = `a${index}-c${c}`;
    const safeEntryY = clamp(lastY - Math.floor(rng() * 32), 255, groundY);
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
      const segW = 290 + Math.floor(rng() * 70);
      if (!isObby) {
        mainExitPlat = { id: `${uid}-g`, x: curX + 65, y: groundY, w: segW, h: 70, kind: "solid" };
        platforms.push(mainExitPlat);
        platforms.push({ id: `${uid}-top`, x: curX + 130, y: groundY - 76, w: 145, h: 22, kind: "solid" });
        curX += 65 + segW;
        lastY = groundY;
      } else {
        const y1 = clamp(lastY - 52, 260, groundY);
        const y2 = clamp(y1 - 56, 210, groundY - 40);
        platforms.push({ id: `${uid}-p1`, x: curX + 65, y: y1, w: 140, h: 22, kind: "solid" });
        mainExitPlat = { id: `${uid}-p2`, x: curX + 265, y: y2, w: 165, h: 24, kind: "solid" };
        platforms.push(mainExitPlat);
        curX += 430;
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
      platforms.push({ id: `${uid}-cr1`, x: curX + 65, y: y1, w: 130, h: 22, kind: "crumbling" });
      platforms.push({ id: `${uid}-cr2`, x: curX + 255, y: y2, w: 130, h: 22, kind: "crumbling" });
      mainExitPlat = { id: `${uid}-land`, x: curX + 445, y: y3, w: 165, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 610;
      lastY = y3;
    } else if (kind === "split_route") {
      const botW = 340;
      const yBot = isObby ? safeEntryY : groundY;
      mainExitPlat = { id: `${uid}-bot`, x: curX + 65, y: yBot, w: botW, h: isObby ? 28 : 70, kind: "solid" };
      platforms.push(mainExitPlat);
      platforms.push({ id: `${uid}-u1`, x: curX + 105, y: yBot - 75, w: 125, h: 22, kind: "solid" });
      platforms.push({ id: `${uid}-u2`, x: curX + 265, y: yBot - 142, w: 135, h: 22, kind: "solid" });
      if (difficulty !== "easy" && !isObby) {
        hazards.push({ x: curX + 215, y: yBot - 18, w: 54, h: 18 });
      }
      curX += 65 + botW;
      lastY = yBot;
    } else if (kind === "pillar_hops") {
      const y1 = clamp(lastY - 30, 270, 385);
      const y2 = clamp(y1 - 45, 225, 345);
      const y3 = clamp(y2 + 25, 255, 370);
      platforms.push({ id: `${uid}-ph1`, x: curX + 65, y: y1, w: 120, h: 105, kind: "solid" });
      platforms.push({ id: `${uid}-ph2`, x: curX + 245, y: y2, w: 120, h: 140, kind: "solid" });
      mainExitPlat = { id: `${uid}-ph3`, x: curX + 425, y: y3, w: 165, h: 125, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 590;
      lastY = y3;
    } else if (kind === "elevator_lift") {
      const yIn = clamp(lastY - 30, 290, 380);
      const yOut = clamp(yIn - 85, 220, 310);
      platforms.push({ id: `${uid}-entry`, x: curX + 65, y: yIn, w: 135, h: 24, kind: "solid" });
      platforms.push({
        id: `${uid}-elev`,
        x: curX + 260,
        y: Math.round((yIn + yOut) / 2),
        w: 135,
        h: 22,
        kind: "moving",
        moveAxis: "y",
        moveRange: 48,
        moveSpeed: 55,
      });
      mainExitPlat = { id: `${uid}-exit`, x: curX + 455, y: yOut, w: 170, h: 24, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 625;
      lastY = yOut;
    } else if (kind === "zig_stairs") {
      const y1 = clamp(lastY - 52, 250, 380);
      const y2 = clamp(y1 - 52, 195, 330);
      const y3 = clamp(y2 + 65, 270, groundY - 25);
      platforms.push({ id: `${uid}-z1`, x: curX + 65, y: y1, w: 135, h: 22, kind: "solid" });
      platforms.push({ id: `${uid}-z2`, x: curX + 260, y: y2, w: 135, h: 22, kind: "solid" });
      mainExitPlat = { id: `${uid}-z3`, x: curX + 455, y: y3, w: 170, h: 26, kind: "solid" };
      platforms.push(mainExitPlat);
      curX += 625;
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

    if (c === Math.floor(chunkCount / 2)) {
      protectedPlatformIds.add(mainExitPlat.id);
      checkpoints.push({
        id: `a${index}-cp`,
        x: pickSafeCheckpointX(mainExitPlat, hazards, platforms),
        y: mainExitPlat.y,
      });
    }
  }

  // Final finish plateau (always at comfortable reachable height)
  const finishX = curX + 70;
  const finishY = clamp(lastY + 15, 280, groundY);
  const finishW = 300;
  const goalPlat: StickerPlatform = {
    id: `a${index}-goalplat`,
    x: finishX,
    y: finishY,
    w: finishW,
    h: finishY >= groundY - 12 ? 70 : 32,
    kind: "solid",
  };
  protectedPlatformIds.add(goalPlat.id);
  platforms.push(goalPlat);
  const worldWidth = finishX + finishW;
  const goalX = finishX + finishW - 115;

  // Apply trampoline_chaos & speed_chase BEFORE placing enemies so enemies never patrol on bounce pads!
  if (actBp.twist === "trampoline_chaos") {
    let converted = 0;
    for (let i = 1; i < platforms.length - 1; i += 1) {
      const p = platforms[i]!;
      if (
        p.kind === "solid" &&
        !protectedPlatformIds.has(p.id) &&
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
      if (p.kind === "solid" && p.w >= 170 && i % 3 === 1) {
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
    spawnX: 80,
    spawnY: groundY - 60,
    goalX,
    goalY: finishY - 64,
    worldWidth,
    worldHeight,
    enemyCount: actBp.enemyCount,
    difficulty,
    behavior: actBp.enemyBehavior,
    secondaryBehavior: actBp.secondaryEnemyBehavior,
    checkpoints,
    rng,
  });

  const items = collectCleanItems(
    index,
    platforms,
    hazards,
    80,
    goalX,
    Math.max(4, Math.min(actBp.itemCount, 8)),
    keys,
    checkpoints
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
  const worldWidth = 960;
  const effectiveG =
    actBp.twist === "low_gravity"
      ? Math.max(840, phys.gravity * 0.72)
      : phys.gravity;
  const maxSafeRise = clamp(
    Math.floor(((phys.jumpPower * phys.jumpPower) / (2 * effectiveG)) * 0.68),
    44,
    76
  );
  const stepDy = maxSafeRise;
  const stepCount = 9;
  const worldHeight = Math.max(920, stepCount * stepDy + 436);
  const baseY = worldHeight - 80;
  const startLeft = rng() >= 0.4;
  const variant = Math.abs(seed + index + actBp.biome.charCodeAt(0)) % 5;

  const platforms: StickerPlatform[] = [
    { id: `a${index}-base`, x: 0, y: baseY, w: worldWidth, h: 80, kind: "solid" },
  ];
  const stepPlatforms: StickerPlatform[] = [];

  const variantXTables: number[][] = [
    [175, 385, 575, 405, 205, 375, 565, 395, 220], // 0: zigzag_classic
    [130, 320, 150, 340, 530, 710, 520, 340, 480], // 1: twin_shafts
    [150, 330, 520, 340, 160, 350, 540, 360, 230], // 2: wind_chimney
    [220, 430, 620, 440, 240, 430, 610, 420, 250], // 3: spiral_springs
    [140, 360, 580, 410, 210, 420, 620, 440, 270], // 4: split_citadel
  ];
  const rawX = variantXTables[variant]!;

  for (let s = 0; s < rawX.length; s += 1) {
    const stepW = variant === 4 && s % 3 === 0 ? 210 : 175;
    const px = startLeft ? rawX[s]! : worldWidth - rawX[s]! - stepW;
    const py = baseY - (s + 1) * stepDy;
    const isMoving = actBp.hasMoving && s === 4 && variant !== 2;
    const isCrumble = actBp.hasCrumbling && s === 6;

    const stepPlat: StickerPlatform = {
      id: `a${index}-t${s}`,
      x: px,
      y: py,
      w: stepW,
      h: 22,
      kind: isMoving ? "moving" : isCrumble ? "crumbling" : "solid",
      ...(isMoving ? { moveAxis: "x" as const, moveRange: 48, moveSpeed: 60 } : {}),
    };
    platforms.push(stepPlat);
    stepPlatforms.push(stepPlat);

    if (s === 2) {
      platforms.push({
        id: `a${index}-tqb1`,
        x: px + 65,
        y: py - 104,
        w: 46,
        h: 36,
        kind: "qblock",
        qReward: "shield",
      });
    }
    if (actBp.hasBounce && (s === 5 || (variant === 3 && s === 2))) {
      platforms.push({
        id: `a${index}-tb${s}`,
        x: px + 55,
        y: py - 16,
        w: 62,
        h: 16,
        kind: "bounce",
      });
    }
  }

  const topY = Math.max(150, baseY - stepCount * stepDy - 64);
  const topX = startLeft ? 430 : 210;
  platforms.push({ id: `a${index}-top`, x: topX, y: topY, w: 320, h: 26, kind: "solid" });

  // Dedicated stepPlatforms[] guarantees key & checkpoint sit on real solid steps (never moving/off-by-one!)
  const keyPlat = stepPlatforms[5] ?? stepPlatforms[stepPlatforms.length - 2]!;
  const midPlat = stepPlatforms[3] ?? stepPlatforms[1]!;

  const keys: StickerKey[] = [
    { id: `a${index}-tk1`, x: keyPlat.x + Math.round(keyPlat.w / 2), y: keyPlat.y - 42 },
  ];
  const updrafts: StickerUpdraft[] =
    variant === 2
      ? [
          {
            id: `a${index}-tup1`,
            x: 440,
            y: topY + 140,
            w: 80,
            h: 270,
            power: 1520,
          },
        ]
      : [
          {
            id: `a${index}-tup1`,
            x: startLeft ? 785 : 100,
            y: Math.max(180, topY + 180),
            w: 76,
            h: 260,
            power: 1520,
          },
        ];

  const spawnX = startLeft ? 95 : 830;
  const spawnY = baseY - 60;
  const goalX = topX + 185;
  const goalY = topY - 64;

  const checkpoints = [
    {
      id: `a${index}-tcp1`,
      x: Math.floor(midPlat.x + midPlat.w * 0.5) - 4,
      y: midPlat.y,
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
    enemyCount: actBp.enemyCount,
    difficulty,
    behavior: actBp.enemyBehavior,
    secondaryBehavior: actBp.secondaryEnemyBehavior,
    checkpoints,
    rng,
  });

  const items = collectCleanItems(
    index,
    platforms,
    [],
    0,
    worldWidth,
    Math.max(4, Math.min(actBp.itemCount, 7)),
    keys,
    checkpoints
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
  const worldWidth = 920;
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
      { id: `a${index}-i1`, x: 0, y: groundY, w: 270, h: 60, kind: "solid" },
      { id: `a${index}-i2`, x: 325, y: groundY, w: 270, h: 60, kind: "solid" },
      { id: `a${index}-i3`, x: 650, y: groundY, w: 270, h: 60, kind: "solid" },
      { id: `a${index}-ml`, x: 185, y: 334, w: 155, h: 22, kind: "solid" },
      { id: `a${index}-mr`, x: 580, y: 334, w: 155, h: 22, kind: "solid" },
      { id: `a${index}-b1`, x: 205, y: groundY - 16, w: 58, h: 16, kind: "bounce" },
      { id: `a${index}-b2`, x: 656, y: groundY - 16, w: 58, h: 16, kind: "bounce" }
    );
    hazards.push(
      { x: 274, y: 454, w: 48, h: 26 },
      { x: 599, y: 454, w: 48, h: 26 }
    );
  } else if (arenaVariant === 2) {
    // Updraft twin-ledges for smooth aerial boss stomps
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-ul`, x: 135, y: 328, w: 170, h: 22, kind: "solid" },
      { id: `a${index}-ur`, x: 615, y: 328, w: 170, h: 22, kind: "solid" },
      { id: `a${index}-uc`, x: 385, y: 268, w: 150, h: 22, kind: "solid" }
    );
    updrafts.push(
      { id: `a${index}-u1`, x: 54, y: 190, w: 72, h: 220, power: 1480 },
      { id: `a${index}-u2`, x: 794, y: 190, w: 72, h: 220, power: 1480 }
    );
  } else if (arenaVariant === 3) {
    // Moving decks arena for vertical & horizontal dodges
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-md1`, x: 185, y: 334, w: 150, h: 22, kind: "moving", moveAxis: "x", moveRange: 48, moveSpeed: 58 },
      { id: `a${index}-md2`, x: 585, y: 318, w: 150, h: 22, kind: "moving", moveAxis: "y", moveRange: 38, moveSpeed: 52 },
      { id: `a${index}-mb`, x: 430, y: groundY - 16, w: 62, h: 16, kind: "bounce" }
    );
  } else if (arenaVariant === 4) {
    // Sky terraces with clean side ?-blocks (never blocking mid-arena stomps)
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-tl`, x: 115, y: 346, w: 165, h: 22, kind: "solid" },
      { id: `a${index}-tc`, x: 375, y: 286, w: 170, h: 22, kind: "solid" },
      { id: `a${index}-tr`, x: 600, y: 346, w: 155, h: 22, kind: "solid" },
      { id: `a${index}-qb1`, x: 30, y: 318, w: 46, h: 36, kind: "qblock", qReward: "heart" }
    );
  } else {
    // Variant 0: Classic wide stair arena + 2 side bounces
    platforms.push(
      { id: `a${index}-arena`, x: 0, y: groundY, w: worldWidth, h: 60, kind: "solid" },
      { id: `a${index}-bl`, x: 95, y: 346, w: 160, h: 22, kind: "solid" },
      { id: `a${index}-bm`, x: 370, y: 282, w: 180, h: 22, kind: "solid" },
      { id: `a${index}-br`, x: 605, y: 346, w: 155, h: 22, kind: "solid" },
      { id: `a${index}-bb1`, x: 280, y: groundY - 16, w: 58, h: 16, kind: "bounce" },
      { id: `a${index}-bb2`, x: 582, y: groundY - 16, w: 58, h: 16, kind: "bounce" }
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
    goal: { x: 820, y: groundY - 64 },
    platforms,
    hazards,
    enemies: [],
    items: collectCleanItems(index, platforms, hazards, 0, worldWidth, 4, [], [{ x: 70, y: groundY }]),
    checkpoints: [{ id: `a${index}-bcp1`, x: 70, y: groundY }],
    ...(updrafts.length > 0 ? { updrafts } : {}),
    boss: {
      name: (actBp.bossName?.trim() || `Босс ${fallbackBossName}`).slice(0, 40),
      x: 590,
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
