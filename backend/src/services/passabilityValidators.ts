import {
  type ArcadeLevel,
  type GameDefinition,
  GameDefinitionSchema,
  type PlatformerLevel,
  type TopDownLevel,
} from "@kids-game/shared";

const EMOJI_REGEX =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu;

export function stripEmojis(text: string): string {
  return text.replace(EMOJI_REGEX, "").replace(/[ \t]{2,}/g, " ").trim();
}

const PRESERVED_KEYS = new Set([
  "id",
  "themeId",
  "mode",
  "palette",
  "color",
  "sprite",
  "ability",
  "difficulty",
  "kind",
  "behavior",
  "substyle",
  "grid",
]);

export function stripEmojisDeep<T>(value: T): T {
  if (typeof value === "string") {
    return stripEmojis(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripEmojisDeep(item)) as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (PRESERVED_KEYS.has(key)) {
        out[key] = structuredClone(val);
      } else {
        out[key] = stripEmojisDeep(val);
      }
    }
    return out as T;
  }
  return value;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

// --- Platformer Validator ---

type Platform = PlatformerLevel["platforms"][number];

function computeJumpLimits(gravity: number): {
  maxJumpUp: number;
  maxJumpHoriz: number;
} {
  const safeG = clamp(gravity, 0.25, 1.4);
  const scale = 1 / Math.sqrt(safeG / 0.75);
  return {
    maxJumpUp: clamp(Math.round(135 * scale), 95, 220),
    maxJumpHoriz: clamp(Math.round(215 * scale), 150, 340),
  };
}

function horizGapBetweenPlatforms(a: Platform, b: Platform): number {
  const aLeft = a.x;
  const aRight = a.x + a.w + (a.kind === "moving" ? (a.moveDx ?? 0) : 0);
  const bLeft = b.x;
  const bRight = b.x + b.w + (b.kind === "moving" ? (b.moveDx ?? 0) : 0);

  if (aRight < bLeft) return bLeft - aRight;
  if (bRight < aLeft) return aLeft - bRight;
  return 0;
}

function canJumpBetween(
  from: Platform,
  to: Platform,
  maxJumpUp: number,
  maxJumpHoriz: number
): boolean {
  const effectiveUp =
    from.kind === "bounce" ? Math.round(maxJumpUp * 1.45) : maxJumpUp;
  // In 2D canvas coordinates, smaller y is higher up.
  const rise = from.y - to.y;
  if (rise > effectiveUp) {
    return false;
  }

  const hGap = horizGapBetweenPlatforms(from, to);
  // Falling down gives a bit more horizontal drift, climbing high reduces horizontal reach slightly.
  const allowedHoriz =
    rise > effectiveUp * 0.75
      ? Math.round(maxJumpHoriz * 0.85)
      : rise < -60
        ? Math.round(maxJumpHoriz * 1.15)
        : maxJumpHoriz;

  return hGap <= allowedHoriz;
}

function findSupportingPlatformIndex(
  platforms: Platform[],
  x: number,
  y: number,
  maxVerticalDist = 90
): number {
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = 0; i < platforms.length; i += 1) {
    const p = platforms[i];
    const pRight = p.x + p.w + (p.kind === "moving" ? (p.moveDx ?? 0) : 0);
    if (x >= p.x - 24 && x <= pRight + 24 && p.y >= y - 16) {
      const dist = p.y - y;
      if (dist <= maxVerticalDist && dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  return bestIdx;
}

function ensureSupportingPlatform(
  platforms: Platform[],
  x: number,
  y: number,
  worldWidth: number,
  worldHeight: number
): number {
  const existing = findSupportingPlatformIndex(platforms, x, y, 110);
  if (existing !== -1) return existing;

  const w = 140;
  const px = clamp(Math.round(x - w / 2), 0, Math.max(0, worldWidth - w));
  const py = clamp(Math.round(y + 32), 40, Math.min(700, worldHeight - 24));
  platforms.push({
    x: px,
    y: py,
    w,
    h: 24,
    kind: "solid",
  });
  return platforms.length - 1;
}

function bfsReachablePlatforms(
  platforms: Platform[],
  startIndices: number[],
  maxJumpUp: number,
  maxJumpHoriz: number
): Set<number> {
  const visited = new Set<number>();
  const queue: number[] = [];

  for (const idx of startIndices) {
    if (idx >= 0 && idx < platforms.length && !visited.has(idx)) {
      visited.add(idx);
      queue.push(idx);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (let next = 0; next < platforms.length; next += 1) {
      if (visited.has(next)) continue;
      if (
        canJumpBetween(platforms[cur], platforms[next], maxJumpUp, maxJumpHoriz)
      ) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return visited;
}

function bridgeClosestGap(
  platforms: Platform[],
  reachable: Set<number>,
  targetIdx: number,
  maxJumpUp: number,
  maxJumpHoriz: number,
  worldWidth: number,
  worldHeight: number
): boolean {
  if (platforms.length >= 24) return false;

  const target = platforms[targetIdx];
  let bestFromIdx = -1;
  let bestScore = Infinity;

  for (const rIdx of reachable) {
    const r = platforms[rIdx];
    const rCenter = r.x + r.w / 2;
    const tCenter = target.x + target.w / 2;
    const dx = Math.abs(tCenter - rCenter);
    const dy = Math.abs(target.y - r.y);
    const score = dx + dy * 1.5;
    if (score < bestScore) {
      bestScore = score;
      bestFromIdx = rIdx;
    }
  }

  if (bestFromIdx === -1) return false;

  const from = platforms[bestFromIdx];
  const fromCenter = from.x + from.w / 2;
  const targetCenter = target.x + target.w / 2;

  const dx = targetCenter - fromCenter;
  const dy = target.y - from.y; // negative means climbing up

  const stepHoriz = Math.max(80, Math.round(maxJumpHoriz * 0.78));
  const stepUp = Math.max(60, Math.round(maxJumpUp * 0.78));

  const dirX = dx === 0 ? 0 : dx > 0 ? 1 : -1;
  const nextCenterX =
    Math.abs(dx) <= stepHoriz
      ? Math.round((fromCenter + targetCenter) / 2)
      : Math.round(fromCenter + dirX * stepHoriz);

  let nextY: number;
  if (dy < -stepUp) {
    nextY = from.y - stepUp;
  } else if (dy > 140) {
    nextY = from.y + 110;
  } else {
    nextY = Math.round((from.y + target.y) / 2);
  }

  const w = 130;
  const newX = clamp(Math.round(nextCenterX - w / 2), 0, Math.max(0, worldWidth - w));
  const newY = clamp(Math.round(nextY), 40, Math.min(700, worldHeight - 24));

  platforms.push({
    x: newX,
    y: newY,
    w,
    h: 24,
    kind: "solid",
  });
  return true;
}

export function validateAndFixPlatformerLevel(
  level: PlatformerLevel
): PlatformerLevel {
  const fixed = structuredClone(level);
  fixed.worldWidth = clamp(Math.round(fixed.worldWidth), 800, 2400);
  fixed.worldHeight = clamp(Math.round(fixed.worldHeight), 480, 720);
  fixed.gravity = clamp(fixed.gravity, 0.25, 1.4);

  fixed.spawn.x = clamp(fixed.spawn.x, 20, 400);
  fixed.spawn.y = clamp(fixed.spawn.y, 40, Math.min(660, fixed.worldHeight - 40));
  fixed.goal.x = clamp(fixed.goal.x, 100, Math.min(2360, fixed.worldWidth - 20));
  fixed.goal.y = clamp(fixed.goal.y, 40, Math.min(660, fixed.worldHeight - 40));

  for (const p of fixed.platforms) {
    p.w = clamp(p.w, 40, 800);
    p.h = clamp(p.h, 16, 64);
    p.x = clamp(p.x, 0, Math.max(0, fixed.worldWidth - p.w));
    p.y = clamp(p.y, 40, Math.min(700, fixed.worldHeight - p.h));
  }

  const { maxJumpUp, maxJumpHoriz } = computeJumpLimits(fixed.gravity);

  // Ensure spawn and goal have supporting platforms
  const spawnPlatIdx = ensureSupportingPlatform(
    fixed.platforms,
    fixed.spawn.x,
    fixed.spawn.y,
    fixed.worldWidth,
    fixed.worldHeight
  );
  const goalPlatIdx = ensureSupportingPlatform(
    fixed.platforms,
    fixed.goal.x,
    fixed.goal.y,
    fixed.worldWidth,
    fixed.worldHeight
  );

  // Ensure required collectibles have supporting platforms within reach
  const requiredPlatformIndices: number[] = [];
  for (const col of fixed.collectibles) {
    col.x = clamp(col.x, 20, Math.min(2360, fixed.worldWidth - 20));
    col.y = clamp(col.y, 20, Math.min(680, fixed.worldHeight - 20));
    if (col.required && fixed.platforms.length < 24) {
      const idx = ensureSupportingPlatform(
        fixed.platforms,
        col.x,
        col.y,
        fixed.worldWidth,
        fixed.worldHeight
      );
      requiredPlatformIndices.push(idx);
    }
  }

  const targetIndices = [...requiredPlatformIndices, goalPlatIdx];

  for (const targetIdx of targetIndices) {
    for (let guard = 0; guard < 12; guard += 1) {
      const reachable = bfsReachablePlatforms(
        fixed.platforms,
        [spawnPlatIdx],
        maxJumpUp,
        maxJumpHoriz
      );
      if (reachable.has(targetIdx)) break;

      const added = bridgeClosestGap(
        fixed.platforms,
        reachable,
        targetIdx,
        maxJumpUp,
        maxJumpHoriz,
        fixed.worldWidth,
        fixed.worldHeight
      );
      if (!added) break;
    }
  }

  // Keep hazards out of the immediate spawn safe zone
  fixed.hazards = fixed.hazards.filter((h) => {
    const overlapsSpawnX =
      h.x < fixed.spawn.x + 70 && h.x + h.w > fixed.spawn.x - 50;
    const overlapsSpawnY =
      h.y < fixed.spawn.y + 60 && h.y + h.h > fixed.spawn.y - 40;
    return !(overlapsSpawnX && overlapsSpawnY);
  });

  // Clamp enemy patrol bounds
  for (const enemy of fixed.enemies) {
    enemy.minX = clamp(enemy.minX, 0, Math.min(2340, fixed.worldWidth - 40));
    enemy.maxX = clamp(
      Math.max(enemy.minX + 20, enemy.maxX),
      20,
      Math.min(2400, fixed.worldWidth)
    );
    enemy.x = clamp(enemy.x, enemy.minX, enemy.maxX);
    enemy.y = clamp(enemy.y, 20, Math.min(680, fixed.worldHeight - 20));
  }

  return fixed;
}

// --- TopDown Validator ---

interface GridPoint {
  col: number;
  row: number;
}

const DIRS: readonly GridPoint[] = [
  { col: 1, row: 0 },
  { col: -1, row: 0 },
  { col: 0, row: 1 },
  { col: 0, row: -1 },
];

function normalizeGrid(
  rawGrid: string[],
  rows: number,
  cols: number
): string[][] {
  const matrix: string[][] = [];
  for (let r = 0; r < rows; r += 1) {
    const rowStr = rawGrid[r] ?? "";
    const rowChars: string[] = [];
    for (let c = 0; c < cols; c += 1) {
      const ch = rowStr[c];
      rowChars.push(ch === "." || ch === "#" || ch === "~" ? ch : ".");
    }
    matrix.push(rowChars);
  }
  return matrix;
}

function isReachableByFloor(
  matrix: string[][],
  rows: number,
  cols: number,
  start: GridPoint,
  target: GridPoint
): boolean {
  if (start.row === target.row && start.col === target.col) return true;

  const visited = Array.from({ length: rows }, () =>
    new Uint8Array(cols)
  );
  const queue: GridPoint[] = [start];
  visited[start.row][start.col] = 1;

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const d of DIRS) {
      const nr = cur.row + d.row;
      const nc = cur.col + d.col;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (visited[nr][nc]) continue;
      if (matrix[nr][nc] !== ".") continue;
      if (nr === target.row && nc === target.col) return true;
      visited[nr][nc] = 1;
      queue.push({ row: nr, col: nc });
    }
  }
  return false;
}

function carveMinimumPath(
  matrix: string[][],
  rows: number,
  cols: number,
  start: GridPoint,
  target: GridPoint
): void {
  // 0-1 BFS: cost 0 to step onto '.', cost 1 to carve '#' or '~' into '.'
  const dist = Array.from({ length: rows }, () =>
    new Int32Array(cols).fill(1e9)
  );
  const prev = Array.from({ length: rows }, () =>
    new Array<GridPoint | null>(cols).fill(null)
  );

  const deque: GridPoint[] = [start];
  dist[start.row][start.col] = 0;

  while (deque.length > 0) {
    const cur = deque.shift()!;
    if (cur.row === target.row && cur.col === target.col) break;

    const curDist = dist[cur.row][cur.col];
    for (const d of DIRS) {
      const nr = cur.row + d.row;
      const nc = cur.col + d.col;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;

      const weight = matrix[nr][nc] === "." ? 0 : 1;
      const nextDist = curDist + weight;
      if (nextDist < dist[nr][nc]) {
        dist[nr][nc] = nextDist;
        prev[nr][nc] = cur;
        const nextPt = { row: nr, col: nc };
        if (weight === 0) {
          deque.unshift(nextPt);
        } else {
          deque.push(nextPt);
        }
      }
    }
  }

  let step: GridPoint | null = target;
  while (step) {
    matrix[step.row][step.col] = ".";
    if (step.row === start.row && step.col === start.col) break;
    step = prev[step.row][step.col];
  }
}

export function validateAndFixTopDownLevel(level: TopDownLevel): TopDownLevel {
  const fixed = structuredClone(level);
  fixed.cols = clamp(Math.round(fixed.cols), 10, 16);
  fixed.rows = clamp(Math.round(fixed.rows), 10, 16);

  const maxCol = fixed.cols - 1;
  const maxRow = fixed.rows - 1;

  fixed.spawn.col = clamp(Math.round(fixed.spawn.col), 0, maxCol);
  fixed.spawn.row = clamp(Math.round(fixed.spawn.row), 0, maxRow);
  fixed.exit.col = clamp(Math.round(fixed.exit.col), 0, maxCol);
  fixed.exit.row = clamp(Math.round(fixed.exit.row), 0, maxRow);

  if (
    fixed.exit.col === fixed.spawn.col &&
    fixed.exit.row === fixed.spawn.row
  ) {
    fixed.exit.col = fixed.spawn.col < maxCol ? fixed.spawn.col + 1 : 0;
  }

  for (const key of fixed.keys) {
    key.col = clamp(Math.round(key.col), 0, maxCol);
    key.row = clamp(Math.round(key.row), 0, maxRow);
  }
  for (const bonus of fixed.bonuses) {
    bonus.col = clamp(Math.round(bonus.col), 0, maxCol);
    bonus.row = clamp(Math.round(bonus.row), 0, maxRow);
  }
  if (fixed.npc) {
    fixed.npc.col = clamp(Math.round(fixed.npc.col), 0, maxCol);
    fixed.npc.row = clamp(Math.round(fixed.npc.row), 0, maxRow);
  }

  const matrix = normalizeGrid(fixed.grid, fixed.rows, fixed.cols);

  // Clear cells under all important entities
  matrix[fixed.spawn.row][fixed.spawn.col] = ".";
  matrix[fixed.exit.row][fixed.exit.col] = ".";
  for (const key of fixed.keys) {
    matrix[key.row][key.col] = ".";
  }
  for (const bonus of fixed.bonuses) {
    matrix[bonus.row][bonus.col] = ".";
  }
  if (fixed.npc) {
    matrix[fixed.npc.row][fixed.npc.col] = ".";
  }

  // Ensure BFS reachability from spawn to every key and exit
  const targets: GridPoint[] = [
    ...fixed.keys.map((k) => ({ col: k.col, row: k.row })),
    { col: fixed.exit.col, row: fixed.exit.row },
  ];

  for (const target of targets) {
    if (!isReachableByFloor(matrix, fixed.rows, fixed.cols, fixed.spawn, target)) {
      carveMinimumPath(matrix, fixed.rows, fixed.cols, fixed.spawn, target);
    }
  }

  // Keep enemies off spawn and on walkable cells
  for (const enemy of fixed.enemies) {
    enemy.col = clamp(Math.round(enemy.col), 0, maxCol);
    enemy.row = clamp(Math.round(enemy.row), 0, maxRow);
    if (enemy.col === fixed.spawn.col && enemy.row === fixed.spawn.row) {
      enemy.col = enemy.col < maxCol ? enemy.col + 1 : enemy.col - 1;
    }
    if (matrix[enemy.row][enemy.col] === "#") {
      matrix[enemy.row][enemy.col] = ".";
    }
  }

  fixed.grid = matrix.map((row) => row.join(""));
  return fixed;
}

// --- Arcade Validator ---

export function validateAndFixArcadeLevel(level: ArcadeLevel): ArcadeLevel {
  const fixed = structuredClone(level);
  fixed.durationSec = clamp(Math.round(fixed.durationSec), 15, 45);
  fixed.targetScore = clamp(Math.round(fixed.targetScore), 5, 30);
  fixed.goodObject.points = clamp(Math.round(fixed.goodObject.points), 1, 3);

  for (const wave of fixed.enemyWaves) {
    wave.count = clamp(Math.round(wave.count), 1, 15);
    wave.speed = clamp(Number(wave.speed.toFixed(2)), 0.8, 6);
    wave.hp = clamp(Math.round(wave.hp), 1, 4);
  }

  const calcComfortMax = (): number => {
    const enemyPoints = fixed.enemyWaves.reduce(
      (sum, w) => sum + w.count * (w.isBoss ? 3 : 1),
      0
    );
    const goodPoints =
      Math.max(3, Math.floor(fixed.durationSec / 2.5)) *
      fixed.goodObject.points;
    return Math.floor((enemyPoints + goodPoints) * 0.8);
  };

  let comfortMax = calcComfortMax();
  if (fixed.targetScore > comfortMax) {
    fixed.targetScore = clamp(comfortMax, 5, 30);
  }

  comfortMax = calcComfortMax();
  if (fixed.targetScore > comfortMax && fixed.goodObject.points < 3) {
    fixed.goodObject.points = 3;
    comfortMax = calcComfortMax();
  }

  if (fixed.targetScore > comfortMax && fixed.enemyWaves.length > 0) {
    const firstWave = fixed.enemyWaves[0];
    while (fixed.targetScore > calcComfortMax() && firstWave.count < 15) {
      firstWave.count += 1;
    }
  }

  return fixed;
}

// --- Top-level Game Validator ---

export function validateAndFixGame(def: GameDefinition): GameDefinition {
  const cleaned = stripEmojisDeep(structuredClone(def));

  switch (cleaned.mode) {
    case "platformer": {
      cleaned.levels = cleaned.levels.map((lvl) =>
        validateAndFixPlatformerLevel(lvl)
      );
      break;
    }
    case "topdown": {
      cleaned.levels = cleaned.levels.map((lvl) =>
        validateAndFixTopDownLevel(lvl)
      );
      break;
    }
    case "arcade": {
      cleaned.levels = cleaned.levels.map((lvl) =>
        validateAndFixArcadeLevel(lvl)
      );
      break;
    }
  }

  return GameDefinitionSchema.parse(cleaned);
}
