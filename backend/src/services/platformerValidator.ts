import {
  getGameLevels,
  normalizeCustomSpriteHalf,
  stripEmojis,
  stripEmojisDeep,
  type BossDef,
  type GameDefinition,
  type HeroDef,
  type LevelDef,
  type PlatformerSubgenre,
  type PlatformTile,
} from "@kids-game/shared";
import {
  clampText,
  sanitizeRussianLabel,
  sanitizeRussianStoryLine,
} from "./builders/common.js";
import { validateAndSanitizeShooterGame } from "./shooterValidator.js";

export { stripEmojis, stripEmojisDeep };

const SUBGENRE_GENRES: Record<PlatformerSubgenre, string> = {
  classic: "Классика",
  obby: "Обби",
  jumper: "Джампер",
  runner: "Раннер",
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function hasSolidSupportUnder(
  platforms: PlatformTile[],
  x: number,
  y: number
): boolean {
  const footX = x + 4;
  const footY = y + 10;
  return platforms.some(
    (p) =>
      p.kind !== "hazard" &&
      footX >= p.x - 4 &&
      footX <= p.x + p.w + 4 &&
      p.y >= footY - 8 &&
      p.y <= footY + 26
  );
}

/** Finds best supporting non-hazard platform near (x, y) to snap grounded entities onto. */
function findSupportingPlatform(
  platforms: PlatformTile[],
  x: number,
  y: number,
  entityW: number
): PlatformTile | null {
  const solidPlats = platforms.filter((p) => p.kind !== "hazard");
  if (solidPlats.length === 0) return null;

  const centerX = x + entityW * 0.5;
  // Prefer platforms horizontally covering centerX and near/below y
  let best: PlatformTile | null = null;
  let bestScore = Infinity;

  for (const p of solidPlats) {
    const coversX = centerX >= p.x - 2 && centerX <= p.x + p.w + 2;
    const dx = coversX
      ? 0
      : Math.min(Math.abs(centerX - p.x), Math.abs(centerX - (p.x + p.w)));
    const dy = p.y - (y + entityW);
    // Prefer platforms below or close vertically
    const yPenalty = dy >= -14 ? Math.abs(dy) : Math.abs(dy) * 2.5 + 30;
    const score = dx * 2.2 + yPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return best;
}

function liftItemClearOfPlatforms(
  x: number,
  y: number,
  clearance: number,
  platforms: PlatformTile[]
): number {
  let outY = y;
  for (const p of platforms) {
    if (p.kind === "hazard") continue;
    if (x + 5 > p.x && x - 5 < p.x + p.w) {
      if (outY + clearance > p.y && outY - 5 < p.y + p.h) {
        outY = Math.max(10, p.y - clearance);
      }
    }
  }
  return outY;
}

function snapEntityToPlatform(
  platforms: PlatformTile[],
  x: number,
  y: number,
  entityW: number,
  entityH: number,
  width: number,
  height: number
): { x: number; y: number; plat: PlatformTile | null } {
  const plat = findSupportingPlatform(platforms, x, y, entityW);
  if (!plat) {
    return {
      x: clamp(x, 6, width - entityW - 2),
      y: clamp(y, 8, height - entityH - 2),
      plat: null,
    };
  }
  const minX = Math.max(4, plat.x + 2);
  const maxX = Math.min(width - entityW - 2, Math.max(minX, plat.x + plat.w - entityW - 2));
  const snappedX = clamp(x, minX, maxX);
  const snappedY = clamp(plat.y - entityH, 8, height - entityH - 2);
  return { x: snappedX, y: snappedY, plat };
}

interface EffectiveBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  kind: PlatformTile["kind"];
  bounceForce?: number;
}

function getEffectiveBounds(p: PlatformTile): EffectiveBounds {
  const range = p.kind === "moving" ? (p.moveRange ?? 30) : 0;
  const moveY = p.kind === "moving" && p.moveAxis === "y";
  const moveX = p.kind === "moving" && p.moveAxis !== "y";
  return {
    minX: p.x,
    maxX: p.x + p.w + (moveX ? range : 0),
    minY: p.y - (moveY ? range * 0.25 : 0),
    maxY: p.y + (moveY ? range : 0),
    kind: p.kind,
    bounceForce: p.bounceForce,
  };
}

function horizGap(
  aMinX: number,
  aMaxX: number,
  bMinX: number,
  bMaxX: number,
  wrapWidth: number | null
): number {
  let dx = Math.max(0, Math.max(bMinX - aMaxX, aMinX - bMaxX));
  if (wrapWidth !== null && wrapWidth > 0) {
    const wrapRight = Math.max(0, wrapWidth - aMaxX + bMinX);
    const wrapLeft = Math.max(0, aMinX + (wrapWidth - bMaxX));
    dx = Math.min(dx, wrapRight, wrapLeft);
  }
  return dx;
}

interface ReachPhysics {
  h1: number;
  hMulti: number;
  baseAirTime: number;
  dashBonus: number;
  speed: number;
  gravity: number;
  maxJumps: number;
}

function computeReachPhysics(hero: HeroDef): ReachPhysics {
  const gravity = Math.max(120, hero.gravity);
  const jumpForce = Math.max(80, hero.jumpForce);
  const maxJumps = Math.max(1, hero.maxJumps);
  const h1 = (jumpForce * jumpForce) / (2 * gravity);
  const hMulti = h1 * (1 + 0.84 * (maxJumps - 1));
  const baseAirTime = ((2 * jumpForce) / gravity) * (1 + 0.45 * (maxJumps - 1));
  const dashBonus =
    (hero.action ?? "dash") !== "shoot" && hero.dashEnabled ? 22 : 0;
  return {
    h1,
    hMulti,
    baseAirTime,
    dashBonus,
    speed: hero.speed,
    gravity,
    maxJumps,
  };
}

function canJumpBetween(
  a: EffectiveBounds,
  b: EffectiveBounds,
  phys: ReachPhysics,
  wrapWidth: number | null
): boolean {
  const dx = horizGap(a.minX, a.maxX, b.minX, b.maxX, wrapWidth);
  const climb = a.minY - b.maxY; // positive if B is higher than A

  let maxClimb = phys.hMulti * 0.84;
  let airTime = phys.baseAirTime;
  if (a.kind === "bounce") {
    const bf = a.bounceForce ?? 220;
    const hBounce =
      (bf * bf) / (2 * phys.gravity) +
      phys.h1 * 0.84 * Math.max(0, phys.maxJumps - 1);
    maxClimb = Math.max(maxClimb, hBounce * 0.84);
    airTime = Math.max(airTime, (2 * bf) / phys.gravity);
  }

  if (climb > maxClimb) return false;

  const extraFallT =
    climb < 0 ? Math.sqrt((2 * Math.min(260, -climb)) / phys.gravity) : 0;
  const climbFactor =
    climb > 0 ? Math.max(0.45, 1 - 0.35 * (climb / Math.max(1, maxClimb))) : 1;
  const maxDx = (phys.speed * (airTime + extraFallT) * climbFactor + phys.dashBonus) * 0.84;

  return dx <= maxDx;
}

function canReachPointFromPlatform(
  a: EffectiveBounds,
  px: number,
  py: number,
  phys: ReachPhysics,
  wrapWidth: number | null
): boolean {
  const dx = horizGap(a.minX, a.maxX, px - 6, px + 10, wrapWidth);
  const climb = a.minY - (py + 8);
  let maxClimb = phys.hMulti * 0.86 + 8;
  let airTime = phys.baseAirTime;
  if (a.kind === "bounce") {
    const bf = a.bounceForce ?? 220;
    const hBounce =
      (bf * bf) / (2 * phys.gravity) +
      phys.h1 * 0.84 * Math.max(0, phys.maxJumps - 1);
    maxClimb = Math.max(maxClimb, hBounce * 0.86 + 8);
    airTime = Math.max(airTime, (2 * bf) / phys.gravity);
  }
  if (climb > maxClimb) return false;
  if (py - a.maxY > 44) return false;

  const extraFallT =
    climb < 0 ? Math.sqrt((2 * Math.min(200, -climb)) / phys.gravity) : 0;
  const maxDx = (phys.speed * (airTime + extraFallT) + phys.dashBonus) * 0.86;
  return dx <= maxDx;
}

function runReachabilityBfs(
  platforms: PlatformTile[],
  level: Pick<LevelDef, "spawn" | "teleports" | "switches" | "windZones" | "width">,
  hero: HeroDef,
  subgenre: PlatformerSubgenre
): { visitedIndices: Set<number>; bounds: EffectiveBounds[] } {
  const wrapWidth = subgenre === "jumper" ? level.width : null;
  const phys = computeReachPhysics(hero);

  // Build mutable list of active non-hazard platform bounds
  const solidMap: Array<{ origIndex: number; bounds: EffectiveBounds }> = [];
  for (let i = 0; i < platforms.length; i += 1) {
    if (platforms[i].kind === "hazard") continue;
    solidMap.push({ origIndex: i, bounds: getEffectiveBounds(platforms[i]) });
  }

  const visited = new Set<number>(); // indices into solidMap
  const queue: number[] = [];

  // Seed BFS with platform(s) supporting spawn
  const spawnFootX = level.spawn.x + 4;
  const spawnFootY = level.spawn.y + 8;
  for (let i = 0; i < solidMap.length; i += 1) {
    const b = solidMap[i].bounds;
    if (
      spawnFootX >= b.minX - 8 &&
      spawnFootX <= b.maxX + 8 &&
      b.minY >= spawnFootY - 12 &&
      b.minY <= spawnFootY + 34
    ) {
      visited.add(i);
      queue.push(i);
    }
  }

  // Fallback: closest solid platform to spawn
  if (queue.length === 0 && solidMap.length > 0) {
    let bestI = 0;
    let bestDist = Infinity;
    for (let i = 0; i < solidMap.length; i += 1) {
      const b = solidMap[i].bounds;
      const cx = (b.minX + b.maxX) * 0.5;
      const dist = Math.hypot(cx - spawnFootX, b.minY - spawnFootY);
      if (dist < bestDist) {
        bestDist = dist;
        bestI = i;
      }
    }
    visited.add(bestI);
    queue.push(bestI);
  }

  const switches = level.switches ?? [];
  const activatedSwitches = new Set<number>();

  while (queue.length > 0) {
    const currIdx = queue.shift()!;
    const curr = solidMap[currIdx].bounds;

    // 1. Jump edges to other solid platforms
    for (let j = 0; j < solidMap.length; j += 1) {
      if (visited.has(j)) continue;
      if (canJumpBetween(curr, solidMap[j].bounds, phys, wrapWidth)) {
        visited.add(j);
        queue.push(j);
      }
    }

    // 1b. Updraft wind zones lifting hero from curr to elevated platforms
    for (const wz of level.windZones ?? []) {
      const horizReach = (phys.speed * phys.baseAirTime + phys.dashBonus) * 0.9;
      if (
        horizGap(curr.minX, curr.maxX, wz.x, wz.x + wz.w, wrapWidth) <= horizReach &&
        wz.y + wz.h >= curr.minY - 24
      ) {
        const windTopBounds: EffectiveBounds = {
          minX: wz.x,
          maxX: wz.x + wz.w,
          minY: wz.y - 14,
          maxY: wz.y,
          kind: "solid",
        };
        for (let j = 0; j < solidMap.length; j += 1) {
          if (visited.has(j)) continue;
          if (canJumpBetween(windTopBounds, solidMap[j].bounds, phys, wrapWidth)) {
            visited.add(j);
            queue.push(j);
          }
        }
      }
    }

    // 2. Teleport edges
    for (const tp of level.teleports) {
      if (!canReachPointFromPlatform(curr, tp.x, tp.y, phys, wrapWidth)) {
        continue;
      }
      for (let j = 0; j < solidMap.length; j += 1) {
        if (visited.has(j)) continue;
        const tb = solidMap[j].bounds;
        if (
          tp.targetX + 4 >= tb.minX - 18 &&
          tp.targetX + 4 <= tb.maxX + 18 &&
          tb.minY >= tp.targetY - 16 &&
          tb.minY <= tp.targetY + 56
        ) {
          visited.add(j);
          queue.push(j);
        }
      }
    }

    // 3. Switch -> bridge activation (adds solid bridge; only visited if reachable from an already-visited platform)
    for (let s = 0; s < switches.length; s += 1) {
      if (activatedSwitches.has(s)) continue;
      const sw = switches[s];
      if (canReachPointFromPlatform(curr, sw.x, sw.y, phys, wrapWidth)) {
        activatedSwitches.add(s);
        const bridgeBounds: EffectiveBounds = {
          minX: sw.bridgeX,
          maxX: sw.bridgeX + (sw.bridgeW ?? 44),
          minY: sw.bridgeY,
          maxY: sw.bridgeY,
          kind: "solid",
        };
        const newIdx = solidMap.length;
        solidMap.push({ origIndex: -1 - s, bounds: bridgeBounds });
        for (const vIdx of visited) {
          if (canJumpBetween(solidMap[vIdx].bounds, bridgeBounds, phys, wrapWidth)) {
            visited.add(newIdx);
            queue.push(newIdx);
            break;
          }
        }
      }
    }
  }

  return {
    visitedIndices: visited,
    bounds: solidMap.map((s) => s.bounds),
  };
}

function isCriticalSupport(
  p: PlatformTile,
  spawn: { x: number; y: number },
  goal: { x: number; y: number }
): boolean {
  if (p.kind === "hazard") return false;
  const nearSpawn =
    spawn.x + 4 >= p.x - 4 &&
    spawn.x + 4 <= p.x + p.w + 4 &&
    p.y >= spawn.y + 2 &&
    p.y <= spawn.y + 36;
  const nearGoal =
    goal.x + 4 >= p.x - 4 &&
    goal.x + 4 <= p.x + p.w + 4 &&
    p.y >= goal.y + 2 &&
    p.y <= goal.y + 36;
  return nearSpawn || nearGoal;
}

/** Evicts a non-critical platform (preferring hazards, then redundant tiles) so critical pads/stepping stones fit within the 60-platform cap. */
function makeRoomForPlatform(
  platforms: PlatformTile[],
  spawn: { x: number; y: number },
  goal: { x: number; y: number },
  protectedSet?: Set<PlatformTile>
): boolean {
  if (platforms.length < 60) return true;
  // 1. Prefer removing a hazard platform
  for (let i = platforms.length - 1; i >= 0; i -= 1) {
    if (platforms[i].kind === "hazard") {
      platforms.splice(i, 1);
      return true;
    }
  }
  // 2. Otherwise remove a non-critical, non-protected platform
  for (let i = platforms.length - 1; i >= 0; i -= 1) {
    const p = platforms[i];
    if (protectedSet?.has(p)) continue;
    if (isCriticalSupport(p, spawn, goal)) continue;
    platforms.splice(i, 1);
    return true;
  }
  return false;
}

/** Ensures spawn -> all keys, switches, and goal are reachable via BFS; inserts stepping stones if needed. */
function ensureReachability(
  platforms: PlatformTile[],
  level: Pick<
    LevelDef,
    "spawn" | "goal" | "teleports" | "switches" | "windZones" | "keys" | "width" | "height"
  >,
  hero: HeroDef,
  subgenre: PlatformerSubgenre
): void {
  const wrapWidth = subgenre === "jumper" ? level.width : null;
  const phys = computeReachPhysics(hero);
  const targets: Array<{ x: number; y: number }> = [
    ...(level.switches ?? []).map((s) => ({ x: s.x, y: s.y })),
    ...(level.keys ?? []).map((k) => ({ x: k.x, y: k.y })),
    { x: level.goal.x, y: level.goal.y },
  ];

  const maxStepX = Math.max(26, Math.min(42, Math.floor((phys.speed * phys.baseAirTime * 0.48))));
  const maxStepY = Math.max(18, Math.min(28, Math.floor(phys.hMulti * 0.48)));
  const maxPasses = Math.max(8, targets.length + 2);
  const insertedStones = new Set<PlatformTile>();

  for (let pass = 0; pass < maxPasses; pass += 1) {
    const { visitedIndices, bounds } = runReachabilityBfs(
      platforms,
      level,
      hero,
      subgenre
    );

    const visitedBounds: EffectiveBounds[] = [];
    for (const idx of visitedIndices) {
      visitedBounds.push(bounds[idx]);
    }
    if (visitedBounds.length === 0) break;

    let insertedAny = false;

    for (const target of targets) {
      const reachable = visitedBounds.some((b) =>
        canReachPointFromPlatform(b, target.x, target.y, phys, wrapWidth)
      );
      if (reachable) continue;

      // Find closest visited platform to this unreachable target
      let bestFrom = visitedBounds[0];
      let bestDist = Infinity;
      let bestAx = (bestFrom.minX + bestFrom.maxX) * 0.5;
      let bestAy = bestFrom.minY;

      for (const b of visitedBounds) {
        const ax = clamp(target.x, b.minX, b.maxX);
        const ay = b.minY;
        const d = Math.hypot(target.x - ax, target.y + 10 - ay);
        if (d < bestDist) {
          bestDist = d;
          bestFrom = b;
          bestAx = ax;
          bestAy = ay;
        }
      }

      const endX = clamp(target.x, 12, level.width - 36);
      const endY = clamp(target.y + 11, 22, level.height - 10);
      const dx = endX - bestAx;
      const dy = endY - bestAy;
      const steps = Math.max(
        1,
        Math.ceil(Math.abs(dx) / maxStepX),
        Math.ceil(Math.abs(dy) / maxStepY)
      );

      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps;
        const sx = clamp(Math.round(bestAx + dx * t - 16), 0, Math.max(0, level.width - 34));
        const sy = clamp(Math.round(bestAy + dy * t), 20, level.height - 10);
        // Avoid adding duplicate overlapping stepping stone
        const duplicate = platforms.some(
          (p) =>
            p.kind !== "hazard" &&
            Math.abs(p.x - sx) < 10 &&
            Math.abs(p.y - sy) < 8
        );
        if (!duplicate) {
          if (!makeRoomForPlatform(platforms, level.spawn, level.goal, insertedStones)) {
            break;
          }
          const stone: PlatformTile = {
            x: sx,
            y: sy,
            w: 34,
            h: 7,
            kind: "solid",
          };
          platforms.push(stone);
          insertedStones.add(stone);
          insertedAny = true;
        }
      }
      // Re-run BFS right after bridging one target so subsequent targets benefit
      if (insertedAny) break;
    }

    if (!insertedAny) break;
  }
}

/** Removes or trims hazard platforms that overlap the spawn or goal safety zone. */
function clearHazardsNearPoint(
  platforms: PlatformTile[],
  px: number,
  py: number,
  padX: number,
  padY: number
): PlatformTile[] {
  const safeX = px - padX;
  const safeY = py - padY;
  const safeW = 8 + padX * 2;
  const safeH = 12 + padY * 2;

  const out: PlatformTile[] = [];
  for (const p of platforms) {
    if (p.kind !== "hazard") {
      out.push(p);
      continue;
    }
    if (!rectsOverlap(p.x, p.y, p.w, p.h, safeX, safeY, safeW, safeH)) {
      out.push(p);
      continue;
    }
    // Trim hazard horizontally if it extends well beyond safety zone
    const leftW = safeX - p.x;
    const rightStart = safeX + safeW;
    const rightW = p.x + p.w - rightStart;
    if (leftW >= 12) {
      out.push({ ...p, w: leftW });
    }
    if (rightW >= 12) {
      out.push({ ...p, x: rightStart, w: rightW });
    }
  }
  return out;
}

function sanitizeLevel(
  level: LevelDef,
  hero: HeroDef,
  subgenre: PlatformerSubgenre
): LevelDef {
  const width = clamp(level.width, 160, 1400);
  const height = clamp(level.height, 120, 1000);

  const spawnX = clamp(level.spawn.x, 8, width - 20);
  const spawnY = clamp(level.spawn.y, 12, height - 24);

  let goalX = clamp(level.goal.x, 12, width - 20);
  const goalY = clamp(level.goal.y, 12, height - 24);
  if (Math.abs(goalX - spawnX) < 18 && Math.abs(goalY - spawnY) < 18) {
    goalX = width > 120 ? width - 28 : clamp(spawnX + 48, 12, width - 20);
  }

  let platforms: PlatformTile[] = level.platforms.map((p) => ({
    ...p,
    x: clamp(p.x, -16, width - 8),
    y: clamp(p.y, 12, height - 4),
    w: clamp(p.w, 10, 400),
    h: clamp(p.h, 5, 120),
  }));

  // Clear hazards around spawn and goal
  platforms = clearHazardsNearPoint(platforms, spawnX, spawnY, 18, 14);
  platforms = clearHazardsNearPoint(platforms, goalX, goalY, 14, 12);

  // Drop secondary overlapping thin solid shelves and mystery/breakable blocks that collide with existing platforms
  const dedupedPlatforms: PlatformTile[] = [];
  for (const p of platforms) {
    if (
      ((p.kind === "solid" && p.h <= 10) ||
        p.kind === "mystery" ||
        p.kind === "breakable") &&
      dedupedPlatforms.some(
        (kept) =>
          kept.kind !== "hazard" &&
          rectsOverlap(p.x, p.y, p.w, p.h, kept.x, kept.y, kept.w, kept.h)
      )
    ) {
      continue;
    }
    dedupedPlatforms.push(p);
  }
  platforms = dedupedPlatforms;

  const spawnPt = { x: spawnX, y: spawnY };
  const goalPt = { x: goalX, y: goalY };

  if (!hasSolidSupportUnder(platforms, spawnX, spawnY)) {
    makeRoomForPlatform(platforms, spawnPt, goalPt);
    const padX = clamp(spawnX - 18, 0, Math.max(0, width - 48));
    const padY = clamp(spawnY + 11, 20, height - 10);
    platforms.unshift({
      x: padX,
      y: padY,
      w: 48,
      h: Math.min(14, height - padY),
      kind: "solid",
    });
  }

  if (!hasSolidSupportUnder(platforms, goalX, goalY)) {
    makeRoomForPlatform(platforms, spawnPt, goalPt);
    const padX = clamp(goalX - 18, 0, Math.max(0, width - 48));
    const padY = clamp(goalY + 12, 20, height - 10);
    platforms.push({
      x: padX,
      y: padY,
      w: 48,
      h: Math.min(12, height - padY),
      kind: "solid",
    });
  }

  // Snap patrol enemies onto supporting platforms
  const enemies = level.enemies.map((e) => {
    const clampedX = clamp(e.x, 6, width - 14);
    const clampedY = clamp(e.y, 8, height - 12);
    if (e.behavior === "patrol") {
      const snapped = snapEntityToPlatform(
        platforms,
        clampedX,
        clampedY,
        8,
        8,
        width,
        height
      );
      let safeRange = e.range;
      if (snapped.plat) {
        const leftRoom = Math.max(0, snapped.x - snapped.plat.x);
        const rightRoom = Math.max(0, snapped.plat.x + snapped.plat.w - (snapped.x + 8));
        const maxSide = Math.max(12, Math.min(leftRoom, rightRoom));
        if (leftRoom >= 12 && rightRoom >= 12) {
          safeRange = clamp(e.range, 12, Math.max(12, maxSide));
        }
      }
      return {
        ...e,
        x: snapped.x,
        y: snapped.y,
        range: safeRange,
      };
    }
    return {
      ...e,
      x: clampedX,
      y: clampedY,
    };
  });

  const coins = level.coins.map((c) => {
    const cx = clamp(c.x, 6, width - 10);
    const cy = clamp(c.y, 8, height - 10);
    return {
      ...c,
      x: cx,
      y: liftItemClearOfPlatforms(cx, cy, 10, platforms),
    };
  });

  // Snap checkpoints onto supporting platforms & enforce safe spacing
  const rawCheckpoints = level.checkpoints.map((cp) => {
    const snapped = snapEntityToPlatform(
      platforms,
      clamp(cp.x, 8, width - 16),
      clamp(cp.y, 10, height - 16),
      8,
      8,
      width,
      height
    );
    return { x: snapped.x, y: snapped.y };
  });
  const checkpoints: Array<{ x: number; y: number }> = [];
  for (const cp of rawCheckpoints) {
    const tooCloseToOther = checkpoints.some(
      (kept) => Math.hypot(kept.x - cp.x, kept.y - cp.y) < 120
    );
    if (!tooCloseToOther) {
      checkpoints.push(cp);
    }
  }

  const teleports = level.teleports.map((tp) => ({
    ...tp,
    x: clamp(tp.x, 8, width - 16),
    y: clamp(tp.y, 10, height - 16),
    targetX: clamp(tp.targetX, 8, width - 16),
    targetY: clamp(tp.targetY, 10, height - 20),
  }));

  // Remove enemies patrolling right on top of a teleport destination or checkpoint,
  // and lift/remove flyers whose sweep intersects ?/breakable/solid platforms
  const nonHazardPlatforms = platforms.filter((p) => p.kind !== "hazard");
  const safeEnemies = enemies
    .map((en) => {
      if (en.behavior !== "flyer") return en;
      const sweepX = en.x - en.range - 2;
      const sweepW = en.range * 2 + 12;
      const hitPlats = nonHazardPlatforms.filter((p) =>
        rectsOverlap(sweepX, en.y - 6, sweepW, 20, p.x, p.y, p.w, p.h)
      );
      if (hitPlats.length === 0) return en;
      const minObstructY = Math.min(...hitPlats.map((p) => p.y));
      const liftedY = minObstructY - 16;
      if (
        liftedY >= 22 &&
        !nonHazardPlatforms.some((p) =>
          rectsOverlap(sweepX, liftedY - 6, sweepW, 20, p.x, p.y, p.w, p.h)
        )
      ) {
        return { ...en, y: liftedY };
      }
      return null;
    })
    .filter((en): en is NonNullable<typeof en> => {
      if (!en) return false;
      const enMinX = en.x - en.range;
      const enMaxX = en.x + en.range;
      const hitsTeleport = teleports.some(
        (tp) =>
          enMaxX >= tp.targetX - 28 &&
          enMinX <= tp.targetX + 28 &&
          Math.abs(en.y - tp.targetY) <= 26
      );
      if (hitsTeleport) return false;
      const nearCheckpoint = checkpoints.some(
        (cp) =>
          enMaxX >= cp.x - 32 &&
          enMinX <= cp.x + 36 &&
          Math.abs(en.y - cp.y) <= 32
      );
      return !nearCheckpoint;
    });

  const keys =
    subgenre === "runner" || !level.keys
      ? undefined
      : level.keys.map((k) => {
          const kx = clamp(k.x, 8, width - 12);
          const ky = clamp(k.y, 10, height - 14);
          return {
            x: kx,
            y: liftItemClearOfPlatforms(kx, ky, 11, platforms),
          };
        });

  // Snap switches onto supporting platforms
  const switches = level.switches
    ? level.switches.map((sw) => {
        const snapped = snapEntityToPlatform(
          platforms,
          clamp(sw.x, 8, width - 16),
          clamp(sw.y, 10, height - 16),
          8,
          8,
          width,
          height
        );
        return {
          ...sw,
          x: snapped.x,
          y: snapped.y,
          bridgeX: clamp(sw.bridgeX, 0, Math.max(0, width - 16)),
          bridgeY: clamp(sw.bridgeY, 16, height - 8),
          bridgeW: clamp(sw.bridgeW ?? 44, 16, 140),
        };
      })
    : undefined;

  const powerUps = level.powerUps
    ? level.powerUps.map((pu) => {
        const px = clamp(pu.x, 8, width - 12);
        const py = clamp(pu.y, 10, height - 14);
        return {
          ...pu,
          x: px,
          y: liftItemClearOfPlatforms(px, py, 12, platforms),
        };
      })
    : undefined;

  const reservedItems: Array<{ x: number; y: number }> = [
    ...(keys ?? []),
    ...(powerUps ?? []),
  ];
  const dedupedCoins: Array<{ x: number; y: number }> = [];
  for (const c of coins) {
    const hitsReserved = reservedItems.some(
      (it) => Math.abs(c.x - it.x) < 12 && Math.abs(c.y - it.y) < 12
    );
    const hitsCheckpoint = checkpoints.some(
      (cp) => Math.abs(c.x - cp.x) < 16 && Math.abs(c.y - cp.y) < 16
    );
    const tooCloseToOtherCoin = dedupedCoins.some(
      (kept) => Math.hypot(kept.x - c.x, kept.y - c.y) < 10
    );
    if (!hitsReserved && !hitsCheckpoint && !tooCloseToOtherCoin) {
      dedupedCoins.push(c);
    }
  }

  // Snap boss (if patrol or hop) onto supporting platform; runners never have bosses
  let boss: BossDef | undefined = subgenre === "runner" ? undefined : level.boss;
  if (boss) {
    const bx = clamp(boss.x, 12, width - 22);
    const by = clamp(boss.y, 10, height - 22);
    if (boss.pattern === "patrol" || boss.pattern === "hop") {
      const snapped = snapEntityToPlatform(
        platforms,
        bx,
        by,
        16,
        16,
        width,
        height
      );
      let safeRange = boss.range;
      if (snapped.plat) {
        const leftRoom = Math.max(0, snapped.x - snapped.plat.x);
        const rightRoom = Math.max(
          0,
          snapped.plat.x + snapped.plat.w - (snapped.x + 16)
        );
        if (leftRoom >= 16 && rightRoom >= 16) {
          safeRange = clamp(boss.range, 16, Math.min(leftRoom, rightRoom));
        }
      }
      boss = {
        ...boss,
        x: snapped.x,
        y: snapped.y,
        range: safeRange,
      };
    } else {
      boss = {
        ...boss,
        x: bx,
        y: by,
      };
    }
  }

  // BFS reachability verification + automatic stepping-stone insertion
  const windZones = level.windZones
    ? level.windZones.slice(0, 8).map((wz) => ({
        x: clamp(wz.x, 0, Math.max(0, width - wz.w)),
        y: clamp(wz.y, 0, Math.max(0, height - 16)),
        w: clamp(wz.w, 8, Math.min(200, width)),
        h: clamp(wz.h, 16, Math.min(400, height)),
        force: clamp(wz.force ?? 240, 80, 520),
      }))
    : undefined;

  ensureReachability(
    platforms,
    {
      width,
      height,
      spawn: { x: spawnX, y: spawnY },
      goal: { ...level.goal, x: goalX, y: goalY },
      teleports,
      switches,
      windZones,
      keys,
    },
    hero,
    subgenre
  );

  const {
    name: origName,
    keys: _origKeys,
    boss: _origBoss,
    goalCoinsRequired: origGoalCoinsRequired,
    ...restLevel
  } = level;
  const cleanName = origName ? stripEmojis(origName) || undefined : undefined;
  const clampedGoalCoinsRequired =
    origGoalCoinsRequired !== undefined && origGoalCoinsRequired > 0
      ? Math.min(origGoalCoinsRequired, dedupedCoins.length)
      : undefined;

  return {
    ...restLevel,
    ...(cleanName !== undefined ? { name: cleanName } : {}),
    width,
    height,
    spawn: { x: spawnX, y: spawnY },
    goal: {
      ...level.goal,
      x: goalX,
      y: goalY,
    },
    ...(clampedGoalCoinsRequired !== undefined && clampedGoalCoinsRequired > 0
      ? { goalCoinsRequired: clampedGoalCoinsRequired }
      : {}),
    platforms: platforms.slice(0, 60),
    enemies: safeEnemies,
    coins: dedupedCoins,
    checkpoints,
    teleports,
    ...(keys !== undefined ? { keys } : {}),
    ...(switches !== undefined ? { switches } : {}),
    ...(powerUps !== undefined ? { powerUps } : {}),
    ...(windZones !== undefined && windZones.length > 0 ? { windZones } : {}),
    ...(boss !== undefined ? { boss } : {}),
  };
}

/** Validates and normalizes AI-generated platformer geometry so all levels are playable without soft-locks. */
export function validateAndSanitizePlatformerGame(
  definition: GameDefinition
): GameDefinition {
  if (definition.mode === "shooter") {
    return validateAndSanitizeShooterGame(definition);
  }
  const validCustomHalf = normalizeCustomSpriteHalf(definition.hero.customSpriteHalf);
  const cleanHero: HeroDef = {
    ...definition.hero,
    name: clampText(definition.hero.name, 2, 40, "Герой"),
  };
  if (validCustomHalf) {
    cleanHero.customSpriteHalf = validCustomHalf;
  } else {
    delete cleanHero.customSpriteHalf;
  }

  const rawLevels = getGameLevels(definition).slice(0, 5);
  const sanitizedLevels = rawLevels.map((lvl) =>
    sanitizeLevel(lvl, cleanHero, definition.subgenre)
  );

  const defaultGenre = SUBGENRE_GENRES[definition.subgenre];
  const defaultHint =
    cleanHero.action === "shoot"
      ? "Крестовина — бег, A — прыжок, B — выстрел"
      : "Крестовина — бег, A — прыжок, B — рывок";

  const cleanIntroLine = sanitizeRussianStoryLine(definition.introLine);
  const cleanVictoryLine = sanitizeRussianStoryLine(definition.victoryLine);
  for (let i = 0; i < sanitizedLevels.length; i += 1) {
    if (sanitizedLevels[i].name) {
      sanitizedLevels[i] = {
        ...sanitizedLevels[i],
        name: sanitizeRussianLabel(sanitizedLevels[i].name, `Уровень ${i + 1}`),
      };
    }
  }

  const out: GameDefinition = {
    ...definition,
    mode: "platformer",
    title: clampText(definition.title, 2, 80, "Новый платформер"),
    summary: clampText(definition.summary, 4, 220, "Увлекательный пиксель-платформер"),
    genre: clampText(definition.genre, 2, 32, defaultGenre),
    themeId: clampText(definition.themeId, 2, 40, "custom"),
    controlsHint: clampText(definition.controlsHint, 3, 160, defaultHint),
    hero: cleanHero,
    level: sanitizedLevels[0],
  };

  if (cleanIntroLine) {
    out.introLine = cleanIntroLine;
  } else {
    delete out.introLine;
  }
  if (cleanVictoryLine) {
    out.victoryLine = cleanVictoryLine;
  } else {
    delete out.victoryLine;
  }

  if (definition.levels && definition.levels.length > 0) {
    out.levels = sanitizedLevels;
  }

  delete out.shooter;
  delete out.shooterBlueprint;
  delete out.puzzle;
  delete out.puzzleBlueprint;
  delete out.free;
  delete out.freeBlueprint;

  return out;
}
