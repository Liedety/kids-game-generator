import type { FreeHeroAction, FreeLoseType, FreeStageDef } from "../schemas/free.js";
import {
  createFreeStageState,
  FREE_FIXED_DT,
  FREE_HERO_BASE_SPEED,
  FREE_TILE_SIZE,
  hasFreeLineOfSight,
  isFreeTileWalkable,
  stepFreeStage,
  type FreeEntityRuntime,
  type FreeInputState,
  type FreeStageState,
} from "./freeCore.js";

export interface FreeBfsGridResult {
  width: number;
  height: number;
  dist: Int16Array;
  reachableCount: number;
  farthest: { x: number; y: number; dist: number };
}

export interface FreeBfsCheckResult {
  ok: boolean;
  reasons: string[];
  reachableCount: number;
  estimatedMinSeconds: number;
  exitDistance: number;
}

export interface FreeBotOptions {
  heroAction?: FreeHeroAction;
  heroSpeed?: number;
  maxGameSeconds?: number;
  cpuBudgetMs?: number;
  passiveThreats?: boolean;
}

export interface FreeBotRunResult {
  status: "won" | "lost" | "timeout" | "budget_exceeded";
  elapsedSec: number;
  loseReason?: FreeLoseType;
  steps: number;
  durationMs: number;
  survivedFirst3Sec: boolean;
}

const DIRS_4: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function computeFreeBfsDistances(
  stage: FreeStageDef,
  startX = stage.spawn.x,
  startY = stage.spawn.y
): FreeBfsGridResult {
  const w = stage.width;
  const h = stage.height;
  const total = w * h;
  const dist = new Int16Array(total);
  dist.fill(-1);

  if (!isFreeTileWalkable(stage, startX, startY)) {
    return {
      width: w,
      height: h,
      dist,
      reachableCount: 0,
      farthest: { x: startX, y: startY, dist: 0 },
    };
  }

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const startIdx = startY * w + startX;
  dist[startIdx] = 0;
  queue[tail++] = startIdx;

  let reachableCount = 0;
  let farX = startX;
  let farY = startY;
  let farDist = 0;

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const cd = dist[cur];
    reachableCount += 1;
    if (cd > farDist) {
      farDist = cd;
      farX = cx;
      farY = cy;
    }

    for (let i = 0; i < 4; i += 1) {
      const nx = cx + DIRS_4[i][0];
      const ny = cy + DIRS_4[i][1];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (dist[nIdx] !== -1) continue;
      if (!isFreeTileWalkable(stage, nx, ny)) continue;
      dist[nIdx] = cd + 1;
      queue[tail++] = nIdx;
    }
  }

  return {
    width: w,
    height: h,
    dist,
    reachableCount,
    farthest: { x: farX, y: farY, dist: farDist },
  };
}

function estimateTourDistance(
  start: { x: number; y: number },
  points: ReadonlyArray<{ x: number; y: number }>,
  limitCount: number
): number {
  const remaining = points.map((p) => ({ ...p }));
  let cx = start.x;
  let cy = start.y;
  let total = 0;
  const count = Math.min(limitCount, remaining.length);
  for (let step = 0; step < count; step += 1) {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const d = Math.abs(remaining[i].x - cx) + Math.abs(remaining[i].y - cy);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    total += bestD;
    cx = remaining[bestIdx].x;
    cy = remaining[bestIdx].y;
    remaining.splice(bestIdx, 1);
  }
  return total;
}

export function checkFreeStageBfs(stage: FreeStageDef): FreeBfsCheckResult {
  const reasons: string[] = [];
  const bfs = computeFreeBfsDistances(stage);
  const w = stage.width;

  const tileDist = (x: number, y: number): number => {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= w || ty >= stage.height) return -1;
    return bfs.dist[ty * w + tx];
  };

  if (bfs.reachableCount < 16) {
    reasons.push(`Слишком мало достижимых клеток (${bfs.reachableCount} < 16)`);
  }

  const tilesPerSec = FREE_HERO_BASE_SPEED / FREE_TILE_SIZE;
  let estimatedMinSeconds = 5;
  let exitDistance = -1;

  if (stage.exit) {
    exitDistance = tileDist(stage.exit.x, stage.exit.y);
  }

  const win = stage.win;
  if (win.type === "collect_n") {
    const matching = stage.instances.filter(
      (i) =>
        i.behavior === "collectible" &&
        (win.target === undefined || i.entityId === win.target)
    );
    const reachable = matching.filter((i) => tileDist(i.x, i.y) >= 0);
    const needed = win.n ?? 1;
    if (reachable.length < needed) {
      reasons.push(
        `Достижимых предметов для collect_n недостаточно (${reachable.length} < ${needed})`
      );
    }
    const tourTiles = estimateTourDistance(
      stage.spawn,
      reachable.map((r) => ({ x: Math.floor(r.x), y: Math.floor(r.y) })),
      needed
    );
    estimatedMinSeconds = Math.max(4, (tourTiles * 1.25) / tilesPerSec);
  } else if (win.type === "deliver_n") {
    const base = stage.base ?? stage.spawn;
    const baseDist = tileDist(base.x, base.y);
    if (baseDist < 0) {
      reasons.push("База доставки (base) недостижима от точки старта по BFS");
    }
    const matching = stage.instances.filter(
      (i) =>
        i.behavior === "collectible" &&
        (win.target === undefined || i.entityId === win.target)
    );
    const reachable = matching.filter((i) => tileDist(i.x, i.y) >= 0);
    const needed = win.n ?? 1;
    if (reachable.length < needed) {
      reasons.push(
        `Достижимых предметов для deliver_n недостаточно (${reachable.length} < ${needed})`
      );
    }
    const sorted = [...reachable]
      .map((r) => Math.abs(r.x - base.x) + Math.abs(r.y - base.y))
      .sort((a, b) => a - b)
      .slice(0, needed);
    const roundTripTiles =
      (sorted.reduce((sum, d) => sum + d * 2, 0) + Math.max(0, baseDist));
    estimatedMinSeconds = Math.max(6, (roundTripTiles * 1.25) / tilesPerSec);
  } else if (win.type === "defeat_boss") {
    if (!stage.boss) {
      reasons.push("Цель defeat_boss требует наличие boss на этапе");
    } else {
      const bossDist = tileDist(stage.boss.x, stage.boss.y);
      if (bossDist < 0) {
        reasons.push("Босс недостижим от точки старта по BFS");
      }
      estimatedMinSeconds = Math.max(
        8,
        (bossDist * 1.2) / tilesPerSec + stage.boss.hp * 1.8
      );
    }
  } else if (win.type === "defeat_n") {
    const matching = stage.instances.filter(
      (i) =>
        i.role === "enemy" &&
        i.behavior !== "collectible" &&
        (win.target === undefined || i.entityId === win.target)
    );
    const reachable = matching.filter((i) => tileDist(i.x, i.y) >= 0);
    const needed = win.n ?? 1;
    if (reachable.length < needed) {
      reasons.push(
        `Достижимых врагов для defeat_n недостаточно (${reachable.length} < ${needed})`
      );
    }
    const tourTiles = estimateTourDistance(
      stage.spawn,
      reachable.map((r) => ({ x: Math.floor(r.x), y: Math.floor(r.y) })),
      needed
    );
    estimatedMinSeconds = Math.max(5, (tourTiles * 1.2) / tilesPerSec + needed * 1.0);
  } else if (win.type === "reach_exit") {
    if (!stage.exit) {
      reasons.push("Цель reach_exit требует наличие exit на этапе");
    } else if (exitDistance < 0) {
      reasons.push("Выход exit недостижим от точки старта по BFS");
    } else {
      estimatedMinSeconds = Math.max(4, (exitDistance * 1.2) / tilesPerSec);
      if (stage.exit.locked) {
        const openTrig = stage.triggers.find((t) => t.then === "open_exit");
        if (!openTrig) {
          reasons.push("Выход заперт (locked=true), но нет триггера open_exit");
        } else if (openTrig.when === "collected_all" || openTrig.when === "collected_n") {
          const filterItem =
            openTrig.entityId !== undefined &&
            stage.instances.some(
              (i) => i.behavior === "collectible" && i.entityId === openTrig.entityId
            );
          const items = stage.instances.filter(
            (i) =>
              i.behavior === "collectible" &&
              (!filterItem || i.entityId === openTrig.entityId)
          );
          const reachableItems = items.filter((i) => tileDist(i.x, i.y) >= 0);
          const reqCount =
            openTrig.when === "collected_all"
              ? items.length
              : Math.max(1, openTrig.value ?? 1);
          if (items.length === 0 || reachableItems.length < reqCount) {
            reasons.push(
              `Триггер open_exit невыполним: достижимых предметов ${reachableItems.length} из ${reqCount}`
            );
          } else {
            const tourTiles = estimateTourDistance(
              stage.spawn,
              reachableItems.map((r) => ({ x: Math.floor(r.x), y: Math.floor(r.y) })),
              reqCount
            );
            estimatedMinSeconds = Math.max(
              6,
              ((tourTiles + exitDistance) * 1.2) / tilesPerSec
            );
          }
        } else if (openTrig.when === "defeated_n") {
          const filterFoe =
            openTrig.entityId !== undefined &&
            stage.instances.some(
              (i) =>
                i.role === "enemy" &&
                i.behavior !== "collectible" &&
                i.entityId === openTrig.entityId
            );
          const foes = stage.instances.filter(
            (i) =>
              i.role === "enemy" &&
              i.behavior !== "collectible" &&
              (!filterFoe || i.entityId === openTrig.entityId)
          );
          const reachableFoes = foes.filter((i) => tileDist(i.x, i.y) >= 0);
          const reqCount = Math.max(1, openTrig.value ?? 1);
          if (reachableFoes.length < reqCount) {
            reasons.push(
              `Триггер open_exit (defeated_n) невыполним: врагов ${reachableFoes.length} < ${reqCount}`
            );
          }
        } else if (openTrig.when === "timer") {
          const tVal = openTrig.value ?? 10;
          for (const loseRule of stage.lose) {
            if (loseRule.type === "timer_out" && loseRule.seconds !== undefined && tVal >= loseRule.seconds) {
              reasons.push(
                `Триггер open_exit по таймеру (${tVal} с) не успеет до timer_out (${loseRule.seconds} с)`
              );
              break;
            }
          }
          estimatedMinSeconds = Math.max(
            estimatedMinSeconds,
            tVal + exitDistance / tilesPerSec
          );
        }
      }
    }
  } else if (win.type === "survive_seconds") {
    estimatedMinSeconds = Math.min(90, win.seconds ?? 20);
  }

  return {
    ok: reasons.length === 0,
    reasons,
    reachableCount: bfs.reachableCount,
    estimatedMinSeconds: Math.round(estimatedMinSeconds * 10) / 10,
    exitDistance,
  };
}

// --- Fast Flat-Buffer A* Pathfinder for Headless Bot ---

class AStarBuffers {
  readonly width: number;
  readonly height: number;
  readonly size: number;
  readonly walkable: Uint8Array;
  readonly walkableIndices: Int32Array;
  readonly walkableCount: number;
  readonly gScore: Float32Array;
  readonly fScore: Float32Array;
  readonly cameFrom: Int32Array;
  readonly seenEpoch: Uint32Array;
  readonly closedEpoch: Uint32Array;
  readonly heap: Int32Array;
  readonly danger: Float32Array;
  readonly walkNeighbors: Uint8Array;
  readonly bfsDist: Int16Array;
  readonly bfsQueue: Int32Array;
  private epoch = 0;

  constructor(stage: FreeStageDef, bfs: FreeBfsGridResult) {
    this.width = stage.width;
    this.height = stage.height;
    this.size = stage.width * stage.height;
    this.walkable = new Uint8Array(this.size);
    this.gScore = new Float32Array(this.size);
    this.fScore = new Float32Array(this.size);
    this.cameFrom = new Int32Array(this.size);
    this.seenEpoch = new Uint32Array(this.size);
    this.closedEpoch = new Uint32Array(this.size);
    this.heap = new Int32Array(this.size * 2 + 8);
    this.danger = new Float32Array(this.size);
    this.walkNeighbors = new Uint8Array(this.size);
    this.bfsDist = new Int16Array(this.size);
    this.bfsQueue = new Int32Array(this.size);

    const w = stage.width;
    const h = stage.height;
    const walkList: number[] = [];

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (!isFreeTileWalkable(stage, x, y)) continue;
        const idx = y * w + x;
        this.walkable[idx] = 1;
        let cnt = 0;
        for (let i = 0; i < 4; i += 1) {
          if (isFreeTileWalkable(stage, x + DIRS_4[i][0], y + DIRS_4[i][1])) {
            cnt += 1;
          }
        }
        this.walkNeighbors[idx] = cnt;
        if (x > 0 && x < w - 1 && y > 0 && y < h - 1 && bfs.dist[idx] >= 0) {
          walkList.push(idx);
        }
      }
    }
    this.walkableIndices = Int32Array.from(walkList);
    this.walkableCount = walkList.length;
  }

  computeBfsDistancesInPlace(startX: number, startY: number): Int16Array {
    const w = this.width;
    const h = this.height;
    const dist = this.bfsDist;
    const queue = this.bfsQueue;
    const walkable = this.walkable;
    dist.fill(-1);

    const startIdx = startY * w + startX;
    if (startX < 0 || startY < 0 || startX >= w || startY >= h || !walkable[startIdx]) {
      return dist;
    }

    let head = 0;
    let tail = 0;
    dist[startIdx] = 0;
    queue[tail++] = startIdx;

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      const nextDist = dist[cur] + 1;

      if (cx + 1 < w) {
        const nIdx = cur + 1;
        if (dist[nIdx] === -1 && walkable[nIdx]) {
          dist[nIdx] = nextDist;
          queue[tail++] = nIdx;
        }
      }
      if (cx - 1 >= 0) {
        const nIdx = cur - 1;
        if (dist[nIdx] === -1 && walkable[nIdx]) {
          dist[nIdx] = nextDist;
          queue[tail++] = nIdx;
        }
      }
      if (cy + 1 < h) {
        const nIdx = cur + w;
        if (dist[nIdx] === -1 && walkable[nIdx]) {
          dist[nIdx] = nextDist;
          queue[tail++] = nIdx;
        }
      }
      if (cy - 1 >= 0) {
        const nIdx = cur - w;
        if (dist[nIdx] === -1 && walkable[nIdx]) {
          dist[nIdx] = nextDist;
          queue[tail++] = nIdx;
        }
      }
    }

    return dist;
  }

  computeDangerMap(state: FreeStageState): void {
    const danger = this.danger;
    danger.fill(0);
    if (state.passiveThreats) return;

    const w = this.width;
    const h = this.height;

    const addSplash = (tx: number, ty: number, centerCost: number, adjCost: number) => {
      if (tx >= 0 && ty >= 0 && tx < w && ty < h) {
        danger[ty * w + tx] += centerCost;
      }
      if (tx + 1 < w && ty >= 0 && ty < h) danger[ty * w + tx + 1] += adjCost;
      if (tx - 1 >= 0 && ty >= 0 && ty < h) danger[ty * w + tx - 1] += adjCost;
      if (ty + 1 < h && tx >= 0 && tx < w) danger[(ty + 1) * w + tx] += adjCost;
      if (ty - 1 >= 0 && tx >= 0 && tx < w) danger[(ty - 1) * w + tx] += adjCost;
    };

    for (const ent of state.entities) {
      if (!ent.alive || ent.collected || ent.behavior === "collectible") continue;
      const tx = Math.floor((ent.x + ent.w / 2) / FREE_TILE_SIZE);
      const ty = Math.floor((ent.y + ent.h / 2) / FREE_TILE_SIZE);
      if (ent.behavior === "timed_hazard") {
        if (ent.hazardPhase === "active") {
          addSplash(tx, ty, 14, 3);
        } else if (ent.hazardPhase === "telegraph") {
          addSplash(tx, ty, 9, 2);
        }
      } else if (ent.stunTimer <= 0) {
        const cCost = ent.behavior === "chase" ? 10 : 7;
        const aCost = ent.behavior === "chase" ? 4.5 : 2.5;
        addSplash(tx, ty, cCost, aCost);
      }
    }

    for (const proj of state.projectiles) {
      if (proj.fromHero) continue;
      const tx = Math.floor(proj.x / FREE_TILE_SIZE);
      const ty = Math.floor(proj.y / FREE_TILE_SIZE);
      addSplash(tx, ty, 12, 3);
      const ntx = Math.floor((proj.x + proj.vx * 0.18) / FREE_TILE_SIZE);
      const nty = Math.floor((proj.y + proj.vy * 0.18) / FREE_TILE_SIZE);
      addSplash(ntx, nty, 8, 2);
    }

    if (state.boss && state.boss.alive) {
      const btx = Math.floor((state.boss.x + state.boss.w / 2) / FREE_TILE_SIZE);
      const bty = Math.floor((state.boss.y + state.boss.h / 2) / FREE_TILE_SIZE);
      const urgentBoss =
        state.boss.aiState === "telegraph" || state.boss.aiState === "attack";
      addSplash(btx, bty, urgentBoss ? 18 : 12, urgentBoss ? 7 : 4);
    }

    for (const crate of state.crates) {
      if (crate.broken) continue;
      const ctx = Math.floor((crate.x + crate.w / 2) / FREE_TILE_SIZE);
      const cty = Math.floor((crate.y + crate.h / 2) / FREE_TILE_SIZE);
      if (ctx >= 0 && cty >= 0 && ctx < w && cty < h) {
        danger[cty * w + ctx] += 18;
      }
    }
  }

  findPath(
    startX: number,
    startY: number,
    goalX: number,
    goalY: number
  ): number[] {
    const w = this.width;
    const h = this.height;
    if (
      startX < 0 ||
      startY < 0 ||
      goalX < 0 ||
      goalY < 0 ||
      startX >= w ||
      startY >= h ||
      goalX >= w ||
      goalY >= h
    ) {
      return [];
    }
    const startIdx = startY * w + startX;
    const goalIdx = goalY * w + goalX;
    if (startIdx === goalIdx) return [goalIdx];

    this.epoch += 1;
    if (this.epoch >= 0x7fffffff) {
      this.seenEpoch.fill(0);
      this.closedEpoch.fill(0);
      this.epoch = 1;
    }
    const epoch = this.epoch;

    const gScore = this.gScore;
    const fScore = this.fScore;
    const cameFrom = this.cameFrom;
    const seenEpoch = this.seenEpoch;
    const closedEpoch = this.closedEpoch;
    const heap = this.heap;
    const danger = this.danger;
    const walkable = this.walkable;

    let heapLen = 0;
    const pushHeap = (node: number) => {
      if (heapLen >= heap.length) return;
      let i = heapLen++;
      heap[i] = node;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (fScore[heap[parent]] <= fScore[heap[i]]) break;
        const tmp = heap[parent];
        heap[parent] = heap[i];
        heap[i] = tmp;
        i = parent;
      }
    };

    const popHeap = (): number => {
      const top = heap[0];
      heapLen -= 1;
      if (heapLen > 0) {
        heap[0] = heap[heapLen];
        let i = 0;
        while (true) {
          const left = (i << 1) + 1;
          const right = left + 1;
          let smallest = i;
          if (left < heapLen && fScore[heap[left]] < fScore[heap[smallest]]) {
            smallest = left;
          }
          if (right < heapLen && fScore[heap[right]] < fScore[heap[smallest]]) {
            smallest = right;
          }
          if (smallest === i) break;
          const tmp = heap[i];
          heap[i] = heap[smallest];
          heap[smallest] = tmp;
          i = smallest;
        }
      }
      return top;
    };

    seenEpoch[startIdx] = epoch;
    cameFrom[startIdx] = -1;
    gScore[startIdx] = 0;
    fScore[startIdx] = Math.abs(goalX - startX) + Math.abs(goalY - startY);
    pushHeap(startIdx);

    while (heapLen > 0) {
      const cur = popHeap();
      if (closedEpoch[cur] === epoch) continue;
      if (cur === goalIdx) {
        const rev: number[] = [];
        let node = goalIdx;
        while (node !== -1 && node !== startIdx) {
          rev.push(node);
          node = cameFrom[node];
        }
        rev.reverse();
        return rev;
      }
      closedEpoch[cur] = epoch;
      const cx = cur % w;
      const cy = (cur - cx) / w;
      const curG = gScore[cur];

      for (let i = 0; i < 4; i += 1) {
        const nx = cx + DIRS_4[i][0];
        const ny = cy + DIRS_4[i][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nIdx = ny * w + nx;
        if (!walkable[nIdx] || closedEpoch[nIdx] === epoch) continue;

        const stepCost = 1 + (nIdx === goalIdx ? 0 : danger[nIdx]);
        const tentativeG = curG + stepCost;
        if (seenEpoch[nIdx] !== epoch || tentativeG < gScore[nIdx]) {
          seenEpoch[nIdx] = epoch;
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentativeG;
          fScore[nIdx] = tentativeG + Math.abs(goalX - nx) + Math.abs(goalY - ny);
          pushHeap(nIdx);
        }
      }
    }

    return [];
  }
}

function pickSafestKiteTile(
  state: FreeStageState,
  buffers: AStarBuffers,
  heroTx: number,
  heroTy: number
): { x: number; y: number } {
  const w = buffers.width;
  const threatX: number[] = [];
  const threatY: number[] = [];
  for (const ent of state.entities) {
    if (!ent.alive || ent.collected || ent.behavior === "collectible") continue;
    if (ent.behavior === "timed_hazard" && ent.hazardPhase === "inactive") continue;
    threatX.push((ent.x + ent.w / 2) / FREE_TILE_SIZE);
    threatY.push((ent.y + ent.h / 2) / FREE_TILE_SIZE);
  }
  const tCount = threatX.length;

  let bestX = heroTx;
  let bestY = heroTy;
  let bestScore = -1e9;
  const walkIndices = buffers.walkableIndices;
  const walkCount = buffers.walkableCount;
  const walkNeighbors = buffers.walkNeighbors;
  const danger = buffers.danger;

  for (let k = 0; k < walkCount; k += 1) {
    const idx = walkIndices[k];
    const x = idx % w;
    const y = (idx - x) / w;
    let minThreatDistSq = 400;
    for (let t = 0; t < tCount; t += 1) {
      const dx = x - threatX[t];
      const dy = y - threatY[t];
      const dSq = dx * dx + dy * dy;
      if (dSq < minThreatDistSq) minThreatDistSq = dSq;
    }
    const hdx = x - heroTx;
    const hdy = y - heroTy;
    const distFromHeroSq = hdx * hdx + hdy * hdy;
    const nb = walkNeighbors[idx];
    // Prefer open tiles (more neighbors = not a dead end!) and strong distance from threats
    const mobilityBonus = nb >= 3 ? 2.2 : nb === 2 ? 0.8 : -2.5;
    const moveBonus = distFromHeroSq >= 9 && distFromHeroSq <= 121 ? 1.2 : 0;
    const score =
      Math.sqrt(minThreatDistSq) * 2.5 +
      mobilityBonus +
      moveBonus -
      danger[idx] * 0.6 -
      Math.sqrt(distFromHeroSq) * 0.12;
    if (score > bestScore) {
      bestScore = score;
      bestX = x;
      bestY = y;
    }
  }

  return { x: bestX, y: bestY };
}

function findNearestEntity(
  entities: readonly FreeEntityRuntime[],
  hx: number,
  hy: number,
  predicate: (e: FreeEntityRuntime) => boolean,
  bfsDist?: Int16Array,
  gridW?: number,
  gridH?: number
): FreeEntityRuntime | null {
  let best: FreeEntityRuntime | null = null;
  let bestScore = Infinity;
  for (const e of entities) {
    if (!predicate(e)) continue;
    let score = Math.hypot(e.x + e.w / 2 - hx, e.y + e.h / 2 - hy);
    if (bfsDist && gridW && gridH) {
      const tx = Math.max(
        0,
        Math.min(gridW - 1, Math.floor((e.x + e.w / 2) / FREE_TILE_SIZE))
      );
      const ty = Math.max(
        0,
        Math.min(gridH - 1, Math.floor((e.y + e.h / 2) / FREE_TILE_SIZE))
      );
      const d = bfsDist[ty * gridW + tx];
      if (d >= 0) {
        score = d;
      } else {
        score = 1e6 + score;
      }
    }
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

function computeTargetEnemyHpSum(
  entities: readonly FreeEntityRuntime[],
  targetEntityId: string | undefined
): number {
  let total = 0;
  for (const e of entities) {
    if (
      e.alive &&
      !e.collected &&
      e.role === "enemy" &&
      e.behavior !== "collectible" &&
      (targetEntityId === undefined || e.entityId === targetEntityId)
    ) {
      total += e.hp;
    }
  }
  return total;
}

export function runFreeBotSimulation(
  stage: FreeStageDef,
  seed: number,
  options?: FreeBotOptions
): FreeBotRunResult {
  const startMs = performance.now();
  const maxGameSeconds = options?.maxGameSeconds ?? 90;
  const cpuBudgetMs = options?.cpuBudgetMs ?? 150;
  const deadlineMs = startMs + cpuBudgetMs;
  const maxSteps = Math.ceil(maxGameSeconds / FREE_FIXED_DT) + 1;

  const state = createFreeStageState(stage, seed, {
    heroAction: options?.heroAction,
    heroSpeed: options?.heroSpeed,
    passiveThreats: options?.passiveThreats,
  });

  const bfs = computeFreeBfsDistances(stage);
  const buffers = new AStarBuffers(stage, bfs);
  const w = stage.width;
  const h = stage.height;

  let path: number[] = [];
  let pathCursor = 0;
  let replanCountdown = 0;
  let lastObjective: "collect" | "deliver" | "exit" | "defeat" | "boss" | "survive" | "" = "";
  let lastHeroX = state.hero.x;
  let lastHeroY = state.hero.y;
  let stuckTicks = 0;
  let survivedFirst3Sec = true;
  let engagedNoProgressTicks = 0;
  let lastTrackedEnemyHp = -1;
  let shootSuppressTicks = 0;

  for (let step = 0; step < maxSteps; step += 1) {
    if ((step & 127) === 0 && performance.now() > deadlineMs) {
      return {
        status: "budget_exceeded",
        elapsedSec: state.elapsed,
        steps: step,
        durationMs: performance.now() - startMs,
        survivedFirst3Sec,
      };
    }

    const hx = state.hero.x + state.hero.w / 2;
    const hy = state.hero.y + state.hero.h / 2;
    const heroTx = Math.max(0, Math.min(w - 1, Math.floor(hx / FREE_TILE_SIZE)));
    const heroTy = Math.max(
      0,
      Math.min(h - 1, Math.floor(hy / FREE_TILE_SIZE))
    );

    if (Math.hypot(state.hero.x - lastHeroX, state.hero.y - lastHeroY) < 0.25) {
      stuckTicks += 1;
    } else {
      stuckTicks = 0;
      lastHeroX = state.hero.x;
      lastHeroY = state.hero.y;
    }

    if (shootSuppressTicks > 0) {
      shootSuppressTicks -= 1;
    }

    const input: FreeInputState = {
      dx: 0,
      dy: 0,
      actionA: false,
      actionB: false,
    };

    // Determine primary objective mode
    const win = stage.win;
    let activeObjective: "collect" | "deliver" | "exit" | "defeat" | "boss" | "survive" = "survive";
    let targetEntityId: string | undefined = win.target;

    if (win.type === "collect_n") {
      activeObjective = "collect";
    } else if (win.type === "deliver_n") {
      activeObjective = state.hero.carryingEntityId !== null ? "deliver" : "collect";
    } else if (win.type === "defeat_n") {
      activeObjective = "defeat";
    } else if (win.type === "defeat_boss") {
      activeObjective = "boss";
    } else if (win.type === "survive_seconds") {
      activeObjective = "survive";
    } else if (win.type === "reach_exit") {
      if (state.exitLocked) {
        const openTrig = stage.triggers.find((t) => t.then === "open_exit");
        if (openTrig?.when === "collected_all" || openTrig?.when === "collected_n") {
          activeObjective = "collect";
          const hasMatchingItem =
            openTrig.entityId !== undefined &&
            state.entities.some(
              (e) => e.behavior === "collectible" && e.entityId === openTrig.entityId
            );
          targetEntityId = hasMatchingItem ? openTrig.entityId : undefined;
        } else if (openTrig?.when === "defeated_n") {
          activeObjective = "defeat";
          const hasMatchingFoe =
            openTrig.entityId !== undefined &&
            state.entities.some(
              (e) =>
                e.role === "enemy" &&
                e.behavior !== "collectible" &&
                e.entityId === openTrig.entityId
            );
          targetEntityId = hasMatchingFoe ? openTrig.entityId : undefined;
        } else {
          activeObjective = "survive";
        }
      } else {
        activeObjective = "exit";
      }
    }

    // Fast path: in passiveThreats mode, surviving needs zero kiting or pathfinding
    if (state.passiveThreats && activeObjective === "survive") {
      stepFreeStage(state, input, FREE_FIXED_DT);
      if (state.status === "won") {
        return {
          status: "won",
          elapsedSec: state.elapsed,
          steps: step + 1,
          durationMs: performance.now() - startMs,
          survivedFirst3Sec,
        };
      }
      if (state.status === "lost") {
        if (state.elapsed < 3.0) survivedFirst3Sec = false;
        return {
          status: "lost",
          elapsedSec: state.elapsed,
          loseReason: state.loseReason,
          steps: step + 1,
          durationMs: performance.now() - startMs,
          survivedFirst3Sec,
        };
      }
      continue;
    }

    // Check immediate threats for pulse/dash defense
    let nearestThreatDist = Infinity;
    let threatDx = 0;
    let threatDy = 0;
    if (!state.passiveThreats) {
      for (const ent of state.entities) {
        if (!ent.alive || ent.collected || ent.behavior === "collectible") continue;
        if (ent.behavior === "timed_hazard" && ent.hazardPhase !== "active") continue;
        if (ent.stunTimer > 0) continue;
        const d = Math.hypot(ent.x + ent.w / 2 - hx, ent.y + ent.h / 2 - hy);
        if (d < nearestThreatDist) {
          nearestThreatDist = d;
          threatDx = ent.x + ent.w / 2 - hx;
          threatDy = ent.y + ent.h / 2 - hy;
        }
      }
      for (const proj of state.projectiles) {
        if (proj.fromHero) continue;
        const d = Math.hypot(proj.x - hx, proj.y - hy);
        if (d < nearestThreatDist) {
          nearestThreatDist = d;
          threatDx = proj.x - hx;
          threatDy = proj.y - hy;
        }
      }
    }

    if (nearestThreatDist < 28 && state.hero.action === "pulse" && state.hero.actionCooldown <= 0) {
      input.actionA = true;
    }

    // Slash deflects incoming enemy bullets in melee range
    if (state.hero.action === "slash" && state.hero.actionCooldown <= 0 && !state.passiveThreats) {
      for (const proj of state.projectiles) {
        if (proj.fromHero) continue;
        const pd = Math.hypot(proj.x - hx, proj.y - hy);
        if (pd <= 23) {
          input.dx = (proj.x - hx) / (pd || 1);
          input.dy = (proj.y - hy) / (pd || 1);
          input.actionA = true;
          break;
        }
      }
    }

    // Special engagement logic for defeat_n and defeat_boss (supports shoot and slash)
    let engagedCombatTarget = false;
    if ((activeObjective === "defeat" || activeObjective === "boss") && shootSuppressTicks <= 0) {
      let targetX = 0;
      let targetY = 0;
      let targetBehavior: string = "patrol";
      let hasTarget = false;
      let bossTelegraph = false;

      if (activeObjective === "boss") {
        if (state.boss && state.boss.alive) {
          targetX = state.boss.x + state.boss.w / 2;
          targetY = state.boss.y + state.boss.h / 2;
          targetBehavior = "chase";
          hasTarget = true;
          bossTelegraph =
            state.boss.aiState === "telegraph" || state.boss.aiState === "attack";
        }
      } else {
        const targetEnemy = findNearestEntity(
          state.entities,
          hx,
          hy,
          (e) =>
            e.alive &&
            !e.collected &&
            e.role === "enemy" &&
            e.behavior !== "collectible" &&
            (targetEntityId === undefined || e.entityId === targetEntityId)
        );
        if (targetEnemy) {
          targetX = targetEnemy.x + targetEnemy.w / 2;
          targetY = targetEnemy.y + targetEnemy.h / 2;
          targetBehavior = targetEnemy.behavior;
          hasTarget = true;
        }
      }

      if (hasTarget) {
        const dist = Math.hypot(targetX - hx, targetY - hy);
        const nx = (targetX - hx) / (dist || 1);
        const ny = (targetY - hy) / (dist || 1);

        if (state.hero.action === "slash") {
          const meleeRange = activeObjective === "boss" ? 28 : 24;
          if (dist <= meleeRange) {
            engagedCombatTarget = true;
            if (bossTelegraph && !state.passiveThreats) {
              input.dx = -ny;
              input.dy = nx;
              if (dist < 22 && state.hero.dashCooldown <= 0) {
                input.actionB = true;
              }
            } else if (state.hero.actionCooldown <= 0) {
              input.dx = nx;
              input.dy = ny;
              input.actionA = true;
            } else {
              input.dx = -ny;
              input.dy = nx;
            }
          }
        } else if (dist <= 134 && hasFreeLineOfSight(stage, hx, hy, targetX, targetY)) {
          const curHpSum =
            activeObjective === "boss"
              ? (state.boss?.hp ?? 0)
              : computeTargetEnemyHpSum(state.entities, targetEntityId);
          if (lastTrackedEnemyHp === -1 || curHpSum < lastTrackedEnemyHp) {
            lastTrackedEnemyHp = curHpSum;
            engagedNoProgressTicks = 0;
          } else {
            engagedNoProgressTicks += 1;
          }

          if (engagedNoProgressTicks >= 45) {
            shootSuppressTicks = 30;
            engagedNoProgressTicks = 0;
            replanCountdown = 0;
          } else {
            engagedCombatTarget = true;
            let dodgeX = 0;
            let dodgeY = 0;
            let urgentBullet = false;
            for (const proj of state.projectiles) {
              if (proj.fromHero) continue;
              const pd = Math.hypot(proj.x - hx, proj.y - hy);
              if (pd < 34) {
                const pLen = Math.hypot(proj.vx, proj.vy) || 1;
                const perpX = -proj.vy / pLen;
                const perpY = proj.vx / pLen;
                const side = (hx - proj.x) * perpX + (hy - proj.y) * perpY >= 0 ? 1 : -1;
                dodgeX = perpX * side;
                dodgeY = perpY * side;
                urgentBullet = pd < 24;
                break;
              }
            }

            const shouldKeepDistance =
              !state.passiveThreats &&
              targetBehavior !== "turret" &&
              targetBehavior !== "flee";

            if (state.hero.actionCooldown <= 0 && !urgentBullet) {
              input.dx = nx;
              input.dy = ny;
              input.actionA = true;
            } else if (dodgeX !== 0 || dodgeY !== 0) {
              input.dx = dodgeX;
              input.dy = dodgeY;
              if (urgentBullet && state.hero.dashCooldown <= 0) {
                input.actionB = true;
              }
            } else if (shouldKeepDistance && dist < (activeObjective === "boss" ? 44 : 38)) {
              input.dx = -nx;
              input.dy = -ny;
              if (dist < 24 && state.hero.dashCooldown <= 0) {
                input.actionB = true;
              }
            } else if (dist > 84 || (state.passiveThreats && dist > 28)) {
              input.dx = nx;
              input.dy = ny;
            } else if (!state.passiveThreats) {
              const strafeSign = Math.floor(step / 24) % 2 === 0 ? 1 : -1;
              input.dx = -ny * strafeSign;
              input.dy = nx * strafeSign;
            }
          }
        } else {
          engagedNoProgressTicks = 0;
        }
      }
    }

    if (!engagedCombatTarget) {
      // Replan A* periodically or when path exhausted / stuck / objective changed / threat close
      replanCountdown -= 1;
      const urgentThreatReplan =
        activeObjective === "survive" &&
        nearestThreatDist < 36 &&
        replanCountdown <= 16;
      if (
        replanCountdown <= 0 ||
        pathCursor >= path.length ||
        stuckTicks >= 12 ||
        activeObjective !== lastObjective ||
        urgentThreatReplan
      ) {
        lastObjective = activeObjective;
        buffers.computeDangerMap(state);
        let goalTx = heroTx;
        let goalTy = heroTy;

        if (activeObjective === "collect") {
          const heroBfsDist = buffers.computeBfsDistancesInPlace(heroTx, heroTy);
          const item = findNearestEntity(
            state.entities,
            hx,
            hy,
            (e) =>
              !e.collected &&
              e.behavior === "collectible" &&
              (targetEntityId === undefined || e.entityId === targetEntityId),
            heroBfsDist,
            w,
            h
          );
          if (item) {
            goalTx = Math.floor((item.x + item.w / 2) / FREE_TILE_SIZE);
            goalTy = Math.floor((item.y + item.h / 2) / FREE_TILE_SIZE);
          }
        } else if (activeObjective === "deliver") {
          const base = stage.base ?? stage.spawn;
          goalTx = base.x;
          goalTy = base.y;
        } else if (activeObjective === "exit" && stage.exit) {
          goalTx = stage.exit.x;
          goalTy = stage.exit.y;
        } else if (activeObjective === "boss" && state.boss && state.boss.alive) {
          goalTx = Math.floor((state.boss.x + state.boss.w / 2) / FREE_TILE_SIZE);
          goalTy = Math.floor((state.boss.y + state.boss.h / 2) / FREE_TILE_SIZE);
        } else if (activeObjective === "defeat") {
          const heroBfsDist = buffers.computeBfsDistancesInPlace(heroTx, heroTy);
          const foe = findNearestEntity(
            state.entities,
            hx,
            hy,
            (e) =>
              e.alive &&
              !e.collected &&
              e.role === "enemy" &&
              e.behavior !== "collectible" &&
              (targetEntityId === undefined || e.entityId === targetEntityId),
            heroBfsDist,
            w,
            h
          );
          if (foe) {
            goalTx = Math.floor((foe.x + foe.w / 2) / FREE_TILE_SIZE);
            goalTy = Math.floor((foe.y + foe.h / 2) / FREE_TILE_SIZE);
          }
        } else {
          const safe = pickSafestKiteTile(state, buffers, heroTx, heroTy);
          goalTx = safe.x;
          goalTy = safe.y;
        }

        path = buffers.findPath(heroTx, heroTy, goalTx, goalTy);
        pathCursor = 0;
        replanCountdown = activeObjective === "survive" ? 24 : 15;
      }

      // Advance waypoint cursor only when well-centered on waypoint tile (prevents catching 1-tile maze corners)
      while (pathCursor < path.length) {
        const node = path[pathCursor];
        const wx = (node % w) * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
        const wy = Math.floor(node / w) * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
        if (Math.abs(wx - hx) <= 2.2 && Math.abs(wy - hy) <= 2.2) {
          pathCursor += 1;
        } else {
          break;
        }
      }

      if (pathCursor < path.length) {
        const node = path[pathCursor];
        const wx = (node % w) * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
        const wy = Math.floor(node / w) * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
        const ddx = wx - hx;
        const ddy = wy - hy;
        // Center hero on current tile axis before entering an adjacent corridor tile
        const targetTx = node % w;
        const targetTy = Math.floor(node / w);
        if (targetTx !== heroTx && Math.abs(ddy) > 2.2) {
          input.dx = 0;
          input.dy = Math.sign(ddy);
        } else if (targetTy !== heroTy && Math.abs(ddx) > 2.2) {
          input.dx = Math.sign(ddx);
          input.dy = 0;
        } else {
          const mag = Math.hypot(ddx, ddy) || 1;
          input.dx = ddx / mag;
          input.dy = ddy / mag;
        }
      }

      // If stuck against a breakable crate, smash through it
      if (stuckTicks >= 10) {
        for (const crate of state.crates) {
          if (crate.broken) continue;
          const cdx = crate.x + crate.w / 2 - hx;
          const cdy = crate.y + crate.h / 2 - hy;
          const cd = Math.hypot(cdx, cdy);
          if (cd <= 20) {
            input.dx = cdx / (cd || 1);
            input.dy = cdy / (cd || 1);
            if (state.hero.actionCooldown <= 0) {
              input.actionA = true;
            } else if (state.hero.dashCooldown <= 0) {
              input.actionB = true;
            }
            break;
          }
        }
      }

      // Emergency dash away when an enemy/projectile is right on top of the bot
      if (nearestThreatDist < 20 && state.hero.dashCooldown <= 0) {
        if (Math.hypot(input.dx, input.dy) < 0.1) {
          const tLen = Math.hypot(threatDx, threatDy) || 1;
          input.dx = -threatDx / tLen;
          input.dy = -threatDy / tLen;
        }
        input.actionB = true;
      }
    }

    stepFreeStage(state, input, FREE_FIXED_DT);

    if (state.status === "won") {
      return {
        status: "won",
        elapsedSec: state.elapsed,
        steps: step + 1,
        durationMs: performance.now() - startMs,
        survivedFirst3Sec,
      };
    }

    if (state.status === "lost") {
      if (state.elapsed < 3.0) {
        survivedFirst3Sec = false;
      }
      return {
        status: "lost",
        elapsedSec: state.elapsed,
        loseReason: state.loseReason,
        steps: step + 1,
        durationMs: performance.now() - startMs,
        survivedFirst3Sec,
      };
    }
  }

  return {
    status: "timeout",
    elapsedSec: state.elapsed,
    steps: maxSteps,
    durationMs: performance.now() - startMs,
    survivedFirst3Sec,
  };
}
