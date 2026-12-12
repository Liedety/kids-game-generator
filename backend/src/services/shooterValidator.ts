import {
  normalizeCustomSpriteHalf,
  SHOOTER_BOSS_ATTACK_PATTERNS,
  SHOOTER_WAVE_PATTERNS,
  type GameDefinition,
  type HeroDef,
  type ShooterDef,
  type ShooterWaveDef,
} from "@kids-game/shared";

const EMOJI_REGEX =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu;

function cleanText(raw: string): string {
  return raw.replace(EMOJI_REGEX, "").replace(/[ \t]{2,}/g, " ").trim();
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function sanitizeStoryLine(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = cleanText(raw).slice(0, 110).trim();
  return cleaned.length >= 4 ? cleaned : undefined;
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
    name: cleanText(definition.hero.name) || "Пилот",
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
      name: cleanText(rawShooter.boss.name) || "Командир",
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
    title: cleanText(definition.title) || "Космический шутер",
    summary: cleanText(definition.summary) || "Аркадный волновой шутер",
    genre: cleanText(definition.genre) || "Шутер",
    themeId: definition.themeId.trim() || "space",
    controlsHint:
      cleanText(definition.controlsHint) ||
      "Влево/Вправо — манёвр, A — огонь, B — уворот",
    hero: cleanHero,
    shooter: cleanShooter,
  };

  if (cleanIntroLine) out.introLine = cleanIntroLine;
  else delete out.introLine;
  if (cleanVictoryLine) out.victoryLine = cleanVictoryLine;
  else delete out.victoryLine;

  return out;
}
