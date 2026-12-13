import {
  HORIZONTAL_BLOCK_TYPES,
  VERTICAL_BLOCK_TYPES,
  type BiomeType,
  type BossDef,
  type CheckpointDef,
  type CoinDef,
  type Difficulty,
  type EnemyBehavior,
  type EnemyDef,
  type EnemySpriteId,
  type GameDefinition,
  type HorizontalBlockType,
  type ItemSpriteId,
  type KeyDef,
  type LevelBlueprint,
  type LevelDef,
  type PlatformerBlueprint,
  type PlatformKind,
  type PlatformTile,
  type PowerUpDef,
  type SwitchDef,
  type TeleportDef,
  type VerticalBlockType,
  type WindZoneDef,
} from "@kids-game/shared";
import { diffMult, mulberry32 } from "./common.js";

const ELEVATION_BANDS = [124, 112, 100, 88, 76, 64] as const;
const MAX_BAND_IDX = ELEVATION_BANDS.length - 1;

const BIOME_SECONDARY_ENEMIES: Record<BiomeType, EnemySpriteId[]> = {
  forest: ["bee", "beetle", "spider", "slime"],
  space: ["drone", "ufo", "alien", "turret"],
  desert: ["scorpion", "mummy", "spider", "bat"],
  snow: ["yeti", "snowman", "ghost", "drone"],
  castle: ["pirate_skull", "skeleton", "bat", "ghost"],
  lava: ["fire_imp", "dragon", "golem", "meteor"],
  sky: ["bee", "drone", "ufo", "ghost"],
  underwater: ["jellyfish", "octopus", "crab", "shark_bot"],
};

function pickDistinctSecondaryEnemy(
  biome: BiomeType,
  primary: EnemySpriteId,
  rng: () => number
): EnemySpriteId {
  const pool = (BIOME_SECONDARY_ENEMIES[biome] ?? BIOME_SECONDARY_ENEMIES.forest).filter(
    (e) => e !== primary
  );
  if (pool.length === 0) return primary === "bat" ? "slime" : "bat";
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

function tuneHeroPhysicsByWorld(blueprint: PlatformerBlueprint): PlatformerBlueprint["hero"] {
  const hero = { ...blueprint.hero };
  const primaryBiome = blueprint.levels[0]?.biome ?? "forest";
  const isDefaultGravity = hero.gravity >= 305 && hero.gravity <= 345;
  const isDefaultSpeed = hero.speed >= 70 && hero.speed <= 82;
  const isDefaultJump = hero.jumpForce >= 148 && hero.jumpForce <= 162;

  if (primaryBiome === "space" || primaryBiome === "sky") {
    if (isDefaultGravity) hero.gravity = 255;
    if (isDefaultJump) hero.jumpForce = 150;
  } else if (primaryBiome === "underwater") {
    if (isDefaultGravity) hero.gravity = 225;
    if (isDefaultJump) hero.jumpForce = 142;
    hero.maxJumps = Math.max(hero.maxJumps, 2);
  }

  if (blueprint.subgenre === "runner") {
    if (isDefaultSpeed) hero.speed = 92;
    if (isDefaultJump) hero.jumpForce = 158;
  } else if (blueprint.subgenre === "obby") {
    if (isDefaultSpeed) hero.speed = 82;
    hero.maxJumps = Math.max(hero.maxJumps, 2);
  }

  return hero;
}
const LEVEL_H = 144;
const GROUND_H = 16;
const PLAT_H = 7;

const HORIZ_SET = new Set<string>(HORIZONTAL_BLOCK_TYPES);
const VERT_SET = new Set<string>(VERTICAL_BLOCK_TYPES);

const BIOME_BLOCK_WEIGHTS: Partial<
  Record<BiomeType, Partial<Record<HorizontalBlockType, number>>>
> = {
  snow: {
    high_drop: 2.2,
    gap: 1.8,
    bounce: 1.6,
  },
  space: {
    tiny_islands: 2.4,
    bounce: 2.0,
    wind_geyser: 1.8,
    teleport_shortcut: 1.6,
  },
  castle: {
    stairs: 2.2,
    key_high: 2.2,
    split_path: 1.8,
  },
  lava: {
    bridge_chasm: 2.4,
    hazard_moving: 2.2,
    high_drop: 1.6,
  },
};

interface PacingMetrics {
  tension: number;
  gapMin: number;
  gapMax: number;
  platWidthMin: number;
  platWidthMax: number;
  rollGap: (rng: () => number, compact?: boolean) => number;
  rollPlatW: (rng: () => number, scale?: number, compact?: boolean) => number;
}

function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hasPlatformOverlap(
  platforms: PlatformTile[],
  x: number,
  y: number,
  w: number,
  h: number,
  pad = 4
): boolean {
  return platforms.some(
    (p) =>
      p.kind !== "hazard" &&
      x < p.x + p.w + pad &&
      x + w + pad > p.x &&
      y < p.y + p.h + pad &&
      y + h + pad > p.y
  );
}

function computePacingMetrics(
  difficulty: Difficulty,
  levelIndex: number,
  totalLevels: number,
  subgenre: PlatformerBlueprint["subgenre"]
): PacingMetrics {
  const levelProgress = totalLevels <= 1 ? 0.5 : levelIndex / (totalLevels - 1);
  const diffFactor = difficulty === "easy" ? 0 : difficulty === "hard" ? 1 : 0.5;
  const tension = clampNum(0.55 * diffFactor + 0.45 * levelProgress, 0, 1);

  const gapMin = Math.round(18 + tension * 8); // [18..26]
  const rawGapMax = Math.round(22 + tension * 12); // [22..34]
  const gapMax = subgenre === "runner" ? Math.min(30, rawGapMax) : rawGapMax;
  const platWidthMin = Math.round(64 - tension * 34); // [64..30]
  const platWidthMax = Math.round(90 - tension * 38); // [90..52]

  return {
    tension,
    gapMin,
    gapMax,
    platWidthMin,
    platWidthMax,
    rollGap(rng: () => number, compact = false): number {
      const base = gapMin + rng() * Math.max(1, gapMax - gapMin);
      const val = compact ? base - 4 : base;
      return clampNum(Math.round(val), 18, subgenre === "runner" ? 30 : 34);
    },
    rollPlatW(rng: () => number, scale = 1, compact = false): number {
      const base = platWidthMin + rng() * Math.max(1, platWidthMax - platWidthMin);
      const scaled = base * scale * (compact ? 0.85 : 1);
      return clampNum(Math.round(scaled), 30, 90);
    },
  };
}

function pickWeightedHorizontalBlock(
  pool: HorizontalBlockType[],
  rng: () => number,
  biome?: BiomeType
): HorizontalBlockType {
  const weights = biome ? BIOME_BLOCK_WEIGHTS[biome] : undefined;
  if (!weights) {
    return pool[Math.floor(rng() * pool.length)];
  }
  let total = 0;
  for (const b of pool) {
    total += weights[b] ?? 1;
  }
  let r = rng() * total;
  for (const b of pool) {
    r -= weights[b] ?? 1;
    if (r <= 0) return b;
  }
  return pool[pool.length - 1];
}

const FLYER_SPRITES = new Set<string>([
  "bat",
  "bee",
  "ufo",
  "ghost",
  "dragon",
  "meteor",
  "drone",
  "jellyfish",
  "fire_imp",
]);

const JUMPER_SPRITES = new Set<string>([
  "slime",
  "snowman",
  "spider",
  "yeti",
  "scorpion",
]);

function diffSpeedMult(difficulty: Difficulty): number {
  return diffMult(difficulty, 1.2);
}

export function inferEnemyBehavior(sprite: EnemySpriteId): EnemyBehavior {
  if (FLYER_SPRITES.has(sprite)) return "flyer";
  if (JUMPER_SPRITES.has(sprite)) return "jumper";
  return "patrol";
}

function resolveCollectibleItemSprite(
  itemSprite: ItemSpriteId,
  biome: BiomeType
): ItemSpriteId {
  if (itemSprite !== "key") return itemSprite;
  if (biome === "space") return "battery";
  if (biome === "sky") return "feather";
  if (biome === "forest") return "berry";
  if (biome === "underwater") return "shell";
  if (biome === "snow") return "crystal";
  if (biome === "desert") return "coin";
  return "gem";
}

function stepElevation(
  currentBandIdx: number,
  rng: () => number,
  preferredDelta?: -1 | 0 | 1 | 2,
  progress01 = 0
): number {
  let delta = preferredDelta;
  if (delta === undefined) {
    // Gently raise base elevation as the level progresses across its 3 acts
    const targetBand = clampNum(Math.round(progress01 * 3.6), 0, MAX_BAND_IDX);
    if (rng() < 0.16) {
      delta = 0;
    } else if (currentBandIdx < targetBand) {
      // Allow occasional 2-band climb (24px <= 28px jump limit)
      delta = currentBandIdx + 2 <= MAX_BAND_IDX && rng() < 0.35 ? 2 : 1;
    } else if (currentBandIdx > targetBand + 1) {
      delta = -1;
    } else if (currentBandIdx === 0) {
      delta = 1;
    } else if (currentBandIdx >= MAX_BAND_IDX) {
      delta = -1;
    } else {
      delta = rng() < 0.55 ? 1 : -1;
    }
  }
  const next = currentBandIdx + delta;
  return clampNum(next, 0, MAX_BAND_IDX);
}

function biomeSurfaceKind(
  biome: BiomeType,
  subgenre: PlatformerBlueprint["subgenre"],
  rng: () => number
): PlatformKind {
  if (biome === "snow") return "ice";
  if (biome === "space" || subgenre === "runner") return "conveyor";
  if ((biome === "lava" || subgenre === "obby") && rng() < 0.45) {
    return "disappearing";
  }
  return "solid";
}

function normalizeHorizontalBlocks(
  rawBlocks: string[],
  isFinalLevel: boolean,
  rng: () => number,
  subgenre: PlatformerBlueprint["subgenre"] = "classic",
  usedFirstBlocks?: Set<HorizontalBlockType>,
  biome?: BiomeType,
  includeBoss = true
): HorizontalBlockType[] {
  const allCandidates: HorizontalBlockType[] = [
    "gap",
    "stairs",
    "bridge_chasm",
    "key_high",
    "hazard_moving",
    "bounce",
    "teleport_shortcut",
    "split_path",
    "tiny_islands",
    "high_drop",
    "mystery_boxes",
    "wind_geyser",
  ];
  const middleCandidates: HorizontalBlockType[] =
    subgenre === "runner"
      ? allCandidates.filter((b) => b !== "key_high")
      : allCandidates;
  const runnerKeyReplacements: HorizontalBlockType[] = [
    "bounce",
    "high_drop",
    "tiny_islands",
    "split_path",
  ];

  const pickFresh = (avoid: Set<string>): HorizontalBlockType => {
    const fresh = middleCandidates.filter((b) => !avoid.has(b));
    const pool = fresh.length > 0 ? fresh : middleCandidates;
    return pickWeightedHorizontalBlock(pool, rng, biome);
  };

  const middle: HorizontalBlockType[] = [];
  for (const b of rawBlocks) {
    if (b === "start" || b === "goal" || b === "boss_goal") continue;
    if (subgenre === "runner" && b === "key_high") {
      middle.push(
        runnerKeyReplacements[Math.floor(rng() * runnerKeyReplacements.length)]
      );
      continue;
    }
    if (HORIZ_SET.has(b)) {
      middle.push(b as HorizontalBlockType);
    } else {
      middle.push(pickWeightedHorizontalBlock(middleCandidates, rng, biome));
    }
  }

  while (middle.length < 4) {
    const avoid = new Set<string>(middle);
    middle.push(pickFresh(avoid));
  }
  const trimmedMiddle = middle.slice(0, 6);

  // Eliminate consecutive duplicate middle blocks
  for (let i = 1; i < trimmedMiddle.length; i += 1) {
    if (trimmedMiddle[i] === trimmedMiddle[i - 1]) {
      const avoid = new Set<string>([trimmedMiddle[i - 1]]);
      if (i + 1 < trimmedMiddle.length) avoid.add(trimmedMiddle[i + 1]);
      trimmedMiddle[i] = pickFresh(avoid);
    }
  }

  // Diversify the opening middle block across levels in the same game
  if (usedFirstBlocks && usedFirstBlocks.has(trimmedMiddle[0])) {
    const swapIdx = trimmedMiddle.findIndex(
      (b, idx) => idx > 0 && !usedFirstBlocks.has(b)
    );
    if (swapIdx > 0) {
      [trimmedMiddle[0], trimmedMiddle[swapIdx]] = [
        trimmedMiddle[swapIdx],
        trimmedMiddle[0],
      ];
    } else {
      const avoid = new Set<string>([...usedFirstBlocks]);
      if (trimmedMiddle.length > 1) avoid.add(trimmedMiddle[1]);
      trimmedMiddle[0] = pickFresh(avoid);
    }
  }
  if (usedFirstBlocks) {
    usedFirstBlocks.add(trimmedMiddle[0]);
  }

  const endBlock: HorizontalBlockType =
    subgenre !== "runner" && isFinalLevel && includeBoss ? "boss_goal" : "goal";

  return ["start", ...trimmedMiddle, endBlock];
}

function normalizeVerticalBlocks(
  rawBlocks: string[],
  rng: () => number
): VerticalBlockType[] {
  const middle: VerticalBlockType[] = [];
  for (const b of rawBlocks) {
    if (b === "v_start" || b === "v_boss_top") continue;
    if (VERT_SET.has(b)) {
      middle.push(b as VerticalBlockType);
    } else {
      middle.push(rng() < 0.35 ? "v_bounce" : "v_climb");
    }
  }
  while (middle.length < 3) {
    middle.push(middle.length % 2 === 1 ? "v_bounce" : "v_climb");
  }
  return ["v_start", ...middle.slice(0, 5), "v_boss_top"];
}

function addCoinArc(
  coins: CoinDef[],
  x1: number,
  x2: number,
  baseY: number,
  peakLift: number,
  count: number
): void {
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = Math.round(x1 + (x2 - x1) * t);
    const arc = Math.sin(t * Math.PI) * peakLift;
    coins.push({ x, y: Math.round(baseY - arc) });
  }
}

function buildHorizontalLevel(
  bp: LevelBlueprint,
  levelIndex: number,
  totalLevels: number,
  difficulty: Difficulty,
  subgenre: PlatformerBlueprint["subgenre"],
  accentColor: string,
  rng: () => number,
  usedFirstMiddleBlocks?: Set<HorizontalBlockType>
): LevelDef {
  const isFinal = levelIndex === totalLevels - 1;
  const wantsBoss =
    subgenre !== "runner" &&
    isFinal &&
    (bp.blocks.includes("boss_goal") ||
      Boolean(bp.bossSprite || bp.bossPattern || bp.bossHp));
  const blocks = normalizeHorizontalBlocks(
    bp.blocks,
    isFinal,
    rng,
    subgenre,
    usedFirstMiddleBlocks,
    bp.biome,
    wantsBoss
  );
  const pacing = computePacingMetrics(difficulty, levelIndex, totalLevels, subgenre);
  const spdMult = diffSpeedMult(difficulty);
  const secondaryEnemy =
    bp.secondaryEnemySprite && bp.secondaryEnemySprite !== bp.enemySprite
      ? bp.secondaryEnemySprite
      : pickDistinctSecondaryEnemy(bp.biome, bp.enemySprite, rng);
  const defaultBehavior = inferEnemyBehavior(bp.enemySprite);
  const allowSecondEnemy = difficulty !== "easy" && levelIndex >= 1;
  const middleCount = Math.max(1, blocks.length - 2);
  let breatherPlaced = false;
  let secretPlaced = false;

  const platforms: PlatformTile[] = [];
  const enemies: EnemyDef[] = [];
  const coins: CoinDef[] = [];
  const checkpoints: CheckpointDef[] = [];
  const teleports: TeleportDef[] = [];
  const keys: KeyDef[] = [];
  const switches: SwitchDef[] = [];
  const powerUps: PowerUpDef[] = [];
  const windZones: WindZoneDef[] = [];
  let boss: BossDef | undefined;

  let cursorX = 0;
  let bandIdx = 0; // Starts at ELEVATION_BANDS[0] = 114
  let spawn = { x: 18, y: ELEVATION_BANDS[0] - 10 };
  let goal = { x: 420, y: ELEVATION_BANDS[0] - 10, sprite: bp.goalSprite };
  let powerUpPlaced = false;

  const tryPlacePowerUp = (x: number, y: number, force = false) => {
    if ((force || (!powerUpPlaced && bp.powerUp)) && powerUps.length < 8) {
      powerUps.push({
        x: Math.round(x),
        y: Math.round(y),
        kind: bp.powerUp ?? "shield",
      });
      powerUpPlaced = true;
    }
  };

  const tryPushCheckpoint = (x: number, y: number) => {
    if (checkpoints.length >= 4) return;
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (checkpoints.some((cp) => Math.abs(cp.x - rx) < 130)) return;
    checkpoints.push({ x: rx, y: ry });
  };

  const pushEnemy = (
    x: number,
    groundY: number,
    range: number,
    overGap = false
  ) => {
    if (enemies.length >= 20) return;
    const useSecondary = enemies.length % 2 === 1;
    const sprite = useSecondary ? secondaryEnemy : bp.enemySprite;
    const behavior = useSecondary ? inferEnemyBehavior(sprite) : defaultBehavior;
    if (overGap && behavior === "flyer") {
      const lift = difficulty === "easy" || subgenre === "runner" ? 26 : 16;
      enemies.push({
        x: Math.round(x),
        y: Math.max(24, Math.round(groundY - lift)),
        sprite,
        behavior: "flyer",
        speed: Math.round(28 * spdMult),
        range: Math.max(12, Math.round(range)),
        stompable: true,
      });
      return;
    }
    const resolvedBehavior: EnemyBehavior =
      behavior === "flyer" ? "flyer" : behavior;
    const y =
      resolvedBehavior === "flyer" ? Math.max(24, groundY - 18) : groundY - 8;
    enemies.push({
      x: Math.round(x),
      y: Math.round(y),
      sprite,
      behavior: resolvedBehavior,
      speed: Math.round(26 * spdMult),
      range: Math.max(12, Math.round(range)),
      stompable: true,
    });
  };

  const finalBlock = blocks[blocks.length - 1];
  const hasBossGoal = finalBlock === "boss_goal" && isFinal;
  const maxMiddleCursorX = hasBossGoal ? 990 : 1140;

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const isMiddle = i > 0 && i < blocks.length - 1;
    const middleIdx = i - 1;
    if (isMiddle && middleIdx >= 2 && cursorX >= maxMiddleCursorX) {
      continue;
    }
    const progress01 = isMiddle ? middleIdx / Math.max(1, middleCount - 1) : i / Math.max(1, blocks.length - 1);
    const isCompact = cursorX > 900 || blocks.length >= 7;
    const cursorY = ELEVATION_BANDS[bandIdx];
    const jitterW = Math.round((rng() - 0.5) * 8); // [-4..+4]
    const gapStep = pacing.rollGap(rng, isCompact);
    const snowBonusW = bp.biome === "snow" ? 12 : 0;
    const spaceDeltaW = bp.biome === "space" ? -4 : 0;

    // 3-act structure: insert 1 calm breather between Act 1 (warmup) and Act 2 (challenge)
    if (
      isMiddle &&
      middleIdx === 1 &&
      !breatherPlaced &&
      cursorX < 920 &&
      platforms.length < 48
    ) {
      breatherPlaced = true;
      const breatherW = clampNum(Math.round(52 + rng() * 14 + snowBonusW * 0.5), 48, 68);
      const breatherKind: PlatformKind = bp.biome === "snow" ? "ice" : "solid";
      platforms.push({
        x: cursorX,
        y: cursorY,
        w: breatherW,
        h: GROUND_H,
        kind: breatherKind,
      });
      const prevCpLen = checkpoints.length;
      tryPushCheckpoint(cursorX + 12, cursorY - 8);
      const placedCpHere = checkpoints.length > prevCpLen;
      const rewardX = placedCpHere
        ? cursorX + breatherW - 14
        : cursorX + Math.round(breatherW * 0.5);
      if (!powerUpPlaced && bp.powerUp && rng() < 0.4) {
        tryPlacePowerUp(rewardX, cursorY - 14);
      } else if (placedCpHere) {
        coins.push({ x: rewardX, y: cursorY - 10 });
      } else {
        coins.push(
          { x: cursorX + Math.round(breatherW * 0.35), y: cursorY - 10 },
          { x: cursorX + Math.round(breatherW * 0.65), y: cursorY - 10 }
        );
      }
      cursorX += breatherW + gapStep;
    }

    // Optional upper secret shelf placed once in Act 2 or Act 3 (only on clean blocks, never overlapping)
    if (
      isMiddle &&
      middleIdx >= 1 &&
      !secretPlaced &&
      (block === "gap" || block === "bridge_chasm") &&
      cursorY >= 78 &&
      cursorX < 1060 &&
      platforms.length < 52 &&
      (middleIdx === middleCount - 1 || rng() < 0.55)
    ) {
      const secretY = Math.max(40, cursorY - 26);
      const secretX = cursorX + 6;
      const secretW = 36;
      if (!hasPlatformOverlap(platforms, secretX, secretY, secretW, PLAT_H, 6)) {
        secretPlaced = true;
        platforms.push({
          x: secretX,
          y: secretY,
          w: secretW,
          h: PLAT_H,
          kind: "solid",
        });
        if (!powerUpPlaced && bp.powerUp) {
          tryPlacePowerUp(secretX + 18, secretY - 14);
        } else {
          coins.push(
            { x: secretX + 8, y: secretY - 10 },
            { x: secretX + 18, y: secretY - 10 },
            { x: secretX + 28, y: secretY - 10 }
          );
        }
      }
    }

    if (block === "start") {
      const startVariant =
        subgenre === "runner" ? Math.floor(rng() * 2) : Math.floor(rng() * 4);

      if (startVariant === 1) {
        // Elevated start on band 2 with a safe stepped descent to band 0
        const startY = ELEVATION_BANDS[2];
        const w1 = 56 + Math.max(0, jitterW);
        platforms.push({ x: cursorX, y: startY, w: w1, h: GROUND_H, kind: "solid" });
        platforms.push({
          x: cursorX + w1 + 14,
          y: ELEVATION_BANDS[1],
          w: 32,
          h: PLAT_H,
          kind: "solid",
        });
        platforms.push({
          x: cursorX + w1 + 60,
          y: ELEVATION_BANDS[0],
          w: 36,
          h: GROUND_H,
          kind: "solid",
        });
        spawn = { x: cursorX + 16, y: startY - 10 };
        coins.push(
          { x: cursorX + w1 - 8, y: startY - 10 },
          { x: cursorX + w1 + 30, y: ELEVATION_BANDS[1] - 10 },
          { x: cursorX + w1 + 78, y: ELEVATION_BANDS[0] - 10 }
        );
        bandIdx = 0;
        cursorX += w1 + 96 + gapStep;
        continue;
      }

      if (startVariant === 2) {
        // Flat start with an overhead bonus ledge
        const w = 96 + jitterW;
        const ledgeY = cursorY - 26;
        platforms.push({ x: cursorX, y: cursorY, w, h: GROUND_H, kind: "solid" });
        platforms.push({ x: cursorX + 44, y: ledgeY, w: 42, h: PLAT_H, kind: "solid" });
        spawn = { x: cursorX + 18, y: cursorY - 10 };
        coins.push(
          { x: cursorX + 42, y: cursorY - 10 },
          { x: cursorX + 58, y: cursorY - 10 }
        );
        if (!isFinal && bp.powerUp) {
          tryPlacePowerUp(cursorX + 65, ledgeY - 14);
        } else {
          coins.push(
            { x: cursorX + 54, y: ledgeY - 10 },
            { x: cursorX + 74, y: ledgeY - 10 }
          );
        }
        cursorX += w + gapStep;
        continue;
      }

      if (startVariant === 3) {
        // Start with a mini-bounce pad on the edge into a higher route
        const w = 70 + jitterW;
        const bounceX = cursorX + w + 4;
        const bounceY = cursorY - 2;
        platforms.push({ x: cursorX, y: cursorY, w, h: GROUND_H, kind: "solid" });
        platforms.push({ x: bounceX, y: bounceY, w: 18, h: PLAT_H, kind: "bounce" });
        spawn = { x: cursorX + 18, y: cursorY - 10 };
        coins.push(
          { x: cursorX + 40, y: cursorY - 10 },
          { x: cursorX + 54, y: cursorY - 10 },
          { x: bounceX + 10, y: cursorY - 26 },
          { x: bounceX + 26, y: cursorY - 32 }
        );
        bandIdx = 1;
        cursorX += w + 22 + gapStep;
        continue;
      }

      // Variant 0: Classic flat starting deck
      const w = pacing.rollPlatW(rng, 1.0, isCompact);
      const startKind: PlatformKind = bp.biome === "snow" ? "ice" : "solid";
      platforms.push({ x: cursorX, y: cursorY, w, h: GROUND_H, kind: startKind });
      spawn = { x: cursorX + 18, y: cursorY - 10 };
      const placeStartPowerUp = !isFinal && Boolean(bp.powerUp) && rng() < 0.35;
      if (placeStartPowerUp) {
        coins.push(
          { x: cursorX + 42, y: cursorY - 10 },
          { x: cursorX + 56, y: cursorY - 10 }
        );
        tryPlacePowerUp(cursorX + 74, cursorY - 14);
      } else {
        coins.push(
          { x: cursorX + 46, y: cursorY - 10 },
          { x: cursorX + 60, y: cursorY - 10 },
          { x: cursorX + 74, y: cursorY - 10 }
        );
      }
      cursorX += w + gapStep;
      continue;
    }

    if (block === "gap") {
      const variant = Math.floor(rng() * 3);
      if (variant === 1) {
        // Double mini-hop with center island
        const leftW = clampNum(pacing.rollPlatW(rng, 0.72, isCompact) + snowBonusW, 30, 90);
        const gap1 = pacing.rollGap(rng, isCompact);
        const islandX = cursorX + leftW + gap1;
        const islandW = clampNum(28 + spaceDeltaW + Math.round(snowBonusW * 0.5), 24, 40);
        const nextBand = stepElevation(bandIdx, rng, undefined, progress01);
        const nextY = ELEVATION_BANDS[nextBand];
        const rightX = islandX + islandW + pacing.rollGap(rng, isCompact);
        const rightW = clampNum(pacing.rollPlatW(rng, 0.78, isCompact) + snowBonusW, 30, 90);

        const islandY = Math.round((cursorY + nextY) / 2);
        platforms.push({ x: cursorX, y: cursorY, w: leftW, h: GROUND_H, kind: "solid" });
        platforms.push({
          x: islandX,
          y: islandY,
          w: islandW,
          h: PLAT_H,
          kind: biomeSurfaceKind(bp.biome, subgenre, rng),
          ...(bp.biome === "space" || subgenre === "runner" ? { conveyorSpeed: 26 } : {}),
        });
        platforms.push({ x: rightX, y: nextY, w: rightW, h: GROUND_H, kind: "solid" });

        addCoinArc(
          coins,
          cursorX + leftW - 2,
          islandX + 8,
          Math.min(cursorY, islandY) - 12,
          12,
          2
        );
        addCoinArc(
          coins,
          islandX + 18,
          rightX + 18,
          Math.min(islandY, nextY) - 12,
          12,
          2
        );
        if (defaultBehavior === "flyer") {
          pushEnemy(islandX + 14, Math.min(cursorY, nextY), 16, true);
        } else {
          pushEnemy(rightX + 24, nextY, 12);
        }
        bandIdx = nextBand;
        cursorX = rightX + rightW + gapStep;
        continue;
      }

      if (variant === 2) {
        // High-low step gap with smooth descent/ascent
        const leftW = clampNum(pacing.rollPlatW(rng, 0.75, isCompact) + snowBonusW, 30, 90);
        const nextBand = stepElevation(bandIdx, rng, bandIdx > 0 ? -1 : 1, progress01);
        const nextY = ELEVATION_BANDS[nextBand];
        const gapW = pacing.rollGap(rng, isCompact);
        const rightX = cursorX + leftW + gapW;
        const rightW = clampNum(pacing.rollPlatW(rng, 0.85, isCompact) + snowBonusW, 30, 90);

        const gapKind: PlatformKind = bp.biome === "snow" ? "ice" : "solid";
        platforms.push({ x: cursorX, y: cursorY, w: leftW, h: GROUND_H, kind: gapKind });
        platforms.push({ x: rightX, y: nextY, w: rightW, h: GROUND_H, kind: gapKind });
        addCoinArc(
          coins,
          cursorX + leftW - 2,
          rightX + 6,
          Math.min(cursorY, nextY) - 8,
          16,
          3
        );
        pushEnemy(
          defaultBehavior === "flyer" ? cursorX + leftW + gapW / 2 : rightX + 26,
          Math.min(cursorY, nextY),
          14,
          defaultBehavior === "flyer"
        );
        bandIdx = nextBand;
        cursorX = rightX + rightW + gapStep;
        continue;
      }

      // Variant 0: classic clean gap with frequent elevation step
      const leftW = clampNum(pacing.rollPlatW(rng, 0.78, isCompact) + snowBonusW, 30, 90);
      const nextBand = stepElevation(bandIdx, rng, undefined, progress01);
      const nextY = ELEVATION_BANDS[nextBand];
      const gapW = pacing.rollGap(rng, isCompact);
      const rightW = clampNum(pacing.rollPlatW(rng, 0.84, isCompact) + snowBonusW, 30, 90);
      const rightX = cursorX + leftW + gapW;
      const gapKind: PlatformKind = bp.biome === "snow" ? "ice" : "solid";
      platforms.push({ x: cursorX, y: cursorY, w: leftW, h: GROUND_H, kind: gapKind });
      platforms.push({ x: rightX, y: nextY, w: rightW, h: GROUND_H, kind: gapKind });
      addCoinArc(
        coins,
        cursorX + leftW - 4,
        rightX + 6,
        Math.min(cursorY, nextY) - 10,
        18,
        3
      );
      pushEnemy(
        defaultBehavior === "flyer" ? cursorX + leftW + gapW / 2 : rightX + 26,
        Math.min(cursorY, nextY),
        14,
        defaultBehavior === "flyer"
      );
      bandIdx = nextBand;
      cursorX = rightX + rightW + gapStep;
      continue;
    }

    if (block === "stairs") {
      if (rng() < 0.45) {
        // Variant 1: zigzag high-low-high stepping platforms
        const highY = Math.max(58, cursorY - 22);
        const lowY = ELEVATION_BANDS[0];
        const nextBand = stepElevation(bandIdx, rng);
        const exitY = ELEVATION_BANDS[nextBand];
        const s1W = 34 + Math.max(0, jitterW);
        const highX = cursorX + s1W + 14;
        const lowX = highX + 46;
        const exitX = lowX + 48;

        platforms.push({ x: cursorX, y: cursorY, w: s1W, h: GROUND_H, kind: "solid" });
        platforms.push({ x: highX, y: highY, w: 34, h: PLAT_H, kind: "solid" });
        platforms.push({ x: lowX, y: lowY, w: 36, h: GROUND_H, kind: "solid" });
        platforms.push({ x: exitX, y: exitY, w: 46, h: GROUND_H, kind: "solid" });

        addCoinArc(coins, cursorX + s1W - 2, highX + 16, highY - 10, 8, 2);
        coins.push(
          { x: lowX + 18, y: lowY - 10 },
          { x: exitX + 22, y: exitY - 10 }
        );
        pushEnemy(lowX + 18, lowY, 12);
        tryPushCheckpoint(exitX + 16, exitY - 8);
        bandIdx = nextBand;
        cursorX = exitX + 46 + gapStep;
        continue;
      }

      // Variant 0: classic 3-step ascending/descending staircase
      const ascending = bandIdx <= 1 || (bandIdx < MAX_BAND_IDX && rng() < 0.55);
      const step1X = cursorX;
      const step2X = cursorX + 46;
      const step3X = cursorX + 94;
      const landX = cursorX + 144;

      const nextBand = ascending
        ? Math.min(MAX_BAND_IDX, bandIdx + 1)
        : Math.max(0, bandIdx - 1);
      const landY = ELEVATION_BANDS[nextBand];
      const s2Y = ascending ? Math.max(58, cursorY - 14) : Math.min(ELEVATION_BANDS[0], cursorY + 8);
      const s3Y = ascending ? Math.max(54, landY - 10) : Math.min(ELEVATION_BANDS[0], landY - 4);
      const stepKind: PlatformKind = bp.biome === "snow" ? "ice" : "solid";

      platforms.push({ x: step1X, y: cursorY, w: 40, h: GROUND_H, kind: stepKind });
      platforms.push({ x: step2X, y: s2Y, w: 40, h: PLAT_H, kind: stepKind });
      platforms.push({ x: step3X, y: s3Y, w: 44, h: PLAT_H, kind: stepKind });
      platforms.push({ x: landX, y: landY, w: 52 + snowBonusW, h: GROUND_H, kind: stepKind });

      coins.push(
        { x: step2X + 20, y: s2Y - 10 },
        { x: step3X + 16, y: s3Y - 10 },
        { x: step3X + 30, y: s3Y - 10 }
      );
      pushEnemy(step3X + 22, s3Y, 12);
      tryPushCheckpoint(landX + 20, landY - 8);
      bandIdx = nextBand;
      cursorX = landX + 52 + snowBonusW + gapStep;
      continue;
    }

    if (block === "bridge_chasm") {
      // True chasm: NO ground underneath bridge area; lava raises bridge higher over pit
      const isRunner = subgenre === "runner";
      const bridgeY =
        bp.biome === "lava" ? ELEVATION_BANDS[Math.max(2, bandIdx)] : cursorY;
      if (bp.biome === "lava" && bandIdx < 2) {
        bandIdx = 2;
      }
      const leftW = (isRunner ? 60 : 50) + jitterW;
      const chasmW = 64;
      const rightW = 48 + Math.max(0, -jitterW);
      const rightX = cursorX + leftW + chasmW;

      platforms.push({ x: cursorX, y: bridgeY, w: leftW, h: GROUND_H, kind: "solid" });
      if (subgenre === "obby" || bp.biome === "lava") {
        platforms.push({
          x: cursorX + leftW + 2,
          y: 136,
          w: chasmW - 4,
          h: 8,
          kind: "hazard",
        });
      }
      platforms.push({ x: rightX, y: bridgeY, w: rightW, h: GROUND_H, kind: "solid" });

      switches.push({
        x: isRunner ? cursorX + 16 : cursorX + 28,
        y: bridgeY - 8,
        bridgeX: cursorX + leftW + 4,
        bridgeY,
        bridgeW: chasmW - 8,
        color: accentColor,
      });
      if (rng() < 0.4) {
        const highY = Math.max(46, bridgeY - 28);
        platforms.push({
          x: cursorX + leftW + 14,
          y: highY,
          w: 36,
          h: PLAT_H,
          kind: "solid",
        });
        coins.push(
          { x: cursorX + leftW + 24, y: highY - 10 },
          { x: cursorX + leftW + 40, y: highY - 10 }
        );
      } else {
        addCoinArc(coins, cursorX + leftW + 8, rightX - 6, bridgeY - 12, 6, 3);
      }
      cursorX = rightX + rightW + gapStep;
      continue;
    }

    if (block === "key_high") {
      if (subgenre === "runner") {
        // Runner has no keys: pass-through forward arc with coins or powerUp
        const entryW = 46;
        const arcPlatX = cursorX + 52;
        const exitX = cursorX + 102;
        const exitW = 48;
        const arcY = Math.max(54, cursorY - 24);
        const nextBand = stepElevation(bandIdx, rng);
        const exitY = ELEVATION_BANDS[nextBand];

        platforms.push({ x: cursorX, y: cursorY, w: entryW, h: GROUND_H, kind: "solid" });
        platforms.push({
          x: arcPlatX,
          y: arcY,
          w: 44,
          h: PLAT_H,
          kind: "conveyor",
          conveyorSpeed: 30,
        });
        platforms.push({ x: exitX, y: exitY, w: exitW, h: GROUND_H, kind: "solid" });

        if (!powerUpPlaced && bp.powerUp) {
          tryPlacePowerUp(arcPlatX + 22, arcY - 14);
          coins.push(
            { x: arcPlatX + 10, y: arcY - 10 },
            { x: arcPlatX + 34, y: arcY - 10 }
          );
        } else {
          coins.push(
            { x: arcPlatX + 10, y: arcY - 10 },
            { x: arcPlatX + 22, y: arcY - 10 },
            { x: arcPlatX + 34, y: arcY - 10 }
          );
        }
        bandIdx = nextBand;
        cursorX = exitX + exitW + gapStep;
        continue;
      }

      const baseW = 128;
      const stepY = Math.max(66, cursorY - 22);
      const highY = Math.max(46, cursorY - 38);
      const stepX = cursorX + 18;
      const highX = cursorX + 56;

      platforms.push({ x: cursorX, y: cursorY, w: baseW, h: GROUND_H, kind: "solid" });
      platforms.push({ x: stepX, y: stepY, w: 32, h: PLAT_H, kind: "solid" });
      platforms.push({ x: highX, y: highY, w: 46, h: PLAT_H, kind: "solid" });

      if (keys.length < 4) {
        keys.push({ x: highX + 23, y: highY - 10 });
      }
      coins.push(
        { x: highX + 12, y: highY - 10 },
        { x: highX + 34, y: highY - 10 }
      );
      pushEnemy(cursorX + 86, cursorY, 20);
      if (allowSecondEnemy) {
        pushEnemy(highX + 23, highY, 12);
      }
      cursorX += baseW + gapStep;
      continue;
    }

    if (block === "hazard_moving") {
      if (rng() < 0.45) {
        // Variant 1: double shorter hazard pits with a mid-pillar and vertical lift
        const entryW = 40;
        const pit1W = 46;
        const midX = cursorX + entryW + pit1W;
        const midW = 28;
        const pit2W = 48;
        const exitX = midX + midW + pit2W;
        const exitW = 44;
        const nextBand = stepElevation(bandIdx, rng);
        const exitY = ELEVATION_BANDS[nextBand];

        platforms.push({ x: cursorX, y: cursorY, w: entryW, h: GROUND_H, kind: "solid" });
        platforms.push({ x: cursorX + entryW + 2, y: 132, w: pit1W - 4, h: 12, kind: "hazard" });
        platforms.push({
          x: cursorX + entryW + 10,
          y: cursorY - 4,
          w: 26,
          h: PLAT_H,
          kind: "solid",
        });
        platforms.push({ x: midX, y: cursorY, w: midW, h: GROUND_H, kind: "solid" });
        platforms.push({ x: midX + midW + 2, y: 132, w: pit2W - 4, h: 12, kind: "hazard" });
        platforms.push({
          x: midX + midW + 11,
          y: cursorY - 10,
          w: 26,
          h: PLAT_H,
          kind: "moving",
          moveAxis: "y",
          moveRange: 14,
          moveSpeed: Math.round(20 * spdMult),
        });
        platforms.push({ x: exitX, y: exitY, w: exitW, h: GROUND_H, kind: "solid" });

        tryPushCheckpoint(midX + 14, cursorY - 8);
        coins.push(
          { x: cursorX + entryW + 23, y: cursorY - 16 },
          { x: midX + midW + 24, y: cursorY - 22 }
        );
        bandIdx = nextBand;
        cursorX = exitX + exitW + gapStep;
        continue;
      }

      // Variant 0: single hazard pit with moving/disappearing platform + solid island
      const entryW = 46;
      const pitW = 92;
      const exitW = 46;
      const pitX = cursorX + entryW;
      const exitX = pitX + pitW;
      const nextBand = stepElevation(bandIdx, rng);
      const exitY = ELEVATION_BANDS[nextBand];

      platforms.push({ x: cursorX, y: cursorY, w: entryW, h: GROUND_H, kind: "solid" });
      platforms.push({ x: pitX + 2, y: 132, w: pitW - 4, h: 12, kind: "hazard" });
      platforms.push({
        x: pitX + 8,
        y: cursorY - 4,
        w: 28,
        h: PLAT_H,
        kind: subgenre === "obby" || bp.biome === "lava" ? "disappearing" : "moving",
        ...(subgenre === "obby" || bp.biome === "lava"
          ? {}
          : { moveAxis: "x" as const, moveRange: 20, moveSpeed: Math.round(22 * spdMult) }),
      });
      platforms.push({
        x: pitX + 62,
        y: cursorY - 8,
        w: 24,
        h: PLAT_H,
        kind: "solid",
      });
      platforms.push({ x: exitX, y: exitY, w: exitW, h: GROUND_H, kind: "solid" });

      tryPushCheckpoint(cursorX + 18, cursorY - 8);
      tryPlacePowerUp(cursorX + 32, cursorY - 14);
      coins.push(
        { x: pitX + 32, y: cursorY - 18 },
        { x: pitX + 74, y: cursorY - 20 }
      );
      if (defaultBehavior === "flyer") {
        pushEnemy(pitX + 46, cursorY, 16, true);
      }
      bandIdx = nextBand;
      cursorX = exitX + exitW + gapStep;
      continue;
    }

    if (block === "bounce") {
      const variant = Math.floor(rng() * 2);
      const entryW = 40;
      const bounceX = cursorX + 42;
      const highX = cursorX + 74;
      const landX = cursorX + 122;
      const nextBand = variant === 1 ? stepElevation(bandIdx, rng, 1) : stepElevation(bandIdx, rng);
      const landY = ELEVATION_BANDS[nextBand];
      const highY = Math.max(46, cursorY - 34);

      const surfaceKind = biomeSurfaceKind(bp.biome, subgenre, rng);
      platforms.push({
        x: cursorX,
        y: cursorY,
        w: entryW,
        h: GROUND_H,
        kind: surfaceKind,
        ...(surfaceKind === "conveyor" ? { conveyorSpeed: 28 } : {}),
      });
      platforms.push({
        x: bounceX,
        y: cursorY,
        w: 28,
        h: 8,
        kind: "bounce",
        bounceForce: 215,
      });
      platforms.push({ x: highX, y: highY, w: 44, h: PLAT_H, kind: "solid" });
      platforms.push({ x: landX, y: landY, w: 48, h: GROUND_H, kind: "solid" });

      if (!powerUpPlaced && bp.powerUp && powerUps.length < 8) {
        coins.push(
          { x: highX + 8, y: highY - 11 },
          { x: highX + 36, y: highY - 11 }
        );
        tryPlacePowerUp(highX + 22, highY - 14);
      } else {
        addCoinArc(coins, highX + 8, highX + 36, highY - 10, 6, 3);
      }
      bandIdx = nextBand;
      cursorX = landX + 48 + gapStep;
      continue;
    }

    if (block === "teleport_shortcut") {
      const entryW = 54;
      const lowPathX = cursorX + entryW + 24;
      const lowPathW = 68;
      const nextBand = stepElevation(bandIdx, rng);
      const exitY = ELEVATION_BANDS[nextBand];
      const exitX = lowPathX + lowPathW + 24;
      const exitW = 52;

      platforms.push({ x: cursorX, y: cursorY, w: entryW, h: GROUND_H, kind: "solid" });
      platforms.push({
        x: lowPathX,
        y: cursorY,
        w: lowPathW,
        h: GROUND_H,
        kind: biomeSurfaceKind(bp.biome, subgenre, rng),
        ...(bp.biome === "space" || subgenre === "runner" ? { conveyorSpeed: 26 } : {}),
      });
      platforms.push({ x: exitX, y: exitY, w: exitW, h: GROUND_H, kind: "solid" });

      if (teleports.length < 6) {
        teleports.push({
          x: cursorX + 34,
          y: cursorY - 10,
          targetX: exitX + 12,
          targetY: exitY - 12,
          color: accentColor,
        });
      }
      coins.push(
        { x: lowPathX + 20, y: cursorY - 10 },
        { x: lowPathX + 44, y: cursorY - 10 },
        { x: exitX + 26, y: exitY - 10 }
      );
      pushEnemy(lowPathX + 34, cursorY, 18);
      bandIdx = nextBand;
      cursorX = exitX + exitW + gapStep;
      continue;
    }

    if (block === "split_path") {
      if (rng() < 0.45) {
        // Variant 1: lower conveyor/ice road + two stepped upper bonus islands
        const entryW = 32;
        const lowX = cursorX + 46;
        const lowW = 104 + Math.max(0, jitterW);
        const isl1X = cursorX + 48;
        const isl1Y = Math.max(52, cursorY - 24);
        const isl2X = isl1X + 54;
        const isl2Y = Math.max(46, cursorY - 34);
        const nextBand = stepElevation(bandIdx, rng);
        const exitY = ELEVATION_BANDS[nextBand];
        const exitX = lowX + lowW + 16;
        const exitW = 40;
        const lowKind = biomeSurfaceKind(bp.biome, subgenre, rng);

        platforms.push({ x: cursorX, y: cursorY, w: entryW, h: GROUND_H, kind: "solid" });
        platforms.push({
          x: lowX,
          y: cursorY,
          w: lowW,
          h: GROUND_H,
          kind: lowKind,
          ...(lowKind === "conveyor" ? { conveyorSpeed: 28 } : {}),
        });
        platforms.push({ x: isl1X, y: isl1Y, w: 36, h: PLAT_H, kind: "solid" });
        platforms.push({ x: isl2X, y: isl2Y, w: 40, h: PLAT_H, kind: "solid" });
        platforms.push({ x: exitX, y: exitY, w: exitW, h: GROUND_H, kind: "solid" });

        coins.push(
          { x: lowX + 28, y: cursorY - 10 },
          { x: lowX + 68, y: cursorY - 10 },
          { x: isl1X + 18, y: isl1Y - 10 }
        );
        if (!powerUpPlaced && bp.powerUp) {
          tryPlacePowerUp(isl2X + 20, isl2Y - 14);
        } else {
          coins.push({ x: isl2X + 20, y: isl2Y - 10 });
        }
        pushEnemy(lowX + 50, cursorY, 20);
        bandIdx = nextBand;
        cursorX = exitX + exitW + gapStep;
        continue;
      }

      // Variant 0: lower ground + single upper ledge (optional mystery block at 25%)
      const entryW = 32;
      const lowX = cursorX + 46;
      const lowW = 96;
      const upperY = Math.max(46, cursorY - 26);
      const upperX = cursorX + 50;
      const upperW = 84;
      const nextBand = stepElevation(bandIdx, rng);
      const exitY = ELEVATION_BANDS[nextBand];
      const exitX = cursorX + 158;
      const exitW = 40;
      const upperKind = biomeSurfaceKind(bp.biome, subgenre, rng);

      platforms.push({ x: cursorX, y: cursorY, w: entryW, h: GROUND_H, kind: "solid" });
      platforms.push({ x: lowX, y: cursorY, w: lowW, h: GROUND_H, kind: "solid" });
      platforms.push({
        x: upperX,
        y: upperY,
        w: upperW,
        h: PLAT_H,
        kind: upperKind,
        ...(upperKind === "conveyor" ? { conveyorSpeed: 26 } : {}),
      });
      platforms.push({ x: exitX, y: exitY, w: exitW, h: GROUND_H, kind: "solid" });

      const boxX = lowX + 42;
      const boxY = upperY - 24;
      if (
        rng() < 0.25 &&
        boxY >= 20 &&
        !hasPlatformOverlap(platforms, boxX, boxY, 12, 12, 2)
      ) {
        platforms.push({
          x: boxX,
          y: boxY,
          w: 12,
          h: 12,
          kind: "mystery",
          reward: "coin",
        });
        coins.push(
          { x: lowX + 22, y: cursorY - 10 },
          { x: lowX + 74, y: cursorY - 10 }
        );
      } else {
        coins.push(
          { x: lowX + 24, y: cursorY - 10 },
          { x: lowX + 48, y: cursorY - 10 },
          { x: lowX + 72, y: cursorY - 10 }
        );
      }
      pushEnemy(upperX + 44, upperY, 22);
      if (!powerUpPlaced && bp.powerUp) {
        tryPlacePowerUp(upperX + 16, upperY - 14);
        coins.push({ x: upperX + 66, y: upperY - 10 });
      } else {
        coins.push(
          { x: upperX + 18, y: upperY - 10 },
          { x: upperX + 42, y: upperY - 10 },
          { x: upperX + 66, y: upperY - 10 }
        );
      }

      bandIdx = nextBand;
      cursorX = exitX + exitW + gapStep;
      continue;
    }

    if (block === "tiny_islands") {
      const count = isCompact ? 3 : rng() < 0.5 ? 3 : 4;
      let localX = cursorX;
      for (let k = 0; k < count; k += 1) {
        const nextBand = stepElevation(bandIdx, rng, undefined, progress01);
        const iy = ELEVATION_BANDS[nextBand];
        const iw = clampNum(
          22 + Math.round(rng() * 8) + spaceDeltaW + Math.round(snowBonusW * 0.4),
          20,
          36
        );
        const kind = biomeSurfaceKind(bp.biome, subgenre, rng);
        platforms.push({
          x: localX,
          y: iy,
          w: iw,
          h: PLAT_H,
          kind,
          ...(kind === "conveyor" ? { conveyorSpeed: 26 } : {}),
        });
        coins.push({ x: localX + Math.round(iw / 2), y: iy - 10 });
        if (k === 1 && defaultBehavior === "flyer") {
          pushEnemy(localX + iw + 10, iy, 16, true);
        }
        bandIdx = nextBand;
        localX += iw + clampNum(pacing.rollGap(rng, isCompact) - 2, 18, 28);
      }
      cursorX = localX;
      continue;
    }

    if (block === "high_drop") {
      if (rng() < 0.45) {
        // Variant 1: bounce launch up to high plateau + stepped descent
        const entryW = 36;
        const bounceX = cursorX + entryW + 2;
        const highX = bounceX + 34;
        const highY = ELEVATION_BANDS[2];
        const highW = 46;
        const midX = highX + highW + 22;
        const midY = ELEVATION_BANDS[1];
        const midW = 34;
        const lowX = midX + midW + 22;
        const lowY = ELEVATION_BANDS[0];
        const lowW = 46;

        platforms.push({ x: cursorX, y: cursorY, w: entryW, h: GROUND_H, kind: "solid" });
        platforms.push({ x: bounceX, y: cursorY, w: 26, h: 8, kind: "bounce", bounceForce: 215 });
        platforms.push({ x: highX, y: highY, w: highW, h: GROUND_H, kind: "solid" });
        platforms.push({ x: midX, y: midY, w: midW, h: PLAT_H, kind: "solid" });
        platforms.push({ x: lowX, y: lowY, w: lowW, h: GROUND_H, kind: "solid" });

        if (!powerUpPlaced && bp.powerUp) {
          tryPlacePowerUp(highX + 23, highY - 14);
        } else {
          coins.push({ x: highX + 23, y: highY - 10 });
        }
        addCoinArc(coins, highX + highW - 2, lowX + 8, midY - 10, 12, 3);
        pushEnemy(lowX + 24, lowY, 14);
        bandIdx = 0;
        cursorX = lowX + lowW + gapStep;
        continue;
      }

      // Variant 0: climb + long drop with coin arc
      let localX = cursorX;
      if (bandIdx === 0) {
        platforms.push({
          x: localX,
          y: ELEVATION_BANDS[1],
          w: 30,
          h: PLAT_H,
          kind: "solid",
        });
        localX += 46;
      }
      const highY = ELEVATION_BANDS[2];
      const highW = 48;
      const lowX = localX + 70;
      const lowY = ELEVATION_BANDS[0];
      const lowW = 66;

      platforms.push({ x: localX, y: highY, w: highW, h: GROUND_H, kind: "solid" });
      platforms.push({ x: lowX, y: lowY, w: lowW, h: GROUND_H, kind: "solid" });

      if (!powerUpPlaced && bp.powerUp) {
        tryPlacePowerUp(localX + 24, highY - 14);
      } else {
        coins.push({ x: localX + 24, y: highY - 10 });
      }
      addCoinArc(coins, localX + 44, localX + 86, ELEVATION_BANDS[1] - 4, 14, 3);
      pushEnemy(lowX + 34, lowY, 18);

      bandIdx = 0;
      cursorX = lowX + lowW + gapStep;
      continue;
    }

    if (block === "mystery_boxes") {
      const variant = Math.floor(rng() * 3);
      const middleReward: "coin" | "powerUp" =
        !powerUpPlaced && bp.powerUp ? "powerUp" : "coin";

      if (variant === 0) {
        // Variant 0: clean floating ?-row overhead with NO breakable crates
        const groundW = 88 + jitterW;
        const boxY = cursorY - 28;
        if (middleReward === "powerUp") powerUpPlaced = true;
        platforms.push({ x: cursorX, y: cursorY, w: groundW, h: GROUND_H, kind: "solid" });
        platforms.push({ x: cursorX + 18, y: boxY, w: 12, h: 12, kind: "mystery", reward: "coin" });
        platforms.push({ x: cursorX + 38, y: boxY, w: 12, h: 12, kind: "mystery", reward: middleReward });
        if (rng() < 0.5) {
          platforms.push({ x: cursorX + 58, y: boxY, w: 12, h: 12, kind: "mystery", reward: "coin" });
        }
        coins.push(
          { x: cursorX + 24, y: cursorY - 10 },
          { x: cursorX + 64, y: cursorY - 10 }
        );
        if (rng() < 0.5 && defaultBehavior !== "flyer") {
          pushEnemy(cursorX + 44, cursorY, 16);
        }
        cursorX += groundW + gapStep;
        continue;
      }

      if (variant === 1) {
        // Variant 1: jump gap with elevated ?-arch (NO breakable crates)
        const leftW = 44 + Math.max(0, jitterW);
        const nextBand = stepElevation(bandIdx, rng);
        const rightY = ELEVATION_BANDS[nextBand];
        const gapW = 24;
        const rightX = cursorX + leftW + gapW;
        const rightW = 48;
        const archY = Math.max(46, Math.min(cursorY, rightY) - 28);
        if (middleReward === "powerUp") powerUpPlaced = true;

        platforms.push({ x: cursorX, y: cursorY, w: leftW, h: GROUND_H, kind: "solid" });
        platforms.push({ x: rightX, y: rightY, w: rightW, h: GROUND_H, kind: "solid" });
        platforms.push({
          x: cursorX + leftW + 6,
          y: archY,
          w: 12,
          h: 12,
          kind: "mystery",
          reward: middleReward,
        });
        platforms.push({
          x: rightX + 18,
          y: rightY - 28,
          w: 12,
          h: 12,
          kind: "mystery",
          reward: "coin",
        });
        addCoinArc(coins, cursorX + leftW - 4, rightX + 8, Math.min(cursorY, rightY) - 8, 8, 2);
        bandIdx = nextBand;
        cursorX = rightX + rightW + gapStep;
        continue;
      }

      // Variant 2: breakable crate alcove + separate ?-block on entry side
      const groundW = 108 + jitterW;
      platforms.push({ x: cursorX, y: cursorY, w: groundW, h: GROUND_H, kind: "solid" });
      if (middleReward === "powerUp") powerUpPlaced = true;
      platforms.push({
        x: cursorX + 18,
        y: cursorY - 28,
        w: 12,
        h: 12,
        kind: "mystery",
        reward: middleReward,
      });

      const cacheX = cursorX + 66;
      const cacheY = cursorY - 22;
      platforms.push({ x: cacheX - 4, y: cacheY + 12, w: 30, h: PLAT_H, kind: "solid" });
      platforms.push({ x: cacheX, y: cacheY, w: 12, h: 12, kind: "breakable" });
      platforms.push({ x: cacheX + 14, y: cacheY, w: 12, h: 12, kind: "breakable" });
      coins.push(
        { x: cacheX + 6, y: cacheY - 12 },
        { x: cacheX + 20, y: cacheY - 12 }
      );

      cursorX += groundW + gapStep;
      continue;
    }

    if (block === "wind_geyser") {
      if (rng() < 0.45) {
        // Variant 1: wind geyser lifting between staggered mid/high platforms with vertical coin trail
        const entryW = 36;
        const midX = cursorX + 76;
        const midY = Math.max(48, cursorY - 34);
        const midW = 38;
        const highX = midX + midW + 22;
        const highY = Math.max(42, midY - 14);
        const highW = 46;
        const exitX = highX + highW + 22;
        const exitW = 38;
        const exitY = ELEVATION_BANDS[0];

        platforms.push({ x: cursorX, y: cursorY, w: entryW, h: GROUND_H, kind: "solid" });
        platforms.push({ x: midX, y: midY, w: midW, h: PLAT_H, kind: "solid" });
        platforms.push({ x: highX, y: highY, w: highW, h: GROUND_H, kind: "solid" });
        platforms.push({ x: exitX, y: exitY, w: exitW, h: GROUND_H, kind: "solid" });

        if (windZones.length < 8) {
          windZones.push({
            x: cursorX + 38,
            y: midY - 14,
            w: 34,
            h: cursorY - midY + 26,
            force: 250,
          });
        }
        coins.push(
          { x: cursorX + 54, y: cursorY - 12 },
          { x: cursorX + 54, y: midY + 12 },
          { x: cursorX + 54, y: midY - 4 }
        );
        if (!powerUpPlaced && bp.powerUp) {
          tryPlacePowerUp(highX + 23, highY - 14);
        } else {
          coins.push({ x: highX + 23, y: highY - 10 });
        }
        bandIdx = 0;
        cursorX = exitX + exitW + gapStep;
        continue;
      }

      // Variant 0: single updraft geyser lifting to a high plateau + exit
      const entryW = 38;
      const highY = Math.max(42, cursorY - 46);
      const highX = cursorX + 74;
      const highW = 54;
      const exitX = cursorX + 144;
      const exitW = 36;
      const exitY = ELEVATION_BANDS[1];

      platforms.push({ x: cursorX, y: cursorY, w: entryW, h: GROUND_H, kind: "solid" });
      platforms.push({ x: highX, y: highY, w: highW, h: GROUND_H, kind: "solid" });
      platforms.push({ x: exitX, y: exitY, w: exitW, h: GROUND_H, kind: "solid" });

      if (windZones.length < 8) {
        windZones.push({
          x: cursorX + 38,
          y: highY - 12,
          w: 34,
          h: cursorY - highY + 26,
          force: 250,
        });
      }

      coins.push({ x: cursorX + 18, y: cursorY - 10 });
      if (!powerUpPlaced && bp.powerUp) {
        tryPlacePowerUp(highX + 14, highY - 14);
        coins.push({ x: highX + 38, y: highY - 10 });
      } else {
        coins.push(
          { x: highX + 14, y: highY - 10 },
          { x: highX + 28, y: highY - 10 },
          { x: highX + 42, y: highY - 10 }
        );
      }

      bandIdx = 1;
      cursorX = exitX + exitW + gapStep;
      continue;
    }

    if (block === "boss_goal" && isFinal && subgenre !== "runner") {
      // Smooth step down if arriving from higher bands so boss arena has headroom
      const arenaY = ELEVATION_BANDS[0];
      const arenaW = 158;
      while (bandIdx >= 2 && cursorX + 50 + arenaW + 12 <= 1380) {
        const stepBand = Math.max(1, bandIdx - 2);
        platforms.push({
          x: cursorX,
          y: ELEVATION_BANDS[stepBand],
          w: 32,
          h: PLAT_H,
          kind: "solid",
        });
        cursorX += 50;
        bandIdx = stepBand;
        if (stepBand === 1) break;
      }
      const sidePlatY = arenaY - 28;
      platforms.push({ x: cursorX, y: arenaY, w: arenaW, h: GROUND_H, kind: "solid" });
      platforms.push({ x: cursorX + 18, y: sidePlatY, w: 38, h: PLAT_H, kind: "solid" });
      platforms.push({ x: cursorX + 96, y: sidePlatY, w: 38, h: PLAT_H, kind: "solid" });

      // Guaranteed combat power-up before boss arena (away from left-edge prop)
      tryPlacePowerUp(cursorX + 26, arenaY - 14, true);
      coins.push(
        { x: cursorX + 37, y: sidePlatY - 10 },
        { x: cursorX + 115, y: sidePlatY - 10 }
      );
      boss = {
        x: cursorX + 74,
        y: arenaY - 16,
        sprite: bp.bossSprite ?? bp.enemySprite,
        hp: bp.bossHp ?? (difficulty === "hard" ? 5 : 4),
        pattern: bp.bossPattern ?? "hop",
        speed: Math.round(30 * spdMult),
        range: 34,
      };
      goal = { x: cursorX + arenaW - 22, y: arenaY - 10, sprite: bp.goalSprite };
      cursorX += arenaW + 12;
      continue;
    }

    // Default / "goal"
    const goalW = 76;
    platforms.push({ x: cursorX, y: cursorY, w: goalW, h: GROUND_H, kind: "solid" });
    coins.push(
      { x: cursorX + 20, y: cursorY - 10 },
      { x: cursorX + 34, y: cursorY - 10 }
    );
    goal = { x: cursorX + goalW - 22, y: cursorY - 10, sprite: bp.goalSprite };
    cursorX += goalW + 12;
  }

  const cappedCoins = coins.slice(0, 40);
  const goalCoinsRequired =
    bp.goalCoinsRequired !== undefined
      ? Math.min(cappedCoins.length, Math.max(0, bp.goalCoinsRequired))
      : !isFinal &&
          subgenre === "classic" &&
          cappedCoins.length >= 8 &&
          (levelIndex === 1 || rng() < 0.35)
        ? Math.max(3, Math.min(8, Math.floor(cappedCoins.length * 0.45)))
        : 0;

  return {
    name: bp.name,
    biome: bp.biome,
    weather: bp.weather,
    ...(bp.visualStyle ? { visualStyle: bp.visualStyle } : {}),
    palette: bp.palette,
    width: Math.max(360, Math.min(1380, cursorX)),
    height: LEVEL_H,
    spawn,
    goal,
    ...(goalCoinsRequired > 0 ? { goalCoinsRequired } : {}),
    itemSprite: resolveCollectibleItemSprite(bp.itemSprite, bp.biome),
    platforms: platforms.slice(0, 60),
    enemies: enemies.slice(0, 20),
    coins: cappedCoins,
    checkpoints: checkpoints.slice(0, 12),
    teleports: teleports.slice(0, 6),
    keys: subgenre === "runner" || keys.length === 0 ? undefined : keys.slice(0, 6),
    switches: switches.length > 0 ? switches.slice(0, 6) : undefined,
    powerUps: powerUps.length > 0 ? powerUps.slice(0, 8) : undefined,
    windZones: windZones.length > 0 ? windZones.slice(0, 8) : undefined,
    boss,
  };
}

function buildVerticalLevel(
  bp: LevelBlueprint,
  levelIndex: number,
  totalLevels: number,
  difficulty: Difficulty,
  rng: () => number
): LevelDef {
  const isFinal = levelIndex === totalLevels - 1;
  const blocks = normalizeVerticalBlocks(bp.blocks, rng);
  const spdMult = diffSpeedMult(difficulty);
  const totalHeight = Math.max(380, 90 + blocks.length * 64);
  const secondaryEnemy =
    bp.secondaryEnemySprite && bp.secondaryEnemySprite !== bp.enemySprite
      ? bp.secondaryEnemySprite
      : pickDistinctSecondaryEnemy(bp.biome, bp.enemySprite, rng);
  const defaultBehavior = inferEnemyBehavior(bp.enemySprite);

  const platforms: PlatformTile[] = [];
  const enemies: EnemyDef[] = [];
  const coins: CoinDef[] = [];
  const checkpoints: CheckpointDef[] = [];
  const keys: KeyDef[] = [];
  const powerUps: PowerUpDef[] = [];
  let boss: BossDef | undefined;

  let cursorY = totalHeight - 20;
  const spawn = { x: 24, y: cursorY - 10 };
  let goal = { x: 76, y: 36, sprite: bp.goalSprite };
  let powerUpPlaced = false;

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];

    if (block === "v_start") {
      const sx1 = 56 + Math.round(rng() * 20);
      const sx2 = 16 + Math.round(rng() * 18);
      platforms.push({ x: 0, y: cursorY, w: 160, h: 20, kind: "solid" });
      platforms.push({ x: sx1, y: cursorY - 26, w: 52, h: PLAT_H, kind: "solid" });
      platforms.push({ x: sx2, y: cursorY - 52, w: 50, h: PLAT_H, kind: "solid" });
      coins.push(
        { x: sx1 + 26, y: cursorY - 36 },
        { x: sx2 + 25, y: cursorY - 62 }
      );
      cursorY -= 52;
      continue;
    }

    if (block === "v_climb") {
      const y1 = cursorY - 26;
      const y2 = cursorY - 52;
      const x1 = 76 + Math.round(rng() * 20);
      const x2 = 16 + Math.round(rng() * 24);
      const kind1: PlatformKind =
        levelIndex >= 1 && bp.biome === "snow" ? "ice" : "solid";
      const useMoving = levelIndex >= 1 && i % 2 === 1;

      if (useMoving) {
        const mx = 22 + Math.round(rng() * 28);
        platforms.push({
          x: mx,
          y: y1,
          w: 44,
          h: PLAT_H,
          kind: "moving",
          moveAxis: "x",
          moveRange: 22,
          moveSpeed: Math.round(20 * spdMult),
        });
      } else {
        platforms.push({ x: x1, y: y1, w: 52, h: PLAT_H, kind: kind1 });
      }
      platforms.push({ x: x2, y: y2, w: 56, h: PLAT_H, kind: kind1 });
      coins.push({ x: (useMoving ? 54 : x1 + 26), y: y1 - 10 }, { x: x2 + 28, y: y2 - 10 });

      if (i === 2 && !isFinal && keys.length < 2) {
        keys.push({ x: x2 + 28, y: y2 - 12 });
      } else if (enemies.length < 20) {
        const useSecondary = enemies.length % 2 === 1;
        const sprite = useSecondary ? secondaryEnemy : bp.enemySprite;
        const behavior = useSecondary ? inferEnemyBehavior(sprite) : defaultBehavior;
        enemies.push({
          x: x2 + 28,
          y: behavior === "flyer" ? y2 - 16 : y2 - 8,
          sprite,
          behavior,
          speed: Math.round(24 * spdMult),
          range: 14,
          stompable: true,
        });
      }
      cursorY = y2;
      continue;
    }

    if (block === "v_bounce") {
      const yPad = cursorY - 24;
      const yLand = cursorY - 64;
      const padX = 50 + Math.round(rng() * 24);
      const landX = 20 + Math.round(rng() * 28);
      platforms.push({
        x: padX,
        y: yPad,
        w: 42,
        h: 8,
        kind: "bounce",
        bounceForce: 220,
      });
      platforms.push({
        x: landX,
        y: yLand,
        w: 54,
        h: PLAT_H,
        kind: levelIndex >= 2 && bp.biome === "snow" ? "ice" : "solid",
      });
      coins.push(
        { x: padX + 21, y: yPad - 16 },
        { x: padX + 21, y: yPad - 28 },
        { x: landX + 27, y: yLand - 10 }
      );
      if (!powerUpPlaced && bp.powerUp) {
        powerUps.push({ x: landX + 16, y: yLand - 12, kind: bp.powerUp });
        powerUpPlaced = true;
      }
      checkpoints.push({ x: landX + 38, y: yLand - 8 });
      cursorY = yLand;
      continue;
    }

    // v_boss_top
    const topY = Math.max(36, cursorY - 28);
    platforms.push({ x: 12, y: topY, w: 136, h: 10, kind: "solid" });
    const wantsVerticalBoss =
      isFinal && Boolean(bp.bossSprite || bp.bossPattern || bp.bossHp);
    if (wantsVerticalBoss) {
      if (powerUps.length < 8) {
        powerUps.push({
          x: 24,
          y: topY - 12,
          kind: bp.powerUp ?? "shield",
        });
      }
      boss = {
        x: 62,
        y: topY - 16,
        sprite: bp.bossSprite ?? bp.enemySprite,
        hp: bp.bossHp ?? (difficulty === "hard" ? 5 : 4),
        pattern: bp.bossPattern ?? "patrol",
        speed: Math.round(26 * spdMult),
        range: 26,
      };
    }
    goal = { x: 126, y: topY - 10, sprite: bp.goalSprite };
  }

  return {
    name: bp.name,
    biome: bp.biome,
    weather: bp.weather,
    ...(bp.visualStyle ? { visualStyle: bp.visualStyle } : {}),
    palette: bp.palette,
    width: 160,
    height: totalHeight,
    spawn,
    goal,
    itemSprite: resolveCollectibleItemSprite(bp.itemSprite, bp.biome),
    platforms: platforms.slice(0, 60),
    enemies: enemies.slice(0, 20),
    coins: coins.slice(0, 40),
    checkpoints: checkpoints.slice(0, 12),
    teleports: [],
    keys: keys.length > 0 ? keys.slice(0, 6) : undefined,
    powerUps: powerUps.length > 0 ? powerUps.slice(0, 8) : undefined,
    boss,
  };
}

/** Builds a complete multi-level GameDefinition deterministically from a compact PlatformerBlueprint. */
export function buildPlatformerFromBlueprint(
  blueprint: PlatformerBlueprint
): GameDefinition {
  const seed = blueprint.seed ?? Math.floor(1000 + Math.random() * 900000);
  const rng = mulberry32(seed);
  const totalLevels = blueprint.levels.length;

  const usedFirstMiddleBlocks = new Set<HorizontalBlockType>();

  const builtLevels: LevelDef[] = blueprint.levels.map((lvlBp, idx) =>
    blueprint.subgenre === "jumper"
      ? buildVerticalLevel(lvlBp, idx, totalLevels, blueprint.difficulty, rng)
      : buildHorizontalLevel(
          lvlBp,
          idx,
          totalLevels,
          blueprint.difficulty,
          blueprint.subgenre,
          blueprint.accentColor,
          rng,
          usedFirstMiddleBlocks
        )
  );

  const tunedHero = tuneHeroPhysicsByWorld(blueprint);

  const sanitizedLevelsBp =
    blueprint.subgenre === "runner"
      ? blueprint.levels.map((lvl) => {
          const { bossSprite: _bs, bossPattern: _bp, bossHp: _bh, ...rest } = lvl;
          return {
            ...rest,
            blocks: rest.blocks.map((b) => (b === "boss_goal" ? "goal" : b)),
          };
        })
      : blueprint.levels;

  return {
    mode: "platformer",
    subgenre: blueprint.subgenre,
    title: blueprint.title,
    summary: blueprint.summary,
    ...(blueprint.introLine ? { introLine: blueprint.introLine } : {}),
    ...(blueprint.victoryLine ? { victoryLine: blueprint.victoryLine } : {}),
    genre: blueprint.genre,
    themeId: blueprint.themeId,
    accentColor: blueprint.accentColor,
    coverArt: blueprint.coverArt ?? null,
    controlsHint: blueprint.controlsHint,
    difficulty: blueprint.difficulty,
    palette: blueprint.palette,
    hero: tunedHero,
    level: builtLevels[0],
    levels: builtLevels,
    blueprint: { ...blueprint, levels: sanitizedLevelsBp, seed },
  };
}
