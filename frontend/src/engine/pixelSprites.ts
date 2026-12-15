import type {
  EnemySpriteId,
  GoalSpriteId,
  HeroAccessoryType,
  HeroHatType,
  HeroSpriteId,
  ItemSpriteId,
  PowerUpType,
  ProjectileKind,
} from "@kids-game/shared";
import { shadeHex } from "./paletteShade.ts";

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
    ".##......##.",
    ".###....###.",
    ".##########.",
    ".##EW##EW##.",
    ".##EE##EE##.",
    ".###AAAA###.",
    "..########..",
    ".A########..",
    "A..######...",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  robot: [
    ".....AA.....",
    ".....##.....",
    "..########..",
    "..#WW##WW#..",
    "..#EE##EE#..",
    "..########..",
    ".##########.",
    ".#AA####AA#.",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  astronaut: [
    "...######...",
    "..########..",
    ".##WWWWWW##.",
    ".##WWEEWW##.",
    ".##WWWWWW##.",
    "..########..",
    ".A########..",
    ".A##AAAA##..",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  knight: [
    "....AAAA....",
    "...######...",
    "..########..",
    "..#EEEEEE#..",
    "..#WW##WW#..",
    "...######...",
    ".AA######...",
    ".A########..",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  fox: [
    ".##......##.",
    ".###....###.",
    ".##########.",
    ".##EW##EW##.",
    "..#WWWWWW#..",
    "..###AA###..",
    "A..######...",
    "AA########..",
    ".A.######...",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  dino: [
    "...######...",
    "..########..",
    ".A####EW##..",
    ".A########..",
    "..########..",
    "A.######....",
    "A#########..",
    ".#########..",
    "..#######...",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  pirate: [
    "..EEEEEEEE..",
    ".##########.",
    ".###AAAA###.",
    "..#EE##EW#..",
    "..########..",
    "..##AAAA##..",
    "..########..",
    "..#AA##AA#..",
    "...######...",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  wizard: [
    ".....##.....",
    "....####....",
    "...######...",
    ".AAAAAAAAAA.",
    "..##EW#EW#..",
    "..########..",
    "..##AAAA##..",
    ".##########.",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  ninja: [
    "...######...",
    "..EEEEEEEE..",
    ".AEEEEEEEE..",
    ".AEWW##WWE..",
    "..EEEEEEEE..",
    "..##AAAA##..",
    "..########..",
    ".##########.",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  penguin: [
    "...######...",
    "..########..",
    ".##WW##WW##.",
    ".##EE##EE##.",
    ".###AAAA###.",
    ".##WWWWWW##.",
    "###WWWWWW###",
    "###WWWWWW###",
    "..########..",
    "...##..##...",
    "..AA....AA..",
    "..AAA..AAA..",
  ],
  bunny: [
    "..##....##..",
    "..##....##..",
    "..##....##..",
    "..########..",
    ".##EW##EW##.",
    ".###WWWW###.",
    "..########..",
    "A.########..",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  dragon_kid: [
    ".A..####..A.",
    ".AA######AA.",
    "..########..",
    "..#WW##WW#..",
    "..#EE##EE#..",
    "..###AA###..",
    "A.########..",
    "AA########..",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  capybara: [
    "............",
    "..##....##..",
    ".##########.",
    ".###EW##EW#.",
    ".##########.",
    "..##AAAA##..",
    ".##########.",
    ".##########.",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  unicorn: [
    ".....WW.....",
    "....#AA#....",
    "..########..",
    ".A##EW##EW#.",
    ".A########..",
    "..###AA###..",
    "..########..",
    ".A########..",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  panda: [
    ".EE......EE.",
    ".EEE....EEE.",
    ".WWWWWWWWWW.",
    ".WEWE##WEWE.",
    ".WEEEWWEEEW.",
    "..WWWWWWWW..",
    "..EEEEEEEE..",
    ".EEWWWWWWEE.",
    "..EEEEEEEE..",
    "...EE..EE...",
    "...EE..EE...",
    "..EEE..EEE..",
  ],
  dog: [
    ".AA......AA.",
    "AAA......AAA",
    "A.########.A",
    "..##EW##EW..",
    "..########..",
    "..##AAEE##..",
    "..########..",
    ".A########..",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  frog: [
    "............",
    "..WW....WW..",
    ".#EW#..#EW#.",
    ".##########.",
    ".###AAAA###.",
    "..########..",
    ".##WWWWWW##.",
    ".##WWWWWW##.",
    "..########..",
    "..##....##..",
    ".###....###.",
    "............",
  ],
  shark: [
    ".....##.....",
    "....####....",
    "..########..",
    ".###EW##EW#.",
    ".##WWWWWW##.",
    ".##EEWWEE##.",
    "..########..",
    "A.########..",
    "..########..",
    "...##..##...",
    "...##..##...",
    "..###..###..",
  ],
  sage: [
    "............",
    "....####....",
    "###.####.###",
    ".##########.",
    "..#E####E#..",
    "..##WWWW##..",
    "...######...",
    "..AAWWWWAA..",
    "..AWWWWWWA..",
    "..AWWWWWWA..",
    "...##..##...",
    "..###..###..",
  ],
  owl: [
    "..AA....AA..",
    "..########..",
    ".##WW##WW##.",
    ".##EW##WE##.",
    ".####AA####.",
    "..########..",
    ".A##WWWW##A.",
    ".A##WWWW##A.",
    "..########..",
    "...##..##...",
    "...AA..AA...",
    "............",
  ],
  raccoon: [
    "..##....##..",
    "..########..",
    ".##EE##EE##.",
    ".#E#W##W#E#.",
    "..##AAAA##..",
    "...######...",
    "..A######A..",
    "..########..",
    ".A.######...",
    "...##..##...",
    "..###..###..",
    "............",
  ],
  samurai: [
    "..A......A..",
    "...AAAAAA...",
    "..########..",
    ".#EEWWWWEE#.",
    "..########..",
    "..AA####AA..",
    "..########..",
    ".A##AAAA##A.",
    "..########..",
    "...##..##...",
    "..###..###..",
    "............",
  ],
  superhero: [
    "...######...",
    "..########..",
    ".##EE##EE##.",
    "..########..",
    ".A.######.A.",
    "AA########AA",
    "A.##AAAA##.A",
    "A.########.A",
    "...##..##...",
    "...##..##...",
    "..AA....AA..",
    "............",
  ],
  cowboy: [
    "...######...",
    ".##########.",
    "..########..",
    "..#E####E#..",
    "..##AAAA##..",
    "...######...",
    "..AA####AA..",
    "..########..",
    "..##AA##AA..",
    "...##..##...",
    "..###..###..",
    "............",
  ],
  diver: [
    "...######...",
    "..########..",
    ".##WWWWWW##.",
    ".##WWAAWW##.",
    "..########..",
    "...AAAAAA...",
    "..########..",
    "..##AAAA##..",
    "..########..",
    "...##..##...",
    "..###..###..",
    "............",
  ],
  bee_hero: [
    ".WW......WW.",
    "W..W####W..W",
    "..########..",
    "..#E####E#..",
    "..########..",
    "..AAAAAAAA..",
    "..########..",
    "..AAAAAAAA..",
    "...######...",
    "...##..##...",
    "..###..###..",
    "............",
  ],
  alien_friend: [
    "..A......A..",
    "...#....#...",
    "..########..",
    ".##WW##WW##.",
    ".##EW##WE##.",
    "..########..",
    "...######...",
    "..AA####AA..",
    "..########..",
    "...##..##...",
    "..###..###..",
    "............",
  ],
  mech: [
    "....AAAA....",
    "..########..",
    ".##EEEEEE##.",
    ".##AAWWAA##.",
    "..########..",
    ".AA######AA.",
    ".A########A.",
    ".A##AAAA##A.",
    "..########..",
    "...##..##...",
    "..###..###..",
    "............",
  ],
  wolf: [
    ".##......##.",
    ".###....###.",
    "..########..",
    ".##EE##EE##.",
    ".####WW####.",
    "..###EE###..",
    "..AA####AA..",
    "..########..",
    ".A.######...",
    "...##..##...",
    "..###..###..",
    "............",
  ],
  verity: [
    "............",
    "....AAAA....",
    "..AAAAAAAA..",
    ".AAAAAAAAAA.",
    ".AAAEAAAEAA.",
    ".AAAEAAAEAA.",
    ".AAAAAAAAAA.",
    ".AAEAAAAEAA.",
    "..AAEEEEAA..",
    "..AAAAAAAA..",
    "....AAAA....",
    "............",
  ],
};

export const ENEMY_MATRICES: Record<EnemySpriteId, string[]> = {
  slime: [
    "............",
    "....####....",
    "..########..",
    ".##########.",
    ".##EW##EW##.",
    ".##EE##EE##.",
    "############",
    "###AAAAAA###",
    "############",
    ".##########.",
    "..###..###..",
    "............",
  ],
  ghost: [
    "...######...",
    "..########..",
    ".##########.",
    ".##EW##EW##.",
    ".##EE##EE##.",
    ".##########.",
    ".##########.",
    ".##########.",
    ".##..##..##.",
    ".#...##...#.",
    "............",
    "............",
  ],
  dragon: [
    ".A...##...A.",
    ".AA######AA.",
    "..########..",
    "..##EW#EW#..",
    "..########..",
    "A.####AAAA..",
    "AA########..",
    "AA########..",
    "..########..",
    "...##..##...",
    "..###..###..",
    "............",
  ],
  ufo: [
    "....WWWW....",
    "..##WWWW##..",
    ".##WEEEEW##.",
    "############",
    "#AA#AAAA#AA#",
    "############",
    ".##########.",
    "..##....##..",
    "..A......A..",
    "............",
    "............",
    "............",
  ],
  spider: [
    "............",
    "...######...",
    "..########..",
    ".##EW##EW##.",
    ".##########.",
    "#..######..#",
    "##.######.##",
    "#.##....##.#",
    ".#........#.",
    "#..........#",
    "............",
    "............",
  ],
  meteor: [
    "...######...",
    "..###AA###..",
    ".##AA##AA##.",
    "##A######A##",
    "###EW##EW###",
    "############",
    "###AAAAAA###",
    ".##########.",
    "..##AAAA##..",
    "...######...",
    "............",
    "............",
  ],
  crab: [
    "#..........#",
    "##..####..##",
    ".#.######.#.",
    ".##EW##EW##.",
    ".##########.",
    "############",
    "############",
    ".##########.",
    ".#.##..##.#.",
    "#..#....#..#",
    "............",
    "............",
  ],
  crab_bot: [
    "A..........A",
    "AA.######.AA",
    ".#.######.#.",
    ".##WW##WW##.",
    ".##########.",
    "###AAAAAA###",
    "############",
    ".##########.",
    ".#.##..##.#.",
    "#..#....#..#",
    "............",
    "............",
  ],
  bat: [
    "............",
    "#...####...#",
    "##.######.##",
    "####WWWW####",
    ".##EW##EW##.",
    ".##########.",
    "..########..",
    "...######...",
    "....####....",
    "............",
    "............",
    "............",
  ],
  snowman: [
    "...EEEEEE...",
    "...######...",
    "..#WWWWWW#..",
    "..#WEEWEW#..",
    "..#WWAAWW#..",
    "..#WWWWWW#..",
    ".#WWWWWWWW#.",
    ".#WWWEEWWW#.",
    ".#WWWWWWWW#.",
    "..#WWWWWW#..",
    "...######...",
    "............",
  ],
  golem: [
    "..########..",
    ".##########.",
    ".#AAEEEEAA#.",
    ".#AAWWWWAA#.",
    "############",
    "###AAAAAA###",
    "############",
    ".##########.",
    "..###..###..",
    "..###..###..",
    ".####..####.",
    "............",
  ],
  bee: [
    "...WW..WW...",
    "..WWW..WWW..",
    "...##..##...",
    "..########..",
    ".##EW##EW##.",
    "###AA##AA###",
    "############",
    "##AA####AA##",
    ".##########.",
    "...##..##...",
    "............",
    "............",
  ],
  alien: [
    "...A....A...",
    "....#..#....",
    "..########..",
    ".##EE##EE##.",
    ".##EW##EW##.",
    "..########..",
    "...##AA##...",
    "..########..",
    ".#..####..#.",
    "....#..#....",
    "...##..##...",
    "............",
  ],
  skeleton: [
    "...WWWWWW...",
    "..WWWWWWWW..",
    "..WWEWWEWW..",
    "..WWWWWWWW..",
    "...WEWEWE...",
    "....WWWW....",
    "..W.WWWW.W..",
    "..WWWWWWWW..",
    "....WWWW....",
    "...WW..WW...",
    "...WW..WW...",
    "..WWW..WWW..",
  ],
  pumpkin: [
    ".....AA.....",
    "....#AA#....",
    "..########..",
    ".##########.",
    ".##EE##EE##.",
    ".####AA####.",
    ".##EEEEEE##.",
    ".##########.",
    "..########..",
    "...##..##...",
    "............",
    "............",
  ],
  shark_bot: [
    ".....AA.....",
    "....####....",
    "..########..",
    ".##EE##EE##.",
    ".##WWAAWW##.",
    ".##########.",
    "..##WWWW##..",
    ".A########A.",
    "..########..",
    "...##..##...",
    "..###..###..",
    "............",
  ],
  scorpion: [
    "........AA..",
    ".......##A..",
    "AA....##....",
    ".#..#####...",
    "..########..",
    ".##EE##EE##.",
    "..########..",
    ".##.#..#.##.",
    "##........##",
    "............",
    "............",
    "............",
  ],
  mummy: [
    "...######...",
    "..#WWWWWW#..",
    ".##EE##EE##.",
    "..#WWWWWW#..",
    "...######...",
    "..#WWWWWW#..",
    ".A#WWWWWW#A.",
    "..########..",
    "...##..##...",
    "..###..###..",
    "............",
    "............",
  ],
  yeti: [
    ".AA......AA.",
    "..########..",
    ".##########.",
    ".##EE##EE##.",
    ".##WWWWWW##.",
    "..########..",
    ".##########.",
    ".##########.",
    "..###..###..",
    "..###..###..",
    "............",
    "............",
  ],
  jellyfish: [
    "....####....",
    "..########..",
    ".##########.",
    ".##EE##EE##.",
    ".##AA##AA##.",
    "..########..",
    ".#..#..#..#.",
    ".#..#..#..#.",
    "..A..A..A...",
    "............",
    "............",
    "............",
  ],
  turret: [
    ".....AA.....",
    "....#AA#....",
    "...######...",
    "..##EEEE##..",
    ".##########.",
    ".####AA####.",
    ".##########.",
    "..########..",
    ".###....###.",
    "............",
    "............",
    "............",
  ],
  drone: [
    ".AA......AA.",
    "....####....",
    "..########..",
    ".##EEAAEE##.",
    ".##########.",
    "..########..",
    "....#..#....",
    "...AA..AA...",
    "............",
    "............",
    "............",
    "............",
  ],
  pirate_skull: [
    "...AAAAAA...",
    "..########..",
    ".#WWWWWWWW#.",
    ".#WEEWWEEW#.",
    ".#WWWWWWWW#.",
    "..##WWWW##..",
    "...#WEEW#...",
    ".A..####..A.",
    "..A......A..",
    "............",
    "............",
    "............",
  ],
  fire_imp: [
    ".A........A.",
    ".AA.####.AA.",
    "..########..",
    ".##EE##EE##.",
    ".####AA####.",
    "..########..",
    ".A########A.",
    "..##....##..",
    "..AA....AA..",
    "............",
    "............",
    "............",
  ],
  octopus: [
    "...######...",
    "..########..",
    ".##########.",
    ".##EE##EE##.",
    ".####AA####.",
    "..########..",
    ".#.#.##.#.#.",
    "#..#.##.#..#",
    "A..........A",
    "............",
    "............",
    "............",
  ],
  beetle: [
    "..A......A..",
    "...######...",
    "..########..",
    ".##EE##EE##.",
    ".####AA####.",
    ".##########.",
    ".##.####.##.",
    "#...####...#",
    "...##..##...",
    "............",
    "............",
    "............",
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
  burger: [
    "..####..",
    ".#WWWW#.",
    "AAAAAAAA",
    "########",
    ".EEEEEE.",
    ".######.",
    "..####..",
    "........",
  ],
  donut: [
    "..####..",
    ".#AWWA#.",
    "#AA..AA#",
    "#A....A#",
    "#######.",
    ".#AAAA#.",
    "..####..",
    "........",
  ],
  backpack: [
    "..####..",
    ".#....#.",
    ".######.",
    ".#AAAA#.",
    ".######.",
    ".#WWWW#.",
    ".######.",
    "........",
  ],
  berry: [
    "...AA...",
    "..AAAA..",
    ".######.",
    "##W#####",
    "########",
    ".######.",
    "..####..",
    "...##...",
  ],
  feather: [
    ".....##.",
    "....#W#.",
    "...#WW#.",
    "..#W##..",
    ".#W##...",
    ".###....",
    "#A#.....",
    "##......",
  ],
  mushroom: [
    "..####..",
    ".##WW##.",
    "#W####W#",
    "########",
    "..#AA#..",
    "..#AA#..",
    "..#AA#..",
    "..####..",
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
    ".AA.",
    "AWWA",
    "A##A",
    ".AA.",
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
    "..A..",
    ".AWA.",
    "AW#WA",
    ".AWA.",
    "..A..",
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
  idleOffsetY?: number;
  alpha?: number;
  flashWhite?: boolean;
  crown?: boolean;
  blink?: boolean;
  spriteId?: string;
}

export const CLOSED_HELMET_SPRITES = new Set<string>([
  "astronaut",
  "knight",
  "ninja",
  "diver",
  "mech",
]);

/**
 * Deterministic 120ms blink window every ~3.4-3.8 seconds based on nowMs.
 */
export function isBlinkWindow(nowMs: number, seedOffset = 0): boolean {
  if (!Number.isFinite(nowMs) || nowMs < 0) return false;
  const period = 3400 + (Math.abs(Math.round(seedOffset)) % 5) * 100;
  const phase = (Math.floor(nowMs + Math.abs(seedOffset)) % period + period) % period;
  return phase >= period - 120;
}

/**
 * Returns true when a sprite should blink (skips closed helmets such as astronaut, knight, ninja).
 */
export function shouldSpriteBlink(
  nowMs: number,
  spriteId?: string,
  seedOffset = 0
): boolean {
  if (spriteId && CLOSED_HELMET_SPRITES.has(spriteId)) return false;
  return isBlinkWindow(nowMs, seedOffset);
}

function isEyeBandPixel(
  getChar: (r: number, c: number) => string,
  r: number,
  c: number,
  cols: number
): boolean {
  if (r < 2 || r > 5) return false;
  const ch = getChar(r, c);
  if (ch !== "E" && ch !== "W") return false;

  // Skip wide horizontal bands of 4+ consecutive 'E' pixels (bandanas, visors, masks)
  let runStart = c;
  while (runStart > 0 && getChar(r, runStart - 1) === "E") runStart -= 1;
  let runEnd = c;
  while (runEnd < cols - 1 && getChar(r, runEnd + 1) === "E") runEnd += 1;
  if (ch === "E" && runEnd - runStart + 1 >= 4) return false;

  const other = ch === "E" ? "W" : "E";
  const hasComplementaryNeighbor =
    getChar(r, c - 1) === other ||
    getChar(r, c + 1) === other ||
    getChar(r - 1, c) === other ||
    getChar(r + 1, c) === other;
  if (hasComplementaryNeighbor) return true;

  const flankedByPrimary = getChar(r, c - 1) === "#" || getChar(r, c + 1) === "#";
  return flankedByPrimary && ch === "E" && runEnd - runStart + 1 <= 2;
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

  const prevAlpha =
    typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
  if (opts.alpha !== undefined && opts.alpha < 1) {
    ctx.globalAlpha = Math.max(0, Math.min(1, prevAlpha * opts.alpha));
  }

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
    if (opts.idleOffsetY && r < rows - 2) return opts.idleOffsetY;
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
        ctx.fillStyle =
          opts.blink && isEyeBandPixel(getChar, r, c, cols)
            ? primaryDark
            : "#121820";
      } else if (ch === "W") {
        ctx.fillStyle =
          opts.blink && isEyeBandPixel(getChar, r, c, cols)
            ? opts.primary
            : "#F7F4E8";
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
  if (opts.alpha !== undefined && opts.alpha < 1) {
    ctx.globalAlpha = prevAlpha;
  }
}

/**
 * Top head row index (0..11) for aligning paper-doll hats on each 12x12 catalog hero.
 */
export const HERO_HEAD_Y_OFFSET: Record<HeroSpriteId, number> = {
  robot: 2,
  cat: 1,
  astronaut: 0,
  knight: 1,
  fox: 1,
  dino: 0,
  pirate: 1,
  wizard: 1,
  ninja: 0,
  penguin: 0,
  bunny: 2,
  dragon_kid: 1,
  capybara: 1,
  unicorn: 2,
  panda: 1,
  dog: 1,
  frog: 2,
  shark: 2,
  sage: 1,
  owl: 1,
  raccoon: 1,
  samurai: 1,
  superhero: 0,
  cowboy: 1,
  diver: 0,
  bee_hero: 2,
  alien_friend: 2,
  mech: 1,
  wolf: 1,
  verity: 1,
};

/**
 * Finds the first non-transparent row in a 12x12 matrix (used for customSpriteHalf hat placement).
 */
export function detectMatrixHeadRow(matrix: string[]): number {
  for (let r = 0; r < matrix.length; r += 1) {
    if (/[^.]/.test(matrix[r])) {
      return Math.min(4, r);
    }
  }
  return 0;
}

export const HAT_MATRICES: Record<Exclude<HeroHatType, "none">, string[]> = {
  crown: [
    "............",
    "..#..##..#..",
    "..########..",
    "..#A####A#..",
    "..########..",
  ],
  wizard_hat: [
    ".....##.....",
    "....####....",
    "...######...",
    "..##AAAA##..",
    ".##########.",
  ],
  pirate_hat: [
    "....####....",
    "..########..",
    ".###WWWW###.",
    ".##########.",
    "..#AAAAAA#..",
  ],
  cap: [
    "............",
    "...######...",
    "..########..",
    "..########AA",
    "..########..",
  ],
  headphones: [
    "...######...",
    "..#......#..",
    ".##......##.",
    ".#A......A#.",
    ".##......##.",
  ],
  helmet: [
    "...######...",
    "..########..",
    ".##AAAAAA##.",
    ".##......##.",
    "............",
  ],
  bow: [
    "............",
    "..##....##..",
    "..###AA###..",
    "..##....##..",
    "............",
  ],
  horns: [
    ".W........W.",
    ".##......##.",
    "..##....##..",
    "............",
    "............",
  ],
};

export interface HeroGearRenderOptions extends Sprite16BitOptions {
  hat?: HeroHatType;
  accessory?: HeroAccessoryType;
  accessoryColor?: string;
  headRowOffset?: number;
  grounded?: boolean;
  vx?: number;
  vy?: number;
  nowMs?: number;
}

/**
 * Genre-agnostic 16-bit paper-doll hero renderer:
 * 1) Back gear (cape / jetpack / wings / backpack)
 * 2) Base 12x12 hero sprite
 * 3) Front gear (hat / glasses / scarf)
 */
export function renderHeroWithGear16Bit(
  ctx: CanvasRenderingContext2D,
  matrix: string[],
  x: number,
  y: number,
  opts: HeroGearRenderOptions
): void {
  const scale = opts.scale ?? 2;
  const rows = matrix.length || 12;
  const cols = matrix[0]?.length || 12;
  const totalW = cols * scale;
  const totalH = rows * scale;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const flipX = Boolean(opts.flipX);
  const squashX = opts.squashX ?? 1;
  const squashY = opts.squashY ?? 1;
  const idleY = (opts.idleOffsetY ?? 0) * scale;
  const grounded = opts.grounded ?? true;
  const vx = opts.vx ?? 0;
  const vy = opts.vy ?? 0;
  const nowMs = opts.nowMs ?? 0;

  const gearColor = opts.accessoryColor ?? opts.accent;
  const gearLight = shadeHex(gearColor, 0.28);
  const gearDark = shadeHex(gearColor, -0.28);
  const outlineColor = opts.outline ?? "#121820";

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

  const backDir = flipX ? 1 : -1;
  const backEdgeX = flipX ? drawX + totalW - scale : drawX;
  const accessory = opts.accessory ?? "none";
  const hat = opts.hat ?? "none";
  const headRow = opts.headRowOffset ?? 1;

  // 1. Back layer (rendered BEFORE hero)
  if (accessory === "cape") {
    const moving = Math.abs(vx) > 8 || !grounded;
    const flutter = moving ? (Math.floor(nowMs / 110) % 2 === 0 ? 1 : 2) : 0;
    const cx0 = backEdgeX + backDir * scale * (1 + flutter);
    const cy0 = drawY + 5 * scale + idleY;
    ctx.fillStyle = outlineColor;
    ctx.fillRect(cx0 - 1, cy0 - 1, scale * 3 + 2, scale * 6 + 2);
    ctx.fillStyle = gearDark;
    ctx.fillRect(cx0, cy0, scale * 3, scale * 6);
    ctx.fillStyle = gearColor;
    ctx.fillRect(cx0 + (backDir < 0 ? scale : 0), cy0, scale * 2, scale * 5);
  } else if (accessory === "jetpack") {
    const jx = backEdgeX + backDir * scale;
    const jy = drawY + 5 * scale + idleY;
    ctx.fillStyle = outlineColor;
    ctx.fillRect(jx - 1, jy - 1, scale * 2 + 2, scale * 5 + 2);
    ctx.fillStyle = "#8C9AA6";
    ctx.fillRect(jx, jy, scale * 2, scale * 5);
    ctx.fillStyle = gearColor;
    ctx.fillRect(jx, jy + scale, scale * 2, scale * 2);
    if (!grounded && vy < -15) {
      const flicker = Math.floor(nowMs / 70) % 2 === 0;
      ctx.fillStyle = flicker ? "#FFD166" : "#FF7B29";
      ctx.fillRect(jx, jy + scale * 5, scale * 2, scale * (flicker ? 3 : 2));
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(jx + Math.floor(scale * 0.5), jy + scale * 5, scale, scale);
    }
  } else if (accessory === "wings") {
    const flap = !grounded
      ? Math.floor(nowMs / 95) % 2 === 0
        ? -2
        : 1
      : Math.floor(nowMs / 360) % 2 === 0
        ? 0
        : 1;
    const wx = backEdgeX + backDir * scale * 2;
    const wy = drawY + (4 + flap) * scale + idleY;
    ctx.fillStyle = outlineColor;
    ctx.fillRect(wx - 1, wy - 1, scale * 3 + 2, scale * 4 + 2);
    ctx.fillStyle = gearLight;
    ctx.fillRect(wx, wy, scale * 3, scale * 2);
    ctx.fillStyle = gearColor;
    ctx.fillRect(wx + (backDir < 0 ? scale : 0), wy + scale * 2, scale * 2, scale * 2);
  } else if (accessory === "backpack") {
    const bx = backEdgeX + backDir * scale;
    const by = drawY + 5 * scale + idleY;
    ctx.fillStyle = outlineColor;
    ctx.fillRect(bx - 1, by - 1, scale * 2 + 2, scale * 5 + 2);
    ctx.fillStyle = gearColor;
    ctx.fillRect(bx, by, scale * 2, scale * 5);
    ctx.fillStyle = gearLight;
    ctx.fillRect(bx, by + scale, scale * 2, scale);
  }

  // 2. Base hero 12x12 sprite (pass squash=1 since outer transform already applies squash)
  const autoBlink =
    opts.blink !== undefined
      ? opts.blink
      : nowMs > 0
        ? shouldSpriteBlink(nowMs, opts.spriteId)
        : false;
  drawPixelSprite16Bit(ctx, matrix, drawX, drawY, {
    ...opts,
    blink: autoBlink,
    squashX: 1,
    squashY: 1,
  });

  // 3. Front layer (rendered AFTER hero)
  if (hat !== "none") {
    const hatMat = HAT_MATRICES[hat];
    if (hatMat) {
      const hatTopY = drawY + (headRow - 3) * scale + idleY;
      drawPixelSprite16Bit(ctx, hatMat, drawX, hatTopY, {
        primary: gearColor,
        primaryLight: gearLight,
        primaryDark: gearDark,
        accent: opts.accent,
        outline: outlineColor,
        flipX,
        scale,
        squashX: 1,
        squashY: 1,
        alpha: opts.alpha,
      });
    }
  }

  if (accessory === "glasses") {
    const gy = drawY + (headRow + 2) * scale + idleY;
    const gx = drawX + 2 * scale;
    ctx.fillStyle = outlineColor;
    ctx.fillRect(gx, gy, scale * 8, scale * 2);
    ctx.fillStyle = gearLight;
    ctx.fillRect(gx + scale, gy, scale * 2, scale);
    ctx.fillRect(gx + scale * 5, gy, scale * 2, scale);
  } else if (accessory === "scarf") {
    const sy = drawY + (headRow + 4) * scale + idleY;
    const sx = drawX + 2 * scale;
    ctx.fillStyle = outlineColor;
    ctx.fillRect(sx - 1, sy - 1, scale * 8 + 2, scale * 2 + 2);
    ctx.fillStyle = gearColor;
    ctx.fillRect(sx, sy, scale * 8, scale * 2);
    ctx.fillStyle = gearLight;
    ctx.fillRect(sx + scale, sy, scale * 6, scale);
    // Fluttering scarf tail
    const tailX = backEdgeX + backDir * scale;
    ctx.fillStyle = gearDark;
    ctx.fillRect(tailX, sy + scale, scale * 2, scale * 2);
  }

  if (canTransform) {
    ctx.restore();
  }
}

/**
 * Native 24x24 high-detail 16-bit boss matrices (drawn at integer scale 2 for crisp pixel grid alignment).
 */
export const BOSS_24_MATRICES: Partial<Record<EnemySpriteId, string[]>> = {
  dragon: [
    "....AA............AA....",
    "...AAAA..........AAAA...",
    "...##AA..######..AA##...",
    "....################....",
    "...##################...",
    "..###EE##WWWWWW##EE###..",
    "..###EW##WWWWWW##WE###..",
    "...##################...",
    "....####AAAAAAAA####....",
    "....##WWWWWWWWWWWW##....",
    ".AA..################..A",
    "AAAA.################.AA",
    "AA##.#####AAAAAA#####.##",
    "AAA..####AAWWWWAA####..A",
    ".A...####AAWWWWAA####...",
    ".....################...",
    ".....################...",
    "......##############....",
    "......#####....#####....",
    "......####......####....",
    ".....#####......#####...",
    "....AA.###......###.AA..",
    "........................",
    "........................",
  ],
  ufo: [
    ".........AAAAAA.........",
    "........AAWWWWAA........",
    ".......##########.......",
    "......##WWWWWWWW##......",
    ".....###WEE##EEW###.....",
    "....################....",
    "..####################..",
    ".######################.",
    "########################",
    "##AA##AA##WWWW##AA##AA##",
    "########################",
    ".######################.",
    "..####################..",
    "....###..######..###....",
    "....AA....AAAA....AA....",
    "..........WWWW..........",
    ".........WW..WW.........",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
  ],
  golem: [
    ".....##############.....",
    "....################....",
    "...##################...",
    "...###EE########EE###...",
    "...###EW########WE###...",
    "...##################...",
    "....####AAAAAAAA####....",
    ".######################.",
    "########################",
    "###..######AA######..###",
    "###..#####AAAA#####..###",
    "###..#####AWWA#####..###",
    "###..#####AAAA#####..###",
    "###..######AA######..###",
    ".##..##############..##.",
    ".....##############.....",
    ".....######..######.....",
    ".....#####....#####.....",
    ".....#####....#####.....",
    "....######....######....",
    "....AA.###....###.AA....",
    "........................",
    "........................",
    "........................",
  ],
  yeti: [
    "...AA..............AA...",
    "..AAAA..########..AAAA..",
    "...###################..",
    "..#####################.",
    "..###EE###WWWW###EE####.",
    "..###EW###WWWW###WE####.",
    "..#####################.",
    "...####WW#AAAA#WW#####..",
    "..#####################.",
    ".#######################",
    ".###.###############.###",
    ".###.###WWWWWWWWW###.###",
    ".###.###WWWWWWWWW###.###",
    "..##.###############.##.",
    ".....###############....",
    ".....###############....",
    "......######..######....",
    "......#####....#####....",
    ".....######....######...",
    "....WW.###......###.WW..",
    "........................",
    "........................",
    "........................",
    "........................",
  ],
  ghost: [
    "........AA.AA.AA........",
    "........AAAAAAAA........",
    ".......##########.......",
    ".....##############.....",
    "....################....",
    "...####EE######EE####...",
    "...####EW######WE####...",
    "...##################...",
    "...#####WWWWWWWW#####...",
    "..######################",
    "..######################",
    "..####..##########..####",
    "...#....##########....#.",
    "........##########......",
    ".......############.....",
    "......##############....",
    ".....################...",
    ".....###..####..#####...",
    ".....##....##.....###...",
    "...........#.......#....",
    "........................",
    "........................",
    "........................",
    "........................",
  ],
  crab_bot: [
    ".AAA................AAA.",
    "AA..AA............AA..AA",
    "AA...##############...AA",
    ".##..##############..##.",
    "..##.##############.##..",
    "...##################...",
    "...###EE##AAAA##EE###...",
    "...###EW##AWWA##WE###...",
    "...##################...",
    "..####################..",
    "..######AAAAAAAA######..",
    "..####################..",
    "...##################...",
    "..###..###....###..###..",
    ".###....##....##....###.",
    "AA...................AA.",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
  ],
  shark_bot: [
    "...........AA...........",
    "..........AAAA..........",
    ".........######.........",
    "......############......",
    "....################....",
    "...##################...",
    "..####EE########EE####..",
    "..####EW########WE####..",
    "..####################..",
    ".######WW######WW######.",
    ".#####WWWWAAAAWWWW#####.",
    "..####################..",
    "...##################...",
    "....#####AAAAAA#####....",
    "..AA.##############.AA..",
    ".AA...############...AA.",
    ".......###....###.......",
    "......####....####......",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
  ],
  alien: [
    "...AA..............AA...",
    "....##............##....",
    ".....#..########..#.....",
    "......############......",
    "....################....",
    "...####WW######WW####...",
    "...###EWW######WWE###...",
    "...####WW######WW####...",
    "....################....",
    ".....#####AAAA#####.....",
    "...##################...",
    "..####################..",
    "..###.############.###..",
    "..##..#####AA#####..##..",
    "......############......",
    ".....###..####..###.....",
    "....###...####...###....",
    "...##......##......##...",
    "...A.......AA.......A...",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
  ],
};

export function getBossMatrix24(sprite: EnemySpriteId): string[] | null {
  return BOSS_24_MATRICES[sprite] ?? null;
}
