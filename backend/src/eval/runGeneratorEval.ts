import {
  buildOfflineStickerBlueprint,
  generateGame as _unused,
} from "../services/gameGenerator.js";
import { buildStickerPlatformer } from "../services/stickerPlatformerBuilder.js";
import { validateAndRepairStickerPlatformer } from "../services/stickerPlatformerValidator.js";
import { generateStickerSprites } from "../services/svgSpriteGenerator.js";
import { findMatchingTrend } from "../services/trendsLoader.js";

const EVAL_IDEAS = [
  "синий кот собирает звёзды на облаках",
  "добрый рыцарь идёт в замок спасать принцессу",
  "зелёный динозавр ищет кристаллы в джунглях",
  "рыжий лис бежит по лесу от волков",
  "весёлый щенок прыгает по конфетному миру",
  "робот в космосе чинит ракету с лазером",
  "побег от лавы в вулкане со стреляющими дронами",
  "ночной детектив с фонариком в тёмном замке",
  "подводная медуза в океане с пузырьками",
  "зимний пингвин скользит по льду",
  "батутный цирк с пружинами и клоунами",
  "погоня на высокой скорости по пустыне",
  "Тун-Тун Сахур спасает Балерину Капучино",
  "Акула Тралалеро в кроссовках на пляже",
  "Капибара с мандарином в тропическом саду",
  "гигантский медведь прыгает по башне",
  "микро-робот в неоновом кибер-городе",
  "пират ищет сундук сокровищ на острове",
  "звёздный дождь и метеоры на луне",
  "битва с мега-боссом в огненной крепости",
  "красная машинка мчится к финишу",
  "волшебник с посохом в древней башне",
  "пчела собирает нектар на радужной полянке",
  "летающий дракон над облачной башней",
  "космонавт в невесомости собирает батарейки",
  "весёлый краб на коралловом рифе",
  "призрак-сладкоежка в шоколадном королевстве",
  "скоростной ёжик на золотом стадионе",
  "дружелюбный скелетик в древнем замке",
  "пицца-герой спасает сундук от НЛО",
];

const NON_MEME_SUBSET = [
  "синий кот собирает звёзды на облаках",
  "добрый рыцарь идёт в замок спасать принцессу",
  "зелёный динозавр ищет кристаллы в джунглях",
  "рыжий лис бежит по лесу от волков",
  "весёлый щенок прыгает по конфетному миру",
  "красная машинка мчится к финишу",
  "подводная медуза в океане с пузырьками",
  "зимний пингвин скользит по льду",
  "пчела собирает нектар на радужной полянке",
  "волшебник с посохом в древней башне",
];

async function main() {
  let passedCount = 0;
  let oobEnemies = 0;
  let bouncePadEnemies = 0;
  let floatingCheckpoints = 0;
  let trendHijacksOnNonMeme = 0;
  let totalMs = 0;

  const uniqueBiomes = new Set<string>();
  const uniqueTwists = new Set<string>();
  const uniqueHeroSvgs = new Set<string>();
  const uniqueBossSvgs = new Set<string>();

  for (const idea of NON_MEME_SUBSET) {
    if (findMatchingTrend(idea) !== null) {
      trendHijacksOnNonMeme += 1;
    }
  }

  let totalWorldWidth = 0;
  let totalActs = 0;
  let totalSwitches = 0;
  let totalChests = 0;
  let totalBreakables = 0;
  let totalTraps = 0;

  for (let i = 0; i < EVAL_IDEAS.length; i += 1) {
    const idea = EVAL_IDEAS[i]!;
    const seed = 5000 + i * 173;
    const t0 = performance.now();

    const bp = buildOfflineStickerBlueprint({ freeIdea: idea }, seed);
    const sprites = await generateStickerSprites({
      idea,
      heroName: bp.heroName,
      enemyName: bp.enemyName,
      itemName: bp.itemName,
      goalName: bp.goalName,
      bossName: bp.acts.find((a) => a.bossName)?.bossName,
      seed,
    });
    const built = buildStickerPlatformer(bp, sprites, seed);
    const { definition, report } = validateAndRepairStickerPlatformer(built);
    totalMs += performance.now() - t0;

    if (report.ok) passedCount += 1;
    uniqueHeroSvgs.add(sprites.heroSvg);
    if (sprites.bossSvg) uniqueBossSvgs.add(sprites.bossSvg);

    for (const act of definition.acts) {
      totalActs += 1;
      totalWorldWidth += act.worldWidth;
      totalSwitches += (act.switches ?? []).length;
      totalChests += (act.chests ?? []).length;
      totalBreakables += act.platforms.filter((p) => p.kind === "breakable").length;
      totalTraps += (act.traps ?? []).length;
      uniqueBiomes.add(act.biome);
      if (act.twist) uniqueTwists.add(act.twist);

      for (const en of act.enemies) {
        if (en.x < 0 || en.x + en.w > act.worldWidth) oobEnemies += 1;
        if (!en.fly) {
          const host = act.platforms.find(
            (p) =>
              p.kind === "solid" &&
              Math.abs(p.y - (en.y + en.h)) <= 2 &&
              en.x - en.range >= p.x &&
              en.x + en.range + en.w <= p.x + p.w
          );
          if (!host) bouncePadEnemies += 1;
        }
      }

      for (const cp of act.checkpoints) {
        const host = act.platforms.find(
          (p) =>
            p.kind === "solid" &&
            cp.x >= p.x - 16 &&
            cp.x <= p.x + p.w + 16 &&
            Math.abs(cp.y - p.y) <= 2
        );
        if (!host) floatingCheckpoints += 1;
      }
    }
  }

  const summary = {
    totalIdeas: EVAL_IDEAS.length,
    passRatePct: Math.round((passedCount / EVAL_IDEAS.length) * 100),
    oobEnemies,
    bouncePadEnemies,
    floatingCheckpoints,
    trendHijacksOnNonMeme,
    uniqueBiomes: uniqueBiomes.size,
    uniqueTwists: uniqueTwists.size,
    uniqueHeroSvgs: uniqueHeroSvgs.size,
    uniqueBossSvgs: uniqueBossSvgs.size,
    avgWorldWidth: Math.round(totalWorldWidth / Math.max(1, totalActs)),
    totalSwitches,
    totalChests,
    totalBreakables,
    totalTraps,
    avgBuildValidateMs: Number((totalMs / EVAL_IDEAS.length).toFixed(2)),
  };

  console.log(JSON.stringify(summary, null, 2));

  if (
    summary.passRatePct < 100 ||
    oobEnemies > 0 ||
    bouncePadEnemies > 0 ||
    floatingCheckpoints > 0 ||
    trendHijacksOnNonMeme > 0
  ) {
    process.exitCode = 1;
  }
}

void main();
