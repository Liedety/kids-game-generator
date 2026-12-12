import {
  computeFreeBfsDistances,
  ENEMY_SPRITES,
  FREE_MAP_DIMENSIONS,
  FREE_MAX_INSTANCES,
  ITEM_SPRITES,
  normalizeCustomSpriteHalf,
  normalizeFreeCustomSpriteHalf,
  stripEmojis,
  type FreeBlueprint,
  type FreeCustomSprite,
  type FreeEntityBlueprint,
  type FreeEntityInstance,
  type FreeEntitySprite,
  type FreeLayoutParams,
  type FreeLayoutType,
  type FreeStageDef,
  type GameDefinition,
  type HeroDef,
} from "@kids-game/shared";
import {
  generateFreshSeed,
  mulberry32,
  sanitizeRussianLabel,
  sanitizeRussianStoryLine,
} from "./common.js";

function makeGrid(width: number, height: number, fill: string): string[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => fill));
}

function setBorder(grid: string[][]): void {
  const h = grid.length;
  const w = grid[0].length;
  for (let x = 0; x < w; x += 1) {
    grid[0][x] = "#";
    grid[h - 1][x] = "#";
  }
  for (let y = 0; y < h; y += 1) {
    grid[y][0] = "#";
    grid[y][w - 1] = "#";
  }
}

function generateMazeGrid(
  width: number,
  height: number,
  density: FreeLayoutParams["density"],
  rng: () => number
): string[][] {
  const grid = makeGrid(width, height, "#");
  const visited = new Set<string>();
  const dirs: ReadonlyArray<readonly [number, number]> = [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ];

  const stack: Array<[number, number]> = [[1, 1]];
  visited.add("1,1");
  grid[1][1] = ".";

  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const shuffled = [...dirs];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }

    let carved = false;
    for (const [dx, dy] of shuffled) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx <= 0 || ny <= 0 || nx >= width - 1 || ny >= height - 1) continue;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      visited.add(key);
      grid[cy + dy / 2][cx + dx / 2] = ".";
      grid[ny][nx] = ".";
      stack.push([nx, ny]);
      carved = true;
      break;
    }

    if (!carved) {
      stack.pop();
    }
  }

  // Open passages into the even right/bottom interior edge (width-2 / height-2)
  for (let y = 1; y < height - 1; y += 2) {
    if (grid[y][width - 3] === "." && rng() < 0.6) {
      grid[y][width - 2] = ".";
    }
  }
  for (let x = 1; x < width - 1; x += 2) {
    if (grid[height - 3][x] === "." && rng() < 0.6) {
      grid[height - 2][x] = ".";
    }
  }

  // Braid maze (add loops / widen passages) according to density
  const braidRate = density === "low" ? 0.36 : density === "mid" ? 0.22 : 0.14;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      if (grid[y][x] !== "#") continue;
      const horizOpen = grid[y][x - 1] === "." && grid[y][x + 1] === ".";
      const vertOpen = grid[y - 1][x] === "." && grid[y + 1][x] === ".";
      if ((horizOpen || vertOpen) && rng() < braidRate) {
        grid[y][x] = ".";
      }
    }
  }

  // Clear comfortable 2x2 start pocket
  grid[1][1] = ".";
  grid[1][2] = ".";
  grid[2][1] = ".";
  grid[2][2] = ".";
  setBorder(grid);
  return grid;
}

interface RoomRect {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

function generateRoomsGrid(
  width: number,
  height: number,
  density: FreeLayoutParams["density"],
  rng: () => number
): string[][] {
  const grid = makeGrid(width, height, "#");
  const cols = width >= 22 ? 3 : 2;
  const rows = 2;
  const cellW = Math.floor((width - 2) / cols);
  const cellH = Math.floor((height - 2) / rows);
  const rooms: RoomRect[] = [];

  for (let ry = 0; ry < rows; ry += 1) {
    for (let rx = 0; rx < cols; rx += 1) {
      const x0 = 1 + rx * cellW;
      const y0 = 1 + ry * cellH;
      const maxW = rx === cols - 1 ? width - 1 - x0 : cellW;
      const maxH = ry === rows - 1 ? height - 1 - y0 : cellH;

      const padX = maxW >= 6 ? (rng() < 0.5 ? 1 : 0) : 0;
      const padY = maxH >= 5 ? (rng() < 0.5 ? 1 : 0) : 0;
      const rw = Math.max(3, maxW - padX - (rx < cols - 1 ? 1 : 0));
      const rh = Math.max(3, maxH - padY - (ry < rows - 1 ? 1 : 0));
      const x = Math.min(width - 1 - rw, x0 + Math.floor(padX / 2));
      const y = Math.min(height - 1 - rh, y0 + Math.floor(padY / 2));

      for (let yy = y; yy < y + rh; yy += 1) {
        for (let xx = x; xx < x + rw; xx += 1) {
          grid[yy][xx] = ".";
        }
      }
      rooms.push({
        x,
        y,
        w: rw,
        h: rh,
        cx: Math.floor(x + rw / 2),
        cy: Math.floor(y + rh / 2),
      });
    }
  }

  const carveCorridor2 = (x1: number, y1: number, x2: number, y2: number) => {
    const stepX = x2 >= x1 ? 1 : -1;
    for (let x = x1; x !== x2 + stepX; x += stepX) {
      if (x > 0 && x < width - 1) {
        if (y1 > 0 && y1 < height - 1) grid[y1][x] = ".";
        if (y1 + 1 > 0 && y1 + 1 < height - 1) grid[y1 + 1][x] = ".";
      }
    }
    const stepY = y2 >= y1 ? 1 : -1;
    for (let y = y1; y !== y2 + stepY; y += stepY) {
      if (y > 0 && y < height - 1) {
        if (x2 > 0 && x2 < width - 1) grid[y][x2] = ".";
        if (x2 + 1 > 0 && x2 + 1 < width - 1) grid[y][x2 + 1] = ".";
      }
    }
  };

  // Connect adjacent rooms in grid (creates guaranteed connectivity + loops!)
  for (let ry = 0; ry < rows; ry += 1) {
    for (let rx = 0; rx < cols; rx += 1) {
      const idx = ry * cols + rx;
      if (rx + 1 < cols) {
        const right = rooms[idx + 1];
        carveCorridor2(rooms[idx].cx, rooms[idx].cy, right.cx, right.cy);
      }
      if (ry + 1 < rows) {
        const below = rooms[idx + cols];
        carveCorridor2(rooms[idx].cx, rooms[idx].cy, below.cx, below.cy);
      }
    }
  }

  // Optional decorative pillars inside larger rooms (never blocking doorways)
  const pillarTarget = density === "low" ? 0 : density === "mid" ? 1 : 2;
  if (pillarTarget > 0) {
    for (const rm of rooms) {
      if (rm.w < 5 || rm.h < 4) continue;
      let placed = 0;
      for (let attempt = 0; attempt < 8 && placed < pillarTarget; attempt += 1) {
        const px = rm.x + 1 + Math.floor(rng() * (rm.w - 2));
        const py = rm.y + 1 + Math.floor(rng() * (rm.h - 2));
        if (px <= 2 && py <= 2) continue;
        let allFloor = true;
        for (let dy = -1; dy <= 1 && allFloor; dy += 1) {
          for (let dx = -1; dx <= 1 && allFloor; dx += 1) {
            if (grid[py + dy]?.[px + dx] !== ".") allFloor = false;
          }
        }
        if (allFloor) {
          grid[py][px] = "#";
          placed += 1;
        }
      }
    }
  }

  setBorder(grid);
  return grid;
}

function generateArenaGrid(
  width: number,
  height: number,
  density: FreeLayoutParams["density"],
  rng: () => number
): string[][] {
  const grid = makeGrid(width, height, ".");
  setBorder(grid);

  const halfW = Math.floor(width / 2);
  const halfH = Math.floor(height / 2);
  const placeSymmetricBlock = (x: number, y: number, bw: number, bh: number) => {
    const mirrorCoords = [
      [x, y],
      [width - x - bw, y],
      [x, height - y - bh],
      [width - x - bw, height - y - bh],
    ];
    for (const [bx, by] of mirrorCoords) {
      for (let dy = 0; dy < bh; dy += 1) {
        for (let dx = 0; dx < bw; dx += 1) {
          const px = bx + dx;
          const py = by + dy;
          if (px > 2 && px < width - 3 && py > 2 && py < height - 3) {
            grid[py][px] = "#";
          }
        }
      }
    }
  };

  const offX = 3 + Math.floor(rng() * Math.max(1, Math.min(2, halfW - 5)));
  const offY = 3 + Math.floor(rng() * Math.max(1, Math.min(2, halfH - 4)));

  if (density === "low") {
    placeSymmetricBlock(offX, offY, 1, 1);
  } else if (density === "mid") {
    placeSymmetricBlock(offX, offY, 2, 2);
  } else {
    placeSymmetricBlock(offX, offY, 2, 2);
    if (width >= 22 && height >= 16) {
      placeSymmetricBlock(Math.max(3, halfW - 3), Math.max(3, halfH - 2), 1, 2);
    } else if (rng() < 0.7) {
      grid[halfH][halfW - 1] = "#";
      grid[halfH][halfW] = "#";
    }
  }

  // Keep start pocket clean
  grid[1][1] = ".";
  grid[1][2] = ".";
  grid[2][1] = ".";
  return grid;
}

function generateIslandsGrid(
  width: number,
  height: number,
  density: FreeLayoutParams["density"],
  rng: () => number
): string[][] {
  const grid = makeGrid(width, height, "~");
  setBorder(grid);

  const midX = Math.floor(width / 2);
  const midY = Math.floor(height / 2);
  const channelHalf = density === "high" ? 1 : 1;

  // 4 islands separated by water channels around midX and midY
  const islandRects = [
    { x1: 1, y1: 1, x2: midX - channelHalf - 1, y2: midY - channelHalf - 1 },
    { x1: midX + channelHalf, y1: 1, x2: width - 2, y2: midY - channelHalf - 1 },
    { x1: 1, y1: midY + channelHalf, x2: midX - channelHalf - 1, y2: height - 2 },
    { x1: midX + channelHalf, y1: midY + channelHalf, x2: width - 2, y2: height - 2 },
  ];

  for (const isl of islandRects) {
    for (let y = isl.y1; y <= isl.y2; y += 1) {
      for (let x = isl.x1; x <= isl.x2; x += 1) {
        grid[y][x] = ".";
      }
    }
    // Round a few inner corners next to water for organic island feel
    if (isl.x2 - isl.x1 >= 4 && isl.y2 - isl.y1 >= 3 && rng() < 0.5) {
      const cx = isl.x1 === 1 ? isl.x2 : isl.x1;
      const cy = isl.y1 === 1 ? isl.y2 : isl.y1;
      if (!(cx <= 2 && cy <= 2)) {
        grid[cy][cx] = "~";
      }
    }
  }

  // Bridges connecting all 4 islands in a loop (=)
  const bridgeWidth = density === "high" ? 1 : 2;
  const topBridgeY = Math.max(2, Math.min(midY - 2, 2 + Math.floor(rng() * 2)));
  const botBridgeY = Math.max(midY + 2, Math.min(height - 3, height - 3 - Math.floor(rng() * 2)));
  const leftBridgeX = Math.max(2, Math.min(midX - 2, 2 + Math.floor(rng() * 2)));
  const rightBridgeX = Math.max(midX + 2, Math.min(width - 3, width - 3 - Math.floor(rng() * 2)));

  for (let dy = 0; dy < bridgeWidth; dy += 1) {
    for (let x = midX - channelHalf - 1; x <= midX + channelHalf + 1; x += 1) {
      if (x > 0 && x < width - 1) {
        if (topBridgeY + dy < midY && grid[topBridgeY + dy][x] === "~") {
          grid[topBridgeY + dy][x] = "=";
        }
        if (botBridgeY - dy > midY && grid[botBridgeY - dy][x] === "~") {
          grid[botBridgeY - dy][x] = "=";
        }
      }
    }
  }
  for (let dx = 0; dx < bridgeWidth; dx += 1) {
    for (let y = midY - channelHalf - 1; y <= midY + channelHalf + 1; y += 1) {
      if (y > 0 && y < height - 1) {
        if (leftBridgeX + dx < midX && grid[y][leftBridgeX + dx] === "~") {
          grid[y][leftBridgeX + dx] = "=";
        }
        if (rightBridgeX - dx > midX && grid[y][rightBridgeX - dx] === "~") {
          grid[y][rightBridgeX - dx] = "=";
        }
      }
    }
  }

  // Ensure start tile is walkable land
  grid[1][1] = ".";
  grid[1][2] = ".";
  grid[2][1] = ".";
  return grid;
}

function generateLayoutGrid(
  layout: FreeLayoutType,
  params: FreeLayoutParams,
  rng: () => number
): string[][] {
  const { width, height } = FREE_MAP_DIMENSIONS[params.size];
  switch (layout) {
    case "maze":
      return generateMazeGrid(width, height, params.density, rng);
    case "rooms":
      return generateRoomsGrid(width, height, params.density, rng);
    case "arena":
      return generateArenaGrid(width, height, params.density, rng);
    case "islands":
      return generateIslandsGrid(width, height, params.density, rng);
  }
}

function sanitizeCustomSprites(
  bp: FreeBlueprint
): {
  validSprites: FreeCustomSprite[];
  spriteMap: Map<string, FreeEntitySprite>;
} {
  const validSprites: FreeCustomSprite[] = [];
  const spriteMap = new Map<string, FreeEntitySprite>();

  for (let i = 0; i < bp.customSprites.length; i += 1) {
    const cs = bp.customSprites[i];
    const normalized = normalizeFreeCustomSpriteHalf(cs.half);
    if (normalized) {
      const newIdx = validSprites.length;
      validSprites.push({
        name: sanitizeRussianLabel(cs.name, `Спрайт ${newIdx + 1}`, 24),
        half: normalized,
      });
      spriteMap.set(`custom:${i}`, `custom:${newIdx}`);
    }
  }

  return { validSprites, spriteMap };
}

function resolveEntitySprite(
  ent: FreeEntityBlueprint,
  spriteMap: Map<string, FreeEntitySprite>,
  index: number
): FreeEntitySprite {
  if (ent.sprite.startsWith("custom:")) {
    const mapped = spriteMap.get(ent.sprite);
    if (mapped) return mapped;
    // Fallback to clean catalog sprite when custom sprite fails heuristic
    if (ent.role === "item") {
      return ITEM_SPRITES[index % ITEM_SPRITES.length];
    }
    return ENEMY_SPRITES[index % ENEMY_SPRITES.length];
  }
  return ent.sprite;
}

function findSpawnTile(grid: string[][]): { x: number; y: number } {
  const h = grid.length;
  const w = grid[0].length;
  for (let dist = 0; dist < w + h; dist += 1) {
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        if (x - 1 + (y - 1) !== dist) continue;
        if (grid[y][x] === "." || grid[y][x] === "=") {
          return { x, y };
        }
      }
    }
  }
  return { x: 1, y: 1 };
}

function pickSpreadTiles(
  candidates: ReadonlyArray<{ x: number; y: number; dist: number }>,
  count: number,
  minSpacing: number,
  used: Set<string>,
  rng: () => number
): Array<{ x: number; y: number }> {
  const pool = [...candidates];
  // Shuffle deterministically
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const picked: Array<{ x: number; y: number }> = [];
  for (let spacing = minSpacing; spacing >= 0 && picked.length < count; spacing -= 1) {
    for (const cand of pool) {
      if (picked.length >= count) break;
      const key = `${cand.x},${cand.y}`;
      if (used.has(key)) continue;
      if (
        spacing > 0 &&
        picked.some((p) => Math.abs(p.x - cand.x) + Math.abs(p.y - cand.y) < spacing)
      ) {
        continue;
      }
      used.add(key);
      picked.push({ x: cand.x, y: cand.y });
    }
  }
  return picked;
}

/**
 * Deterministically builds a single FreeStageDef from a FreeBlueprint and server seed.
 */
export function buildFreeStageFromBlueprint(
  bp: FreeBlueprint,
  stageIndex: number,
  stageSeed: number
): FreeStageDef {
  const stageBp = bp.stages[stageIndex];
  const safeSeed = Math.max(1, Math.floor(Math.abs(stageSeed)) % 999999 || 1337);
  const rng = mulberry32((safeSeed ^ Math.imul(stageIndex + 1, 0x9e3779b1)) >>> 0);

  const { spriteMap } = sanitizeCustomSprites(bp);
  const grid = generateLayoutGrid(stageBp.layout, stageBp.layoutParams, rng);
  const height = grid.length;
  const width = grid[0].length;

  const spawn = findSpawnTile(grid);
  grid[spawn.y][spawn.x] = "S";

  const tempStageForBfs: FreeStageDef = {
    name: stageBp.name,
    biome: stageBp.biome,
    weather: stageBp.weather,
    layout: stageBp.layout,
    width,
    height,
    tiles: grid.map((r) => r.join("")),
    spawn,
    instances: [],
    win: stageBp.win,
    lose: stageBp.lose,
    triggers: stageBp.triggers,
    difficulty: stageBp.difficulty,
    seed: safeSeed,
  };

  const bfs = computeFreeBfsDistances(tempStageForBfs, spawn.x, spawn.y);

  const usedTiles = new Set<string>([`${spawn.x},${spawn.y}`]);

  const needsExit =
    stageBp.win.type === "reach_exit" ||
    stageBp.triggers.some((t) => t.then === "open_exit");
  let exit: FreeStageDef["exit"];
  if (needsExit) {
    const ex = bfs.farthest.x;
    const ey = bfs.farthest.y;
    grid[ey][ex] = "E";
    usedTiles.add(`${ex},${ey}`);
    exit = {
      x: ex,
      y: ey,
      locked: stageBp.triggers.some((t) => t.then === "open_exit"),
    };
  }

  const reachableTiles: Array<{ x: number; y: number; dist: number; isBridge: boolean }> = [];
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const d = bfs.dist[y * width + x];
      if (d <= 0) continue;
      if (usedTiles.has(`${x},${y}`)) continue;
      reachableTiles.push({
        x,
        y,
        dist: d,
        isBridge: grid[y][x] === "=",
      });
    }
  }

  const instances: FreeEntityInstance[] = [];
  const diffScale = 0.88 + 0.12 * stageBp.difficulty;

  // Prioritize entities referenced by win/triggers first, then chase (strictest distance), then rest
  const referencedIds = new Set<string>();
  if (stageBp.win.target) referencedIds.add(stageBp.win.target);
  for (const trig of stageBp.triggers) {
    if (trig.entityId) referencedIds.add(trig.entityId);
  }
  const orderedEntities = bp.entities
    .map((ent, origIdx) => ({
      ent,
      origIdx,
      priority: referencedIds.has(ent.id) ? 0 : ent.behavior === "chase" ? 1 : 2,
    }))
    .sort((a, b) => a.priority - b.priority || a.origIdx - b.origIdx);

  for (let orderPos = 0; orderPos < orderedEntities.length; orderPos += 1) {
    const { ent, origIdx } = orderedEntities[orderPos];
    const remainingSlots = FREE_MAX_INSTANCES - instances.length;
    if (remainingSlots <= 0) break;
    const laterEntitiesCount = orderedEntities.length - 1 - orderPos;
    const maxForThisEntity = Math.max(1, remainingSlots - laterEntitiesCount);
    const wantCount = Math.min(ent.count, maxForThisEntity, remainingSlots);

    const sprite = resolveEntitySprite(ent, spriteMap, origIdx);
    const cleanName = sanitizeRussianLabel(ent.name, "Объект", 24);
    const maxAllowedSpeed = ent.behavior === "chase" ? 0.78 : 0.85;
    const scaledSpeed =
      Math.round(Math.max(0.1, Math.min(maxAllowedSpeed, ent.speed * diffScale)) * 100) /
      100;
    const hp = ent.hp ?? (ent.role === "enemy" ? 2 : 1);

    const unusedReachable = reachableTiles.filter(
      (t) => !usedTiles.has(`${t.x},${t.y}`)
    );

    let placedCoords: Array<{ x: number; y: number }> = [];
    const spacing = ent.behavior === "collectible" ? 3 : 2;

    if (ent.behavior === "collectible") {
      let eligible = unusedReachable.filter((t) => t.dist >= 2 && !t.isBridge);
      if (eligible.length < wantCount) {
        eligible = unusedReachable.filter((t) => t.dist >= 1);
      }
      placedCoords = pickSpreadTiles(eligible, wantCount, spacing, usedTiles, rng);
    } else if (ent.behavior === "chase") {
      // Strictly >= 8 tiles away from spawn (both Manhattan and BFS)
      let eligible = unusedReachable.filter(
        (t) =>
          t.dist >= 8 &&
          Math.abs(t.x - spawn.x) + Math.abs(t.y - spawn.y) >= 8 &&
          !t.isBridge
      );
      if (eligible.length < wantCount) {
        eligible = unusedReachable.filter(
          (t) => Math.abs(t.x - spawn.x) + Math.abs(t.y - spawn.y) >= 8
        );
      }
      if (eligible.length >= wantCount) {
        placedCoords = pickSpreadTiles(eligible, wantCount, spacing, usedTiles, rng);
      } else {
        // Pick from farthest unused tiles without shuffling chasers next to spawn
        const farthestFirst = [...unusedReachable].sort((a, b) => b.dist - a.dist);
        for (const cand of farthestFirst) {
          if (placedCoords.length >= wantCount) break;
          const key = `${cand.x},${cand.y}`;
          if (usedTiles.has(key)) continue;
          usedTiles.add(key);
          placedCoords.push({ x: cand.x, y: cand.y });
        }
      }
    } else {
      // Other enemies & timed_hazard: >= 5 tiles from spawn, avoid blocking narrow bridges
      let eligible = unusedReachable.filter((t) => t.dist >= 5 && !t.isBridge);
      if (eligible.length < wantCount) {
        eligible = unusedReachable.filter((t) => t.dist >= 4);
      }
      if (eligible.length < wantCount) {
        eligible = unusedReachable.filter((t) => t.dist >= 2);
      }
      placedCoords = pickSpreadTiles(eligible, wantCount, spacing, usedTiles, rng);
    }

    for (let i = 0; i < placedCoords.length; i += 1) {
      const pos = placedCoords[i];
      instances.push({
        id: `${ent.id}_${i}`,
        entityId: ent.id,
        name: cleanName,
        x: pos.x,
        y: pos.y,
        role: ent.role,
        behavior: ent.behavior,
        sprite,
        speed: scaledSpeed,
        hp,
      });
    }
  }

  return {
    name: sanitizeRussianLabel(stageBp.name, `Этап ${stageIndex + 1}`, 40),
    biome: stageBp.biome,
    weather: stageBp.weather,
    ...(stageBp.visualStyle ? { visualStyle: stageBp.visualStyle } : {}),
    ...(stageBp.palette ? { palette: stageBp.palette } : {}),
    layout: stageBp.layout,
    width,
    height,
    tiles: grid.map((r) => r.join("")),
    spawn,
    ...(exit ? { exit } : {}),
    instances,
    win: { ...stageBp.win },
    lose: stageBp.lose.map((l) => ({ ...l })),
    triggers: stageBp.triggers.map((t) => ({ ...t })),
    difficulty: stageBp.difficulty,
    seed: safeSeed,
  };
}

/**
 * Deterministically builds a complete GameDefinition (mode="free") from a FreeBlueprint.
 * Server always controls seed and stage seeds (never trusts LLM blueprint seeds).
 */
export function buildFreeFromBlueprint(
  bp: FreeBlueprint,
  serverSeed?: number,
  stageSeeds?: [number | undefined, number | undefined, number | undefined]
): GameDefinition {
  const masterSeed = serverSeed ?? generateFreshSeed();
  const { validSprites, spriteMap } = sanitizeCustomSprites(bp);

  const resolvedStageSeeds: [number, number, number] = [
    stageSeeds?.[0] ?? ((masterSeed + 101) % 999999 || 101),
    stageSeeds?.[1] ?? ((masterSeed + 202) % 999999 || 202),
    stageSeeds?.[2] ?? ((masterSeed + 303) % 999999 || 303),
  ];

  const stages = [
    buildFreeStageFromBlueprint(bp, 0, resolvedStageSeeds[0]),
    buildFreeStageFromBlueprint(bp, 1, resolvedStageSeeds[1]),
    buildFreeStageFromBlueprint(bp, 2, resolvedStageSeeds[2]),
  ];

  const validHeroCustom = normalizeCustomSpriteHalf(bp.hero.customSpriteHalf);
  const { freeAction: heroFreeAction, ...heroBase } = bp.hero;
  const cleanHero: HeroDef = {
    ...heroBase,
    name: sanitizeRussianLabel(bp.hero.name, "Герой", 32),
  };
  if (validHeroCustom) {
    cleanHero.customSpriteHalf = validHeroCustom;
  } else {
    delete cleanHero.customSpriteHalf;
  }

  const actionLabel = heroFreeAction === "shoot" ? "огонь" : "импульс";
  const cleanTitle =
    stripEmojis(bp.title).trim().slice(0, 80) || "Свободное приключение";
  const safeTitle = cleanTitle.length >= 2 ? cleanTitle : "Свободное приключение";
  const cleanSummary =
    stripEmojis(bp.summary).trim().slice(0, 220) ||
    "Увлекательное приключение с видом сверху";
  const safeSummary =
    cleanSummary.length >= 4
      ? cleanSummary
      : "Увлекательное приключение с видом сверху";
  const cleanGenre = stripEmojis(bp.genre).trim().slice(0, 32);
  const safeGenre = cleanGenre.length >= 2 ? cleanGenre : "Приключение";
  const cleanThemeId = bp.themeId.trim().slice(0, 40);
  const safeThemeId = cleanThemeId.length >= 2 ? cleanThemeId : "custom";
  const cleanControls = stripEmojis(bp.controlsHint).trim().slice(0, 160);
  const safeControls =
    cleanControls.length >= 3
      ? cleanControls
      : `Крестовина — движение, A — ${actionLabel}, B — рывок`;
  const cleanIntro = sanitizeRussianStoryLine(bp.introLine);
  const cleanVictory = sanitizeRussianStoryLine(bp.victoryLine);

  const normalizedEntities = bp.entities.map((ent, idx) => ({
    ...ent,
    name: sanitizeRussianLabel(ent.name, "Объект", 24),
    sprite: resolveEntitySprite(ent, spriteMap, idx),
  }));

  const normalizedBlueprint: FreeBlueprint = {
    ...bp,
    title: safeTitle,
    summary: safeSummary,
    ...(cleanIntro ? { introLine: cleanIntro } : { introLine: undefined }),
    ...(cleanVictory ? { victoryLine: cleanVictory } : { victoryLine: undefined }),
    genre: safeGenre,
    themeId: safeThemeId,
    controlsHint: safeControls,
    seed: masterSeed,
    hero: {
      ...cleanHero,
      freeAction: heroFreeAction,
    },
    customSprites: validSprites,
    entities: normalizedEntities,
    stages: bp.stages.map((s, idx) => ({
      ...s,
      name: stages[idx].name,
      seed: resolvedStageSeeds[idx],
    })),
  };

  return {
    mode: "free",
    subgenre: "classic",
    title: safeTitle,
    summary: safeSummary,
    ...(cleanIntro ? { introLine: cleanIntro } : {}),
    ...(cleanVictory ? { victoryLine: cleanVictory } : {}),
    genre: safeGenre,
    themeId: safeThemeId,
    accentColor: bp.accentColor,
    coverArt: bp.coverArt ?? null,
    controlsHint: safeControls,
    difficulty: bp.difficulty,
    palette: bp.palette,
    hero: cleanHero,
    free: {
      heroAction: heroFreeAction,
      customSprites: validSprites,
      stages,
    },
    freeBlueprint: normalizedBlueprint,
  };
}
