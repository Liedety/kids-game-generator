import type {
  StickerActDef,
  StickerGameDef,
  StickerPlatform,
} from "@kids-game/shared";

export interface StickerValidationReport {
  ok: boolean;
  repairedActs: number[];
  actReachable: boolean[];
  addedBridgesCount: number;
}

function effectiveYRange(plat: StickerPlatform): { minY: number; maxY: number } {
  if (plat.kind === "moving" && plat.moveAxis === "y") {
    const r = plat.moveRange ?? 48;
    return { minY: plat.y - r, maxY: plat.y + r };
  }
  return { minY: plat.y, maxY: plat.y };
}

function effectiveXRange(plat: StickerPlatform): { left: number; right: number } {
  if (plat.kind === "moving" && plat.moveAxis === "x") {
    const r = plat.moveRange ?? 60;
    return { left: plat.x - r, right: plat.x + plat.w + r };
  }
  return { left: plat.x, right: plat.x + plat.w };
}

function horizGapBetween(a: StickerPlatform, b: StickerPlatform): number {
  const ax = effectiveXRange(a);
  const bx = effectiveXRange(b);
  if (bx.right < ax.left) return ax.left - bx.right;
  if (bx.left > ax.right) return bx.left - ax.right;
  return 0;
}

function getEffectiveGravity(def: StickerGameDef, act: StickerActDef): number {
  return (act.twist ?? def.twist) === "low_gravity"
    ? Math.max(840, def.gravity * 0.72)
    : def.gravity;
}

function getPlatformBounceInfo(
  from: StickerPlatform,
  def: StickerGameDef,
  act: StickerActDef,
  g: number
): {
  normalBounceV0: number;
  superBounceV0: number;
  normalMaxRise: number;
  superMaxRise: number;
} | null {
  const localBouncePlat =
    from.kind === "bounce"
      ? from
      : act.platforms.find(
          (b) =>
            b.id !== from.id &&
            b.kind === "bounce" &&
            b.x + b.w >= from.x - 16 &&
            b.x <= from.x + from.w + 16 &&
            Math.abs(b.y + b.h - from.y) <= 24
        );
  if (!localBouncePlat) return null;

  const desiredBounceHeight = (act.twist ?? def.twist) === "trampoline_chaos" ? 260 : 215;
  const normalBounceV0 = Math.min(
    Math.sqrt(2 * g * 310),
    Math.max(640, Math.sqrt(2 * g * desiredBounceHeight))
  );
  const normalApex = (normalBounceV0 * normalBounceV0) / (2 * g);
  const normalMaxRise = normalApex * 0.84;

  const hasSuperBounceClearance = !act.platforms.some(
    (o) =>
      o.id !== localBouncePlat.id &&
      o.kind !== "bounce" &&
      o.kind !== "boost" &&
      o.x < localBouncePlat.x + localBouncePlat.w &&
      o.x + o.w > localBouncePlat.x &&
      o.y + o.h <= localBouncePlat.y &&
      o.y + o.h > localBouncePlat.y - 72
  );
  const superBounceV0 = hasSuperBounceClearance
    ? Math.min(
        Math.sqrt(2 * g * 360),
        Math.max(720, Math.sqrt(2 * g * (desiredBounceHeight * 1.24)))
      )
    : normalBounceV0;
  const superApex = (superBounceV0 * superBounceV0) / (2 * g);
  const superMaxRise = superApex * 0.84;

  return { normalBounceV0, superBounceV0, normalMaxRise, superMaxRise };
}

function getPlatformBoostAndDash(
  from: StickerPlatform,
  def: StickerGameDef,
  act: StickerActDef
): { hasLocalBoost: boolean; canDashJump: boolean } {
  const hasLocalBoost =
    from.kind === "boost" ||
    act.platforms.some(
      (b) =>
        b.id !== from.id &&
        b.kind === "boost" &&
        b.x + b.w >= from.x - 16 &&
        b.x <= from.x + from.w + 16 &&
        Math.abs(b.y + b.h - from.y) <= 24
    );
  const canDashJump =
    def.ability !== "shoot" &&
    (from.kind === "solid" || from.kind === "crumbling" || from.kind === "moving") &&
    from.w >= 100;
  return { hasLocalBoost, canDashJump };
}

function hasUpdraftBridge(
  fromX: { left: number; right: number },
  fromY: { minY: number; maxY: number },
  toX: { left: number; right: number },
  toY: { minY: number; maxY: number },
  act: StickerActDef
): boolean {
  for (const up of act.updrafts ?? []) {
    const upLeft = up.x;
    const upRight = up.x + up.w;
    const gapToUp =
      upRight < fromX.left
        ? fromX.left - upRight
        : upLeft > fromX.right
          ? upLeft - fromX.right
          : 0;
    const upToTargetGap =
      toX.right < upLeft
        ? upLeft - toX.right
        : toX.left > upRight
          ? toX.left - upRight
          : 0;
    if (
      gapToUp <= 125 &&
      fromY.minY <= up.y + up.h + 55 &&
      toY.maxY >= up.y - 80 &&
      upToTargetGap <= 135
    ) {
      return true;
    }
  }
  return false;
}

function maxSpanForNonBounce(
  from: StickerPlatform,
  rise: number,
  def: StickerGameDef,
  act: StickerActDef,
  g: number
): { maxRise: number; safeHorizSpan: number } {
  const { hasLocalBoost, canDashJump } = getPlatformBoostAndDash(from, def, act);
  const jumpApex = (def.jumpPower * def.jumpPower) / (2 * g);
  const boostOrDashMul = hasLocalBoost ? 1.07 : canDashJump ? 1.04 : 1.0;
  const burstApex = ((def.jumpPower * boostOrDashMul) ** 2) / (2 * g);
  const maxRise = Math.max(jumpApex * 1.18, burstApex * 1.18);
  if (rise > maxRise) {
    return { maxRise, safeHorizSpan: -1 };
  }
  const baseV0 = def.jumpPower * boostOrDashMul;
  const effV0 = rise > jumpApex * 0.82 ? Math.max(baseV0, def.jumpPower * 1.24) : baseV0;
  const underRoot = Math.max(0, effV0 * effV0 - 2 * g * rise);
  const airTime = (effV0 + Math.sqrt(underRoot)) / g;
  const boostExtraHoriz = hasLocalBoost
    ? def.speed * 0.45 * Math.min(airTime, 0.78)
    : canDashJump
      ? def.speed * 0.35 * Math.min(airTime, 0.18)
      : 0;
  const safeHorizSpan = (def.speed * airTime + boostExtraHoriz) * 0.78;
  return { maxRise, safeHorizSpan };
}

function isPlatformTopBlocked(
  to: StickerPlatform,
  platforms: readonly StickerPlatform[]
): boolean {
  if (to.kind === "bounce" || to.kind === "boost") return false;
  for (const o of platforms) {
    if (o.id === to.id) continue;
    const isSideSolid =
      (o.kind === "solid" && o.h >= 44) ||
      o.kind === "qblock" ||
      o.kind === "breakable";
    if (!isSideSolid) continue;
    const horizCovers = o.x <= to.x + 12 && o.x + o.w >= to.x + to.w - 12;
    if (!horizCovers) continue;
    if (o.y < to.y && o.y + o.h > to.y - 44) {
      return true;
    }
  }
  return false;
}

function hasBlockingGateBetween(
  from: StickerPlatform,
  to: StickerPlatform,
  maxRise: number,
  platforms: readonly StickerPlatform[],
  hasGate?: boolean
): boolean {
  if (hasGate === false) return false;
  const fromX = effectiveXRange(from);
  const toX = effectiveXRange(to);
  const gapLeft = Math.min(fromX.right, toX.right);
  const gapRight = Math.max(fromX.left, toX.left);
  if (gapRight - gapLeft <= 120) return false;

  const fromY = effectiveYRange(from);
  const toY = effectiveYRange(to);
  const floorY = Math.min(fromY.minY, toY.maxY);

  const gateCols = new Map<number, { minY: number; maxBot: number }>();
  for (const p of platforms) {
    if (p.kind !== "solid" || p.h < 44) continue;
    if (!p.id.includes("-gate") && !p.id.includes("-tgate")) continue;
    if (p.x >= gapLeft && p.x + p.w <= gapRight) {
      const col = gateCols.get(p.x);
      if (col) {
        col.minY = Math.min(col.minY, p.y);
        col.maxBot = Math.max(col.maxBot, p.y + p.h);
      } else {
        gateCols.set(p.x, { minY: p.y, maxBot: p.y + p.h });
      }
    }
  }
  if (gateCols.size === 0) return false;
  const topThreshold = Math.min(floorY - 300, fromY.minY - maxRise);
  for (const col of gateCols.values()) {
    if (col.maxBot >= floorY - 110 && col.minY <= topThreshold) {
      return true;
    }
  }
  return false;
}

/**
 * True parabolic jump reachability check with a 22% kid safety margin so mandatory jumps
 * never require frame-perfect timing. Models bounce/dive super-bounce, boost pads,
 * updrafts, and non-shooter dash-jumps.
 */
function canJumpBetween(
  from: StickerPlatform,
  to: StickerPlatform,
  def: StickerGameDef,
  act: StickerActDef,
  ctx?: { skipTopBlockedCheck?: boolean; hasGate?: boolean }
): boolean {
  if (!ctx?.skipTopBlockedCheck && isPlatformTopBlocked(to, act.platforms)) {
    return false;
  }

  const g = getEffectiveGravity(def, act);
  const fromX = effectiveXRange(from);
  const fromY = effectiveYRange(from);
  const toX = effectiveXRange(to);
  const toY = effectiveYRange(to);
  const rise = fromY.minY - toY.maxY;
  const gap = horizGapBetween(from, to);

  if (hasUpdraftBridge(fromX, fromY, toX, toY, act)) {
    return true;
  }

  const bounceInfo = getPlatformBounceInfo(from, def, act, g);
  if (bounceInfo) {
    if (rise <= bounceInfo.superMaxRise) {
      const v0 =
        rise > bounceInfo.normalMaxRise ? bounceInfo.superBounceV0 : bounceInfo.normalBounceV0;
      const underRoot = Math.max(0, v0 * v0 - 2 * g * rise);
      const airTime = (v0 + Math.sqrt(underRoot)) / g;
      const safeHorizSpan = def.speed * airTime * 0.78;
      if (gap <= safeHorizSpan && !hasBlockingGateBetween(from, to, bounceInfo.superMaxRise, act.platforms, ctx?.hasGate)) {
        return true;
      }
    }
    if (from.kind === "bounce") {
      return false;
    }
  }

  const { maxRise, safeHorizSpan } = maxSpanForNonBounce(from, rise, def, act, g);
  if (gap > safeHorizSpan) {
    return false;
  }
  return !hasBlockingGateBetween(from, to, maxRise, act.platforms, ctx?.hasGate);
}

function findSupportingPlatformIndex(
  platforms: readonly StickerPlatform[],
  x: number,
  y: number
): number {
  let bestIdx = -1;
  let bestDist = Infinity;

  for (let i = 0; i < platforms.length; i += 1) {
    const p = platforms[i]!;
    if (x + 28 >= p.x && x - 28 <= p.x + p.w) {
      const dy = Math.abs(p.y - y);
      if (dy <= 145 && dy < bestDist) {
        bestDist = dy;
        bestIdx = i;
      }
    }
  }
  if (bestIdx !== -1) return bestIdx;

  for (let i = 0; i < platforms.length; i += 1) {
    const p = platforms[i]!;
    const cx = p.x + p.w / 2;
    const dist = Math.hypot(cx - x, p.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function computeVisitedPlatforms(
  act: StickerActDef,
  def: StickerGameDef
): { startIdx: number; goalIdx: number; visited: Set<number> } {
  const startIdx = findSupportingPlatformIndex(act.platforms, act.spawn.x, act.spawn.y + 44);
  const goalIdx = findSupportingPlatformIndex(act.platforms, act.goal.x, act.goal.y + 52);
  const visited = new Set<number>();
  if (startIdx < 0 || goalIdx < 0) {
    return { startIdx, goalIdx, visited };
  }

  const g = getEffectiveGravity(def, act);
  const kickV0 = def.jumpPower * 0.96;
  const djV0 = def.jumpPower * 0.9;
  const kickApex = (kickV0 * kickV0) / (2 * g);
  const djApex = (djV0 * djV0) / (2 * g);
  const wallKickMaxRise = (kickApex + djApex) * 0.78;
  const safeChimneyGap = Math.min(180, def.speed * 1.18 * ((2 * kickV0) / g) * 0.78);

  const wallKickHorizAtRise = (rise: number): number => {
    if (rise > wallKickMaxRise) return -1;
    let airTime: number;
    if (rise <= kickApex * 0.85) {
      const underRoot = Math.max(0, kickV0 * kickV0 - 2 * g * rise);
      airTime = (kickV0 + Math.sqrt(underRoot)) / g;
    } else {
      const remRise = Math.max(0, rise - kickApex);
      const underRoot = Math.max(0, djV0 * djV0 - 2 * g * remRise);
      airTime = kickV0 / g + (djV0 + Math.sqrt(underRoot)) / g;
    }
    return def.speed * 1.18 * airTime * 0.78;
  };

  const switches = act.switches ?? [];
  const activatedTriggers = new Set<string>();
  const collectSwitchesOn = (plat: StickerPlatform): boolean => {
    let added = false;
    for (const sw of switches) {
      if (
        !activatedTriggers.has(sw.targetId) &&
        sw.x >= plat.x - 28 &&
        sw.x <= plat.x + plat.w + 28 &&
        Math.abs(sw.y - plat.y) <= 32
      ) {
        activatedTriggers.add(sw.targetId);
        added = true;
      }
    }
    return added;
  };

  const leftWallY = new Map<number, number>();
  const rightWallY = new Map<number, number>();
  const tallWallIndices: number[] = [];
  const topBlockedIndices = new Set<number>();
  let hasGate = false;
  for (let i = 0; i < act.platforms.length; i += 1) {
    const p = act.platforms[i]!;
    if (p.kind === "solid" && p.h >= 60) {
      tallWallIndices.push(i);
    }
    if (p.id.includes("-gate") || p.id.includes("-tgate")) {
      hasGate = true;
    }
    if (isPlatformTopBlocked(p, act.platforms)) {
      topBlockedIndices.add(i);
    }
  }
  const jumpCtx = { skipTopBlockedCheck: true, hasGate };

  let changed = false;
  const updateWall = (map: Map<number, number>, idx: number, yVal: number): void => {
    const prev = map.get(idx);
    if (prev === undefined || yVal < prev - 0.5) {
      map.set(idx, yVal);
      changed = true;
    }
  };

  const markVisited = (idx: number): void => {
    if (!visited.has(idx)) {
      visited.add(idx);
      changed = true;
      const plat = act.platforms[idx]!;
      if (collectSwitchesOn(plat)) {
        changed = true;
      }
      if (plat.kind === "solid" && plat.h >= 60) {
        updateWall(leftWallY, idx, plat.y);
        updateWall(rightWallY, idx, plat.y);
      }
    }
  };

  const reachWallFromPlat = (
    fromPlat: StickerPlatform,
    wallPlat: StickerPlatform,
    gap: number
  ): number | null => {
    const fromX = effectiveXRange(fromPlat);
    const fromY = effectiveYRange(fromPlat);
    const wallBotTouch = wallPlat.y + wallPlat.h - 10;
    const riseToGrab = fromY.minY - wallBotTouch;

    if (
      hasUpdraftBridge(
        fromX,
        fromY,
        { left: wallPlat.x, right: wallPlat.x + wallPlat.w },
        { minY: wallPlat.y, maxY: wallBotTouch },
        act
      )
    ) {
      return wallPlat.y;
    }

    let bestReachY: number | null = null;
    const trySpan = (maxRise: number, spanAtRise: (r: number) => number): void => {
      if (riseToGrab > maxRise) return;
      if (hasBlockingGateBetween(fromPlat, wallPlat, maxRise, act.platforms, hasGate)) return;
      const minR = Math.max(0, riseToGrab);
      const candidates = [
        maxRise,
        maxRise * 0.85,
        maxRise * 0.7,
        maxRise * 0.5,
        minR,
      ].filter((r) => r >= riseToGrab - 0.01);
      for (const r of candidates) {
        const clampedR = Math.max(0, r);
        if (gap <= spanAtRise(clampedR)) {
          const yCandidate = Math.max(wallPlat.y, fromY.minY - r);
          if (bestReachY === null || yCandidate < bestReachY) {
            bestReachY = yCandidate;
          }
          break;
        }
      }
    };

    const bounceInfo = getPlatformBounceInfo(fromPlat, def, act, g);
    if (bounceInfo) {
      trySpan(bounceInfo.superMaxRise, (r) => {
        const v0 =
          r > bounceInfo.normalMaxRise ? bounceInfo.superBounceV0 : bounceInfo.normalBounceV0;
        const underRoot = Math.max(0, v0 * v0 - 2 * g * r);
        const airTime = (v0 + Math.sqrt(underRoot)) / g;
        return def.speed * airTime * 0.78;
      });
    }

    if (fromPlat.kind !== "bounce") {
      const nonBounceMaxRise = maxSpanForNonBounce(fromPlat, 0, def, act, g).maxRise;
      trySpan(nonBounceMaxRise, (r) => maxSpanForNonBounce(fromPlat, r, def, act, g).safeHorizSpan);
    }

    return bestReachY;
  };

  markVisited(startIdx);

  while (changed) {
    changed = false;

    const currentVisited = Array.from(visited);
    for (const curr of currentVisited) {
      const fromPlat = act.platforms[curr]!;
      const fromX = effectiveXRange(fromPlat);

      // 1. Direct jump / bounce / boost / dash-jump / updraft between platforms
      for (let next = 0; next < act.platforms.length; next += 1) {
        if (visited.has(next) || topBlockedIndices.has(next)) continue;
        const toPlat = act.platforms[next]!;
        if (toPlat.kind === "bridge" && toPlat.triggerId && !activatedTriggers.has(toPlat.triggerId)) {
          continue;
        }
        if (canJumpBetween(fromPlat, toPlat, def, act, jumpCtx)) {
          markVisited(next);
        }
      }

      // 2. Platform -> Wall-face contact (solid h >= 60)
      for (const wIdx of tallWallIndices) {
        if (wIdx === curr) continue;
        const wPlat = act.platforms[wIdx]!;
        if (fromX.left < wPlat.x) {
          const gapLeft = Math.max(0, wPlat.x - fromX.right);
          const reachLeft = reachWallFromPlat(fromPlat, wPlat, gapLeft);
          if (reachLeft !== null) {
            updateWall(leftWallY, wIdx, reachLeft);
          }
        }
        if (fromX.right > wPlat.x + wPlat.w) {
          const gapRight = Math.max(0, fromX.left - (wPlat.x + wPlat.w));
          const reachRight = reachWallFromPlat(fromPlat, wPlat, gapRight);
          if (reachRight !== null) {
            updateWall(rightWallY, wIdx, reachRight);
          }
        }
      }
    }

    // 3. Twin-wall chimney propagation
    for (const idxA of tallWallIndices) {
      const wA = act.platforms[idxA]!;
      for (const idxB of tallWallIndices) {
        if (idxA === idxB) continue;
        const wB = act.platforms[idxB]!;
        const chimneyGap = wB.x - (wA.x + wA.w);
        if (chimneyGap <= 0 || chimneyGap > safeChimneyGap) continue;
        const overlapY = Math.min(wA.y + wA.h, wB.y + wB.h) - Math.max(wA.y, wB.y);
        if (overlapY < 24) continue;

        const yA = rightWallY.get(idxA);
        if (yA !== undefined && yA <= wB.y + wB.h + wallKickMaxRise * 0.65) {
          const topA = Math.max(wA.y, wB.y - kickApex * 0.9);
          const topB = Math.max(wB.y, wA.y - kickApex * 0.9);
          updateWall(rightWallY, idxA, topA);
          updateWall(leftWallY, idxB, topB);
          if (topA <= wB.y + kickApex * 0.9) {
            markVisited(idxB);
          }
        }

        const yB = leftWallY.get(idxB);
        if (yB !== undefined && yB <= wA.y + wA.h + wallKickMaxRise * 0.65) {
          const topB = Math.max(wB.y, wA.y - kickApex * 0.9);
          const topA = Math.max(wA.y, wB.y - kickApex * 0.9);
          updateWall(leftWallY, idxB, topB);
          updateWall(rightWallY, idxA, topA);
          if (topB <= wA.y + kickApex * 0.9) {
            markVisited(idxA);
          }
        }
      }
    }

    // 4. Directional Wall-kick -> Destination platform
    for (const [wIdx, yC] of leftWallY) {
      const wPlat = act.platforms[wIdx]!;
      for (let next = 0; next < act.platforms.length; next += 1) {
        if (visited.has(next) || topBlockedIndices.has(next)) continue;
        const toPlat = act.platforms[next]!;
        if (toPlat.id === wPlat.id) continue;
        if (toPlat.kind === "bridge" && toPlat.triggerId && !activatedTriggers.has(toPlat.triggerId)) {
          continue;
        }
        const toX = effectiveXRange(toPlat);
        if (toX.left >= wPlat.x) continue;
        const gap = Math.max(0, wPlat.x - toX.right);
        const rise = yC - effectiveYRange(toPlat).maxY;
        if (
          rise <= wallKickMaxRise &&
          gap <= wallKickHorizAtRise(rise) &&
          !hasBlockingGateBetween(wPlat, toPlat, wallKickMaxRise, act.platforms, hasGate)
        ) {
          markVisited(next);
        }
      }
    }

    for (const [wIdx, yC] of rightWallY) {
      const wPlat = act.platforms[wIdx]!;
      for (let next = 0; next < act.platforms.length; next += 1) {
        if (visited.has(next) || topBlockedIndices.has(next)) continue;
        const toPlat = act.platforms[next]!;
        if (toPlat.id === wPlat.id) continue;
        if (toPlat.kind === "bridge" && toPlat.triggerId && !activatedTriggers.has(toPlat.triggerId)) {
          continue;
        }
        const toX = effectiveXRange(toPlat);
        if (toX.right <= wPlat.x + wPlat.w) continue;
        const gap = Math.max(0, toX.left - (wPlat.x + wPlat.w));
        const rise = yC - effectiveYRange(toPlat).maxY;
        if (
          rise <= wallKickMaxRise &&
          gap <= wallKickHorizAtRise(rise) &&
          !hasBlockingGateBetween(wPlat, toPlat, wallKickMaxRise, act.platforms, hasGate)
        ) {
          markVisited(next);
        }
      }
    }
  }

  return { startIdx, goalIdx, visited };
}

function isActReachableBfs(act: StickerActDef, def: StickerGameDef): boolean {
  if (act.platforms.length === 0) return false;
  const { startIdx, goalIdx, visited } = computeVisitedPlatforms(act, def);
  if (startIdx < 0 || goalIdx < 0 || !visited.has(goalIdx)) {
    return false;
  }

  for (const key of act.keys ?? []) {
    const keyIdx = findSupportingPlatformIndex(act.platforms, key.x, key.y + 38);
    if (keyIdx < 0 || !visited.has(keyIdx)) {
      return false;
    }
  }

  return true;
}

function hasRepairSpotConflict(
  bx: number,
  by: number,
  w: number,
  h: number,
  act: StickerActDef,
  strictHeadroom = true
): boolean {
  if (
    bx < act.spawn.x + 76 &&
    bx + w > act.spawn.x - 42 &&
    by + h > act.spawn.y - 28 &&
    by < act.spawn.y + 68
  ) {
    return true;
  }
  if (
    bx < act.goal.x + 68 &&
    bx + w > act.goal.x - 36 &&
    by + h > act.goal.y - 28 &&
    by < act.goal.y + 72
  ) {
    return true;
  }
  for (const k of act.keys ?? []) {
    if (bx < k.x + 34 && bx + w > k.x - 24 && by + h > k.y - 24 && by < k.y + 42) {
      return true;
    }
  }
  for (const cp of act.checkpoints) {
    if (bx < cp.x + 36 && bx + w > cp.x - 36 && by + h > cp.y - 60 && by < cp.y + 18) {
      return true;
    }
  }
  for (const sw of act.switches ?? []) {
    if (bx < sw.x + 36 && bx + w > sw.x - 36 && by + h > sw.y - 36 && by < sw.y + 16) {
      return true;
    }
  }
  for (const ch of act.chests ?? []) {
    if (bx < ch.x + 40 && bx + w > ch.x - 40 && by + h > ch.y - 40 && by < ch.y + 16) {
      return true;
    }
  }
  for (const en of act.enemies) {
    if (
      bx < en.x + en.w + 16 &&
      bx + w > en.x - 16 &&
      by + h > en.y - 16 &&
      by < en.y + en.h + 12
    ) {
      return true;
    }
  }
  for (const hz of act.hazards) {
    if (bx < hz.x + hz.w + 4 && bx + w > hz.x - 4 && by + h > hz.y - 4 && by < hz.y + hz.h + 4) {
      return true;
    }
  }
  for (const tr of act.traps ?? []) {
    if (tr.kind === "timed_spikes") {
      const tw = tr.w ?? 52;
      const th = tr.h ?? 18;
      if (bx < tr.x + tw + 4 && bx + w > tr.x - 4 && by + h > tr.y - 4 && by < tr.y + th + 4) {
        return true;
      }
    } else if (tr.kind === "cannon") {
      if (bx < tr.x + 36 && bx + w > tr.x - 16 && by + h > tr.y - 32 && by < tr.y + 12) {
        return true;
      }
    } else if (tr.kind === "pendulum") {
      const len = tr.length ?? 92;
      const reach = Math.sin(tr.swingAngle ?? 0.75) * len + 22;
      if (bx < tr.x + reach + 12 && bx + w > tr.x - reach - 12 && by + h > tr.y && by < tr.y + len + 48) {
        return true;
      }
    }
  }
  for (const up of act.updrafts ?? []) {
    if (bx < up.x + up.w + 8 && bx + w > up.x - 8 && by + h > up.y && by < up.y + up.h) {
      return true;
    }
  }
  for (const p of act.platforms) {
    if (p.kind === "bounce" || p.kind === "boost") {
      if (bx < p.x + p.w + 2 && bx + w > p.x - 2 && by + h > p.y - 2 && by < p.y + p.h + 2) {
        return true;
      }
      continue;
    }
    const rx = p.kind === "moving" && p.moveAxis === "x" ? (p.moveRange ?? 60) : 0;
    const ry = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 48) : 0;
    const padX = p.kind === "qblock" || p.kind === "breakable" ? 8 : 6;
    const padTop = strictHeadroom ? 44 : 14;
    const padBot = strictHeadroom ? 30 : 12;
    if (
      bx < p.x + p.w + rx + padX &&
      bx + w > p.x - rx - padX &&
      by + h > p.y - ry - padTop &&
      by < p.y + p.h + ry + padBot
    ) {
      return true;
    }
  }
  return false;
}

function sharesBridgeColumn(
  bx: number,
  by: number,
  w: number,
  platforms: readonly StickerPlatform[],
  allowFarVertical: boolean
): boolean {
  const candCx = bx + w / 2;
  const centerThresh = allowFarVertical
    ? 36
    : Math.max(48, Math.round(w * 0.45));
  for (const p of platforms) {
    if (!p.id.includes("-bridge-")) continue;
    const pCx = p.x + p.w / 2;
    const sameCol =
      Math.abs(p.x - bx) <= 32 ||
      Math.abs(pCx - candCx) <= centerThresh;
    if (!sameCol) continue;
    if (!allowFarVertical || Math.abs(p.y - by) < 260) {
      return true;
    }
  }
  return false;
}

function repairTargetReachability(
  nextAct: StickerActDef,
  def: StickerGameDef,
  targetIdx: number,
  tag: string
): void {
  const g = getEffectiveGravity(def, nextAct);
  const jumpApex = (def.jumpPower * def.jumpPower) / (2 * g);
  const maxBridgeClimb = Math.min(
    Math.floor(jumpApex * 1.02),
    Math.max(32, Math.floor(jumpApex * 0.78))
  );
  const airTime = (2 * def.jumpPower) / g;
  const maxBridgeStepX = Math.max(48, Math.floor(def.speed * airTime * 0.56));
  const targetId = nextAct.platforms[targetIdx]?.id;
  if (!targetId) return;

  for (let attempt = 0; attempt < 48 && nextAct.platforms.length < 142; attempt += 1) {
    const { visited } = computeVisitedPlatforms(nextAct, def);
    const curTargetIdx = nextAct.platforms.findIndex((p) => p.id === targetId);
    if (curTargetIdx < 0 || visited.has(curTargetIdx)) return;

    const targetPlat = nextAct.platforms[curTargetIdx]!;
    const visitedIndices = Array.from(visited);
    const nonBreakable = visitedIndices.filter(
      (vIdx) => nextAct.platforms[vIdx]!.kind !== "breakable"
    );
    const anchorPool = nonBreakable.length > 0 ? nonBreakable : visitedIndices;

    const climbing =
      nextAct.archetype === "tower" &&
      targetPlat.y < Math.max(...visitedIndices.map((i) => nextAct.platforms[i]!.y));
    const allRankedAnchors = anchorPool
      .map((vIdx) => {
        const p = nextAct.platforms[vIdx]!;
        const dx = Math.abs(p.x + p.w / 2 - (targetPlat.x + targetPlat.w / 2));
        const dy = Math.abs(p.y - targetPlat.y);
        const kindPenalty =
          p.kind === "qblock" || p.kind === "crumbling"
            ? 180
            : p.kind === "moving"
              ? 60
              : 0;
        const score = climbing
          ? dy * 3.2 + dx * 0.55 + kindPenalty
          : Math.hypot(dx, dy * 1.4) + kindPenalty;
        return { vIdx, score };
      })
      .sort((a, b) => a.score - b.score);

    if (allRankedAnchors.length === 0) return;
    const anchorBuckets =
      allRankedAnchors.length > 8
        ? [allRankedAnchors.slice(0, 8), allRankedAnchors.slice(8)]
        : [allRankedAnchors];

    const unvisitedPlatforms = nextAct.platforms.filter(
      (u, idx) =>
        !visited.has(idx) &&
        u.kind !== "bounce" &&
        u.kind !== "boost" &&
        u.kind !== "breakable"
    );

    let bestPlat: StickerPlatform | null = null;
    let bestCandScore = Infinity;
    const candId = `a${nextAct.index}-bridge-${tag}-${attempt}`;

    const hasGate = nextAct.platforms.some(
      (p) => p.id.includes("-gate") || p.id.includes("-tgate")
    );
    const hasUpdrafts = (nextAct.updrafts?.length ?? 0) > 0;
    const evalCtx = { hasGate };
    const anchorMaxRise = new Map<number, number>();
    for (const { vIdx } of allRankedAnchors) {
      const p = nextAct.platforms[vIdx]!;
      const bInfo = getPlatformBounceInfo(p, def, nextAct, g);
      const nbRise = maxSpanForNonBounce(p, 0, def, nextAct, g).maxRise;
      anchorMaxRise.set(vIdx, bInfo ? Math.max(nbRise, bInfo.superMaxRise) : nbRise);
    }

    for (const anchorBucket of anchorBuckets) {
      if (bestPlat) break;
      for (const allowFarVertical of [false, true]) {
        if (bestPlat) break;
        for (const w of [136, 92, 72]) {
          if (bestPlat) break;
          const yOffsets = [0, 18, -16, 36, -28, -48, 56];

          for (const yOffset of yOffsets) {
            for (const { vIdx } of anchorBucket) {
              const pFrom = nextAct.platforms[vIdx]!;
              const toCx = targetPlat.x + targetPlat.w / 2;
              const fromCx = pFrom.x + pFrom.w / 2;
              const fromEdgeX =
                toCx >= pFrom.x + pFrom.w
                  ? pFrom.x + pFrom.w
                  : toCx <= pFrom.x
                    ? pFrom.x
                    : toCx;
              const dx = toCx - fromEdgeX;
              const dy = targetPlat.y - pFrom.y;

              let staggerDir = attempt % 2 === 0 ? 1 : -1;
              if (fromCx > nextAct.worldWidth * 0.72) staggerDir = -1;
              else if (fromCx < nextAct.worldWidth * 0.28) staggerDir = 1;

              let nextCx: number;
              if (Math.abs(dx) < 30) {
                const staggerMag = Math.min(Math.max(76, Math.round(maxBridgeStepX * 0.9)), 125);
                nextCx = Math.round(fromEdgeX + staggerDir * staggerMag);
              } else {
                const stepX = Math.max(-maxBridgeStepX, Math.min(maxBridgeStepX, dx));
                nextCx = Math.round(fromEdgeX + stepX * 0.78);
              }

              const baseBx = Math.max(0, Math.min(nextAct.worldWidth - w, Math.round(nextCx - w / 2)));
              const baseByRaw =
                dy < 0
                  ? Math.round(pFrom.y + Math.max(-maxBridgeClimb, dy))
                  : Math.round(pFrom.y + Math.min(85, dy));
              const baseBy = Math.max(120, Math.min(nextAct.worldHeight - 40, baseByRaw));
              const candY = baseBy + yOffset;
              if (candY < 120 || candY > nextAct.worldHeight - 40) continue;
              if (!hasUpdrafts && pFrom.kind !== "moving" && pFrom.y - candY > (anchorMaxRise.get(vIdx) ?? jumpApex)) {
                continue;
              }

              const xOffsets =
                Math.abs(dx) < 30
                  ? [0, staggerDir * 45, -staggerDir * 45, staggerDir * 90, -staggerDir * 90, staggerDir * 145, -staggerDir * 145, staggerDir * 210, -staggerDir * 210]
                  : [0, staggerDir * 45, -staggerDir * 45, staggerDir * 95, -staggerDir * 95, staggerDir * 155, -staggerDir * 155, staggerDir * 220, -staggerDir * 220];

              for (const xOffset of xOffsets) {
                const candX = Math.max(0, Math.min(nextAct.worldWidth - w, baseBx + xOffset));

                const candPlat: StickerPlatform = {
                  id: candId,
                  x: candX,
                  y: candY,
                  w,
                  h: 22,
                  kind: "solid",
                };
                if (!canJumpBetween(pFrom, candPlat, def, nextAct, evalCtx)) continue;
                if (sharesBridgeColumn(candX, candY, w, nextAct.platforms, allowFarVertical)) continue;
                if (hasRepairSpotConflict(candX, candY, w, 22, nextAct, !allowFarVertical)) continue;

                const reachesTarget = canJumpBetween(candPlat, targetPlat, def, nextAct, evalCtx);
                const unlocksStep =
                  !reachesTarget &&
                  unvisitedPlatforms.some(
                    (u) => Math.abs(u.y - candPlat.y) <= 140 && canJumpBetween(candPlat, u, def, nextAct, evalCtx)
                  );
                const distScore =
                  horizGapBetween(candPlat, targetPlat) +
                  Math.abs(candPlat.y - targetPlat.y) * 1.4 -
                  (reachesTarget ? 1000 : unlocksStep ? 450 : 0);
                if (bestPlat === null || distScore < bestCandScore) {
                  bestPlat = candPlat;
                  bestCandScore = distScore;
                }
              }
            }
            if (bestPlat) break;
          }
        }
      }
    }

    if (bestPlat === null) return;
    nextAct.platforms.push(bestPlat);
  }
}

function repairActBridges(act: StickerActDef, def: StickerGameDef): StickerActDef {
  const existingIds = new Set(act.platforms.map((p) => p.id));
  const nextAct: StickerActDef = {
    ...act,
    platforms: [...act.platforms],
  };

  for (const key of nextAct.keys ?? []) {
    const keyIdx = findSupportingPlatformIndex(nextAct.platforms, key.x, key.y + 38);
    if (keyIdx >= 0) {
      repairTargetReachability(nextAct, def, keyIdx, `key-${key.id}`);
    }
  }

  const goalIdx = findSupportingPlatformIndex(nextAct.platforms, nextAct.goal.x, nextAct.goal.y + 52);
  if (goalIdx >= 0) {
    repairTargetReachability(nextAct, def, goalIdx, "goal");
  }

  if (isActReachableBfs(nextAct, def)) {
    const addedBridgeIds = nextAct.platforms
      .filter((p) => !existingIds.has(p.id) && p.id.includes("-bridge-"))
      .map((p) => p.id);
    if (addedBridgeIds.length >= 2) {
      for (let i = addedBridgeIds.length - 1; i >= 0; i -= 1) {
        const removeId = addedBridgeIds[i]!;
        const pruned: StickerActDef = {
          ...nextAct,
          platforms: nextAct.platforms.filter((p) => p.id !== removeId),
        };
        if (isActReachableBfs(pruned, def)) {
          nextAct.platforms = pruned.platforms;
        }
      }
    }
  }

  return nextAct;
}

/**
 * Verifies every act of a StickerGameDef is parabolically BFS-reachable from spawn
 * to every key and the finish goal, repairing unreachable gaps with physics-adapted stepping stones.
 */
export function validateAndRepairStickerPlatformer(
  def: StickerGameDef
): { definition: StickerGameDef; report: StickerValidationReport } {
  const repairedActs: number[] = [];
  const actReachable: boolean[] = [];
  let addedBridgesCount = 0;

  const nextActs = def.acts.map((act, idx) => {
    if (isActReachableBfs(act, def)) {
      actReachable.push(true);
      return act;
    }
    const prevIds = new Set(act.platforms.map((p) => p.id));
    const fixed = repairActBridges(act, def);
    const nowOk = isActReachableBfs(fixed, def);
    addedBridgesCount += fixed.platforms.filter(
      (p) => !prevIds.has(p.id) && p.id.includes("-bridge-")
    ).length;
    repairedActs.push(idx);
    actReachable.push(nowOk);
    return fixed;
  });

  return {
    definition: {
      ...def,
      acts: nextActs,
    },
    report: {
      ok: actReachable.every(Boolean),
      repairedActs,
      actReachable,
      addedBridgesCount,
    },
  };
}
