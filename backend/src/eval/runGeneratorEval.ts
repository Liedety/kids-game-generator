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
  let itemConflicts = 0;
  let enemyTrapConflicts = 0;
  let switchBounceConflicts = 0;
  let bossClutter = 0;
  let misalignedBridges = 0;
  let lowBossPlatforms = 0;
  let qblocksNearSpawn = 0;
  let platformOverlaps = 0;
  let updraftPlatformOverlaps = 0;
  let uselessBridges = 0;
  let checkpointTrapConflicts = 0;
  let actsMissingWallJump = 0;
  let actsMissingDiveTargets = 0;
  let actsMissingMandatoryParkour = 0;
  let bossVerticalWalls = 0;
  let repairedActsCount = 0;
  let normalHorizBounces = 0;
  let normalHorizActs = 0;
  let chaosHorizBounces = 0;
  let chaosHorizActs = 0;
  let normalTowerBounces = 0;
  let normalTowerActs = 0;
  let chaosTowerBounces = 0;
  let chaosTowerActs = 0;
  let totalElevationSpan = 0;
  let horizActsCount = 0;
  let totalMs = 0;

  const uniqueBiomes = new Set<string>();
  const uniqueTwists = new Set<string>();
  const uniqueHeroSvgs = new Set<string>();
  const uniqueBossSvgs = new Set<string>();
  const uniqueOpeners = new Set<string>();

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
    repairedActsCount += report.repairedActs.length;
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

        const hitsTrap = (act.traps ?? []).some((tr) => {
          if (tr.kind === "cannon") {
            const onSameHost =
              host &&
              tr.x >= host.x - 24 &&
              tr.x <= host.x + host.w + 24 &&
              Math.abs(tr.y - host.y) <= 28;
            const laneLeft = tr.dir === 1 ? tr.x - 36 : tr.x - 160;
            const laneRight = tr.dir === 1 ? tr.x + 160 : tr.x + 36;
            const inLane =
              cp.x >= laneLeft && cp.x <= laneRight && Math.abs(tr.y - cp.y) <= 28;
            return Boolean(onSameHost || inLane);
          }
          if (tr.kind === "pendulum") {
            const len = tr.length ?? 92;
            const reach = Math.sin(tr.swingAngle ?? 0.75) * len + 22;
            return (
              cp.x >= tr.x - reach - 24 &&
              cp.x <= tr.x + reach + 24 &&
              cp.y >= tr.y &&
              cp.y <= tr.y + len + 103
            );
          }
          return (
            cp.x > tr.x - 36 &&
            cp.x < tr.x + (tr.w ?? 48) + 36 &&
            Math.abs(tr.y - cp.y) <= 28
          );
        });
        const hitsPad = act.platforms.some(
          (p) =>
            (p.kind === "bounce" || p.kind === "boost") &&
            cp.x > p.x - 28 &&
            cp.x < p.x + p.w + 28 &&
            Math.abs(p.y + p.h - cp.y) <= 24
        );
        if (hitsTrap || hitsPad) {
          checkpointTrapConflicts += 1;
        }
      }

      if (act.archetype === "boss") {
        bossVerticalWalls += act.platforms.filter(
          (p) => p.kind === "solid" && p.h >= 60 && p.w <= 130
        ).length;
        if (
          act.platforms.length !== 1 ||
          act.hazards.length > 0 ||
          (act.updrafts?.length ?? 0) > 0 ||
          Boolean(act.meteors) ||
          (act.switches?.length ?? 0) > 0 ||
          (act.chests?.length ?? 0) > 0 ||
          (act.traps?.length ?? 0) > 0 ||
          act.items.length > 0 ||
          act.platforms.some((p) => p.kind === "breakable" || p.kind === "bridge")
        ) {
          bossClutter += 1;
        }
        if (act.boss) {
          for (const p of act.platforms) {
            if (p.h >= 40 || p.kind === "bounce" || p.kind === "boost") continue;
            const yRange = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 38) : 0;
            if (p.y + p.h + yRange > act.boss.y - 8) {
              lowBossPlatforms += 1;
            }
          }
        }
      }

      for (const p of act.platforms) {
        if (p.kind !== "bridge" || !p.triggerId) continue;
        const sw = (act.switches ?? []).find((s) => s.targetId === p.triggerId);
        if (sw && Math.abs(p.y - sw.y) > 1) {
          misalignedBridges += 1;
        }
        if (p.w < 210) {
          uselessBridges += 1;
        } else {
          // Verify via BFS that the bridge is actually required (cannot be trivially skipped)
          const actWithoutBridge = {
            ...act,
            platforms: act.platforms.filter((pl) => pl.id !== p.id),
          };
          const withoutReport = validateAndRepairStickerPlatformer({
            ...definition,
            acts: [actWithoutBridge],
          }).report;
          if (withoutReport.repairedActs.length === 0) {
            uselessBridges += 1;
          }
        }
      }

      // Check qblock near spawn & ALL platform-vs-platform overlaps (moving sweeps included)
      for (let pi = 0; pi < act.platforms.length; pi += 1) {
        const p = act.platforms[pi]!;
        if (p.kind === "qblock") {
          const cx = p.x + p.w / 2;
          const cy = p.y + p.h / 2;
          if (
            Math.hypot(cx - (act.spawn.x + 17), cy - (act.spawn.y + 22)) < 170 ||
            (p.x < act.spawn.x + 125 && Math.abs(cy - act.spawn.y) < 150)
          ) {
            qblocksNearSpawn += 1;
          }
        }
        if (p.kind === "bounce" || p.kind === "boost") continue;
        const prx = p.kind === "moving" && p.moveAxis === "x" ? (p.moveRange ?? 60) : 0;
        const pry = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 48) : 0;
        for (let pj = pi + 1; pj < act.platforms.length; pj += 1) {
          const o = act.platforms[pj]!;
          if (o.kind === "bounce" || o.kind === "boost") continue;
          const orx = o.kind === "moving" && o.moveAxis === "x" ? (o.moveRange ?? 60) : 0;
          const ory = o.kind === "moving" && o.moveAxis === "y" ? (o.moveRange ?? 48) : 0;
          const overlaps =
            p.x + p.w + prx > o.x - orx &&
            p.x - prx < o.x + o.w + orx &&
            p.y + p.h + pry > o.y - ory &&
            p.y - pry < o.y + o.h + ory;
          if (!overlaps) continue;
          const pOnO = p.kind === "breakable" && Math.abs(p.y + p.h - o.y) <= 2;
          const oOnP = o.kind === "breakable" && Math.abs(o.y + o.h - p.y) <= 2;
          if (!pOnO && !oOnP) {
            platformOverlaps += 1;
          }
        }
      }

      // Check updraft overlapping any platform, spawn, or checkpoint
      for (const up of act.updrafts ?? []) {
        const hitsSpawn =
          up.x + up.w > act.spawn.x &&
          up.x < act.spawn.x + 34 &&
          up.y + up.h > act.spawn.y &&
          up.y < act.spawn.y + 44;
        const hitsCp = act.checkpoints.some(
          (cp) =>
            up.x + up.w > cp.x - 10 &&
            up.x < cp.x + 24 &&
            up.y + up.h > cp.y - 44 &&
            up.y < cp.y
        );
        const hitsPlat = act.platforms.some((o) => {
          if (o.kind === "bounce" || o.kind === "boost") return false;
          const rx = o.kind === "moving" && o.moveAxis === "x" ? (o.moveRange ?? 60) : 0;
          const ry = o.kind === "moving" && o.moveAxis === "y" ? (o.moveRange ?? 48) : 0;
          return (
            up.x + up.w > o.x - rx &&
            up.x < o.x + o.w + rx &&
            up.y + up.h > o.y - ry &&
            up.y < o.y + o.h + ry
          );
        });
        if (hitsSpawn || hitsCp || hitsPlat) {
          updraftPlatformOverlaps += 1;
        }
      }

      if (act.archetype === "run" || act.archetype === "obby" || act.archetype === "tower") {
        const hasWallJumpWall = act.platforms.some(
          (p) => p.kind === "solid" && p.h >= 60 && p.w <= 130
        );
        if (!hasWallJumpWall) actsMissingWallJump += 1;
        if (act.index >= 1) {
          const hasBreakable = act.platforms.some((p) => p.kind === "breakable");
          const hasBoost = act.platforms.some((p) => p.kind === "boost");
          const expectsBounce = bp.acts[act.index]?.hasBounce !== false;
          const hasBounce = act.platforms.some((p) => p.kind === "bounce");
          if (!hasWallJumpWall || !hasBreakable || !hasBoost || (expectsBounce && !hasBounce)) {
            actsMissingMandatoryParkour += 1;
          }
        }
      }

      const bounceCount = act.platforms.filter((p) => p.kind === "bounce").length;
      if (act.archetype === "tower") {
        if (act.twist === "trampoline_chaos") {
          chaosTowerBounces += bounceCount;
          chaosTowerActs += 1;
        } else {
          normalTowerBounces += bounceCount;
          normalTowerActs += 1;
        }
      }

      if (act.archetype === "run" || act.archetype === "obby") {
        horizActsCount += 1;
        if (act.twist === "trampoline_chaos") {
          chaosHorizBounces += bounceCount;
          chaosHorizActs += 1;
        } else {
          normalHorizBounces += bounceCount;
          normalHorizActs += 1;
        }
        const hasDiveTarget =
          act.platforms.some((p) => p.kind === "breakable") &&
          act.platforms.some((p) => p.kind === "bounce");
        if (!hasDiveTarget) actsMissingDiveTargets += 1;
        const ys = act.platforms
          .filter((p) => p.kind === "solid" || p.kind === "moving" || p.kind === "crumbling")
          .map((p) => p.y);
        if (ys.length > 0) {
          totalElevationSpan += Math.max(...ys) - Math.min(...ys);
        }
        const firstChunkPlat = act.platforms.find((p) => /-c0-/.test(p.id));
        if (firstChunkPlat) {
          uniqueOpeners.add(firstChunkPlat.id.replace(/^a\d+-c0-/, ""));
        }
      }

      for (const sw of act.switches ?? []) {
        const hitsPad = act.platforms.some(
          (p) =>
            (p.kind === "bounce" || p.kind === "boost") &&
            sw.x >= p.x - 20 &&
            sw.x <= p.x + p.w + 20 &&
            Math.abs(p.y + p.h - sw.y) <= 22
        );
        if (hitsPad) switchBounceConflicts += 1;
      }

      for (const en of act.enemies) {
        if (en.fly) continue;
        const eLeft = en.x - en.range;
        const eRight = en.x + en.w + en.range;
        const eFoot = en.y + en.h;
        const hitsTrap = (act.traps ?? []).some((tr) => {
          if (tr.kind === "pendulum") {
            const len = tr.length ?? 92;
            const reach = Math.sin(tr.swingAngle ?? 0.75) * len + 22;
            return (
              eRight > tr.x - reach - 12 &&
              eLeft < tr.x + reach + 12 &&
              eFoot >= tr.y &&
              eFoot <= tr.y + len + 98
            );
          }
          return (
            eRight > tr.x - 20 &&
            eLeft < tr.x + (tr.w ?? 52) + 20 &&
            Math.abs(tr.y - eFoot) <= 30
          );
        });
        if (hitsTrap) enemyTrapConflicts += 1;
      }

      for (const it of act.items) {
        const hasSupport = act.platforms.some(
          (p) =>
            (p.kind === "solid" || p.kind === "crumbling") &&
            it.x >= p.x - 8 &&
            it.x <= p.x + p.w + 8 &&
            p.y - it.y >= 12 &&
            p.y - it.y <= 88
        );
        const hitsUpdraft = (act.updrafts ?? []).some(
          (up) =>
            it.x >= up.x - 24 &&
            it.x <= up.x + up.w + 24 &&
            it.y >= up.y - 24 &&
            it.y <= up.y + up.h + 24
        );
        const hitsGoal = Math.hypot(it.x - (act.goal.x + 12), it.y - (act.goal.y + 22)) < 76;
        const hitsCp = act.checkpoints.some(
          (cp) => Math.abs(it.x - (cp.x + 8)) < 60 && it.y >= cp.y - 80 && it.y <= cp.y + 16
        );
        if (!hasSupport || hitsUpdraft || hitsGoal || hitsCp) {
          itemConflicts += 1;
        }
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
    itemConflicts,
    enemyTrapConflicts,
    switchBounceConflicts,
    bossClutter,
    misalignedBridges,
    lowBossPlatforms,
    qblocksNearSpawn,
    platformOverlaps,
    updraftPlatformOverlaps,
    uselessBridges,
    checkpointTrapConflicts,
    actsMissingWallJump,
    actsMissingDiveTargets,
    actsMissingMandatoryParkour,
    bossVerticalWalls,
    repairedActsCount,
    avgNormalHorizBounces: Number((normalHorizBounces / Math.max(1, normalHorizActs)).toFixed(2)),
    avgChaosHorizBounces: Number((chaosHorizBounces / Math.max(1, chaosHorizActs)).toFixed(2)),
    avgNormalTowerBounces: Number((normalTowerBounces / Math.max(1, normalTowerActs)).toFixed(2)),
    avgChaosTowerBounces: Number((chaosTowerBounces / Math.max(1, chaosTowerActs)).toFixed(2)),
    uniqueOpeners: uniqueOpeners.size,
    avgHorizElevationSpan: Math.round(totalElevationSpan / Math.max(1, horizActsCount)),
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
    trendHijacksOnNonMeme > 0 ||
    itemConflicts > 0 ||
    enemyTrapConflicts > 0 ||
    switchBounceConflicts > 0 ||
    bossClutter > 0 ||
    misalignedBridges > 0 ||
    lowBossPlatforms > 0 ||
    qblocksNearSpawn > 0 ||
    platformOverlaps > 0 ||
    updraftPlatformOverlaps > 0 ||
    uselessBridges > 0 ||
    checkpointTrapConflicts > 0 ||
    actsMissingWallJump > 0 ||
    actsMissingDiveTargets > 0 ||
    actsMissingMandatoryParkour > 0 ||
    bossVerticalWalls > 0 ||
    repairedActsCount > 0
  ) {
    process.exitCode = 1;
  }
}

void main();
