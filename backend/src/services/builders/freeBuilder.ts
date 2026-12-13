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
  type FreeBossDef,
  type FreeCrateDef,
  type FreeCrateDrop,
  type FreeCustomSprite,
  type FreeEntityBlueprint,
  type FreeEntityInstance,
  type FreeEntitySprite,
  type FreeLayoutParams,
  type FreeLayoutType,
  type FreePickupDef,
  type FreePlateDef,
  type FreePlateEffect,
  type FreePowerUpType,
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

  const variant = Math.floor(rng() * 3);
  const halfW = Math.floor(width / 2);
  const halfH = Math.floor(height / 2);

  if (variant === 1) {
    // Variant 1: central diamond / cross cover + open perimeter lanes
    const armX = density === "low" ? 1 : density === "mid" ? 2 : 3;
    const armY = density === "low" ? 1 : 2;
    for (let dx = -armX; dx <= armX; dx += 1) {
      const px = halfW + dx;
      if (px > 3 && px < width - 4 && halfH > 3 && halfH < height - 4) {
        grid[halfH][px] = "#";
      }
    }
    for (let dy = -armY; dy <= armY; dy += 1) {
      const py = halfH + dy;
      if (py > 3 && py < height - 4 && halfW > 3 && halfW < width - 4) {
        grid[py][halfW] = "#";
      }
    }
    if (density === "high" && width >= 20) {
      grid[3][halfW - 4] = "#";
      grid[3][halfW + 4] = "#";
      grid[height - 4][halfW - 4] = "#";
      grid[height - 4][halfW + 4] = "#";
    }
  } else if (variant === 2) {
    // Variant 2: staggered tactical cover walls
    const wallLen = density === "low" ? 2 : 3;
    const leftX = Math.max(4, Math.floor(width * 0.28));
    const rightX = Math.min(width - 5, Math.floor(width * 0.72));
    const topY = Math.max(3, Math.floor(height * 0.3));
    const botY = Math.min(height - 4, Math.floor(height * 0.7));
    for (let d = 0; d < wallLen; d += 1) {
      if (leftX + d < width - 3) grid[topY][leftX + d] = "#";
      if (rightX - d > 2) grid[botY][rightX - d] = "#";
    }
    if (density !== "low" && halfH > 3 && halfH < height - 4) {
      grid[halfH][halfW - 1] = "#";
      grid[halfH][halfW] = "#";
    }
  } else {
    // Variant 0: 4 symmetric corner pillars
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

  const variant = Math.floor(rng() * 3);
  const midX = Math.floor(width / 2);
  const midY = Math.floor(height / 2);
  const bridgeWidth = density === "high" ? 1 : 2;

  const carveIsland = (x1: number, y1: number, x2: number, y2: number) => {
    for (let y = Math.max(1, y1); y <= Math.min(height - 2, y2); y += 1) {
      for (let x = Math.max(1, x1); x <= Math.min(width - 2, x2); x += 1) {
        grid[y][x] = ".";
      }
    }
  };

  if (variant === 1) {
    // Variant 1: large central island + left & right side islands with 2 horizontal bridges
    const leftEnd = Math.max(4, Math.floor(width * 0.28));
    const rightStart = Math.min(width - 5, Math.floor(width * 0.72));
    const centerX1 = leftEnd + 2;
    const centerX2 = rightStart - 2;

    carveIsland(1, 1, leftEnd, height - 2);
    carveIsland(centerX1, 2, centerX2, height - 3);
    carveIsland(rightStart, 1, width - 2, height - 2);

    const bTopY = Math.max(2, Math.min(midY - 2, 2 + Math.floor(rng() * 2)));
    const bBotY = Math.max(midY + 1, Math.min(height - 3, height - 4));
    for (let dy = 0; dy < bridgeWidth; dy += 1) {
      for (let x = leftEnd + 1; x < centerX1; x += 1) {
        grid[bTopY + dy][x] = "=";
        grid[bBotY - dy][x] = "=";
      }
      for (let x = centerX2 + 1; x < rightStart; x += 1) {
        grid[bTopY + dy][x] = "=";
        grid[bBotY - dy][x] = "=";
      }
    }
  } else if (variant === 2) {
    // Variant 2: 3 stepped islands (top-left, middle-right, bottom-left) connected by bridges
    const leftX2 = midX - 2;
    const rightX1 = midX + 1;
    const topY2 = midY - 1;
    const botY1 = midY + 1;

    carveIsland(1, 1, leftX2, topY2);
    carveIsland(rightX1, 2, width - 2, height - 3);
    carveIsland(1, botY1, leftX2, height - 2);

    const upperBridgeY = Math.max(2, Math.min(topY2, 2 + Math.floor(rng() * 2)));
    const lowerBridgeY = Math.max(botY1, Math.min(height - 3, height - 4));
    for (let dy = 0; dy < bridgeWidth; dy += 1) {
      for (let x = leftX2 + 1; x < rightX1; x += 1) {
        if (upperBridgeY + dy <= topY2) {
          grid[upperBridgeY + dy][x] = "=";
        }
        if (lowerBridgeY - dy >= botY1) {
          grid[lowerBridgeY - dy][x] = "=";
        }
      }
    }
  } else {
    // Variant 0: 4 islands separated by water channels around midX and midY
    const channelHalf = 1;
    const islandRects = [
      { x1: 1, y1: 1, x2: midX - channelHalf - 1, y2: midY - channelHalf - 1 },
      { x1: midX + channelHalf, y1: 1, x2: width - 2, y2: midY - channelHalf - 1 },
      { x1: 1, y1: midY + channelHalf, x2: midX - channelHalf - 1, y2: height - 2 },
      { x1: midX + channelHalf, y1: midY + channelHalf, x2: width - 2, y2: height - 2 },
    ];

    for (const isl of islandRects) {
      carveIsland(isl.x1, isl.y1, isl.x2, isl.y2);
      // Round a few inner corners next to water for organic island feel
      if (isl.x2 - isl.x1 >= 4 && isl.y2 - isl.y1 >= 3 && rng() < 0.5) {
        const cx = isl.x1 === 1 ? isl.x2 : isl.x1;
        const cy = isl.y1 === 1 ? isl.y2 : isl.y1;
        if (!(cx <= 2 && cy <= 2)) {
          grid[cy][cx] = "~";
        }
      }
    }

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

  // Delivery Base 'B' near spawn for deliver_n
  let base: FreeStageDef["base"];
  if (stageBp.win.type === "deliver_n") {
    const offsets = [
      [1, 0],
      [0, 1],
      [2, 0],
      [0, 2],
      [1, 1],
      [-1, 0],
      [0, -1],
    ];
    for (const [ox, oy] of offsets) {
      const bx = spawn.x + ox;
      const by = spawn.y + oy;
      if (bx > 0 && by > 0 && bx < width - 1 && by < height - 1) {
        const ch = grid[by][bx];
        if (ch === "." || ch === "=") {
          grid[by][bx] = "B";
          base = { x: bx, y: by };
          usedTiles.add(`${bx},${by}`);
          break;
        }
      }
    }
    if (!base) {
      base = { ...spawn };
    }
  }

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

  // Interactive floor tiles: ice patches ('I') and boost pads ('+')
  const features = stageBp.features;
  const wantIce = features?.includes("ice") || stageBp.biome === "snow";
  if (wantIce) {
    const iceSeeds = pickSpreadTiles(
      reachableTiles.filter((t) => t.dist >= 3 && !t.isBridge && grid[t.y][t.x] === "."),
      2,
      4,
      new Set(usedTiles),
      rng
    );
    for (const ic of iceSeeds) {
      for (let dy = 0; dy <= 1; dy += 1) {
        for (let dx = 0; dx <= 2; dx += 1) {
          const ix = ic.x + dx;
          const iy = ic.y + dy;
          if (
            ix > 0 &&
            iy > 0 &&
            ix < width - 1 &&
            iy < height - 1 &&
            grid[iy][ix] === "." &&
            !usedTiles.has(`${ix},${iy}`) &&
            rng() < 0.78
          ) {
            grid[iy][ix] = "I";
          }
        }
      }
    }
  }

  const wantBoosts =
    features?.includes("boosts") ||
    stageBp.layout === "arena" ||
    stageBp.layout === "rooms";
  if (wantBoosts) {
    const boostCount = features?.includes("boosts") ? 2 : 1;
    const boostPool = reachableTiles.filter(
      (t) => t.dist >= 3 && !t.isBridge && grid[t.y][t.x] === "."
    );
    const pickedBoosts = pickSpreadTiles(boostPool, boostCount, 4, usedTiles, rng);
    for (const bpTile of pickedBoosts) {
      grid[bpTile.y][bpTile.x] = "+";
    }
  }

  // Stage-3 Mini-Boss placement (placed >= 8 tiles from spawn before regular enemies)
  let boss: FreeBossDef | undefined;
  if (stageBp.boss) {
    const countWalkableNeighbors = (tx: number, ty: number): number => {
      let c = 0;
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dx, dy] of dirs) {
        const ch = grid[ty + dy]?.[tx + dx] ?? "#";
        if (ch !== "#" && ch !== "~") c += 1;
      }
      return c;
    };
    const farBossCandidates = reachableTiles.filter(
      (t) =>
        !usedTiles.has(`${t.x},${t.y}`) &&
        !t.isBridge &&
        t.dist >= 8 &&
        Math.abs(t.x - spawn.x) + Math.abs(t.y - spawn.y) >= 8
    );
    const openBossCandidates = farBossCandidates.filter(
      (t) => countWalkableNeighbors(t.x, t.y) >= 3
    );
    const bossPool =
      openBossCandidates.length > 0
        ? openBossCandidates
        : farBossCandidates.length > 0
          ? farBossCandidates
          : [...reachableTiles].sort((a, b) => b.dist - a.dist);
    const bossTile =
      bossPool.length > 0
        ? bossPool[Math.floor(rng() * Math.min(3, bossPool.length))]
        : undefined;
    if (bossTile) {
      usedTiles.add(`${bossTile.x},${bossTile.y}`);
      boss = {
        name: sanitizeRussianLabel(stageBp.boss.name, "Главарь", 28),
        sprite: stageBp.boss.sprite,
        x: bossTile.x,
        y: bossTile.y,
        hp: stageBp.boss.hp,
        pattern: stageBp.boss.pattern,
        speed: Math.round(Math.min(0.62, 0.44 + stageBp.difficulty * 0.1) * 100) / 100,
      };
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

  // Pressure plates ('P')
  const plates: FreePlateDef[] = [];
  const wantPlates =
    features?.includes("plates") || (stageIndex === 1 && rng() < 0.65);
  if (wantPlates) {
    const plateCount = features?.includes("plates") ? 2 : 1;
    const platePool = reachableTiles.filter(
      (t) => !usedTiles.has(`${t.x},${t.y}`) && t.dist >= 3 && !t.isBridge && grid[t.y][t.x] === "."
    );
    const pickedPlates = pickSpreadTiles(platePool, plateCount, 4, usedTiles, rng);
    const plateEffects: FreePlateEffect[] = exit?.locked
      ? ["spawn_bonus", "open_exit", "speed_up"]
      : ["spawn_bonus", "enemies_flee", "speed_up"];
    for (let i = 0; i < pickedPlates.length; i += 1) {
      const pt = pickedPlates[i];
      grid[pt.y][pt.x] = "P";
      plates.push({
        id: `plate_${i}`,
        x: pt.x,
        y: pt.y,
        effect: plateEffects[(i + stageIndex) % plateEffects.length],
      });
    }
  }

  // Breakable crates strictly spaced apart (Manhattan >= 3, Chebyshev >= 2) with 3x3 ring connectivity
  const crates: FreeCrateDef[] = [];
  const wantCrates = features === undefined || features.includes("crates");
  if (wantCrates) {
    const specialPoints: Array<{ x: number; y: number }> = [
      spawn,
      ...(exit ? [exit] : []),
      ...(base ? [base] : []),
      ...plates,
    ];
    const isSafeCrateTile = (
      tx: number,
      ty: number,
      blockedCrates: ReadonlySet<string>
    ): boolean => {
      if (grid[ty]?.[tx] !== "." || usedTiles.has(`${tx},${ty}`) || blockedCrates.has(`${tx},${ty}`)) {
        return false;
      }
      for (const sp of specialPoints) {
        if (Math.max(Math.abs(tx - sp.x), Math.abs(ty - sp.y)) < 2) {
          return false;
        }
      }
      const isCellOpen = (cx: number, cy: number): boolean => {
        if (cx === tx && cy === ty) return false;
        if (blockedCrates.has(`${cx},${cy}`)) return false;
        const ch = grid[cy]?.[cx];
        return ch !== undefined && ch !== "#" && ch !== "~";
      };
      const ortho: Array<[number, number]> = [];
      const cardinals: ReadonlyArray<readonly [number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dx, dy] of cardinals) {
        if (isCellOpen(tx + dx, ty + dy)) {
          ortho.push([tx + dx, ty + dy]);
        }
      }
      if (ortho.length < 2) return false;

      // Verify all orthogonal walkable neighbors remain connected within the 8 surrounding cells
      const visited = new Set<string>([`${ortho[0][0]},${ortho[0][1]}`]);
      const queue: Array<[number, number]> = [ortho[0]];
      for (let head = 0; head < queue.length; head += 1) {
        const [qx, qy] = queue[head];
        for (const [dx, dy] of cardinals) {
          const nx = qx + dx;
          const ny = qy + dy;
          if (Math.abs(nx - tx) > 1 || Math.abs(ny - ty) > 1) continue;
          const key = `${nx},${ny}`;
          if (visited.has(key) || !isCellOpen(nx, ny)) continue;
          visited.add(key);
          queue.push([nx, ny]);
        }
      }
      return ortho.every(([ox, oy]) => visited.has(`${ox},${oy}`));
    };

    const crateCandidates = reachableTiles.filter(
      (t) => !usedTiles.has(`${t.x},${t.y}`) && t.dist >= 3 && !t.isBridge && grid[t.y][t.x] === "."
    );
    for (let i = crateCandidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = crateCandidates[i];
      crateCandidates[i] = crateCandidates[j];
      crateCandidates[j] = tmp;
    }

    const crateTarget = features?.includes("crates") ? 4 : 3;
    const pickedCrates: Array<{ x: number; y: number }> = [];
    const placedCrateKeys = new Set<string>();
    for (const minManhattan of [4, 3]) {
      for (const cand of crateCandidates) {
        if (pickedCrates.length >= crateTarget) break;
        const tooClose = pickedCrates.some(
          (p) =>
            Math.abs(p.x - cand.x) + Math.abs(p.y - cand.y) < minManhattan ||
            Math.max(Math.abs(p.x - cand.x), Math.abs(p.y - cand.y)) < 2
        );
        if (tooClose) continue;
        if (!isSafeCrateTile(cand.x, cand.y, placedCrateKeys)) continue;
        const key = `${cand.x},${cand.y}`;
        placedCrateKeys.add(key);
        usedTiles.add(key);
        pickedCrates.push({ x: cand.x, y: cand.y });
      }
    }

    const drops: readonly FreeCrateDrop[] = ["coin", "heart", "shield", "magnet", "speed"];
    for (let i = 0; i < pickedCrates.length; i += 1) {
      crates.push({
        id: `crate_${i}`,
        x: pickedCrates[i].x,
        y: pickedCrates[i].y,
        drop: drops[(i + Math.floor(rng() * drops.length)) % drops.length],
      });
    }
  }

  // Map Power-Up Pickups (1..2 per stage)
  const pickups: FreePickupDef[] = [];
  const pickupPool = reachableTiles.filter(
    (t) => !usedTiles.has(`${t.x},${t.y}`) && t.dist >= 4 && !t.isBridge
  );
  const pickupTarget = stageBp.win.type === "defeat_boss" ? 2 : 1;
  const pickedPickups = pickSpreadTiles(pickupPool, pickupTarget, 4, usedTiles, rng);
  const preferredKinds: FreePowerUpType[] =
    stageBp.win.type === "collect_n" || stageBp.win.type === "deliver_n"
      ? ["magnet", "speed", "shield", "heart"]
      : ["shield", "heart", "speed", "magnet"];
  for (let i = 0; i < pickedPickups.length; i += 1) {
    pickups.push({
      id: `pickup_${i}`,
      x: pickedPickups[i].x,
      y: pickedPickups[i].y,
      kind: preferredKinds[(i + stageIndex) % preferredKinds.length],
    });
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
    ...(base ? { base } : {}),
    ...(stageBp.lighting ? { lighting: stageBp.lighting } : {}),
    ...(crates.length > 0 ? { crates } : {}),
    ...(plates.length > 0 ? { plates } : {}),
    ...(pickups.length > 0 ? { pickups } : {}),
    ...(boss ? { boss } : {}),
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

  // Safety net: at most 1 dark stage across all 3 stages
  let seenDark = false;
  for (let i = stages.length - 1; i >= 0; i -= 1) {
    if (stages[i].lighting === "dark") {
      if (seenDark) {
        stages[i].lighting = "normal";
      } else {
        seenDark = true;
      }
    }
  }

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

  const actionLabel =
    heroFreeAction === "shoot"
      ? "огонь"
      : heroFreeAction === "slash"
        ? "удар"
        : "импульс";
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
