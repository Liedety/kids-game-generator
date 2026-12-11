import type {
  EnemySpriteId,
  GoalSpriteId,
  HeroSpriteId,
  ItemSpriteId,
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
};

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
