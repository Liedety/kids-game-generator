import {
  HORIZONTAL_BLOCK_TYPES,
  VERTICAL_BLOCK_TYPES,
  type BossDef,
  type CheckpointDef,
  type CoinDef,
  type Difficulty,
  type EnemyDef,
  type GameDefinition,
  type HorizontalBlockType,
  type KeyDef,
  type LevelBlueprint,
  type LevelDef,
  type PlatformerBlueprint,
  type PlatformTile,
  type PowerUpDef,
  type SwitchDef,
  type VerticalBlockType,
} from "@kids-game/shared";

const LOW_Y = 114;
const HIGH_Y = 86;
const LEVEL_H = 144;
const GROUND_H = 16;
const PLAT_H = 7;

const HORIZ_SET = new Set<string>(HORIZONTAL_BLOCK_TYPES);
const VERT_SET = new Set<string>(VERTICAL_BLOCK_TYPES);

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function diffSpeedMult(difficulty: Difficulty): number {
  if (difficulty === "easy") return 0.85;
  if (difficulty === "hard") return 1.2;
  return 1.0;
}

function normalizeHorizontalBlocks(
  rawBlocks: string[],
  isFinalLevel: boolean,
  rng: () => number
): HorizontalBlockType[] {
  const middleCandidates: HorizontalBlockType[] = [
    "gap",
    "stairs",
    "bridge_chasm",
    "key_high",
    "hazard_moving",
    "bounce",
  ];

  const middle: HorizontalBlockType[] = [];
  for (const b of rawBlocks) {
    if (b === "start" || b === "goal" || b === "boss_goal") continue;
    if (HORIZ_SET.has(b)) {
      middle.push(b as HorizontalBlockType);
    } else {
      middle.push(middleCandidates[Math.floor(rng() * middleCandidates.length)]);
    }
  }

  while (middle.length < 3) {
    middle.push(middleCandidates[Math.floor(rng() * middleCandidates.length)]);
  }
  const trimmedMiddle = middle.slice(0, 6);
  const endBlock: HorizontalBlockType = isFinalLevel ? "boss_goal" : "goal";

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
  rng: () => number
): LevelDef {
  const isFinal = levelIndex === totalLevels - 1;
  const blocks = normalizeHorizontalBlocks(bp.blocks, isFinal, rng);
  const spdMult = diffSpeedMult(difficulty);

  const platforms: PlatformTile[] = [];
  const enemies: EnemyDef[] = [];
  const coins: CoinDef[] = [];
  const checkpoints: CheckpointDef[] = [];
  const keys: KeyDef[] = [];
  const switches: SwitchDef[] = [];
  const powerUps: PowerUpDef[] = [];
  let boss: BossDef | undefined;

  let cursorX = 0;
  let spawn = { x: 18, y: LOW_Y - 10 };
  let goal = { x: 420, y: LOW_Y - 10, sprite: bp.goalSprite };
  let powerUpPlaced = false;

  const tryPlacePowerUp = (x: number, y: number) => {
    if (!powerUpPlaced && bp.powerUp && powerUps.length < 4) {
      powerUps.push({ x: Math.round(x), y: Math.round(y), kind: bp.powerUp });
      powerUpPlaced = true;
    }
  };

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];

    if (block === "start") {
      const w = 90;
      platforms.push({ x: cursorX, y: LOW_Y, w, h: GROUND_H, kind: "solid" });
      spawn = { x: cursorX + 18, y: LOW_Y - 10 };
      coins.push(
        { x: cursorX + 46, y: LOW_Y - 10 },
        { x: cursorX + 60, y: LOW_Y - 10 },
        { x: cursorX + 74, y: LOW_Y - 10 }
      );
      if (!isFinal && bp.powerUp && rng() < 0.4) {
        tryPlacePowerUp(cursorX + 68, LOW_Y - 12);
      }
      cursorX += w + 24;
      continue;
    }

    if (block === "gap") {
      const leftW = 46;
      const gapW = 30;
      const rightW = 54;
      platforms.push({ x: cursorX, y: LOW_Y, w: leftW, h: GROUND_H, kind: "solid" });
      const rightX = cursorX + leftW + gapW;
      platforms.push({ x: rightX, y: LOW_Y, w: rightW, h: GROUND_H, kind: "solid" });

      addCoinArc(coins, cursorX + leftW - 4, rightX + 6, LOW_Y - 10, 18, 3);
      enemies.push({
        x: rightX + 26,
        y: LOW_Y - 8,
        sprite: bp.enemySprite,
        behavior: "patrol",
        speed: Math.round(28 * spdMult),
        range: 14,
        stompable: true,
      });
      cursorX = rightX + rightW + 24;
      continue;
    }

    if (block === "stairs") {
      const step1X = cursorX;
      const step2X = cursorX + 48;
      const step3X = cursorX + 96;
      const landX = cursorX + 146;

      platforms.push({ x: step1X, y: LOW_Y, w: 40, h: GROUND_H, kind: "solid" });
      platforms.push({ x: step2X, y: LOW_Y - 18, w: 40, h: PLAT_H, kind: "solid" });
      platforms.push({ x: step3X, y: HIGH_Y, w: 44, h: PLAT_H, kind: "solid" });
      platforms.push({ x: landX, y: LOW_Y, w: 50, h: GROUND_H, kind: "solid" });

      coins.push(
        { x: step2X + 20, y: LOW_Y - 28 },
        { x: step3X + 16, y: HIGH_Y - 10 },
        { x: step3X + 30, y: HIGH_Y - 10 }
      );
      enemies.push({
        x: step3X + 22,
        y: HIGH_Y - 8,
        sprite: bp.enemySprite,
        behavior: "patrol",
        speed: Math.round(24 * spdMult),
        range: 12,
        stompable: true,
      });
      if (checkpoints.length < 4) {
        checkpoints.push({ x: landX + 24, y: LOW_Y - 8 });
      }
      cursorX = landX + 50 + 24;
      continue;
    }

    if (block === "bridge_chasm") {
      // True chasm: NO ground underneath bridge area
      const leftW = 50;
      const chasmW = 64;
      const rightW = 48;
      const rightX = cursorX + leftW + chasmW;

      platforms.push({ x: cursorX, y: LOW_Y, w: leftW, h: GROUND_H, kind: "solid" });
      if (subgenre === "obby") {
        platforms.push({
          x: cursorX + leftW + 2,
          y: 136,
          w: chasmW - 4,
          h: 8,
          kind: "hazard",
        });
      }
      platforms.push({ x: rightX, y: LOW_Y, w: rightW, h: GROUND_H, kind: "solid" });

      switches.push({
        x: cursorX + 28,
        y: LOW_Y - 8,
        bridgeX: cursorX + leftW + 4,
        bridgeY: LOW_Y,
        bridgeW: chasmW - 8,
        color: accentColor,
      });
      addCoinArc(coins, cursorX + leftW + 8, rightX - 6, LOW_Y - 12, 6, 3);
      cursorX = rightX + rightW + 24;
      continue;
    }

    if (block === "key_high") {
      const baseW = 128;
      const stepX = cursorX + 18;
      const highX = cursorX + 56;

      platforms.push({ x: cursorX, y: LOW_Y, w: baseW, h: GROUND_H, kind: "solid" });
      platforms.push({ x: stepX, y: LOW_Y - 22, w: 32, h: PLAT_H, kind: "solid" });
      platforms.push({ x: highX, y: HIGH_Y - 10, w: 46, h: PLAT_H, kind: "solid" });

      if (keys.length < 4) {
        keys.push({ x: highX + 23, y: HIGH_Y - 20 });
      }
      coins.push(
        { x: highX + 12, y: HIGH_Y - 20 },
        { x: highX + 34, y: HIGH_Y - 20 }
      );
      enemies.push({
        x: cursorX + 86,
        y: LOW_Y - 8,
        sprite: bp.enemySprite,
        behavior: "patrol",
        speed: Math.round(28 * spdMult),
        range: 20,
        stompable: true,
      });
      cursorX += baseW + 24;
      continue;
    }

    if (block === "hazard_moving") {
      const entryW = 46;
      const pitW = 86;
      const exitW = 46;
      const pitX = cursorX + entryW;
      const exitX = pitX + pitW;

      platforms.push({ x: cursorX, y: LOW_Y, w: entryW, h: GROUND_H, kind: "solid" });
      platforms.push({ x: pitX + 2, y: 132, w: pitW - 4, h: 12, kind: "hazard" });
      platforms.push({
        x: pitX + 14,
        y: LOW_Y - 4,
        w: 32,
        h: PLAT_H,
        kind: subgenre === "obby" ? "disappearing" : "moving",
        ...(subgenre === "obby"
          ? {}
          : { moveAxis: "x" as const, moveRange: 26, moveSpeed: Math.round(24 * spdMult) }),
      });
      platforms.push({
        x: pitX + 54,
        y: LOW_Y - 8,
        w: 28,
        h: PLAT_H,
        kind: "solid",
      });
      platforms.push({ x: exitX, y: LOW_Y, w: exitW, h: GROUND_H, kind: "solid" });

      if (checkpoints.length < 4) {
        checkpoints.push({ x: cursorX + 18, y: LOW_Y - 8 });
      }
      tryPlacePowerUp(cursorX + 32, LOW_Y - 12);
      coins.push(
        { x: pitX + 30, y: LOW_Y - 18 },
        { x: pitX + 68, y: LOW_Y - 20 }
      );
      cursorX = exitX + exitW + 24;
      continue;
    }

    if (block === "bounce") {
      const entryW = 40;
      const bounceX = cursorX + 44;
      const highX = cursorX + 82;
      const landX = cursorX + 136;

      const surfaceKind =
        bp.biome === "snow"
          ? "ice"
          : subgenre === "runner" || bp.biome === "space"
            ? "conveyor"
            : "solid";

      platforms.push({
        x: cursorX,
        y: LOW_Y,
        w: entryW,
        h: GROUND_H,
        kind: surfaceKind,
        ...(surfaceKind === "conveyor" ? { conveyorSpeed: 28 } : {}),
      });
      platforms.push({
        x: bounceX,
        y: LOW_Y,
        w: 28,
        h: 8,
        kind: "bounce",
        bounceForce: 215,
      });
      platforms.push({ x: highX, y: HIGH_Y - 12, w: 46, h: PLAT_H, kind: "solid" });
      platforms.push({ x: landX, y: LOW_Y, w: 44, h: GROUND_H, kind: "solid" });

      addCoinArc(coins, highX + 8, highX + 38, HIGH_Y - 22, 6, 3);
      tryPlacePowerUp(highX + 23, HIGH_Y - 22);
      cursorX = landX + 44 + 24;
      continue;
    }

    if (block === "boss_goal" && isFinal) {
      const arenaW = 156;
      platforms.push({ x: cursorX, y: LOW_Y, w: arenaW, h: GROUND_H, kind: "solid" });
      // Elevated side platforms for dodging & stomping
      platforms.push({ x: cursorX + 18, y: HIGH_Y, w: 38, h: PLAT_H, kind: "solid" });
      platforms.push({ x: cursorX + 94, y: HIGH_Y, w: 38, h: PLAT_H, kind: "solid" });

      tryPlacePowerUp(cursorX + 14, LOW_Y - 12);
      coins.push(
        { x: cursorX + 37, y: HIGH_Y - 10 },
        { x: cursorX + 113, y: HIGH_Y - 10 }
      );
      boss = {
        x: cursorX + 74,
        y: LOW_Y - 16,
        sprite: bp.bossSprite ?? bp.enemySprite,
        hp: bp.bossHp ?? (difficulty === "hard" ? 5 : 4),
        pattern: bp.bossPattern ?? "hop",
        speed: Math.round(30 * spdMult),
        range: 34,
      };
      goal = { x: cursorX + arenaW - 22, y: LOW_Y - 10, sprite: bp.goalSprite };
      cursorX += arenaW + 12;
      continue;
    }

    // Default / "goal"
    const goalW = 76;
    platforms.push({ x: cursorX, y: LOW_Y, w: goalW, h: GROUND_H, kind: "solid" });
    coins.push(
      { x: cursorX + 20, y: LOW_Y - 10 },
      { x: cursorX + 34, y: LOW_Y - 10 }
    );
    goal = { x: cursorX + goalW - 22, y: LOW_Y - 10, sprite: bp.goalSprite };
    cursorX += goalW + 12;
  }

  return {
    name: bp.name,
    biome: bp.biome,
    weather: bp.weather,
    palette: bp.palette,
    width: Math.max(360, Math.min(1380, cursorX)),
    height: LEVEL_H,
    spawn,
    goal,
    itemSprite: bp.itemSprite,
    platforms: platforms.slice(0, 60),
    enemies: enemies.slice(0, 20),
    coins: coins.slice(0, 40),
    checkpoints: checkpoints.slice(0, 12),
    teleports: [],
    keys: keys.length > 0 ? keys.slice(0, 6) : undefined,
    switches: switches.length > 0 ? switches.slice(0, 6) : undefined,
    powerUps: powerUps.length > 0 ? powerUps.slice(0, 8) : undefined,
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
      platforms.push({ x: 0, y: cursorY, w: 160, h: 20, kind: "solid" });
      platforms.push({ x: 64, y: cursorY - 26, w: 52, h: PLAT_H, kind: "solid" });
      platforms.push({ x: 20, y: cursorY - 52, w: 50, h: PLAT_H, kind: "solid" });
      coins.push(
        { x: 90, y: cursorY - 36 },
        { x: 45, y: cursorY - 62 }
      );
      cursorY -= 52;
      continue;
    }

    if (block === "v_climb") {
      const y1 = cursorY - 26;
      const y2 = cursorY - 52;
      platforms.push({ x: 86, y: y1, w: 52, h: PLAT_H, kind: "solid" });
      platforms.push({ x: 24, y: y2, w: 56, h: PLAT_H, kind: "solid" });
      coins.push({ x: 112, y: y1 - 10 }, { x: 52, y: y2 - 10 });
      if (i === 2 && !isFinal && keys.length < 2) {
        keys.push({ x: 112, y: y1 - 12 });
      } else {
        enemies.push({
          x: 52,
          y: y2 - 8,
          sprite: bp.enemySprite,
          behavior: "patrol",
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
      platforms.push({
        x: 60,
        y: yPad,
        w: 42,
        h: 8,
        kind: "bounce",
        bounceForce: 225,
      });
      platforms.push({ x: 26, y: yLand, w: 54, h: PLAT_H, kind: "solid" });
      coins.push(
        { x: 81, y: yPad - 16 },
        { x: 81, y: yPad - 28 },
        { x: 53, y: yLand - 10 }
      );
      if (!powerUpPlaced && bp.powerUp) {
        powerUps.push({ x: 40, y: yLand - 12, kind: bp.powerUp });
        powerUpPlaced = true;
      }
      checkpoints.push({ x: 64, y: yLand - 8 });
      cursorY = yLand;
      continue;
    }

    // v_boss_top
    const topY = Math.max(36, cursorY - 28);
    platforms.push({ x: 12, y: topY, w: 136, h: 10, kind: "solid" });
    if (isFinal) {
      if (!powerUpPlaced && bp.powerUp) {
        powerUps.push({ x: 24, y: topY - 12, kind: bp.powerUp });
        powerUpPlaced = true;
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
    palette: bp.palette,
    width: 160,
    height: totalHeight,
    spawn,
    goal,
    itemSprite: bp.itemSprite,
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
          rng
        )
  );

  return {
    mode: "platformer",
    subgenre: blueprint.subgenre,
    title: blueprint.title,
    summary: blueprint.summary,
    genre: blueprint.genre,
    themeId: blueprint.themeId,
    accentColor: blueprint.accentColor,
    coverArt: blueprint.coverArt ?? null,
    controlsHint: blueprint.controlsHint,
    difficulty: blueprint.difficulty,
    palette: blueprint.palette,
    hero: blueprint.hero,
    level: builtLevels[0],
    levels: builtLevels,
    blueprint: { ...blueprint, seed },
  };
}
