import type {
  EnemySpriteId,
  GoalSpriteId,
  HeroSpriteId,
  ItemSpriteId,
  PowerUpType,
  ProjectileKind,
} from "@kids-game/shared";

/**
 * 8x8 pixel sprite bitmaps:
 * '.' = transparent
 * '#' = primary fill color
 * 'A' = accent/highlight color
 * 'E' = dark eye/outline (#14181C)
 * 'W' = bright eye shine / white (#F6F4EA)
 */
export const HERO_MATRICES: Record<HeroSpriteId, string[]> = {
  cat: [
    ".#....#.",
    ".##..##.",
    ".######.",
    ".#E##E#.",
    ".##AA##.",
    "..####..",
    ".#.##.#.",
    ".#....#.",
  ],
  robot: [
    "...AA...",
    ".######.",
    ".#W##W#.",
    ".#EEEE#.",
    ".######.",
    ".#.AA.#.",
    "..#..#..",
    ".##..##.",
  ],
  astronaut: [
    "..####..",
    ".#WWWW#.",
    ".#WEEW#.",
    ".######.",
    ".##AA##.",
    "..####..",
    ".##..##.",
    ".#....#.",
  ],
  knight: [
    "..AAAA..",
    ".######.",
    ".#EEEE#.",
    ".######.",
    "A######.",
    "A.####..",
    "..#..#..",
    ".##..##.",
  ],
  fox: [
    "#......#",
    "##....##",
    ".######.",
    ".#E##E#.",
    ".#WWWW#.",
    "..####.A",
    ".#.##.##",
    ".#....#.",
  ],
  dino: [
    "..#####.",
    ".###E##.",
    ".######.",
    "A#####..",
    "A######.",
    "..####..",
    "..#..#..",
    ".##..##.",
  ],
  pirate: [
    ".EEEEEE.",
    ".##AA##.",
    ".#E##W#.",
    ".######.",
    ".##AA##.",
    "..####..",
    "..#..#..",
    ".##..##.",
  ],
  wizard: [
    "...##...",
    "..####..",
    ".AAAAAA.",
    ".#E##E#.",
    ".######.",
    ".##AA##.",
    "..####..",
    ".##..##.",
  ],
  ninja: [
    "..EEEE..",
    ".EEEEEE.",
    "AAEWWEE.",
    ".EEEEEE.",
    ".##AA##.",
    "..####..",
    ".##..##.",
    ".#....#.",
  ],
  penguin: [
    "..####..",
    ".######.",
    ".#W##W#.",
    ".##AA##.",
    ".#WWWW#.",
    "##WWWW##",
    "..####..",
    ".AA..AA.",
  ],
  bunny: [
    ".#....#.",
    ".#....#.",
    ".######.",
    ".#E##E#.",
    ".##WW##.",
    "..####..",
    ".##..##.",
    ".#....#.",
  ],
  dragon_kid: [
    "A..##..A",
    ".######.",
    ".#W##W#.",
    ".##AA##.",
    "A######.",
    "..####..",
    ".#.##.#.",
    ".#....#.",
  ],
};

export const ENEMY_MATRICES: Record<EnemySpriteId, string[]> = {
  slime: [
    "........",
    "..####..",
    ".######.",
    ".#E##E#.",
    "########",
    "##AAAA##",
    "########",
    ".##..##.",
  ],
  ghost: [
    "..####..",
    ".######.",
    ".#E##E#.",
    ".######.",
    ".######.",
    ".######.",
    ".#.##.#.",
    "........",
  ],
  dragon: [
    "A.....A.",
    ".######.",
    ".#E##E#.",
    "#######A",
    ".######.",
    "..####..",
    ".##..##.",
    "........",
  ],
  ufo: [
    "...WW...",
    "..WWWW..",
    ".######.",
    "##A##A##",
    "########",
    ".######.",
    "..#..#..",
    "........",
  ],
  spider: [
    "........",
    "..####..",
    "#.#EE#.#",
    ".######.",
    "#.####.#",
    ".#.##.#.",
    "#......#",
    "........",
  ],
  meteor: [
    "..####..",
    ".##AA##.",
    "###AA###",
    "##AAAA##",
    "########",
    ".######.",
    "..####..",
    "........",
  ],
  crab: [
    "#......#",
    ".#.###.#",
    ".#E###E#",
    ".#######",
    "########",
    ".######.",
    "#.#..#.#",
    "........",
  ],
  crab_bot: [
    "A......A",
    ".######.",
    ".#W##W#.",
    "########",
    "##AAAA##",
    ".######.",
    "#.#..#.#",
    "........",
  ],
  bat: [
    "........",
    "#..##..#",
    "##.##.##",
    "###WW###",
    ".#E##E#.",
    "..####..",
    "...##...",
    "........",
  ],
  snowman: [
    "..EEEE..",
    "..WWWW..",
    ".#WEEW#.",
    "..WAAW..",
    ".WWWWWW.",
    ".WWEEWW.",
    ".WWWWWW.",
    "..WWWW..",
  ],
  golem: [
    ".######.",
    "########",
    "#AEEEEA#",
    "########",
    "##AAAA##",
    "########",
    ".##..##.",
    "###..###",
  ],
  bee: [
    "..W..W..",
    ".WW..WW.",
    ".#E##E#.",
    "##E##E##",
    "#AE##EA#",
    ".######.",
    "..#..#..",
    "........",
  ],
};

export const ITEM_MATRICES: Record<ItemSpriteId, string[]> = {
  coin: [
    "..####..",
    ".#WWWW#.",
    "#WWAAWW#",
    "#WWAAWW#",
    "#WWAAWW#",
    ".#AAAA#.",
    "..####..",
    "........",
  ],
  star: [
    "...##...",
    "...##...",
    "########",
    ".##WW##.",
    "..####..",
    ".##..##.",
    "#......#",
    "........",
  ],
  crystal: [
    "...##...",
    "..#WW#..",
    ".#WWWW#.",
    ".#AAAA#.",
    ".#AAAA#.",
    "..####..",
    "...##...",
    "........",
  ],
  key: [
    "..###...",
    ".#...#..",
    ".#...#..",
    "..###...",
    "...#....",
    "...###..",
    "...#....",
    "...###..",
  ],
  battery: [
    "..####..",
    ".######.",
    ".#WWWW#.",
    ".#AAAA#.",
    ".#AAAA#.",
    ".######.",
    ".######.",
    "........",
  ],
  pizza: [
    "....##..",
    "...#AA#.",
    "..#A##A.",
    ".#AA#AA.",
    ".###AA#.",
    "######..",
    "........",
    "........",
  ],
  scroll: [
    ".######.",
    "#WWWWWW#",
    ".#EEEE#.",
    ".#WWWW#.",
    ".#EEEE#.",
    "#WWWWWW#",
    ".######.",
    "........",
  ],
  shell: [
    "..####..",
    ".#WWWW#.",
    "#W#WW#W#",
    "##AAAA##",
    ".######.",
    "..####..",
    "........",
    "........",
  ],
  gem: [
    "..####..",
    ".#WWWW#.",
    "#WW##WW#",
    "########",
    ".#AAAA#.",
    "..#AA#..",
    "...##...",
    "........",
  ],
  heart: [
    "........",
    ".##..##.",
    "####W###",
    "########",
    ".######.",
    "..####..",
    "...##...",
    "........",
  ],
  apple: [
    "....AA..",
    "...#....",
    ".######.",
    "##W#####",
    "########",
    "########",
    ".######.",
    "..####..",
  ],
  crown: [
    "........",
    "#..##..#",
    "##.##.##",
    "########",
    "#AW##WA#",
    "########",
    ".######.",
    "........",
  ],
  book: [
    ".######.",
    "#WWWWWW#",
    "#W####W#",
    "#W#AA#W#",
    "#W####W#",
    "#WWWWWW#",
    ".######.",
    "........",
  ],
  bell: [
    "...##...",
    "..#WW#..",
    "..####..",
    ".######.",
    ".######.",
    "########",
    "...AA...",
    "........",
  ],
  potion: [
    "..####..",
    "...##...",
    "..#WW#..",
    ".#W##W#.",
    "#AAAAAA#",
    "#AAAAAA#",
    ".######.",
    "........",
  ],
  gear: [
    "..#..#..",
    ".######.",
    "##WWWW##",
    ".#W##W#.",
    "##WWWW##",
    ".######.",
    "..#..#..",
    "........",
  ],
  candy: [
    "#......#",
    "##.##.##",
    ".#AWWA#.",
    ".#WAAW#.",
    ".#AWWA#.",
    "##.##.##",
    "#......#",
    "........",
  ],
};

export const GOAL_MATRICES: Record<GoalSpriteId, string[]> = {
  flag: [
    ".#####..",
    ".#AAAA#.",
    ".#####..",
    ".#......",
    ".#......",
    ".#......",
    "###.....",
    "........",
  ],
  rocket: [
    "...##...",
    "..####..",
    ".##WW##.",
    ".######.",
    ".#AAAA#.",
    "########",
    "#..AA..#",
    "...AA...",
  ],
  chest: [
    "........",
    ".######.",
    "#AAAAAA#",
    "#EEEEEE#",
    "#AAWWAA#",
    "########",
    "########",
    "........",
  ],
  castle_gate: [
    "#.#..#.#",
    "########",
    "###EE###",
    "##EEEE##",
    "##EEEE##",
    "##EEEE##",
    "########",
    "........",
  ],
  portal: [
    "..####..",
    ".#WWWW#.",
    "#W#AA#W#",
    "#WAAAAW#",
    "#W#AA#W#",
    ".#WWWW#.",
    "..####..",
    "........",
  ],
  planet: [
    "..####..",
    ".#AAAA#.",
    "########",
    "WWWWWWWW",
    "########",
    ".######.",
    "..####..",
    "........",
  ],
  trophy: [
    ".######.",
    "#WWWWWW#",
    "#W####W#",
    ".######.",
    "..####..",
    "...##...",
    "..####..",
    ".######.",
  ],
  crown_gate: [
    "#..AA..#",
    "########",
    "##EEEE##",
    "#EEEEEE#",
    "#EEWWEE#",
    "#EEEEEE#",
    "########",
    "........",
  ],
};

export const POWERUP_MATRICES: Record<PowerUpType, string[]> = {
  shield: [
    ".######.",
    "##WWWW##",
    "#W####W#",
    "#W#AA#W#",
    "#W####W#",
    ".##WW##.",
    "..####..",
    "...##...",
  ],
  superJump: [
    "...##...",
    "..####..",
    ".##WW##.",
    "###WW###",
    "...WW...",
    "..####..",
    ".##..##.",
    "........",
  ],
  magnet: [
    ".##..##.",
    ".WW..WW.",
    ".##..##.",
    ".##..##.",
    ".##..##.",
    ".######.",
    "..####..",
    "........",
  ],
  speed: [
    "....##..",
    "...###..",
    "..###...",
    ".######.",
    "..###...",
    ".###....",
    ".##.....",
    "........",
  ],
};

export const LOCK_MATRIX: string[] = [
  "..####..",
  ".#....#.",
  ".#....#.",
  "########",
  "###EE###",
  "###EE###",
  "########",
  "........",
];

export const SWITCH_OFF_MATRIX: string[] = [
  ".....##.",
  "....##..",
  "...##...",
  "..##....",
  ".######.",
  "########",
  "........",
  "........",
];

export const SWITCH_ON_MATRIX: string[] = [
  ".##.....",
  "..##....",
  "...##...",
  "....##..",
  ".AAAAAA.",
  "########",
  "........",
  "........",
];

export const PROJECTILE_MATRICES: Record<ProjectileKind, string[]> = {
  snowball: [
    ".WW.",
    "W##W",
    "W##W",
    ".WW.",
  ],
  laser: [
    "....",
    "WWWW",
    "AAAA",
    "....",
  ],
  fireball: [
    ".AA.",
    "A#WA",
    "A##A",
    ".AA.",
  ],
  star: [
    ".W..",
    "W#W.",
    ".W..",
    "....",
  ],
};

export const HUD_COIN_MATRIX: string[] = [
  "..AAAA..",
  ".A####A.",
  "A#AWW##A",
  "A#AW###A",
  "A#AW###A",
  "A#AWW##A",
  ".A####A.",
  "..AAAA..",
];

export const HUD_KEY_MATRIX: string[] = [
  "..AAAA..",
  ".A#WW#A.",
  ".A####A.",
  "..AAAA..",
  "...##...",
  "...##A..",
  "...##...",
  "...##A..",
];

export const HUD_BOSS_MATRIX: string[] = [
  ".A....A.",
  "A#A..A#A",
  "########",
  "#EE##EE#",
  "#EW##WE#",
  "########",
  ".#WWWW#.",
  "..####..",
];

export const HUD_LEVEL_MATRIX: string[] = [
  ".#......",
  ".#AAAA..",
  ".#AAAA..",
  ".#AA....",
  ".#......",
  ".#......",
  "###.....",
  "........",
];

export interface Sprite16BitOptions {
  primary: string;
  primaryLight?: string;
  primaryDark?: string;
  accent: string;
  outline?: string;
  flipX?: boolean;
  scale?: number;
  walkFrame?: 0 | 1;
  airborne?: "none" | "jump" | "fall";
  squashX?: number;
  squashY?: number;
  flashWhite?: boolean;
  crown?: boolean;
}

export function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  matrix: string[],
  x: number,
  y: number,
  primary: string,
  accent: string,
  flipX = false,
  scale = 1
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const h = matrix.length;
  for (let row = 0; row < h; row += 1) {
    const line = matrix[row];
    const w = line.length;
    for (let col = 0; col < w; col += 1) {
      const ch = line[flipX ? w - 1 - col : col];
      if (ch === ".") continue;
      if (ch === "#") ctx.fillStyle = primary;
      else if (ch === "A") ctx.fillStyle = accent;
      else if (ch === "E") ctx.fillStyle = "#14181C";
      else if (ch === "W") ctx.fillStyle = "#F7F4E8";
      else continue;
      ctx.fillRect(rx + col * scale, ry + row * scale, scale, scale);
    }
  }
}

/**
 * 16-bit Deluxe sprite renderer for 320x240 grid:
 * - Automatic 1px dark silhouette outline
 * - Top highlight & bottom shadow shading on '#' cells
 * - 2-frame walk leg shift & airborne jump/fall pose
 * - Squash-and-stretch around bottom-center pivot
 * - Optional boss crown & hit-flash silhouette
 */
export function drawPixelSprite16Bit(
  ctx: CanvasRenderingContext2D,
  matrix: string[],
  x: number,
  y: number,
  opts: Sprite16BitOptions
): void {
  const scale = opts.scale ?? 2;
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  if (rows === 0 || cols === 0) return;

  const flipX = Boolean(opts.flipX);
  const outlineColor = opts.outline ?? "#121820";
  const primaryLight = opts.primaryLight ?? opts.primary;
  const primaryDark = opts.primaryDark ?? opts.primary;
  const squashX = opts.squashX ?? 1;
  const squashY = opts.squashY ?? 1;

  const totalW = cols * scale;
  const totalH = rows * scale;
  const rx = Math.round(x);
  const ry = Math.round(y);

  const canTransform =
    (squashX !== 1 || squashY !== 1) &&
    typeof ctx.save === "function" &&
    typeof ctx.translate === "function" &&
    typeof ctx.scale === "function" &&
    typeof ctx.restore === "function";

  let drawX = rx;
  let drawY = ry;
  if (canTransform) {
    ctx.save();
    ctx.translate(rx + totalW / 2, ry + totalH);
    ctx.scale(squashX, squashY);
    drawX = -totalW / 2;
    drawY = -totalH;
  }

  const getChar = (r: number, c: number): string => {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return ".";
    const line = matrix[r];
    return line[flipX ? cols - 1 - c : c] ?? ".";
  };

  const rowOffsetX = (r: number): number => {
    if (opts.walkFrame === 1 && r >= rows - 2) {
      return r === rows - 1 ? 1 : -1;
    }
    return 0;
  };

  const rowOffsetY = (r: number): number => {
    if (opts.airborne === "jump" && r >= rows - 2) return -1;
    if (opts.airborne === "fall" && r === 0) return 1;
    return 0;
  };

  // Pass 1: 1px crisp dark outline around non-empty pixels
  ctx.fillStyle = outlineColor;
  for (let r = 0; r < rows; r += 1) {
    const ox = rowOffsetX(r);
    const oy = rowOffsetY(r);
    for (let c = 0; c < cols; c += 1) {
      if (getChar(r, c) === ".") continue;
      const px = drawX + c * scale + ox;
      const py = drawY + r * scale + oy;
      if (getChar(r - 1, c) === ".") ctx.fillRect(px, py - 1, scale, 1);
      if (getChar(r + 1, c) === ".") ctx.fillRect(px, py + scale, scale, 1);
      if (getChar(r, c - 1) === ".") ctx.fillRect(px - 1, py, 1, scale);
      if (getChar(r, c + 1) === ".") ctx.fillRect(px + scale, py, 1, scale);
    }
  }

  // Pass 2: shaded sprite body
  for (let r = 0; r < rows; r += 1) {
    const ox = rowOffsetX(r);
    const oy = rowOffsetY(r);
    for (let c = 0; c < cols; c += 1) {
      const ch = getChar(r, c);
      if (ch === ".") continue;
      const px = drawX + c * scale + ox;
      const py = drawY + r * scale + oy;

      if (opts.flashWhite) {
        ctx.fillStyle = "#FFF9E6";
        ctx.fillRect(px, py, scale, scale);
        continue;
      }

      if (ch === "#") {
        const emptyAbove = getChar(r - 1, c) === ".";
        const emptyBelow = getChar(r + 1, c) === ".";
        ctx.fillStyle = emptyAbove
          ? primaryLight
          : emptyBelow
            ? primaryDark
            : opts.primary;
      } else if (ch === "A") {
        ctx.fillStyle = opts.accent;
      } else if (ch === "E") {
        ctx.fillStyle = "#121820";
      } else if (ch === "W") {
        ctx.fillStyle = "#F7F4E8";
      } else {
        continue;
      }
      ctx.fillRect(px, py, scale, scale);
    }
  }

  // Optional golden pixel crown for mini-bosses
  if (opts.crown) {
    const cw = Math.max(10, Math.round(totalW * 0.52));
    const cx = Math.round(drawX + (totalW - cw) / 2);
    const cy = Math.round(drawY - 5);
    ctx.fillStyle = outlineColor;
    ctx.fillRect(cx - 1, cy - 1, cw + 2, 6);
    ctx.fillStyle = opts.flashWhite ? "#FFF9E6" : "#F2C94C";
    ctx.fillRect(cx, cy + 2, cw, 2);
    ctx.fillRect(cx, cy, 2, 3);
    ctx.fillRect(cx + Math.floor(cw / 2) - 1, cy - 1, 2, 4);
    ctx.fillRect(cx + cw - 2, cy, 2, 3);
    if (!opts.flashWhite) {
      ctx.fillStyle = "#C9483B";
      ctx.fillRect(cx + Math.floor(cw / 2) - 1, cy + 2, 2, 1);
    }
  }

  if (canTransform) {
    ctx.restore();
  }
}
