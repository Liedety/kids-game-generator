import {
  normalizeCustomSpriteHalf,
  SHOOTER_BOSS_ATTACK_PATTERNS,
  SHOOTER_WAVE_PATTERNS,
  stripEmojis,
  type GameDefinition,
  type HeroDef,
  type ShooterDef,
  type ShooterWaveDef,
} from "@kids-game/shared";
import { clampText, sanitizeRussianStoryLine } from "./builders/common.js";

function cleanText(raw: string): string {
  return stripEmojis(raw);
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function sanitizeStoryLine(raw?: string): string | undefined {
  return sanitizeRussianStoryLine(raw);
}

function makeDefaultWaves(): ShooterWaveDef[] {
  return [
    { pattern: "wedge", enemySprite: "ufo", count: 5, speed: 30, fireRate: 0.35, drop: "spread" },
    { pattern: "sine", enemySprite: "meteor", count: 5, speed: 34, fireRate: 0.3 },
    { pattern: "dive", enemySprite: "alien", count: 5, speed: 36, fireRate: 0.45, drop: "freeze" },
    { pattern: "wedge", enemySprite: "ufo", count: 6, speed: 36, fireRate: 0.5, drop: "heart" },
    { pattern: "sine", enemySprite: "alien", count: 6, speed: 38, fireRate: 0.55 },
  ];
}

/**
 * Validates and clamps a Radiant-lite shooter definition so waves and boss are fair and emoji-free.
 */
export function validateAndSanitizeShooterGame(
  definition: GameDefinition
): GameDefinition {
  const validCustomHalf = normalizeCustomSpriteHalf(definition.hero.customSpriteHalf);
  const cleanHero: HeroDef = {
    ...definition.hero,
    name: clampText(definition.hero.name, 2, 40, "Пилот"),
    action: "shoot",
  };
  if (validCustomHalf) {
    cleanHero.customSpriteHalf = validCustomHalf;
  } else {
    delete cleanHero.customSpriteHalf;
  }

  const rawShooter: ShooterDef = definition.shooter ?? {
    biome: "space",
    weather: "stars",
    projectileKind: cleanHero.projectileKind ?? "laser",
    bulletSpeed: 72,
    waves: makeDefaultWaves(),
    boss: {
      name: "Командир",
      sprite: "ufo",
      hp: 12,
      speed: 30,
      fireRate: 0.9,
    },
  };

  const waves: ShooterWaveDef[] = rawShooter.waves.slice(0, 7).map((w, idx) => ({
    ...w,
    pattern: SHOOTER_WAVE_PATTERNS.includes(w.pattern)
      ? w.pattern
      : SHOOTER_WAVE_PATTERNS[idx % SHOOTER_WAVE_PATTERNS.length],
    count: Math.round(clamp(w.count, 3, 9)),
    speed: clamp(w.speed, 18, 60),
    fireRate: clamp(w.fireRate, 0, 2.0),
  }));
  while (waves.length < 5) {
    waves.push(makeDefaultWaves()[waves.length % 5]);
  }

  const cleanShooter: ShooterDef = {
    ...rawShooter,
    bulletSpeed: clamp(rawShooter.bulletSpeed, 45, 95),
    waves,
    boss: {
      ...rawShooter.boss,
      name: clampText(rawShooter.boss.name, 2, 40, "Командир"),
      hp: Math.round(clamp(rawShooter.boss.hp, 6, 20)),
      speed: clamp(rawShooter.boss.speed, 18, 52),
      fireRate: clamp(rawShooter.boss.fireRate, 0.4, 2.0),
      attackPattern:
        rawShooter.boss.attackPattern &&
        SHOOTER_BOSS_ATTACK_PATTERNS.includes(rawShooter.boss.attackPattern)
          ? rawShooter.boss.attackPattern
          : "spread",
    },
  };

  const cleanIntroLine = sanitizeStoryLine(definition.introLine);
  const cleanVictoryLine = sanitizeStoryLine(definition.victoryLine);

  const out: GameDefinition = {
    ...definition,
    mode: "shooter",
    title: clampText(definition.title, 2, 80, "Космический шутер"),
    summary: clampText(definition.summary, 4, 220, "Аркадный волновой шутер"),
    genre: clampText(definition.genre, 2, 32, "Шутер"),
    themeId: clampText(definition.themeId, 2, 40, "space"),
    controlsHint: clampText(
      definition.controlsHint,
      3,
      160,
      "Влево/Вправо — манёвр, A — огонь, B — уворот"
    ),
    hero: cleanHero,
    shooter: cleanShooter,
  };

  delete out.level;
  delete out.levels;
  delete out.blueprint;
  delete out.puzzle;
  delete out.puzzleBlueprint;
  delete out.free;
  delete out.freeBlueprint;

  if (cleanIntroLine) out.introLine = cleanIntroLine;
  else delete out.introLine;
  if (cleanVictoryLine) out.victoryLine = cleanVictoryLine;
  else delete out.victoryLine;

  return out;
}
