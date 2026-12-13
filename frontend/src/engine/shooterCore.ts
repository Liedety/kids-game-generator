import {
  expandCustomSpriteHalf,
  normalizeCustomSpriteHalf,
  resolveVisualStyle,
  type BiomeType,
  type GameDefinition,
  type ProjectileKind,
  type ShooterBossAttackPattern,
  type ShooterDef,
  type ShooterDropKind,
  type ShooterWavePattern,
  type WorldPalette,
} from "@kids-game/shared";
import { deriveVisualPalette, shadeHex, type VisualPalette } from "./paletteShade.ts";
import {
  createDeathEffect,
  renderDeathEffects16Bit,
  stepDeathEffects,
  type DeathEffect,
} from "./deathEffects.ts";
import {
  createParticlePool,
  emitSlideTrail16Bit,
  emitSparkBurst16Bit,
  emitStarBurst16Bit,
  renderParticles16Bit,
  stepParticles16Bit,
  type PixelParticle,
} from "./pixelParticles16Bit.ts";
import { renderPixelGlow16Bit, renderWeather16Bit } from "./pixelRenderer16Bit.ts";
import {
  detectMatrixHeadRow,
  drawPixelSprite16Bit,
  ENEMY_MATRICES,
  getBossMatrix24,
  HERO_HEAD_Y_OFFSET,
  HERO_MATRICES,
  PROJECTILE_MATRICES,
  renderHeroWithGear16Bit,
  shouldSpriteBlink,
} from "./pixelSprites.ts";
import type { RetroSfxKind } from "./retroAudio.ts";
import {
  renderStoryIntroCard16Bit,
  stepStoryIntroCard,
} from "./storyIntroCard.ts";
import { renderVictoryScreen16Bit } from "./victoryScreen.ts";

export const SHOOTER_VIEW_W = 160;
export const SHOOTER_VIEW_H = 120;
export const SHOOTER_RENDER_SCALE = 4;
const HERO_Y = 98;
const HERO_HIT_W = 8;
const HERO_HIT_H = 8;
const MAX_HP = 3;
const WAVE_DELAY_SEC = 1.2;

const HUD_HEART_MATRIX = [
  ".##.##..",
  "#######.",
  "#######.",
  ".#####..",
  "..###...",
  "...#....",
];

export interface ShooterInput {
  left: boolean;
  right: boolean;
  fireHeld: boolean;
  firePressed: boolean;
  dashPressed: boolean;
}

export interface ShooterEnemy {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  phase: number;
  pattern: ShooterWavePattern;
  sprite: ShooterDef["waves"][number]["enemySprite"];
  speed: number;
  fireRate: number;
  fireTimer: number;
  alive: boolean;
  hp: number;
  maxHp: number;
  row: number;
  hitFlashT: number;
  recoilY: number;
  telegraphT: number;
  diving: boolean;
  diveT: number;
  diveStartX: number;
  diveStartY: number;
  diveTargetX: number;
  leaderDrop?: ShooterDropKind;
}

export interface ShooterBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromPlayer: boolean;
  life: number;
  damage?: number;
  heavy?: boolean;
  trail?: Array<{ x: number; y: number }>;
}

export interface ShooterDrop {
  x: number;
  y: number;
  vy: number;
  kind: ShooterDropKind;
  got: boolean;
}

export interface ShooterSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface ShooterBossState {
  name: string;
  sprite: ShooterDef["boss"]["sprite"];
  x: number;
  y: number;
  dir: 1 | -1;
  hp: number;
  maxHp: number;
  speed: number;
  fireRate: number;
  fireTimer: number;
  attackPattern: ShooterBossAttackPattern;
  hitFlashT: number;
  alive: boolean;
}

export interface ShooterSimState {
  px: number;
  py: number;
  dir: 1 | -1;
  hp: number;
  maxHp: number;
  hitsTaken: number;
  invulnT: number;
  dashT: number;
  dashCooldownT: number;
  dashDir: 1 | -1;
  fireCooldownT: number;
  muzzleFlashT: number;
  spreadT: number;
  freezeT: number;
  diveTimer: number;
  bgScroll: number;
  waveIndex: number;
  totalWaves: number;
  inBoss: boolean;
  waveBannerT: number;
  waveDelayT: number;
  pendingBoss: boolean;
  enemies: ShooterEnemy[];
  boss: ShooterBossState | null;
  bullets: ShooterBullet[];
  drops: ShooterDrop[];
  sparks: ShooterSpark[];
  particles: PixelParticle[];
  deathEffects: DeathEffect[];
  hitstopT: number;
  bufferedFire: boolean;
  bufferedDash: boolean;
  heroRecoilY: number;
  bossGhostHp: number;
  score: number;
  enemiesDefeated: number;
  totalWaveEnemies: number;
  elapsed: number;
  winElapsed: number;
  won: boolean;
  gameOverT: number;
  gameOverElapsed: number;
  introCardActive: boolean;
  introCardElapsed: number;
  toastText: string;
  toastT: number;
  animTime: number;
  shakeT: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function getShooterDef(def: GameDefinition): ShooterDef {
  return (
    def.shooter ?? {
      biome: "space",
      weather: "stars",
      projectileKind: def.hero.projectileKind ?? "laser",
      bulletSpeed: 72,
      waves: [
        { pattern: "wedge", enemySprite: "ufo", count: 5, speed: 30, fireRate: 0.35, drop: "spread" },
        { pattern: "sine", enemySprite: "meteor", count: 5, speed: 34, fireRate: 0.3 },
        { pattern: "dive", enemySprite: "alien", count: 5, speed: 36, fireRate: 0.45, drop: "freeze" },
        { pattern: "wedge", enemySprite: "ufo", count: 6, speed: 36, fireRate: 0.5, drop: "heart" },
        { pattern: "sine", enemySprite: "alien", count: 6, speed: 38, fireRate: 0.55 },
      ],
      boss: {
        name: "Командир",
        sprite: "ufo",
        hp: 12,
        speed: 30,
        fireRate: 0.9,
      },
    }
  );
}

function spawnBurst(
  state: ShooterSimState,
  x: number,
  y: number,
  color: string,
  count = 6
): void {
  for (let i = 0; i < count; i += 1) {
    const ang = (Math.PI * 2 * i) / count;
    const spd = 24 + (i % 3) * 14;
    state.sparks.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 0.28,
      color,
    });
  }
}

function spawnWave(state: ShooterSimState, shooter: ShooterDef, waveIdx: number): void {
  const wave = shooter.waves[waveIdx];
  state.inBoss = false;
  state.boss = null;
  state.enemies = [];
  state.bullets = [];
  state.waveBannerT = 1.4;
  state.diveTimer = 4.2;

  // Radiant-style formations: wedge / sine / dive / diamond / pincer / wall
  const positions: Array<{ baseX: number; baseY: number; row: number; isLeader: boolean; isFront: boolean }> = [];

  if (wave.pattern === "diamond") {
    const rowCounts = waveIdx >= 2 ? [1, 3, 5, 3, 1] : [1, 3, 5, 1];
    const startY = rowCounts.length === 5 ? 10 : 14;
    const stepY = 12;
    const leaderRow = Math.floor(rowCounts.length / 2);
    rowCounts.forEach((cnt, r) => {
      const span = Math.min(112, (cnt - 1) * 24);
      const sx = (SHOOTER_VIEW_W - span) / 2 - 4;
      const dx = cnt > 1 ? span / (cnt - 1) : 0;
      const isFront = r === rowCounts.length - 1;
      for (let c = 0; c < cnt; c += 1) {
        positions.push({
          baseX: sx + c * dx,
          baseY: startY + r * stepY,
          row: r,
          isLeader: r === leaderRow && c === Math.floor(cnt / 2),
          isFront,
        });
      }
    });
  } else if (wave.pattern === "pincer") {
    const rows = waveIdx >= 2 ? 3 : 2;
    const perSide = 2;
    const startY = 16;
    const stepY = 16;
    const leftXs = [16, 40];
    const rightXs = [108, 132];
    for (let r = 0; r < rows; r += 1) {
      const isFront = r === rows - 1;
      for (let s = 0; s < perSide; s += 1) {
        positions.push({
          baseX: leftXs[s],
          baseY: startY + r * stepY,
          row: r,
          isLeader: r === 0 && s === 1,
          isFront,
        });
        positions.push({
          baseX: rightXs[s],
          baseY: startY + r * stepY,
          row: r,
          isLeader: false,
          isFront,
        });
      }
    }
  } else if (wave.pattern === "wall") {
    const rows = 2;
    const cols = 6;
    const formW = 126;
    const startX = (SHOOTER_VIEW_W - formW) / 2 - 3;
    const stepX = formW / (cols - 1);
    const startY = 18;
    const stepY = 17;
    for (let r = 0; r < rows; r += 1) {
      const isFront = r === rows - 1;
      for (let c = 0; c < cols; c += 1) {
        positions.push({
          baseX: startX + c * stepX,
          baseY: startY + r * stepY,
          row: r,
          isLeader: r === 0 && c === Math.floor(cols / 2),
          isFront,
        });
      }
    }
  } else {
    const rows = waveIdx >= 2 ? 3 : 2;
    const cols = Math.max(4, Math.min(5, Math.ceil(wave.count / 1.4)));
    const leaderRow = 0;
    const leaderCol = Math.floor(cols / 2);

    const formW = Math.min(116, cols * 24);
    const startX = (SHOOTER_VIEW_W - formW) / 2 + 4;
    const stepX = cols > 1 ? formW / (cols - 1) : 0;
    const startY = rows === 3 ? 16 : 20;
    const stepY = rows === 3 ? 16 : 18;

    for (let r = 0; r < rows; r += 1) {
      const isLeaderRow = r === leaderRow;
      const isFront = r === rows - 1;
      for (let c = 0; c < cols; c += 1) {
        const isLeader = isLeaderRow && c === leaderCol;
        const baseX = startX + c * stepX;
        const wedgeLift =
          wave.pattern === "wedge" ? Math.abs(c - leaderCol) * 3 : 0;
        positions.push({
          baseX,
          baseY: startY + r * stepY + wedgeLift,
          row: r,
          isLeader,
          isFront,
        });
      }
    }
  }

  const totalCount = positions.length;
  positions.forEach((pos, idx) => {
    let maxHp = 1;
    if (pos.isLeader) {
      maxHp = waveIdx >= 2 ? 3 : 2;
    } else if (!pos.isFront) {
      maxHp = waveIdx >= 3 ? 2 : 1;
    }

    state.enemies.push({
      x: pos.baseX,
      y: pos.baseY - 22 - pos.row * 8,
      baseX: pos.baseX,
      baseY: pos.baseY,
      phase: idx * 0.65 + pos.row * 0.4,
      pattern: wave.pattern,
      sprite: wave.enemySprite,
      speed: wave.speed,
      fireRate: pos.isFront ? wave.fireRate : wave.fireRate * 0.85,
      fireTimer: 1.6 + ((idx * 37) % 10) * 0.42,
      alive: true,
      hp: maxHp,
      maxHp,
      row: pos.row,
      hitFlashT: 0,
      recoilY: 0,
      telegraphT: 0,
      diving: false,
      diveT: 0,
      diveStartX: pos.baseX,
      diveStartY: pos.baseY,
      diveTargetX: pos.baseX,
      leaderDrop: pos.isLeader ? wave.drop : undefined,
    });
  });

  state.totalWaveEnemies = Math.max(state.totalWaveEnemies, state.enemiesDefeated + totalCount);
}

function spawnBoss(state: ShooterSimState, shooter: ShooterDef): void {
  state.inBoss = true;
  state.enemies = [];
  state.bullets = [];
  state.waveBannerT = 1.6;
  const bossHp = Math.max(8, shooter.boss.hp + 3);
  state.boss = {
    name: shooter.boss.name,
    sprite: shooter.boss.sprite,
    x: SHOOTER_VIEW_W / 2 - 12,
    y: 22,
    dir: 1,
    hp: bossHp,
    maxHp: bossHp,
    speed: shooter.boss.speed,
    fireRate: shooter.boss.fireRate,
    fireTimer: 1.0,
    attackPattern: shooter.boss.attackPattern ?? "spread",
    hitFlashT: 0,
    alive: true,
  };
  state.bossGhostHp = bossHp;
}

export function createShooterState(
  def: GameDefinition,
  options?: { showIntroCard?: boolean }
): ShooterSimState {
  const shooter = getShooterDef(def);
  const st: ShooterSimState = {
    px: SHOOTER_VIEW_W / 2 - 6,
    py: HERO_Y,
    dir: 1,
    hp: MAX_HP,
    maxHp: MAX_HP,
    hitsTaken: 0,
    invulnT: 0,
    dashT: 0,
    dashCooldownT: 0,
    dashDir: 1,
    fireCooldownT: 0,
    muzzleFlashT: 0,
    spreadT: 0,
    freezeT: 0,
    diveTimer: 1.8,
    bgScroll: 0,
    waveIndex: 0,
    totalWaves: shooter.waves.length,
    inBoss: false,
    waveBannerT: 0,
    waveDelayT: 0,
    pendingBoss: false,
    enemies: [],
    boss: null,
    bullets: [],
    drops: [],
    sparks: [],
    particles: createParticlePool(),
    deathEffects: [],
    hitstopT: 0,
    bufferedFire: false,
    bufferedDash: false,
    heroRecoilY: 0,
    bossGhostHp: 0,
    score: 0,
    enemiesDefeated: 0,
    totalWaveEnemies: shooter.waves.reduce((sum, w) => sum + w.count, 0),
    elapsed: 0,
    winElapsed: 0,
    won: false,
    gameOverT: 0,
    gameOverElapsed: 0,
    introCardActive: Boolean(options?.showIntroCard && def.introLine),
    introCardElapsed: 0,
    toastText: "",
    toastT: 0,
    animTime: 0,
    shakeT: 0,
  };
  spawnWave(st, shooter, 0);
  return st;
}

function handleHeroHit(
  state: ShooterSimState,
  shooter: ShooterDef,
  sfxOut: RetroSfxKind[]
): void {
  if (state.invulnT > 0 || state.dashT > 0) return;
  state.hp -= 1;
  state.hitsTaken += 1;
  state.shakeT = 0.18;
  state.invulnT = 1.05;
  spawnBurst(state, state.px + 6, state.py + 6, "#F87171", 7);
  sfxOut.push("hurt");

  if (state.hp <= 0) {
    state.hp = 0;
    state.gameOverT = 1.45;
    state.gameOverElapsed = 0;
    state.shakeT = 0.28;
    state.bullets = [];
    spawnBurst(state, state.px + 6, state.py + 6, "#F87171", 10);
    spawnBurst(state, state.px + 6, state.py + 6, "#FDE68A", 8);
  }
}

export function stepShooter(
  state: ShooterSimState,
  def: GameDefinition,
  input: ShooterInput,
  rawDt: number
): RetroSfxKind[] {
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const sfxOut: RetroSfxKind[] = [];
  const shooter = getShooterDef(def);

  if (state.won) {
    state.winElapsed += dt;
    state.animTime += dt;
    state.bgScroll += dt * 14;
    for (const sp of state.sparks) {
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
    }
    state.sparks = state.sparks.filter((sp) => sp.life > 0);
    state.deathEffects = stepDeathEffects(state.deathEffects, dt);
    return sfxOut;
  }

  if (state.gameOverT > 0) {
    state.gameOverElapsed += dt;
    state.gameOverT = Math.max(0, state.gameOverT - dt);
    state.animTime += dt;
    if (state.shakeT > 0) state.shakeT = Math.max(0, state.shakeT - dt);
    for (const sp of state.sparks) {
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
    }
    state.sparks = state.sparks.filter((sp) => sp.life > 0);
    state.deathEffects = stepDeathEffects(state.deathEffects, dt);

    const skipped =
      state.gameOverElapsed >= 0.55 && (input.firePressed || input.dashPressed);
    if (state.gameOverT <= 0 || skipped) {
      state.gameOverT = 0;
      state.gameOverElapsed = 0;
      state.hp = state.maxHp;
      state.px = SHOOTER_VIEW_W / 2 - 6;
      state.invulnT = 1.1;
      state.waveDelayT = 0;
      state.pendingBoss = false;
      state.toastText = state.inBoss ? "ПОВТОР БОССА" : "ПОВТОР ВОЛНЫ";
      state.toastT = 1.0;
      if (state.inBoss) {
        spawnBoss(state, shooter);
      } else {
        spawnWave(state, shooter, state.waveIndex);
      }
    }
    return sfxOut;
  }

  if (
    stepStoryIntroCard(
      state,
      dt,
      input.firePressed || input.dashPressed || input.left || input.right
    )
  ) {
    state.animTime += dt;
    state.bgScroll += dt * 18;
    return sfxOut;
  }

  // Always decay recoil, muzzle flash, boss ghost HP & step particles/deathEffects even during hitstop
  if (state.muzzleFlashT > 0) state.muzzleFlashT = Math.max(0, state.muzzleFlashT - dt);
  if (state.heroRecoilY > 0.05) {
    state.heroRecoilY *= Math.max(0, 1 - dt * 18);
  } else {
    state.heroRecoilY = 0;
  }
  if (state.boss && state.bossGhostHp > state.boss.hp) {
    const catchUpRate = 1 / 0.25; // 1 HP segment catches up over 250ms
    state.bossGhostHp = Math.max(state.boss.hp, state.bossGhostHp - catchUpRate * dt);
  } else if (state.boss && state.bossGhostHp < state.boss.hp) {
    state.bossGhostHp = state.boss.hp;
  }

  if (state.hitstopT > 0) {
    if (input.firePressed) state.bufferedFire = true;
    if (input.dashPressed) state.bufferedDash = true;
    state.hitstopT = Math.max(0, state.hitstopT - dt);
    state.particles = stepParticles16Bit(state.particles, dt);
    state.deathEffects = stepDeathEffects(state.deathEffects, dt);
    for (const sp of state.sparks) {
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
    }
    state.sparks = state.sparks.filter((sp) => sp.life > 0);
    return sfxOut;
  }

  const effectiveFirePressed = input.firePressed || state.bufferedFire;
  const effectiveDashPressed = input.dashPressed || state.bufferedDash;
  state.bufferedFire = false;
  state.bufferedDash = false;

  state.elapsed += dt;
  state.animTime += dt;
  if (state.invulnT > 0) state.invulnT = Math.max(0, state.invulnT - dt);
  if (state.dashT > 0) state.dashT = Math.max(0, state.dashT - dt);
  if (state.dashCooldownT > 0) state.dashCooldownT = Math.max(0, state.dashCooldownT - dt);
  if (state.fireCooldownT > 0) state.fireCooldownT = Math.max(0, state.fireCooldownT - dt);
  if (state.spreadT > 0) state.spreadT = Math.max(0, state.spreadT - dt);
  if (state.freezeT > 0) state.freezeT = Math.max(0, state.freezeT - dt);
  if (state.waveBannerT > 0) state.waveBannerT = Math.max(0, state.waveBannerT - dt);
  if (state.toastT > 0) state.toastT = Math.max(0, state.toastT - dt);
  if (state.shakeT > 0) state.shakeT = Math.max(0, state.shakeT - dt);

  const slowMult = state.freezeT > 0 ? 0.42 : 1;
  state.bgScroll += dt * 28 * slowMult;

  // 1. Player horizontal movement & dodge-dash
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (moveDir !== 0) {
    state.dir = moveDir > 0 ? 1 : -1;
  }

  if (effectiveDashPressed && state.dashCooldownT <= 0) {
    state.dashDir = moveDir !== 0 ? (moveDir > 0 ? 1 : -1) : state.dir;
    state.dashT = 0.18;
    state.dashCooldownT = 1.2;
    emitSlideTrail16Bit(state.particles, state.px + 6, state.py + 8, "#7DD3FC");
    spawnBurst(state, state.px + 6, state.py + 8, "#7DD3FC", 5);
    sfxOut.push("dash");
  }

  if (state.dashT > 0) {
    state.px = clamp(state.px + state.dashDir * 190 * dt, 4, SHOOTER_VIEW_W - 16);
  } else {
    state.px = clamp(state.px + moveDir * 94 * dt, 4, SHOOTER_VIEW_W - 16);
  }

  // 2. Autofire on hold or tap + muzzle flash (2 frames) & short recoil
  if ((input.fireHeld || effectiveFirePressed) && state.fireCooldownT <= 0) {
    const cx = state.px + 5;
    const cy = state.py - 2;
    const weaponStyle = shooter.weaponStyle ?? "rapid";
    const dmg = weaponStyle === "heavy" ? 2 : 1;
    if (state.spreadT > 0) {
      state.bullets.push(
        { x: cx, y: cy, vx: 0, vy: -145, fromPlayer: true, life: 1.4, damage: dmg, trail: [] },
        { x: cx, y: cy, vx: -34, vy: -138, fromPlayer: true, life: 1.4, damage: dmg, trail: [] },
        { x: cx, y: cy, vx: 34, vy: -138, fromPlayer: true, life: 1.4, damage: dmg, trail: [] }
      );
      state.heroRecoilY = 1.5;
      state.fireCooldownT = 0.2;
    } else if (weaponStyle === "twin") {
      state.bullets.push(
        { x: cx - 3, y: cy, vx: 0, vy: -148, fromPlayer: true, life: 1.4, damage: 1, trail: [] },
        { x: cx + 3, y: cy, vx: 0, vy: -148, fromPlayer: true, life: 1.4, damage: 1, trail: [] }
      );
      state.heroRecoilY = 1.5;
      state.fireCooldownT = 0.24;
    } else if (weaponStyle === "heavy") {
      state.bullets.push({
        x: cx,
        y: cy,
        vx: 0,
        vy: -132,
        fromPlayer: true,
        life: 1.4,
        damage: 2,
        heavy: true,
        trail: [],
      });
      state.heroRecoilY = 2.4;
      state.fireCooldownT = 0.3;
    } else {
      state.bullets.push({
        x: cx,
        y: cy,
        vx: 0,
        vy: -162,
        fromPlayer: true,
        life: 1.4,
        damage: 1,
        trail: [],
      });
      state.heroRecoilY = 1.3;
      state.fireCooldownT = 0.17;
    }
    state.muzzleFlashT = 0.036;
    sfxOut.push("shoot");
  }

  // 3. Wave enemies update (formation sway, recoil recovery, telegraph, solo dive)
  const formSwayX = Math.sin(state.animTime * 0.85) * 14;
  const activeDivers = state.enemies.filter((e) => e.alive && e.diving).length;
  state.diveTimer -= dt * slowMult;
  if (state.diveTimer <= 0 && activeDivers < 1 && !state.inBoss) {
    const candidates = state.enemies.filter((e) => e.alive && !e.diving);
    if (
      candidates.length > 0 &&
      (candidates[0].pattern === "dive" || state.waveIndex >= 1)
    ) {
      const pick = candidates[Math.floor((state.animTime * 7) % candidates.length)];
      pick.diving = true;
      pick.diveT = 0;
      pick.diveStartX = pick.x;
      pick.diveStartY = pick.y;
      pick.diveTargetX = clamp(state.px + (pick.row % 2 === 0 ? -8 : 8), 8, SHOOTER_VIEW_W - 18);
    }
    state.diveTimer = 5.2;
  }

  for (const en of state.enemies) {
    if (!en.alive) continue;
    en.phase += dt * 1.65 * slowMult;
    if (en.hitFlashT > 0) en.hitFlashT = Math.max(0, en.hitFlashT - dt);
    if (en.recoilY < 0) en.recoilY = Math.min(0, en.recoilY + 18 * dt);

    if (en.diving) {
      en.diveT += dt * slowMult;
      const t = en.diveT;
      if (t < 1.75) {
        const p = t / 1.75;
        en.x = clamp(
          en.diveStartX + (en.diveTargetX - en.diveStartX) * p + Math.sin(p * Math.PI * 2) * 12,
          6,
          SHOOTER_VIEW_W - 16
        );
        en.y = en.diveStartY + (SHOOTER_VIEW_H + 10 - en.diveStartY) * p;
      } else {
        // Loop back from top into formation slot
        const returnX = clamp(en.baseX + formSwayX, 6, SHOOTER_VIEW_W - 16);
        en.x = returnX;
        en.y = -8 + ((t - 1.75) / 1.0) * (en.baseY + 8);
        if (en.y >= en.baseY) {
          en.y = en.baseY;
          en.diving = false;
        }
      }
    } else {
      const targetX = clamp(
        en.baseX +
          (en.pattern === "sine"
            ? Math.sin(en.phase * 1.15) * 18
            : en.pattern === "wall"
              ? formSwayX * 0.45
              : formSwayX),
        6,
        SHOOTER_VIEW_W - 16
      );
      en.x = targetX;
      if (en.y < en.baseY) {
        en.y = Math.min(en.baseY, en.y + 42 * dt * slowMult);
      } else {
        en.y = en.baseY + Math.sin(en.phase * 1.8) * 1.8;
      }
    }

    if (en.fireRate > 0) {
      en.fireTimer -= dt * slowMult;
      en.telegraphT = en.fireTimer <= 0.22 && en.fireTimer > 0 ? en.fireTimer : 0;
      if (
        en.fireTimer <= 0 &&
        state.bullets.filter((b) => !b.fromPlayer).length < 5
      ) {
        en.telegraphT = 0;
        state.bullets.push({
          x: en.x + 5,
          y: en.y + 9,
          vx: en.diving ? (state.px - en.x) * 0.16 : 0,
          vy: shooter.bulletSpeed * 0.62,
          fromPlayer: false,
          life: 4.2,
        });
        en.fireTimer = Math.max(2.3, 4.2 / en.fireRate);
      }
    }

    if (
      rectsOverlap(
        state.px + 2,
        state.py + 2,
        HERO_HIT_W,
        HERO_HIT_H,
        en.x,
        en.y,
        10,
        10
      )
    ) {
      handleHeroHit(state, shooter, sfxOut);
    }
  }

  // 4. Boss update
  if (state.boss && state.boss.alive) {
    const b = state.boss;
    if (b.hitFlashT > 0) b.hitFlashT = Math.max(0, b.hitFlashT - dt);
    b.x += b.dir * b.speed * 0.78 * dt * slowMult;
    if (b.x <= 12) {
      b.x = 12;
      b.dir = 1;
    } else if (b.x >= SHOOTER_VIEW_W - 36) {
      b.x = SHOOTER_VIEW_W - 36;
      b.dir = -1;
    }
    b.fireTimer -= dt * slowMult;
    if (b.fireTimer <= 0 && state.bullets.length < 40) {
      const bcx = b.x + 11;
      const bcy = b.y + 20;
      const spd = shooter.bulletSpeed * 0.6;
      if (b.attackPattern === "aimed") {
        const dx = state.px + 6 - bcx;
        const dy = Math.max(24, state.py - bcy);
        const aimedVx = clamp((dx / dy) * spd, -36, 36);
        state.bullets.push(
          { x: bcx, y: bcy, vx: aimedVx - 6, vy: spd, fromPlayer: false, life: 4.4 },
          { x: bcx, y: bcy, vx: aimedVx + 6, vy: spd, fromPlayer: false, life: 4.4 }
        );
      } else if (b.attackPattern === "rain") {
        const offset = Math.round(Math.sin(state.animTime * 1.1) * 14);
        const rainXs = [22 + offset, 58 + offset, 94 + offset, 130 + offset];
        for (const rx of rainXs) {
          state.bullets.push({
            x: clamp(rx, 10, SHOOTER_VIEW_W - 10),
            y: bcy,
            vx: 0,
            vy: spd * 0.92,
            fromPlayer: false,
            life: 4.4,
          });
        }
      } else if (b.attackPattern === "burst") {
        state.bullets.push(
          { x: bcx, y: bcy, vx: 0, vy: spd, fromPlayer: false, life: 4.4 },
          { x: bcx, y: bcy - 10, vx: -4, vy: spd, fromPlayer: false, life: 4.4 },
          { x: bcx, y: bcy - 20, vx: 4, vy: spd, fromPlayer: false, life: 4.4 }
        );
      } else {
        state.bullets.push(
          { x: bcx, y: bcy, vx: -14, vy: spd, fromPlayer: false, life: 4.4 },
          { x: bcx, y: bcy, vx: 0, vy: spd, fromPlayer: false, life: 4.4 },
          { x: bcx, y: bcy, vx: 14, vy: spd, fromPlayer: false, life: 4.4 }
        );
      }
      b.fireTimer = Math.max(1.25, 2.0 / b.fireRate);
    }
  }

  // 5. Bullets update & collisions
  for (const bul of state.bullets) {
    if (bul.fromPlayer) {
      if (!bul.trail) bul.trail = [];
      bul.trail.push({ x: bul.x, y: bul.y });
      if (bul.trail.length > 3) bul.trail.shift();
    }
    const speedFactor = bul.fromPlayer ? 1 : slowMult;
    bul.x += bul.vx * dt * speedFactor;
    bul.y += bul.vy * dt * speedFactor;
    bul.life -= dt;

    if (bul.y < -8 || bul.y > SHOOTER_VIEW_H + 8 || bul.x < -8 || bul.x > SHOOTER_VIEW_W + 8) {
      bul.life = 0;
      continue;
    }

    if (bul.fromPlayer) {
      let hit = false;
      for (const en of state.enemies) {
        if (!en.alive) continue;
        if (rectsOverlap(bul.x - 1, bul.y - 2, 4, 5, en.x, en.y, 11, 10)) {
          bul.life = 0;
          en.hp -= bul.damage ?? 1;
          en.hitFlashT = 0.11;
          en.recoilY = -3;
          hit = true;
          if (en.hp <= 0) {
            en.alive = false;
            state.score += en.maxHp * 15;
            state.enemiesDefeated += 1;
            state.deathEffects.push(
              createDeathEffect({
                kind: "enemy_blast",
                x: en.x,
                y: en.y,
                sprite: en.sprite,
                scale: 2,
                primary: def.palette.hazard,
                primaryLight: "#FFFFFF",
                primaryDark: "#7F1D1D",
                accent: def.accentColor,
                outline: "#101418",
                scoreLabel: `+${en.maxHp * 15}`,
              })
            );
            emitSparkBurst16Bit(state.particles, en.x + 5, en.y + 5, def.accentColor, "#FFF9E6", 6);
            spawnBurst(state, en.x + 5, en.y + 5, def.accentColor, 7);
            sfxOut.push("stomp");
            if (en.leaderDrop) {
              state.drops.push({
                x: en.x + 3,
                y: en.y + 4,
                vy: 28,
                kind: en.leaderDrop,
                got: false,
              });
            }
          } else {
            state.score += 5;
            emitSparkBurst16Bit(state.particles, bul.x, bul.y, "#FEF08A", "#FFFFFF", 3);
            spawnBurst(state, bul.x, bul.y, "#FEF08A", 3);
            sfxOut.push("bossHit");
          }
          break;
        }
      }
      if (!hit && state.boss && state.boss.alive) {
        const b = state.boss;
        if (rectsOverlap(bul.x - 1, bul.y - 2, 4, 5, b.x, b.y, 24, 20)) {
          b.hp = Math.max(0, b.hp - (bul.damage ?? 1));
          b.hitFlashT = 0.12;
          bul.life = 0;
          state.score += 15;
          // Hitstop only on boss hits (40ms normal, 70ms lethal) — never on regular enemies
          state.hitstopT = Math.max(state.hitstopT, b.hp <= 0 ? 0.07 : 0.04);
          emitSparkBurst16Bit(state.particles, bul.x, bul.y, "#FDE68A", "#FFFFFF", 5);
          spawnBurst(state, bul.x, bul.y, "#FDE68A", 4);
          if (b.hp <= 0) {
            b.alive = false;
            state.score += 250;
            state.won = true;
            state.winElapsed = 0;
            state.deathEffects.push(
              createDeathEffect({
                kind: "boss",
                x: b.x,
                y: b.y,
                sprite: b.sprite,
                scale: 4,
                primary: def.palette.hazard,
                primaryLight: "#FFFFFF",
                primaryDark: "#7F1D1D",
                accent: "#FBBF24",
                outline: "#101418",
                scoreLabel: "+250",
              })
            );
            spawnBurst(state, b.x + 12, b.y + 10, "#FBBF24", 14);
            sfxOut.push("win");
          } else {
            sfxOut.push("bossHit");
          }
        }
      }
    } else if (
      rectsOverlap(
        bul.x - 1,
        bul.y - 1,
        3,
        4,
        state.px + 2,
        state.py + 2,
        HERO_HIT_W,
        HERO_HIT_H
      )
    ) {
      bul.life = 0;
      handleHeroHit(state, shooter, sfxOut);
    }
  }
  state.bullets = state.bullets.filter((b) => b.life > 0);

  // 6. Power-up drops update
  for (const dr of state.drops) {
    if (dr.got) continue;
    dr.y += dr.vy * dt;
    if (dr.y > SHOOTER_VIEW_H + 10) {
      dr.got = true;
      continue;
    }
    if (rectsOverlap(dr.x, dr.y, 8, 8, state.px, state.py, 12, 12)) {
      dr.got = true;
      state.score += 30;
      if (dr.kind === "spread") {
        state.spreadT = 8.0;
        state.toastText = "ТРОЙНОЙ ЗАЛП!";
      } else if (dr.kind === "heart") {
        state.hp = Math.min(state.maxHp, state.hp + 1);
        state.toastText = "+1 СЕРДЦЕ";
      } else {
        state.freezeT = 5.0;
        state.toastText = "СТАЗИС!";
      }
      state.toastT = 1.1;
      emitStarBurst16Bit(state.particles, dr.x + 4, dr.y + 4, "#FFFFFF", 4);
      spawnBurst(state, dr.x + 4, dr.y + 4, "#FFFFFF", 6);
      sfxOut.push("powerup");
    }
  }
  state.drops = state.drops.filter((d) => !d.got);

  // 7. Sparks & shared 16-bit particles update
  for (const sp of state.sparks) {
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.life -= dt;
  }
  state.sparks = state.sparks.filter((sp) => sp.life > 0);
  state.particles = stepParticles16Bit(state.particles, dt);
  state.deathEffects = stepDeathEffects(state.deathEffects, dt);

  // 8. Wave progression (with brief breather delay between waves)
  if (state.waveDelayT > 0) {
    state.waveDelayT = Math.max(0, state.waveDelayT - dt);
    if (state.waveDelayT <= 0) {
      if (state.pendingBoss) {
        state.pendingBoss = false;
        spawnBoss(state, shooter);
      } else {
        state.waveIndex += 1;
        spawnWave(state, shooter, state.waveIndex);
      }
    }
  } else if (!state.inBoss && state.enemies.every((e) => !e.alive)) {
    state.score += 40;
    sfxOut.push("levelClear");
    state.waveDelayT = WAVE_DELAY_SEC;
    if (state.waveIndex + 1 < shooter.waves.length) {
      state.pendingBoss = false;
      state.toastText = `ВОЛНА ${state.waveIndex + 2}/${shooter.waves.length}`;
      state.toastT = WAVE_DELAY_SEC;
    } else {
      state.pendingBoss = true;
      state.toastText = "ПРИБЛИЖАЕТСЯ БОСС!";
      state.toastT = WAVE_DELAY_SEC;
    }
  }

  return sfxOut;
}

/**
 * 3-layer vertical 16-bit parallax background tailored to the shooter's biome.
 * Never calls ctx.save() / ctx.restore().
 */
function renderShooterBackdrop16Bit(
  ctx: CanvasRenderingContext2D,
  biome: BiomeType,
  vp: VisualPalette,
  scroll: number,
  nowMs: number
): void {
  // Deep stepped 16-bit sky gradient
  ctx.fillStyle = vp.skyTop;
  ctx.fillRect(0, 0, 320, 88);
  ctx.fillStyle = vp.skyMid;
  ctx.fillRect(0, 88, 320, 80);
  ctx.fillStyle = vp.skyBottom;
  ctx.fillRect(0, 168, 320, 72);

  // Subtle checker dither seams between sky bands
  ctx.fillStyle = vp.skyMid;
  for (let x = 0; x < 320; x += 8) {
    ctx.fillRect(x, 86, 4, 2);
    ctx.fillRect(x + 4, 88, 4, 2);
  }
  ctx.fillStyle = vp.skyBottom;
  for (let x = 0; x < 320; x += 8) {
    ctx.fillRect(x, 166, 4, 2);
    ctx.fillRect(x + 4, 168, 4, 2);
  }

  // Layer 1: Slow far landmarks (nebula / islands / ridges)
  const farOffset = Math.floor(scroll * 0.45) % 280;
  if (biome === "space") {
    // Distant nebula blotches
    ctx.fillStyle = "rgba(99, 102, 241, 0.16)";
    ctx.fillRect(36, (farOffset + 20) % 260 - 20, 74, 26);
    ctx.fillRect(198, (farOffset + 150) % 260 - 20, 82, 24);
    // Distant ringed planet
    const py = (farOffset + 80) % 280 - 40;
    ctx.fillStyle = vp.parallaxFar;
    ctx.fillRect(236, py, 24, 24);
    ctx.fillRect(232, py + 4, 32, 16);
    ctx.fillStyle = vp.accentDark;
    ctx.fillRect(224, py + 11, 48, 3);
  } else if (biome === "sky" || biome === "forest") {
    // Scrolling cloud banks & distant sky islands
    const y1 = (farOffset + 10) % 270 - 30;
    const y2 = (farOffset + 145) % 270 - 30;
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(20, y1, 68, 12);
    ctx.fillRect(32, y1 - 6, 44, 6);
    ctx.fillRect(190, y2, 76, 12);
    ctx.fillRect(204, y2 - 6, 48, 6);
  } else {
    // Lava / castle / underwater / snow / desert scrolling silhouettes
    const y1 = (farOffset + 40) % 270 - 30;
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fillRect(14, y1, 56, 22);
    ctx.fillRect(228, (y1 + 120) % 270 - 30, 62, 24);
  }

  // Layer 2: Medium-speed scrolling starfield / clouds / embers
  const midSpeed = 1.6;
  const twinkle = Math.floor(nowMs / 240) % 2 === 0;
  for (let i = 0; i < 18; i += 1) {
    const sx = ((i * 53 + 17) % 308) + 6;
    const sy = (Math.floor(scroll * midSpeed) + i * 37) % 256 - 8;
    const size = i % 3 === 0 ? 4 : 2;
    if (biome === "space") {
      ctx.fillStyle =
        i % 4 === 0 ? (twinkle ? "#FFFFFF" : vp.accentLight) : "rgba(226, 232, 240, 0.72)";
      ctx.fillRect(sx, sy, size, size);
    } else if (biome === "lava") {
      ctx.fillStyle = i % 2 === 0 ? "rgba(251, 146, 60, 0.65)" : "rgba(253, 224, 71, 0.55)";
      ctx.fillRect(sx, sy, size, size);
    } else if (biome === "underwater") {
      ctx.fillStyle = "rgba(186, 230, 253, 0.55)";
      ctx.fillRect(sx, sy, size + 1, size + 1);
    } else {
      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
      ctx.fillRect(sx, sy, 14 + (i % 3) * 8, 4);
      ctx.fillRect(sx + 4, sy - 3, 8 + (i % 2) * 6, 3);
    }
  }

  // Layer 3: Fast vertical speed streaks for upward flight feel
  ctx.fillStyle =
    biome === "lava" ? "rgba(254, 215, 170, 0.24)" : "rgba(255, 255, 255, 0.22)";
  for (let i = 0; i < 10; i += 1) {
    const lx = ((i * 71 + 11) % 304) + 8;
    const ly = (Math.floor(scroll * 3.8) + i * 59) % 268 - 14;
    ctx.fillRect(lx, ly, 2, 10 + (i % 3) * 5);
  }
}

function renderPlayerBullet16Bit(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  kind: ProjectileKind,
  vp: VisualPalette,
  nowMs: number,
  heavy = false
): void {
  const pulse = Math.floor(nowMs / 90) % 2 === 0;
  if (kind === "laser") {
    renderPixelGlow16Bit(ctx, bx, by, heavy ? 12 : 9, "#38BDF8", heavy ? 0.44 : 0.36);
    ctx.fillStyle = "#090D16";
    ctx.fillRect(bx - 3, by - 8, 6, 17);
    ctx.fillStyle = pulse ? "#7DD3FC" : vp.accentLight;
    ctx.fillRect(bx - 2, by - 7, 4, 15);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(bx - 1, by - 6, 2, 13);
    ctx.fillStyle = pulse ? "#FFFFFF" : "#7DD3FC";
    ctx.fillRect(bx - 1, by + 8, 2, pulse ? 6 : 4);
    return;
  }
  if (kind === "fireball") {
    renderPixelGlow16Bit(ctx, bx, by, heavy ? 12 : 10, "#FB923C", heavy ? 0.44 : 0.38);
    ctx.fillStyle = "#090D16";
    ctx.fillRect(bx - 4, by - 6, 8, 12);
    ctx.fillStyle = "#EA580C";
    ctx.fillRect(bx - 3, by - 5, 6, 10);
    ctx.fillStyle = "#FDE047";
    ctx.fillRect(bx - 2, by - 4, 4, 7);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(bx - 1, by - 3, 2, 4);
    ctx.fillStyle = pulse ? "#FB923C" : "#FDE047";
    ctx.fillRect(bx - 1, by + 6, 2, pulse ? 6 : 4);
    return;
  }
  const projMatrix = PROJECTILE_MATRICES[kind] ?? PROJECTILE_MATRICES.star;
  const drawW = (projMatrix[0]?.length ?? 4) * 2;
  const drawH = projMatrix.length * 2;
  const isSnow = kind === "snowball";
  renderPixelGlow16Bit(
    ctx,
    bx,
    by,
    heavy ? 12 : 10,
    isSnow ? "#38BDF8" : "#FDE047",
    heavy ? 0.44 : 0.38
  );
  drawPixelSprite16Bit(ctx, projMatrix, Math.round(bx - drawW / 2), Math.round(by - drawH / 2), {
    primary: isSnow ? "#38BDF8" : "#FACC15",
    primaryLight: "#FFFFFF",
    primaryDark: isSnow ? "#0369A1" : "#B45309",
    accent: isSnow ? "#0284C7" : "#FFE066",
    outline: "#090D16",
    scale: 2,
  });
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(bx - 1, by - 1, 2, 2);
}

function renderEnemyBullet16Bit(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  vx: number,
  vy: number,
  frozen: boolean,
  nowMs: number
): void {
  const pulse = Math.floor(nowMs / 110) % 2 === 0;
  const speed = Math.hypot(vx, vy) || 1;
  const ux = vx / speed;
  const uy = vy / speed;

  // 2-segment dark-backed comet trail for clear threat direction
  const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
  for (let i = 0; i < 2; i += 1) {
    const dist = i === 0 ? 6 : 11;
    const sz = i === 0 ? 4 : 3;
    const half = Math.floor(sz / 2);
    const tx = Math.round(bx - ux * dist);
    const ty = Math.round(by - uy * dist);
    ctx.globalAlpha = prevAlpha * (i === 0 ? 0.72 : 0.48);
    ctx.fillStyle = "#090D16";
    ctx.fillRect(tx - half - 1, ty - half - 1, sz + 2, sz + 2);
    ctx.fillStyle = frozen ? "#38BDF8" : i === 0 ? "#FFBE0B" : "#FF2E63";
    ctx.fillRect(tx - half, ty - half, sz, sz);
  }
  ctx.globalAlpha = prevAlpha;

  renderPixelGlow16Bit(ctx, bx, by, 10, frozen ? "#38BDF8" : "#FF2E63", 0.42);

  // Dark crisp 10x10 outline
  ctx.fillStyle = "#090D16";
  ctx.fillRect(bx - 5, by - 4, 10, 8);
  ctx.fillRect(bx - 4, by - 5, 8, 10);
  // High-contrast alternating neon rim
  ctx.fillStyle = frozen ? "#0EA5E9" : pulse ? "#FF2E63" : "#FFBE0B";
  ctx.fillRect(bx - 4, by - 3, 8, 6);
  ctx.fillRect(bx - 3, by - 4, 6, 8);
  // Blazing white 4x4 core
  ctx.fillStyle = frozen ? "#E0F2FE" : "#FFFFFF";
  ctx.fillRect(bx - 2, by - 2, 4, 4);
}

function renderHudHeart16Bit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  filled: boolean,
  pix: number
): void {
  for (let r = 0; r < HUD_HEART_MATRIX.length; r += 1) {
    const line = HUD_HEART_MATRIX[r];
    for (let c = 0; c < line.length; c += 1) {
      if (line[c] !== "#") continue;
      if (filled) {
        ctx.fillStyle = r === 1 && c === 1 ? "#FECACA" : r >= 4 ? "#B91C1C" : "#EF4444";
      } else {
        ctx.fillStyle = r === 1 && c === 1 ? "#64748B" : "#334155";
      }
      ctx.fillRect(x + c * pix, y + r * pix, pix, pix);
    }
  }
}

/**
 * Renders a 640x480 Radiant-lite frame reusing the shared 16-bit engine modules.
 * Uses strictly 1 ctx.save() / ctx.restore() pair for the world-scale transform.
 */
export function renderShooterFrame(
  ctx: CanvasRenderingContext2D,
  state: ShooterSimState,
  def: GameDefinition,
  nowMs: number
): void {
  const shooter = getShooterDef(def);
  const palette: WorldPalette = def.palette;
  const vs = resolveVisualStyle(shooter.biome, shooter.visualStyle);
  const vp = deriveVisualPalette(palette, shooter.biome, def.hero.color, vs);
  const cw = ctx.canvas?.width ?? SHOOTER_VIEW_W * SHOOTER_RENDER_SCALE;
  const ch = ctx.canvas?.height ?? SHOOTER_VIEW_H * SHOOTER_RENDER_SCALE;
  const scaleX = cw / SHOOTER_VIEW_W;
  const scaleY = ch / SHOOTER_VIEW_H;
  const s = Math.min(scaleX, scaleY);
  const fontStack = "ui-monospace, 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace";

  if (s >= 2 && typeof ctx.save === "function") {
    ctx.save();
    ctx.scale(scaleX / 2, scaleY / 2);
  }

  // 1. Vertical 3-layer 16-bit parallax backdrop
  renderShooterBackdrop16Bit(ctx, shooter.biome, vp, state.bgScroll, nowMs);
  renderWeather16Bit(ctx, shooter.weather, vs, 0, state.bgScroll * 1.4, nowMs);

  // Freeze tint overlay
  if (state.freezeT > 0) {
    ctx.fillStyle = "rgba(125, 211, 252, 0.16)";
    ctx.fillRect(0, 0, 320, 240);
  }

  // Subtle bottom flight track line
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.fillRect(0, (HERO_Y + 12) * 2, 320, 2);

  // 2. Drops
  for (const dr of state.drops) {
    const dx = Math.round(dr.x * 2);
    const dy = Math.round(dr.y * 2);
    const col =
      dr.kind === "spread"
        ? "#FACC15"
        : dr.kind === "heart"
          ? "#F87171"
          : "#38BDF8";
    renderPixelGlow16Bit(ctx, dx + 6, dy + 6, 12, col, 0.3);
    ctx.fillStyle = "#111827";
    ctx.fillRect(dx, dy, 14, 14);
    ctx.fillStyle = col;
    ctx.fillRect(dx + 2, dy + 2, 10, 10);
    ctx.fillStyle = "#111827";
    ctx.font = `700 9px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lbl = dr.kind === "spread" ? "3" : dr.kind === "heart" ? "+" : "*";
    ctx.fillText(lbl, dx + 7, dy + 7.5);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  // 3. Wave enemies (2-frame anim, hit-flash, recoil, telegraph, mini HP bar)
  for (const en of state.enemies) {
    if (!en.alive) continue;
    const ex = Math.round(en.x * 2);
    const ey = Math.round((en.y + en.recoilY) * 2);
    if (en.leaderDrop) {
      renderPixelGlow16Bit(ctx, ex + 10, ey + 10, 15, vp.accentLight, 0.32);
    }
    const em = ENEMY_MATRICES[en.sprite] ?? ENEMY_MATRICES.ufo;
    const isHit = en.hitFlashT > 0;
    const isBackArmored = en.maxHp >= 2 && en.row === 0 && !en.leaderDrop;
    const walkFrame: 0 | 1 = Math.floor(state.animTime * 4 + en.phase) % 2 === 1 ? 1 : 0;
    drawPixelSprite16Bit(ctx, em, ex - 2, ey - 2, {
      primary: isHit
        ? "#FFFFFF"
        : state.freezeT > 0
          ? "#7DD3FC"
          : isBackArmored
            ? shadeHex(vp.hazard, -0.18)
            : vp.hazard,
      primaryLight: isHit
        ? "#FFFFFF"
        : state.freezeT > 0
          ? "#E0F2FE"
          : vp.hazardLight,
      primaryDark: isHit
        ? "#E2E8F0"
        : state.freezeT > 0
          ? "#0284C7"
          : vp.hazardDark,
      accent: en.leaderDrop ? vp.accentLight : isBackArmored ? "#FDE68A" : vp.accent,
      outline: vp.platOutline,
      walkFrame,
      scale: 2,
    });

    // Shot telegraph charge dot (0.2s before firing)
    if (en.telegraphT > 0) {
      ctx.fillStyle = "#FFFBEB";
      ctx.fillRect(ex + 8, ey + 18, 4, 4);
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(ex + 7, ey + 19, 6, 2);
    }

    // Compact mini HP bar for damaged multi-HP enemies
    if (en.hp < en.maxHp && en.maxHp > 1) {
      const bw = 16;
      const ratio = Math.max(0, en.hp / en.maxHp);
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(ex + 2, ey - 5, bw, 3);
      ctx.fillStyle = ratio > 0.5 ? "#4ADE80" : "#FACC15";
      ctx.fillRect(ex + 3, ey - 4, Math.max(1, Math.round((bw - 2) * ratio)), 1);
    }
  }

  // 4. Boss (native 24x24 at scale 2 = 48x48 when available, else 12x12 at scale 4)
  if (state.boss && state.boss.alive) {
    const b = state.boss;
    const bx = Math.round(b.x * 2);
    const by = Math.round(b.y * 2);
    const boss24 = getBossMatrix24(b.sprite);
    const bm = boss24 ?? ENEMY_MATRICES[b.sprite] ?? ENEMY_MATRICES.ufo;
    const bossFrame: 0 | 1 = Math.floor(state.animTime * 3) % 2 === 1 ? 1 : 0;
    drawPixelSprite16Bit(ctx, bm, bx, by, {
      primary: b.hitFlashT > 0 ? "#FFFFFF" : state.freezeT > 0 ? "#7DD3FC" : vp.hazard,
      primaryLight: b.hitFlashT > 0 ? "#FFFFFF" : vp.hazardLight,
      primaryDark: vp.hazardDark,
      accent: vp.accentLight,
      outline: vp.platOutline,
      walkFrame: bossFrame,
      scale: boss24 ? 2 : 4,
      blink: shouldSpriteBlink(nowMs, b.sprite, 1700),
    });
  }

  // 5. Bullets (upgraded 16-bit textures + high-contrast dark-backed trails)
  for (const bul of state.bullets) {
    const bx = Math.round(bul.x * 2);
    const by = Math.round(bul.y * 2);
    if (bul.fromPlayer) {
      if (bul.trail && bul.trail.length > 0) {
        const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
        for (let ti = 0; ti < bul.trail.length; ti += 1) {
          const tp = bul.trail[ti];
          const ratio = (ti + 1) / (bul.trail.length + 1);
          const ts = ti === 0 ? 3 : 4;
          const tpx = Math.round(tp.x * 2) - 1;
          const tpy = Math.round(tp.y * 2) + 2;
          ctx.globalAlpha = prevAlpha * (0.72 * ratio);
          if (ti >= bul.trail.length - 2) {
            ctx.fillStyle = "#090D16";
            ctx.fillRect(tpx - 1, tpy - 1, ts + 2, ts + 2);
          }
          ctx.fillStyle = ti === bul.trail.length - 1 ? "#FFFFFF" : vp.accentLight;
          ctx.fillRect(tpx, tpy, ts, ts);
        }
        ctx.globalAlpha = prevAlpha;
      }
      renderPlayerBullet16Bit(
        ctx,
        bx,
        by,
        shooter.projectileKind,
        vp,
        nowMs,
        Boolean(bul.heavy)
      );
    } else {
      renderEnemyBullet16Bit(ctx, bx, by, bul.vx, bul.vy, state.freezeT > 0, nowMs);
    }
  }

  // 6. Hero with gear & muzzle flash
  const validHalf = normalizeCustomSpriteHalf(def.hero.customSpriteHalf);
  const hm = validHalf
    ? expandCustomSpriteHalf(validHalf)
    : HERO_MATRICES[def.hero.sprite] ?? HERO_MATRICES.sage;
  const headRowOffset = validHalf
    ? detectMatrixHeadRow(hm)
    : HERO_HEAD_Y_OFFSET[def.hero.sprite] ?? 1;

  if (state.gameOverT > 0) {
    if (state.gameOverElapsed < 0.38) {
      const p = state.gameOverElapsed / 0.38;
      const jitterX = Math.round(Math.sin(state.gameOverElapsed * 68) * 3);
      const flashWhite = Math.floor(state.gameOverElapsed * 22) % 2 === 0;
      renderHeroWithGear16Bit(
        ctx,
        hm,
        Math.round(state.px * 2) - 4 + jitterX,
        Math.round(state.py * 2) - 4,
        {
          primary: flashWhite ? "#FFFFFF" : "#F87171",
          primaryLight: "#FFFFFF",
          primaryDark: "#991B1B",
          accent: "#FDE68A",
          hat: def.hero.hat,
          accessory: def.hero.accessory,
          accessoryColor: def.hero.accessoryColor,
          headRowOffset,
          flipX: state.dir < 0,
          scale: 2,
          grounded: false,
          vy: 0,
          nowMs,
        }
      );
      const ringR = 8 + p * 26;
      const cx = Math.round(state.px * 2) + 8;
      const cy = Math.round(state.py * 2) + 8;
      ctx.globalAlpha = Math.max(0, 1 - p);
      for (let i = 0; i < 8; i += 1) {
        const ang = (Math.PI * 2 * i) / 8 + p * 0.8;
        ctx.fillStyle = i % 2 === 0 ? "#FDE68A" : "#F87171";
        ctx.fillRect(
          Math.round(cx + Math.cos(ang) * ringR) - 2,
          Math.round(cy + Math.sin(ang) * ringR) - 2,
          4,
          4
        );
      }
      ctx.globalAlpha = 1;
    }
  } else if (state.invulnT <= 0 || Math.floor(nowMs / 65) % 2 === 0) {
    renderHeroWithGear16Bit(
      ctx,
      hm,
      Math.round(state.px * 2) - 4,
      Math.round((state.py + state.heroRecoilY) * 2) - 4,
      {
        primary: def.hero.color,
        primaryLight: shadeHex(def.hero.color, 0.28),
        primaryDark: shadeHex(def.hero.color, -0.28),
        accent: vp.accent,
        hat: def.hero.hat,
        accessory: def.hero.accessory,
        accessoryColor: def.hero.accessoryColor,
        headRowOffset,
        flipX: state.dir < 0,
        scale: 2,
        grounded: false,
        vy: state.dashT > 0 ? -40 : -10,
        nowMs,
        spriteId: def.hero.sprite,
      }
    );
  }
  if (state.gameOverT <= 0 && state.muzzleFlashT > 0) {
    const fx = Math.round(state.px * 2) + 8;
    const fy = Math.round((state.py + state.heroRecoilY) * 2) - 8;
    ctx.fillStyle = vp.accentLight;
    ctx.fillRect(fx - 3, fy, 8, 2);
    ctx.fillRect(fx, fy - 3, 2, 8);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(fx - 1, fy - 1, 4, 4);
  }

  // 7. Sparks, shared 16-bit particles & enemy/boss death animations
  for (const sp of state.sparks) {
    ctx.fillStyle = sp.color;
    ctx.fillRect(Math.round(sp.x * 2), Math.round(sp.y * 2), 4, 4);
  }
  renderParticles16Bit(ctx, state.particles, 0, 0, 2);
  renderDeathEffects16Bit(ctx, state.deathEffects, 0, 0, 2);

  if (s >= 2 && typeof ctx.restore === "function") {
    ctx.restore();
  }

  // 8. Native HUD: Score + Wave + Real Pixel Hearts
  ctx.fillStyle = "rgba(10, 16, 20, 0.82)";
  ctx.fillRect(4 * scaleX, 3 * scaleY, 62 * scaleX, 11 * scaleY);
  ctx.strokeStyle = vp.accent;
  ctx.lineWidth = Math.max(1, s);
  ctx.strokeRect(4 * scaleX, 3 * scaleY, 62 * scaleX, 11 * scaleY);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#F7F4E8";
  ctx.font = `700 ${Math.round(5.6 * s)}px ${fontStack}`;
  const waveLbl = state.inBoss ? "БОСС" : `В.${state.waveIndex + 1}/${state.totalWaves}`;
  ctx.fillText(`${state.score}  ${waveLbl}`, 8 * scaleX, 8.6 * scaleY);

  // Top-right crisp 16-bit pixel hearts
  const heartPix = Math.max(1, Math.round(1.25 * s));
  for (let i = 0; i < state.maxHp; i += 1) {
    const hx = (SHOOTER_VIEW_W - 12 - (state.maxHp - 1 - i) * 11) * scaleX;
    const hy = 4.2 * scaleY;
    renderHudHeart16Bit(ctx, Math.round(hx), Math.round(hy), i < state.hp, heartPix);
  }

  // Bottom boss HP bar (with trailing white damage segment)
  if (state.boss && state.boss.alive) {
    const bw = 76 * scaleX;
    const bh = 8 * scaleY;
    const bx = (SHOOTER_VIEW_W * scaleX - bw) / 2;
    const by = 109 * scaleY;
    ctx.fillStyle = "rgba(10, 16, 20, 0.85)";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = "#C9483B";
    ctx.strokeRect(bx, by, bw, bh);
    const innerW = bw - 4 * scaleX;
    const ratio = Math.max(0, Math.min(1, state.boss.hp / state.boss.maxHp));
    const ghostRatio = Math.max(
      ratio,
      Math.min(1, state.bossGhostHp / state.boss.maxHp)
    );
    if (ghostRatio > ratio) {
      ctx.fillStyle = "#FFF9E6";
      ctx.fillRect(bx + 2 * scaleX, by + 2 * scaleY, innerW * ghostRatio, bh - 4 * scaleY);
    }
    ctx.fillStyle = ratio > 0.4 ? "#D9483B" : "#F2C94C";
    ctx.fillRect(bx + 2 * scaleX, by + 2 * scaleY, innerW * ratio, bh - 4 * scaleY);
  }

  // Wave banner or toast
  const banner = state.toastT > 0 ? state.toastText : state.waveBannerT > 0
    ? state.inBoss
      ? `БОСС: ${state.boss?.name ?? "КОМАНДИР"}`
      : `ВОЛНА ${state.waveIndex + 1}/${state.totalWaves}`
    : "";
  if (banner && !state.won && !state.introCardActive) {
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(10, 16, 20, 0.8)";
    ctx.fillRect(42 * scaleX, 20 * scaleY, 76 * scaleX, 12 * scaleY);
    ctx.strokeStyle = vp.accent;
    ctx.strokeRect(42 * scaleX, 20 * scaleY, 76 * scaleX, 12 * scaleY);
    ctx.fillStyle = vp.accentLight;
    ctx.font = `700 ${Math.round(5.8 * s)}px ${fontStack}`;
    ctx.fillText(banner, 80 * scaleX, 26.2 * scaleY);
    ctx.textAlign = "left";
  }

  ctx.textBaseline = "alphabetic";

  if (state.introCardActive && !state.won && def.introLine) {
    renderStoryIntroCard16Bit(ctx, {
      vp,
      title: def.title,
      introLine: def.introLine,
      hero: def.hero,
      elapsedSec: state.introCardElapsed,
      scaleX,
      scaleY,
      nowMs,
      fontStack,
    });
  }

  if (state.gameOverT > 0 && state.gameOverElapsed >= 0.22) {
    const fadeP = Math.min(1, (state.gameOverElapsed - 0.22) / 0.25);
    ctx.fillStyle = `rgba(10, 14, 18, ${(0.55 * fadeP).toFixed(2)})`;
    ctx.fillRect(0, 0, SHOOTER_VIEW_W * scaleX, SHOOTER_VIEW_H * scaleY);

    const cardW = 108 * scaleX;
    const cardH = 38 * scaleY;
    const cardX = (SHOOTER_VIEW_W * scaleX - cardW) / 2;
    const cardY = (SHOOTER_VIEW_H * scaleY - cardH) / 2;

    ctx.globalAlpha = fadeP;
    ctx.fillStyle = "rgba(18, 22, 28, 0.96)";
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeStyle = "#F87171";
    ctx.lineWidth = Math.max(1.5, s);
    ctx.strokeRect(cardX, cardY, cardW, cardH);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FCA5A5";
    ctx.font = `700 ${Math.round(8.2 * s)}px ${fontStack}`;
    ctx.fillText("НЕ ПОВЕЗЛО!", SHOOTER_VIEW_W * 0.5 * scaleX, cardY + 12 * scaleY);

    ctx.fillStyle = "#F7F4E8";
    ctx.font = `700 ${Math.round(5.4 * s)}px ${fontStack}`;
    ctx.fillText(
      state.inBoss ? "ПОВТОР БОССА..." : "ПОВТОР ВОЛНЫ...",
      SHOOTER_VIEW_W * 0.5 * scaleX,
      cardY + 23 * scaleY
    );

    // Countdown progress bar
    const ratio = Math.max(0, Math.min(1, state.gameOverT / 1.45));
    const barW = 76 * scaleX;
    const barH = 3.5 * scaleY;
    const barX = (SHOOTER_VIEW_W * scaleX - barW) / 2;
    const barY = cardY + 30 * scaleY;
    ctx.fillStyle = "#2E3740";
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = "#F87171";
    ctx.fillRect(barX, barY, Math.round(barW * ratio), barH);

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.globalAlpha = 1;
  }

  if (state.won && state.winElapsed >= 1.0) {
    renderVictoryScreen16Bit(ctx, {
      vp,
      score: state.score,
      coinsCollected: state.enemiesDefeated,
      totalCoins: state.totalWaveEnemies,
      elapsedSec: state.elapsed,
      winTimeSec: Math.max(0, state.winElapsed - 1.0),
      hero: def.hero,
      victoryLine: def.victoryLine,
      scaleX,
      scaleY,
      nowMs,
      fontStack,
    });
  }
}
