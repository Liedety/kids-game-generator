import type { PuzzleCoord, PuzzleRoomDef } from "../schemas/puzzle.js";

export type PuzzleDir = "up" | "down" | "left" | "right";

export const PUZZLE_DIRS: readonly PuzzleDir[] = [
  "up",
  "down",
  "left",
  "right",
] as const;

export const PUZZLE_DIR_DELTAS: Record<PuzzleDir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

export interface PuzzleSimSnapshot {
  px: number;
  py: number;
  crates: PuzzleCoord[];
  broken: string[];
  keysCollected: string[];
}

export interface PuzzleStepResult {
  moved: boolean;
  pushedCrateIndex: number;
  slidSteps: number;
  crateSlidSteps: number;
  collapsedTile: PuzzleCoord | null;
  collectedKey: PuzzleCoord | null;
  lockedCrateOnTarget: boolean;
  next: PuzzleSimSnapshot;
}

export interface PuzzleSolveResult {
  solvable: boolean;
  moves: PuzzleDir[];
  parMoves: number;
}

export function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function createInitialPuzzleSnapshot(room: PuzzleRoomDef): PuzzleSimSnapshot {
  return {
    px: room.spawn.x,
    py: room.spawn.y,
    crates: room.crates.map((c) => ({ x: c.x, y: c.y })),
    broken: [],
    keysCollected: [],
  };
}

export function getRoomTile(room: PuzzleRoomDef, x: number, y: number): string {
  if (x < 0 || y < 0 || y >= room.height || x >= room.width) return "#";
  return room.grid[y]?.[x] ?? "#";
}

function getAllKeyCoords(room: PuzzleRoomDef): string[] {
  const keys: string[] = [];
  for (let y = 0; y < room.height; y += 1) {
    for (let x = 0; x < room.width; x += 1) {
      if (getRoomTile(room, x, y) === "K") {
        keys.push(coordKey(x, y));
      }
    }
  }
  return keys;
}

function isDoorUnlocked(allKeys: readonly string[], collected: readonly string[]): boolean {
  if (allKeys.length === 0) return true;
  for (let i = 0; i < allKeys.length; i += 1) {
    if (!collected.includes(allKeys[i])) return false;
  }
  return true;
}

function isTileWalkable(
  room: PuzzleRoomDef,
  x: number,
  y: number,
  brokenSet: Set<string>,
  doorUnlocked: boolean
): boolean {
  const ch = getRoomTile(room, x, y);
  if (ch === "#" || ch === "X") return false;
  if (ch === "D" && !doorUnlocked) return false;
  if (brokenSet.has(coordKey(x, y))) return false;
  return true;
}

function findCrateAt(crates: readonly PuzzleCoord[], x: number, y: number): number {
  for (let i = 0; i < crates.length; i += 1) {
    if (crates[i].x === x && crates[i].y === y) return i;
  }
  return -1;
}

function cloneSnapshot(s: PuzzleSimSnapshot): PuzzleSimSnapshot {
  return {
    px: s.px,
    py: s.py,
    crates: s.crates.map((c) => ({ x: c.x, y: c.y })),
    broken: [...s.broken],
    keysCollected: [...s.keysCollected],
  };
}

/**
 * Pure single-turn step for a Sokoban/puzzle room with ice sliding, cracked floor, and key/door.
 */
export function applyPuzzleStep(
  room: PuzzleRoomDef,
  snapshot: PuzzleSimSnapshot,
  dir: PuzzleDir
): PuzzleStepResult {
  const { dx, dy } = PUZZLE_DIR_DELTAS[dir];
  const allKeys = getAllKeyCoords(room);
  const brokenSet = new Set(snapshot.broken);
  const doorUnlocked = isDoorUnlocked(allKeys, snapshot.keysCollected);

  const tx = snapshot.px + dx;
  const ty = snapshot.py + dy;

  if (!isTileWalkable(room, tx, ty, brokenSet, doorUnlocked)) {
    return {
      moved: false,
      pushedCrateIndex: -1,
      slidSteps: 0,
      crateSlidSteps: 0,
      collapsedTile: null,
      collectedKey: null,
      lockedCrateOnTarget: false,
      next: snapshot,
    };
  }

  const next = cloneSnapshot(snapshot);
  const crateIdx = findCrateAt(next.crates, tx, ty);
  let crateSlidSteps = 0;
  let lockedCrateOnTarget = false;

  if (crateIdx >= 0) {
    let cx = tx + dx;
    let cy = ty + dy;
    if (
      !isTileWalkable(room, cx, cy, brokenSet, doorUnlocked) ||
      findCrateAt(next.crates, cx, cy) >= 0
    ) {
      return {
        moved: false,
        pushedCrateIndex: -1,
        slidSteps: 0,
        crateSlidSteps: 0,
        collapsedTile: null,
        collectedKey: null,
        lockedCrateOnTarget: false,
        next: snapshot,
      };
    }

    const wasOnTarget = getRoomTile(room, tx, ty) === "T";
    // Slide crate along ice tiles until blocked or non-ice tile
    while (getRoomTile(room, cx, cy) === "I") {
      const ncx = cx + dx;
      const ncy = cy + dy;
      if (
        !isTileWalkable(room, ncx, ncy, brokenSet, doorUnlocked) ||
        findCrateAt(next.crates, ncx, ncy) >= 0
      ) {
        break;
      }
      cx = ncx;
      cy = ncy;
      crateSlidSteps += 1;
    }

    next.crates[crateIdx] = { x: cx, y: cy };
    const nowOnTarget = getRoomTile(room, cx, cy) === "T";
    if (!wasOnTarget && nowOnTarget) {
      lockedCrateOnTarget = true;
    }
  }

  const prevX = next.px;
  const prevY = next.py;
  let collapsedTile: PuzzleCoord | null = null;
  let collectedKey: PuzzleCoord | null = null;

  if (getRoomTile(room, prevX, prevY) === "C") {
    const k = coordKey(prevX, prevY);
    if (!next.broken.includes(k)) {
      next.broken.push(k);
      brokenSet.add(k);
      collapsedTile = { x: prevX, y: prevY };
    }
  }

  next.px = tx;
  next.py = ty;

  const landedTile = getRoomTile(room, tx, ty);
  if (landedTile === "K") {
    const kk = coordKey(tx, ty);
    if (!next.keysCollected.includes(kk)) {
      next.keysCollected.push(kk);
      collectedKey = { x: tx, y: ty };
    }
  }

  let slidSteps = 0;
  // Slide hero across ice tiles when walking freely (not immediately after pushing a crate)
  if (crateIdx < 0) {
    while (getRoomTile(room, next.px, next.py) === "I") {
      const curUnlocked = isDoorUnlocked(allKeys, next.keysCollected);
      const nx = next.px + dx;
      const ny = next.py + dy;
      if (
        !isTileWalkable(room, nx, ny, brokenSet, curUnlocked) ||
        findCrateAt(next.crates, nx, ny) >= 0
      ) {
        break;
      }
      next.px = nx;
      next.py = ny;
      slidSteps += 1;
      if (getRoomTile(room, nx, ny) === "K") {
        const kk = coordKey(nx, ny);
        if (!next.keysCollected.includes(kk)) {
          next.keysCollected.push(kk);
          collectedKey = { x: nx, y: ny };
        }
      }
    }
  }

  return {
    moved: true,
    pushedCrateIndex: crateIdx,
    slidSteps,
    crateSlidSteps,
    collapsedTile,
    collectedKey,
    lockedCrateOnTarget,
    next,
  };
}

export function isPuzzleRoomSolved(
  room: PuzzleRoomDef,
  snapshot: PuzzleSimSnapshot
): boolean {
  if (snapshot.crates.length === 0) return false;
  for (let i = 0; i < snapshot.crates.length; i += 1) {
    const c = snapshot.crates[i];
    if (getRoomTile(room, c.x, c.y) !== "T") return false;
  }
  return true;
}

function isPermanentWall(
  room: PuzzleRoomDef,
  x: number,
  y: number,
  brokenSet: Set<string>
): boolean {
  const ch = getRoomTile(room, x, y);
  if (ch === "#" || ch === "X") return true;
  if (brokenSet.has(coordKey(x, y))) return true;
  return false;
}

function isSimpleCornerDeadlock(
  room: PuzzleRoomDef,
  crates: readonly PuzzleCoord[],
  brokenSet: Set<string>
): boolean {
  for (let i = 0; i < crates.length; i += 1) {
    const c = crates[i];
    if (getRoomTile(room, c.x, c.y) === "T") continue;
    const blockUp = isPermanentWall(room, c.x, c.y - 1, brokenSet);
    const blockDown = isPermanentWall(room, c.x, c.y + 1, brokenSet);
    const blockLeft = isPermanentWall(room, c.x - 1, c.y, brokenSet);
    const blockRight = isPermanentWall(room, c.x + 1, c.y, brokenSet);
    if ((blockUp || blockDown) && (blockLeft || blockRight)) {
      return true;
    }
  }
  return false;
}

function encodeSnapshot(s: PuzzleSimSnapshot): string {
  const sortedCrates = s.crates
    .map((c) => `${c.x},${c.y}`)
    .sort()
    .join(";");
  const sortedBroken = [...s.broken].sort().join(";");
  const sortedKeys = [...s.keysCollected].sort().join(";");
  return `${s.px},${s.py}|${sortedCrates}|${sortedBroken}|${sortedKeys}`;
}

/**
 * Shortest-path BFS solver for a Sokoban/puzzle room.
 * Used by both backend validation/generation and frontend live hint button.
 */
export function solvePuzzleRoomBfs(
  room: PuzzleRoomDef,
  startSnapshot?: PuzzleSimSnapshot,
  maxStates = 12000
): PuzzleSolveResult {
  const start = startSnapshot ? cloneSnapshot(startSnapshot) : createInitialPuzzleSnapshot(room);
  if (isPuzzleRoomSolved(room, start)) {
    return { solvable: true, moves: [], parMoves: 0 };
  }

  const allKeys = getAllKeyCoords(room);
  const visited = new Set<string>([encodeSnapshot(start)]);
  const queue: Array<{ snap: PuzzleSimSnapshot; parent: number; dir: PuzzleDir | null }> = [
    { snap: start, parent: -1, dir: null },
  ];

  let head = 0;
  while (head < queue.length && queue.length <= maxStates) {
    const cur = queue[head];
    head += 1;

    for (let i = 0; i < PUZZLE_DIRS.length; i += 1) {
      const dir = PUZZLE_DIRS[i];
      const res = applyPuzzleStep(room, cur.snap, dir);
      if (!res.moved) continue;

      if (isPuzzleRoomSolved(room, res.next)) {
        const path: PuzzleDir[] = [dir];
        let p = cur.parent;
        let d = cur.dir;
        while (p >= 0 && d !== null) {
          path.push(d);
          const node = queue[p];
          d = node.dir;
          p = node.parent;
        }
        path.reverse();
        return { solvable: true, moves: path, parMoves: path.length };
      }

      const key = encodeSnapshot(res.next);
      if (visited.has(key)) continue;

      const brokenSet = new Set(res.next.broken);
      if (isSimpleCornerDeadlock(room, res.next.crates, brokenSet)) {
        continue;
      }

      visited.add(key);
      queue.push({ snap: res.next, parent: head - 1, dir });
    }
  }

  return { solvable: false, moves: [], parMoves: -1 };
}
