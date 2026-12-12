import {
  SHOOTER_DROP_KINDS,
  SHOOTER_WAVE_PATTERNS,
  type BiomeType,
  type EnemySpriteId,
  type GameDefinition,
  type ProjectileKind,
  type ShooterBlueprint,
  type ShooterBossAttackPattern,
  type ShooterDropKind,
  type ShooterWaveDef,
  type ShooterWavePattern,
  type ShooterWeaponStyle,
} from "@kids-game/shared";
import { diffMult, generateFreshSeed, mulberry32 } from "./common.js";

function resolveShooterWeaponStyle(
  explicit: ShooterWeaponStyle | undefined,
  projectileKind: ProjectileKind,
  rng: () => number
): ShooterWeaponStyle {
  if (explicit) return explicit;
  if (projectileKind === "fireball" || projectileKind === "snowball") return "heavy";
  if (projectileKind === "laser") return rng() < 0.5 ? "twin" : "rapid";
  const r = rng();
  if (r < 0.34) return "twin";
  if (r < 0.62) return "heavy";
  return "rapid";
}

function defaultBossAttackForBiome(biome: BiomeType): ShooterBossAttackPattern {
  switch (biome) {
    case "forest":
    case "desert":
      return "aimed";
    case "sky":
    case "snow":
    case "underwater":
      return "rain";
    case "lava":
      return "burst";
    case "space":
    case "castle":
    default:
      return "spread";
  }
}

const BIOME_ALT_ENEMIES: Record<BiomeType, EnemySpriteId[]> = {
  space: ["ufo", "meteor", "alien", "shark_bot"],
  sky: ["bat", "bee", "ghost", "ufo"],
  forest: ["slime", "bee", "spider", "bat"],
  castle: ["skeleton", "ghost", "bat", "golem"],
  lava: ["dragon", "golem", "meteor", "spider"],
  snow: ["ghost", "slime", "bat", "golem"],
  desert: ["spider", "golem", "crab", "skeleton"],
  underwater: ["shark_bot", "crab", "slime", "ghost"],
};

/**
 * Deterministically builds a balanced Radiant-lite GameDefinition from a ShooterBlueprint.
 */
export function buildShooterFromBlueprint(bp: ShooterBlueprint): GameDefinition {
  const seed = bp.seed ?? generateFreshSeed();
  const rng = mulberry32(seed);
  const mult = diffMult(bp.difficulty);

  const rawWaves = bp.waves.slice(0, 7);
  while (rawWaves.length < 5) {
    const idx = rawWaves.length;
    rawWaves.push({
      pattern: SHOOTER_WAVE_PATTERNS[idx % SHOOTER_WAVE_PATTERNS.length],
      enemySprite: bp.waves[idx % bp.waves.length]?.enemySprite ?? "ufo",
      count: Math.min(8, 4 + Math.floor(idx / 2)),
      speed: Math.min(54, Math.round(30 + idx * 3)),
      fireRate: Math.min(1.2, 0.35 + idx * 0.1),
      drop: idx % 2 === 0 ? SHOOTER_DROP_KINDS[idx % SHOOTER_DROP_KINDS.length] : undefined,
    });
  }

  // Ensure varied wave patterns (no consecutive duplicates and >= 4 distinct patterns)
  const usedPatterns = new Set<ShooterWavePattern>();
  const usedDrops = new Set<ShooterDropKind>();
  const waves: ShooterWaveDef[] = [];
  for (let idx = 0; idx < rawWaves.length; idx += 1) {
    const w = rawWaves[idx];
    let pattern: ShooterWavePattern = w.pattern;
    const prevPattern = idx > 0 ? waves[idx - 1].pattern : undefined;
    if (idx > 0 && pattern === prevPattern) {
      const unused = SHOOTER_WAVE_PATTERNS.filter(
        (p) => p !== prevPattern && !usedPatterns.has(p)
      );
      const pool =
        unused.length > 0
          ? unused
          : SHOOTER_WAVE_PATTERNS.filter((p) => p !== prevPattern);
      pattern = pool[Math.floor(rng() * pool.length)];
    }
    usedPatterns.add(pattern);

    const drop = w.drop;
    if (drop) usedDrops.add(drop);
    const speedScale = mult * (1 + idx * 0.04);

    waves.push({
      pattern,
      enemySprite: w.enemySprite,
      count: Math.max(3, Math.min(9, w.count)),
      speed: Math.max(18, Math.min(60, Math.round(w.speed * speedScale))),
      fireRate: Math.max(0, Math.min(2.0, Number((w.fireRate * mult).toFixed(2)))),
      ...(drop ? { drop } : {}),
    });
  }

  // Guarantee at least 4 distinct formations across a 5-7 wave run
  const targetUnique = Math.min(4, waves.length);
  for (let i = 1; i < waves.length && usedPatterns.size < targetUnique; i += 1) {
    const cur = waves[i].pattern;
    const firstSeen = waves.findIndex((w) => w.pattern === cur);
    if (firstSeen < i) {
      const prev = waves[i - 1].pattern;
      const next = i + 1 < waves.length ? waves[i + 1].pattern : undefined;
      const candidates = SHOOTER_WAVE_PATTERNS.filter(
        (p) => !usedPatterns.has(p) && p !== prev && p !== next
      );
      const fallback = SHOOTER_WAVE_PATTERNS.filter(
        (p) => !usedPatterns.has(p)
      );
      const pool = candidates.length > 0 ? candidates : fallback;
      if (pool.length > 0) {
        const picked = pool[Math.floor(rng() * pool.length)];
        waves[i] = { ...waves[i], pattern: picked };
        usedPatterns.add(picked);
      }
    }
  }

  // If LLM picked the exact same enemy sprite for every wave, diversify 1-2 middle waves
  const uniqueSprites = new Set(waves.map((w) => w.enemySprite));
  if (uniqueSprites.size === 1 && waves.length >= 4) {
    const onlySprite = waves[0].enemySprite;
    const altPool = (BIOME_ALT_ENEMIES[bp.biome] ?? BIOME_ALT_ENEMIES.space).filter(
      (s) => s !== onlySprite
    );
    if (altPool.length > 0) {
      waves[1] = {
        ...waves[1],
        enemySprite: altPool[Math.floor(rng() * altPool.length)],
      };
      if (waves.length >= 5 && altPool.length > 1) {
        const secondCandidates = altPool.filter(
          (s) => s !== waves[1].enemySprite
        );
        waves[3] = {
          ...waves[3],
          enemySprite:
            secondCandidates[Math.floor(rng() * secondCandidates.length)],
        };
      }
    }
  }

  // Guarantee core drops appear at least once if omitted by the LLM
  for (let i = 0; i < SHOOTER_DROP_KINDS.length; i += 1) {
    const kind = SHOOTER_DROP_KINDS[i];
    if (!usedDrops.has(kind)) {
      const slot = waves.findIndex((w, idx) => idx > 0 && !w.drop);
      const targetIdx = slot >= 0 ? slot : Math.min(i * 2, waves.length - 1);
      waves[targetIdx] = { ...waves[targetIdx], drop: kind };
      usedDrops.add(kind);
    }
  }

  const bossHp = Math.max(
    6,
    Math.min(20, Math.round(bp.boss.hp * (bp.difficulty === "easy" ? 0.85 : bp.difficulty === "hard" ? 1.2 : 1)))
  );
  const weaponStyle = resolveShooterWeaponStyle(bp.weaponStyle, bp.projectileKind, rng);

  return {
    mode: "shooter",
    subgenre: "classic",
    title: bp.title,
    summary: bp.summary,
    ...(bp.introLine ? { introLine: bp.introLine } : {}),
    ...(bp.victoryLine ? { victoryLine: bp.victoryLine } : {}),
    genre: bp.genre,
    themeId: bp.themeId,
    accentColor: bp.accentColor,
    coverArt: bp.coverArt ?? null,
    controlsHint: bp.controlsHint,
    difficulty: bp.difficulty,
    palette: bp.palette,
    hero: {
      ...bp.hero,
      action: "shoot",
      projectileKind: bp.hero.projectileKind ?? bp.projectileKind,
    },
    shooter: {
      biome: bp.biome,
      weather: bp.weather,
      ...(bp.visualStyle ? { visualStyle: bp.visualStyle } : {}),
      projectileKind: bp.projectileKind,
      weaponStyle,
      bulletSpeed: Math.max(45, Math.min(95, Math.round(70 * mult))),
      waves,
      boss: {
        ...bp.boss,
        hp: bossHp,
        speed: Math.max(18, Math.min(52, Math.round(bp.boss.speed * mult))),
        fireRate: Math.max(0.4, Math.min(2.0, Number((bp.boss.fireRate * mult).toFixed(2)))),
        attackPattern:
          bp.boss.attackPattern ?? defaultBossAttackForBiome(bp.biome),
      },
    },
    shooterBlueprint: { ...bp, weaponStyle, seed },
  };
}
