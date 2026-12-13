import type {
  StickerActDef,
  StickerGameDef,
  StickerPlatform,
} from "@kids-game/shared";

export interface StickerValidationReport {
  ok: boolean;
  repairedActs: number[];
  actReachable: boolean[];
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

/**
 * True parabolic jump reachability check with a 22% kid safety margin so mandatory jumps
 * never require frame-perfect timing or optional movement abilities.
 */
function canJumpBetween(
  from: StickerPlatform,
  to: StickerPlatform,
  def: StickerGameDef,
  act: StickerActDef
): boolean {
  const g = getEffectiveGravity(def, act);
  const fromY = effectiveYRange(from);
  const toY = effectiveYRange(to);
  const rise = fromY.minY - toY.maxY;

  const hasLocalBounce =
    from.kind === "bounce" ||
    act.platforms.some(
      (b) =>
        b.id !== from.id &&
        b.kind === "bounce" &&
        b.x + b.w >= from.x - 16 &&
        b.x <= from.x + from.w + 16 &&
        Math.abs(b.y + b.h - from.y) <= 24
    );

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

  // Check if an updraft bridges `from` -> `to`
  const updrafts = act.updrafts ?? [];
  for (const up of updrafts) {
    const upLeft = up.x;
    const upRight = up.x + up.w;
    const gapToUp =
      upRight < from.x
        ? from.x - upRight
        : upLeft > from.x + from.w
          ? upLeft - (from.x + from.w)
          : 0;
    const upToTargetGap =
      to.x + to.w < upLeft
        ? upLeft - (to.x + to.w)
        : to.x > upRight
          ? to.x - upRight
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

  const desiredBounceHeight = (act.twist ?? def.twist) === "trampoline_chaos" ? 260 : 215;
  const bounceV0 = Math.max(640, Math.sqrt(2 * g * desiredBounceHeight));
  const v0 = hasLocalBounce ? bounceV0 : def.jumpPower;
  const jumpApex = (v0 * v0) / (2 * g);
  const maxRise = hasLocalBounce ? jumpApex * 0.84 : jumpApex * 1.18;
  if (rise > maxRise) {
    return false;
  }

  const effV0 = !hasLocalBounce && rise > jumpApex * 0.82 ? v0 * 1.24 : v0;
  const underRoot = Math.max(0, effV0 * effV0 - 2 * g * rise);
  const airTime = (effV0 + Math.sqrt(underRoot)) / g;
  const speedScale = hasLocalBoost ? 1.42 : 1.0;
  const safeHorizSpan = def.speed * speedScale * airTime * 0.78;
  const gap = horizGapBetween(from, to);

  return gap <= safeHorizSpan;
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

  visited.add(startIdx);
  collectSwitchesOn(act.platforms[startIdx]!);
  const queue: number[] = [startIdx];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const fromPlat = act.platforms[curr]!;
    for (let next = 0; next < act.platforms.length; next += 1) {
      if (visited.has(next)) continue;
      const toPlat = act.platforms[next]!;
      if (toPlat.kind === "bridge" && toPlat.triggerId && !activatedTriggers.has(toPlat.triggerId)) {
        continue;
      }
      if (canJumpBetween(fromPlat, toPlat, def, act)) {
        visited.add(next);
        queue.push(next);
        if (collectSwitchesOn(toPlat)) {
          // Newly opened bridge may be reachable from any previously visited platform
          for (const vIdx of visited) {
            if (!queue.includes(vIdx)) queue.push(vIdx);
          }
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

function repairTargetReachability(
  nextAct: StickerActDef,
  def: StickerGameDef,
  targetIdx: number,
  tag: string
): void {
  const g = getEffectiveGravity(def, nextAct);
  const maxRise = ((def.jumpPower * def.jumpPower) / (2 * g)) * 0.84;
  const maxBridgeClimb = Math.max(36, Math.floor(maxRise * 0.85));
  const airTime = (2 * def.jumpPower) / g;
  const maxBridgeStepX = Math.max(64, Math.floor(def.speed * airTime * 0.52));

  for (let attempt = 0; attempt < 28 && nextAct.platforms.length < 142; attempt += 1) {
    const { visited } = computeVisitedPlatforms(nextAct, def);
    if (visited.has(targetIdx)) return;

    const targetPlat = nextAct.platforms[targetIdx]!;
    let bestFromIdx = -1;
    let bestScore = Infinity;

    for (const vIdx of visited) {
      const p = nextAct.platforms[vIdx]!;
      const dx = Math.abs(p.x + p.w / 2 - (targetPlat.x + targetPlat.w / 2));
      const dy = Math.abs(p.y - targetPlat.y);
      const kindPenalty = p.kind === "qblock" || p.kind === "crumbling" ? 120 : 0;
      const score = Math.hypot(dx, dy * 1.4) + kindPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestFromIdx = vIdx;
      }
    }
    if (bestFromIdx < 0) return;

    const pFrom = nextAct.platforms[bestFromIdx]!;
    const toCx = targetPlat.x + targetPlat.w / 2;
    const fromEdgeX =
      toCx >= pFrom.x + pFrom.w
        ? pFrom.x + pFrom.w
        : toCx <= pFrom.x
          ? pFrom.x
          : toCx;
    const dx = toCx - fromEdgeX;
    const dy = targetPlat.y - pFrom.y;

    const w = 136;
    const stepX = Math.max(-maxBridgeStepX, Math.min(maxBridgeStepX, dx));
    const nextCx = Math.round(fromEdgeX + (Math.abs(stepX) < 30 ? 0 : stepX * 0.78));
    let bx = Math.max(0, Math.min(nextAct.worldWidth - w, Math.round(nextCx - w / 2)));
    let by = Math.round(pFrom.y + Math.max(-maxBridgeClimb, Math.min(85, dy)));
    by = Math.max(120, Math.min(nextAct.worldHeight - 40, by));

    // Avoid placing a repair stepping stone directly on top of spikes, timed_spikes, existing platforms, or updrafts
    for (const hz of nextAct.hazards) {
      if (bx < hz.x + hz.w && bx + w > hz.x && by + 22 > hz.y && by < hz.y + hz.h) {
        by = Math.max(120, hz.y - 28);
      }
    }
    for (const tr of nextAct.traps ?? []) {
      if (tr.kind === "timed_spikes") {
        const tw = tr.w ?? 52;
        const th = tr.h ?? 18;
        if (bx < tr.x + tw && bx + w > tr.x && by + 22 > tr.y && by < tr.y + th) {
          by = Math.max(120, tr.y - 28);
        }
      }
    }
    for (const p of nextAct.platforms) {
      if (p.kind === "bounce" || p.kind === "boost") continue;
      const rx = p.kind === "moving" && p.moveAxis === "x" ? (p.moveRange ?? 60) : 0;
      const ry = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 48) : 0;
      const pad = p.kind === "qblock" || p.kind === "breakable" ? 8 : 2;
      if (
        bx < p.x + p.w + rx + pad &&
        bx + w > p.x - rx - pad &&
        by + 22 > p.y - ry - pad &&
        by < p.y + p.h + ry + pad
      ) {
        by = Math.max(120, p.y - ry - 34);
      }
    }
    for (const up of nextAct.updrafts ?? []) {
      if (bx < up.x + up.w + 8 && bx + w > up.x - 8 && by + 22 > up.y && by < up.y + up.h) {
        const shiftRight = up.x + up.w + 14;
        const shiftLeft = up.x - w - 14;
        if (shiftRight + w <= nextAct.worldWidth) {
          bx = shiftRight;
        } else if (shiftLeft >= 0) {
          bx = shiftLeft;
        }
      }
    }

    nextAct.platforms.push({
      id: `a${nextAct.index}-bridge-${tag}-${attempt}`,
      x: bx,
      y: by,
      w,
      h: 22,
      kind: "solid",
    });
  }
}

function repairActBridges(act: StickerActDef, def: StickerGameDef): StickerActDef {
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

  const nextActs = def.acts.map((act, idx) => {
    if (isActReachableBfs(act, def)) {
      actReachable.push(true);
      return act;
    }
    const fixed = repairActBridges(act, def);
    const nowOk = isActReachableBfs(fixed, def);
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
    },
  };
}
