import {
  expandCustomSpriteHalf,
  getGameLevels,
  normalizeCustomSpriteHalf,
  resolveVisualStyle,
  type BiomeType,
  type EnemySpriteId,
  type GameDefinition,
  type LevelDef,
  type PlatformTile,
  type PowerUpType,
  type ProjectileKind,
  type WeatherType,
  type WorldPalette,
} from "@kids-game/shared";
import {
  detectMatrixHeadRow,
  drawPixelSprite16Bit,
  ENEMY_MATRICES,
  getBossMatrix24,
  GOAL_MATRICES,
  HERO_HEAD_Y_OFFSET,
  HERO_MATRICES,
  ITEM_MATRICES,
  LOCK_MATRIX,
  POWERUP_MATRICES,
  PROJECTILE_MATRICES,
  renderHeroWithGear16Bit,
  shouldSpriteBlink,
  SWITCH_OFF_MATRIX,
  SWITCH_ON_MATRIX,
} from "./pixelSprites.ts";
import { deriveVisualPalette } from "./paletteShade.ts";
import {
  createDeathEffect,
  renderDeathEffects16Bit,
  stepDeathEffects,
  type DeathEffect,
} from "./deathEffects.ts";
import {
  createParticlePool,
  emitDustBurst16Bit,
  emitSlideTrail16Bit,
  emitSparkBurst16Bit,
  emitStarBurst16Bit,
  renderParticles16Bit,
  stepParticles16Bit,
  type PixelParticle,
} from "./pixelParticles16Bit.ts";
import {
  startLevelReveal,
  startLevelTransition,
  stepLevelTransition,
} from "./levelTransition.ts";
import { stepStoryIntroCard } from "./storyIntroCard.ts";
import {
  renderAnimatedFlag16Bit,
  renderContactShadow16Bit,
  renderForeground16Bit,
  renderHudAndOverlays16Bit,
  renderPixelGlow16Bit,
  renderPlatformsAndDecor16Bit,
  renderSkyAndParallax16Bit,
  renderWeather16Bit,
  renderWindZones16Bit,
} from "./pixelRenderer16Bit.ts";
import type { RetroSfxKind } from "./retroAudio.ts";

export const VIEW_W = 160;
export const VIEW_H = 120;
export const RENDER_SCALE = 4;
const PLAYER_SIZE = 8;
const BOSS_SIZE = 16;
const DISAPPEAR_SHAKE_SEC = 0.65;
const DISAPPEAR_GONE_SEC = 2.0;
const DISAPPEAR_RESPAWN_WARN_SEC = 0.45;

export interface PlatformerInput {
  left: boolean;
  right: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dashPressed: boolean;
}

export interface RuntimePlatform {
  def: PlatformTile;
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  prevX: number;
  prevY: number;
  dir: 1 | -1;
  disappearPhase: "solid" | "shaking" | "gone";
  disappearTimer: number;
  bounceAnim: number;
  used: boolean;
  broken: boolean;
  bumpAnim: number;
  fromSwitchIndex?: number;
}

export interface RuntimeSpawnedPowerUp {
  x: number;
  y: number;
  vy: number;
  baseY: number;
  kind: PowerUpType;
  got: boolean;
}

export interface RuntimeEnemy {
  index: number;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  vy: number;
  dir: 1 | -1;
  jumpCooldown: number;
  phase: number;
  alive: boolean;
}

export interface RuntimeProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: ProjectileKind;
  life: number;
  trail?: Array<{ x: number; y: number }>;
}

export interface RuntimeBoss {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  vy: number;
  dir: 1 | -1;
  hp: number;
  maxHp: number;
  phase: number;
  hopCooldown: number;
  hitFlashT: number;
  alive: boolean;
}

export interface RuntimeSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface RuntimeDust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface RuntimeTrail {
  x: number;
  y: number;
  dir: 1 | -1;
  life: number;
  maxLife: number;
}

export interface PlatformerSimState {
  levelIndex: number;
  totalLevels: number;
  levelTransitionT: number;
  levelRevealT: number;
  levelBannerT: number;
  levelCoinsGotCount: number;
  levelCoinsTotal: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  dir: 1 | -1;
  grounded: boolean;
  standingPlatIndex: number | null;
  onIce: boolean;
  jumpsLeft: number;
  coyoteT: number;
  jumpBufferT: number;
  bounceLaunch: boolean;
  dashT: number;
  dashCooldownT: number;
  shootCooldownT: number;
  teleportCooldownT: number;
  hurtFlashT: number;
  shieldActive: boolean;
  superJumpT: number;
  magnetT: number;
  speedT: number;
  respawnX: number;
  respawnY: number;
  camX: number;
  camY: number;
  score: number;
  coinsCollected: number;
  totalGameCoins: number;
  keysCollected: number;
  totalKeys: number;
  elapsed: number;
  winElapsed: number;
  won: boolean;
  introCardActive: boolean;
  introCardElapsed: number;
  toastText: string;
  toastT: number;
  platforms: RuntimePlatform[];
  enemies: RuntimeEnemy[];
  boss: RuntimeBoss | null;
  projectiles: RuntimeProjectile[];
  coinsGot: boolean[];
  coinPositions: Array<{ x: number; y: number }>;
  keysGot: boolean[];
  switchesActivated: boolean[];
  powerUpsGot: boolean[];
  spawnedPowerUps: RuntimeSpawnedPowerUp[];
  checkpointsHit: boolean[];
  checkpointsRaise: number[];
  sparks: RuntimeSpark[];
  particles: PixelParticle[];
  deathEffects: DeathEffect[];
  hitstopT: number;
  bufferedJump: boolean;
  bufferedDash: boolean;
  recoilX: number;
  muzzleFlashT: number;
  coinBounceT: number;
  keyBounceT: number;
  bossGhostHp: number;
  prevVxSign: number;
  animTime: number;
  squashX: number;
  squashY: number;
  shakeT: number;
  shakeMag: number;
  lookAheadX: number;
  dusts: RuntimeDust[];
  trails: RuntimeTrail[];
  trailCooldownT: number;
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

function addBurst(
  state: PlatformerSimState,
  x: number,
  y: number,
  color: string,
  count = 5
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count;
    state.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * 34,
      vy: Math.sin(angle) * 34 - 14,
      life: 0.28,
      color,
    });
  }
}

function addDust(
  state: PlatformerSimState,
  x: number,
  y: number,
  count = 4,
  spreadVx = 24
): void {
  for (let i = 0; i < count; i += 1) {
    const dir = i % 2 === 0 ? -1 : 1;
    state.dusts.push({
      x: x + (i - count / 2) * 1.4,
      y,
      vx: dir * (10 + (i % 3) * (spreadVx * 0.45)),
      vy: -8 - (i % 3) * 5,
      life: 0.24,
      maxLife: 0.24,
      size: i % 2 === 0 ? 3 : 2,
      color: "#E8ECE8",
    });
  }
}

function triggerShake(state: PlatformerSimState, duration: number, mag: number): void {
  state.shakeT = Math.max(state.shakeT, duration);
  state.shakeMag = Math.max(state.shakeMag, mag);
}

function getActiveLevel(def: GameDefinition, levelIndex: number): LevelDef {
  const levels = getGameLevels(def);
  return levels[clamp(levelIndex, 0, levels.length - 1)];
}

function inferBiome(def: GameDefinition, level: LevelDef): BiomeType {
  if (level.biome) return level.biome;
  const tid = def.themeId.toLowerCase();
  if (tid.includes("space") || def.subgenre === "jumper") return "space";
  if (tid.includes("lava") || def.subgenre === "obby") return "lava";
  if (tid.includes("snow") || tid.includes("ice")) return "snow";
  if (tid.includes("castle") || tid.includes("knight")) return "castle";
  if (tid.includes("desert") || tid.includes("dino")) return "desert";
  if (tid.includes("sea") || tid.includes("ocean") || tid.includes("pirate")) return "underwater";
  if (tid.includes("sky") || tid.includes("cloud")) return "sky";
  return "forest";
}

function inferWeather(def: GameDefinition, level: LevelDef, biome: BiomeType): WeatherType {
  if (level.weather) return level.weather;
  if (def.subgenre === "jumper" || biome === "space") return "stars";
  if (biome === "snow") return "snow";
  if (biome === "lava") return "embers";
  if (biome === "underwater") return "rain";
  return "clouds";
}

function buildLevelFields(
  def: GameDefinition,
  levelIndex: number,
  carry?: { score: number; coinsCollected: number; elapsed: number }
): PlatformerSimState {
  const levels = getGameLevels(def);
  const idx = clamp(levelIndex, 0, levels.length - 1);
  const level = levels[idx];
  const { hero } = def;
  const startCamX = clamp(level.spawn.x - VIEW_W * 0.4, 0, Math.max(0, level.width - VIEW_W));
  const startCamY = clamp(level.spawn.y - VIEW_H * 0.6, 0, Math.max(0, level.height - VIEW_H));
  const keys = level.keys ?? [];
  const switches = level.switches ?? [];
  const powerUps = level.powerUps ?? [];
  const coinsGot = level.coins.map(
    (c) =>
      powerUps.some((pu) => Math.abs(c.x - pu.x) < 12 && Math.abs(c.y - pu.y) < 12) ||
      keys.some((k) => Math.abs(c.x - k.x) < 12 && Math.abs(c.y - k.y) < 12)
  );
  const levelCoinsTotal = coinsGot.filter((g) => !g).length;
  const totalGameCoins = levels.reduce((acc, lvl) => {
    const lvlPUs = lvl.powerUps ?? [];
    const lvlKeys = lvl.keys ?? [];
    const count = lvl.coins.filter(
      (c) =>
        !lvlPUs.some((pu) => Math.abs(c.x - pu.x) < 12 && Math.abs(c.y - pu.y) < 12) &&
        !lvlKeys.some((k) => Math.abs(c.x - k.x) < 12 && Math.abs(c.y - k.y) < 12)
    ).length;
    return acc + count;
  }, 0);

  const activeBossDef = def.subgenre === "runner" ? undefined : level.boss;

  return {
    levelIndex: idx,
    totalLevels: levels.length,
    levelTransitionT: 0,
    levelRevealT: 0,
    levelBannerT: 0,
    levelCoinsGotCount: 0,
    levelCoinsTotal,
    px: level.spawn.x,
    py: level.spawn.y,
    vx: 0,
    vy: 0,
    dir: 1,
    grounded: false,
    standingPlatIndex: null,
    onIce: false,
    jumpsLeft: hero.maxJumps,
    coyoteT: 0,
    jumpBufferT: 0,
    bounceLaunch: false,
    dashT: 0,
    dashCooldownT: 0,
    shootCooldownT: 0,
    teleportCooldownT: 0,
    hurtFlashT: 0,
    shieldActive: false,
    superJumpT: 0,
    magnetT: 0,
    speedT: 0,
    respawnX: level.spawn.x,
    respawnY: level.spawn.y,
    camX: startCamX,
    camY: startCamY,
    score: carry?.score ?? 0,
    coinsCollected: carry?.coinsCollected ?? 0,
    totalGameCoins,
    keysCollected: 0,
    totalKeys: keys.length,
    elapsed: carry?.elapsed ?? 0,
    winElapsed: 0,
    won: false,
    introCardActive: false,
    introCardElapsed: 0,
    toastText: "",
    toastT: 0,
    platforms: level.platforms.map((p, index) => ({
      def: p,
      index,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      prevX: p.x,
      prevY: p.y,
      dir: 1,
      disappearPhase: "solid",
      disappearTimer: 0,
      bounceAnim: 0,
      used: false,
      broken: false,
      bumpAnim: 0,
    })),
    enemies: level.enemies.map((e, index) => ({
      index,
      x: e.x,
      y: e.y,
      baseX: e.x,
      baseY: e.y,
      vy: 0,
      dir: 1,
      jumpCooldown: 0.5 + (index % 3) * 0.35,
      phase: index * 1.1,
      alive: true,
    })),
    boss: activeBossDef
      ? {
          x: activeBossDef.x,
          y: activeBossDef.y,
          baseX: activeBossDef.x,
          baseY: activeBossDef.y,
          vy: 0,
          dir: -1,
          hp: activeBossDef.hp,
          maxHp: activeBossDef.hp,
          phase: 0,
          hopCooldown: 0.8,
          hitFlashT: 0,
          alive: true,
        }
      : null,
    projectiles: [],
    coinsGot,
    coinPositions: level.coins.map((c) => ({ x: c.x, y: c.y })),
    keysGot: keys.map(() => false),
    switchesActivated: switches.map(() => false),
    powerUpsGot: powerUps.map(() => false),
    spawnedPowerUps: [],
    checkpointsHit: level.checkpoints.map(() => false),
    checkpointsRaise: level.checkpoints.map(() => 0),
    sparks: [],
    particles: createParticlePool(),
    deathEffects: [],
    hitstopT: 0,
    bufferedJump: false,
    bufferedDash: false,
    recoilX: 0,
    muzzleFlashT: 0,
    coinBounceT: 0,
    keyBounceT: 0,
    bossGhostHp: activeBossDef ? activeBossDef.hp : 0,
    prevVxSign: 0,
    animTime: 0,
    squashX: 1,
    squashY: 1,
    shakeT: 0,
    shakeMag: 0,
    lookAheadX: 0,
    dusts: [],
    trails: [],
    trailCooldownT: 0,
  };
}

export function createPlatformerState(
  def: GameDefinition,
  levelIndex = 0,
  options?: { showIntroCard?: boolean }
): PlatformerSimState {
  const st = buildLevelFields(def, levelIndex);
  if (options?.showIntroCard && levelIndex === 0 && def.introLine) {
    st.introCardActive = true;
    st.introCardElapsed = 0;
  }
  return st;
}

function loadNextLevelInPlace(
  state: PlatformerSimState,
  def: GameDefinition,
  nextIndex: number
): void {
  const next = buildLevelFields(def, nextIndex, {
    score: state.score,
    coinsCollected: state.coinsCollected,
    elapsed: state.elapsed,
  });
  startLevelReveal(next);
  Object.assign(state, next);
}

function respawnPlayer(state: PlatformerSimState, sfxOut: RetroSfxKind[]): void {
  state.px = state.respawnX;
  state.py = state.respawnY - 2;
  state.vx = 0;
  state.vy = 0;
  state.bounceLaunch = false;
  state.dashT = 0;
  state.hurtFlashT = 0.5;
  state.grounded = false;
  state.standingPlatIndex = null;
  state.projectiles = [];
  state.trails = [];
  state.trailCooldownT = 0;
  for (const p of state.platforms) {
    if (p.def.kind === "disappearing") {
      p.disappearPhase = "solid";
      p.disappearTimer = 0;
    }
  }
  sfxOut.push("hurt");
}

function handlePlayerHit(
  state: PlatformerSimState,
  sfxOut: RetroSfxKind[],
  allowShield: boolean
): void {
  triggerShake(state, 0.2, 2.5);
  if (allowShield && state.shieldActive) {
    state.shieldActive = false;
    state.hurtFlashT = 0.85;
    state.vy = -95;
    state.toastText = "ЩИТ СПАС";
    state.toastT = 1.0;
    addBurst(state, state.px + 4, state.py + 4, "#50B7F9", 8);
    sfxOut.push("hurt");
    return;
  }
  respawnPlayer(state, sfxOut);
}

/** Advances simulation by dt seconds cleanly without DOM coupling. */
export function stepPlatformer(
  state: PlatformerSimState,
  def: GameDefinition,
  input: PlatformerInput,
  rawDt: number
): RetroSfxKind[] {
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const sfxOut: RetroSfxKind[] = [];

  if (state.won) {
    state.winElapsed += dt;
    state.animTime += dt;
    updateSparks(state, dt);
    return sfxOut;
  }

  // Pre-level story intro card (pauses gameplay until first action/move press)
  if (
    stepStoryIntroCard(
      state,
      dt,
      input.jumpPressed || input.dashPressed || input.left || input.right
    )
  ) {
    state.animTime += dt;
    updateSparks(state, dt);
    return sfxOut;
  }

  // Handle inter-level transition countdown (iris close + route map + skip)
  const transitionStep = stepLevelTransition(state, dt, input.jumpPressed);
  if (transitionStep.active) {
    if (transitionStep.inIrisClose && state.vy < 0) {
      state.py += state.vy * dt * 0.5;
      state.vy += 260 * dt;
    }
    updateSparks(state, dt);
    if (transitionStep.shouldLoadNext) {
      loadNextLevelInPlace(state, def, state.levelIndex + 1);
    }
    return sfxOut;
  }

  // Always decay HUD reaction timers & step visual particles/deathEffects even during hitstop
  if (state.coinBounceT > 0) state.coinBounceT = Math.max(0, state.coinBounceT - dt);
  if (state.keyBounceT > 0) state.keyBounceT = Math.max(0, state.keyBounceT - dt);
  if (state.muzzleFlashT > 0) state.muzzleFlashT = Math.max(0, state.muzzleFlashT - dt);
  if (Math.abs(state.recoilX) > 0.05) {
    state.recoilX *= Math.max(0, 1 - dt * 18);
  } else {
    state.recoilX = 0;
  }
  if (state.boss && state.bossGhostHp > state.boss.hp) {
    const catchUpRate = 1 / 0.25; // 1 HP segment catches up over 250ms
    state.bossGhostHp = Math.max(state.boss.hp, state.bossGhostHp - catchUpRate * dt);
  } else if (state.boss && state.bossGhostHp < state.boss.hp) {
    state.bossGhostHp = state.boss.hp;
  }

  if (state.hitstopT > 0) {
    if (input.jumpPressed) state.bufferedJump = true;
    if (input.dashPressed) state.bufferedDash = true;
    state.hitstopT = Math.max(0, state.hitstopT - dt);
    state.particles = stepParticles16Bit(state.particles, dt);
    state.deathEffects = stepDeathEffects(state.deathEffects, dt);
    updateSparks(state, dt);
    return sfxOut;
  }

  const effectiveJumpPressed = input.jumpPressed || state.bufferedJump;
  const effectiveDashPressed = input.dashPressed || state.bufferedDash;
  state.bufferedJump = false;
  state.bufferedDash = false;

  state.elapsed += dt;
  if (state.grounded && Math.abs(state.vx) > 6) {
    state.animTime += dt * 9;
  }
  state.squashX += (1 - state.squashX) * Math.min(1, dt * 12);
  state.squashY += (1 - state.squashY) * Math.min(1, dt * 12);
  if (state.shakeT > 0) {
    state.shakeT = Math.max(0, state.shakeT - dt);
    if (state.shakeT <= 0) state.shakeMag = 0;
  }
  const wasGrounded = state.grounded;
  if (state.hurtFlashT > 0) state.hurtFlashT = Math.max(0, state.hurtFlashT - dt);
  if (state.dashCooldownT > 0) state.dashCooldownT = Math.max(0, state.dashCooldownT - dt);
  if (state.shootCooldownT > 0) state.shootCooldownT = Math.max(0, state.shootCooldownT - dt);
  if (state.teleportCooldownT > 0) state.teleportCooldownT = Math.max(0, state.teleportCooldownT - dt);
  if (state.superJumpT > 0) state.superJumpT = Math.max(0, state.superJumpT - dt);
  if (state.magnetT > 0) state.magnetT = Math.max(0, state.magnetT - dt);
  if (state.speedT > 0) state.speedT = Math.max(0, state.speedT - dt);
  if (state.toastT > 0) state.toastT = Math.max(0, state.toastT - dt);
  if (state.trailCooldownT > 0) state.trailCooldownT = Math.max(0, state.trailCooldownT - dt);
  state.trails = state.trails.filter((tr) => {
    tr.life -= dt;
    return tr.life > 0;
  });
  if ((state.dashT > 0 || state.bounceLaunch) && state.trailCooldownT <= 0) {
    state.trails.push({
      x: state.px,
      y: state.py,
      dir: state.dir,
      life: 0.16,
      maxLife: 0.16,
    });
    if (state.trails.length > 4) state.trails.shift();
    state.trailCooldownT = 0.032;
  }

  const { hero, subgenre } = def;
  const level = getActiveLevel(def, state.levelIndex);
  const palette: WorldPalette = level.palette ?? def.palette;
  const effectiveSpeed = hero.speed * (state.speedT > 0 ? 1.35 : 1);
  const effectiveJump = hero.jumpForce * (state.superJumpT > 0 ? 1.28 : 1);
  const heroAction = hero.action ?? "dash";

  // 1. Update platforms (moving & disappearing & bounce anim)
  for (const p of state.platforms) {
    p.prevX = p.x;
    p.prevY = p.y;
    if (p.bounceAnim > 0) p.bounceAnim = Math.max(0, p.bounceAnim - dt);
    if (p.bumpAnim > 0) p.bumpAnim = Math.max(0, p.bumpAnim - dt);

    if (p.def.kind === "moving") {
      const range = p.def.moveRange ?? 30;
      const speed = p.def.moveSpeed ?? 24;
      if (p.def.moveAxis === "y") {
        p.y += p.dir * speed * dt;
        if (p.y >= p.def.y + range) {
          p.y = p.def.y + range;
          p.dir = -1;
        } else if (p.y <= p.def.y - range * 0.25) {
          p.y = p.def.y - range * 0.25;
          p.dir = 1;
        }
      } else {
        p.x += p.dir * speed * dt;
        if (p.x >= p.def.x + range) {
          p.x = p.def.x + range;
          p.dir = -1;
        } else if (p.x <= p.def.x) {
          p.x = p.def.x;
          p.dir = 1;
        }
      }
    } else if (p.def.kind === "disappearing") {
      if (p.disappearPhase === "shaking") {
        p.disappearTimer -= dt;
        if (p.disappearTimer <= 0) {
          p.disappearPhase = "gone";
          p.disappearTimer = DISAPPEAR_GONE_SEC;
          emitDustBurst16Bit(state.particles, p.x + p.w * 0.25, p.y + 3, "#E4DCC8", 3, 0);
          emitDustBurst16Bit(state.particles, p.x + p.w * 0.5, p.y + 3, "#D2C4A8", 4, 0);
          emitDustBurst16Bit(state.particles, p.x + p.w * 0.75, p.y + 3, "#E4DCC8", 3, 0);
        }
      } else if (p.disappearPhase === "gone") {
        p.disappearTimer -= dt;
        if (p.disappearTimer <= 0) {
          p.disappearPhase = "solid";
          p.disappearTimer = 0;
          emitSparkBurst16Bit(state.particles, p.x + p.w * 0.5, p.y + 2, "#FFF3B0", "#FFFFFF", 5);
        }
      }
    }
  }

  // Carry player if riding a moving or conveyor platform
  if (state.grounded && state.standingPlatIndex !== null) {
    const plat = state.platforms[state.standingPlatIndex];
    if (plat && plat.disappearPhase !== "gone") {
      state.px += plat.x - plat.prevX;
      state.py += plat.y - plat.prevY;
      if (plat.def.kind === "conveyor") {
        state.px += (plat.def.conveyorSpeed ?? 26) * dt;
      }
    }
  }

  // 2. Coyote & Jump buffer timers
  if (state.grounded) {
    state.coyoteT = 0.1;
    state.jumpsLeft = hero.maxJumps;
  } else {
    state.coyoteT = Math.max(0, state.coyoteT - dt);
  }

  if (effectiveJumpPressed) {
    state.jumpBufferT = 0.1;
  } else {
    state.jumpBufferT = Math.max(0, state.jumpBufferT - dt);
  }

  // 3. Button B action: Shoot OR Dash
  if (effectiveDashPressed) {
    if (heroAction === "shoot") {
      if (state.shootCooldownT <= 0 && state.projectiles.length < 5) {
        const kind = hero.projectileKind ?? "star";
        state.shootCooldownT = 0.26;
        state.recoilX = -state.dir * 2;
        state.muzzleFlashT = 0.036;
        state.projectiles.push({
          x: state.px + (state.dir > 0 ? PLAYER_SIZE : -4),
          y: state.py + 2,
          vx: state.dir * 160,
          vy: kind === "snowball" ? -26 : 0,
          kind,
          life: 1.25,
          trail: [],
        });
        emitSparkBurst16Bit(
          state.particles,
          state.px + (state.dir > 0 ? PLAYER_SIZE : 0),
          state.py + 4,
          palette.accent,
          "#FFF9E6",
          4
        );
        addBurst(
          state,
          state.px + (state.dir > 0 ? PLAYER_SIZE : 0),
          state.py + 4,
          palette.accent,
          3
        );
        sfxOut.push("shoot");
      }
    } else if (hero.dashEnabled && state.dashCooldownT <= 0 && state.dashT <= 0) {
      state.dashT = 0.14;
      state.dashCooldownT = 0.45;
      state.vx = state.dir * Math.max(150, effectiveSpeed * 2.15);
      state.vy = Math.min(state.vy, 0);
      state.squashX = 1.22;
      state.squashY = 0.82;
      emitDustBurst16Bit(
        state.particles,
        state.px + (state.dir > 0 ? 1 : PLAYER_SIZE - 1),
        state.py + PLAYER_SIZE - 1,
        "#E4DCC8",
        4,
        -state.dir
      );
      addDust(state, state.px + (state.dir > 0 ? 1 : PLAYER_SIZE - 1), state.py + PLAYER_SIZE - 1, 4, 28);
      addBurst(state, state.px + 4, state.py + 4, hero.color, 4);
      sfxOut.push("dash");
    }
  }

  // 4. Horizontal velocity
  if (state.dashT > 0) {
    state.dashT = Math.max(0, state.dashT - dt);
    if (state.dashT <= 0) {
      state.vx *= 0.5;
    }
  } else {
    let moveAxis = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (subgenre === "runner" && moveAxis === 0) {
      moveAxis = 1;
    }
    if (moveAxis !== 0) {
      state.dir = moveAxis > 0 ? 1 : -1;
    }
    const targetVx = moveAxis * effectiveSpeed;
    if (state.onIce && state.grounded) {
      const accel = moveAxis !== 0 ? 180 : 52;
      if (state.vx < targetVx) state.vx = Math.min(targetVx, state.vx + accel * dt);
      else if (state.vx > targetVx) state.vx = Math.max(targetVx, state.vx - accel * dt);
    } else {
      state.vx = targetVx;
    }
  }

  // 5. Jump trigger (ground / coyote OR double jump)
  if (state.vy >= 0) {
    state.bounceLaunch = false;
  }
  if (state.jumpBufferT > 0) {
    if (state.coyoteT > 0) {
      state.vy = -effectiveJump;
      state.bounceLaunch = false;
      state.grounded = false;
      state.standingPlatIndex = null;
      state.coyoteT = 0;
      state.jumpBufferT = 0;
      state.jumpsLeft = Math.max(0, hero.maxJumps - 1);
      state.squashX = 0.82;
      state.squashY = 1.22;
      addDust(state, state.px + 4, state.py + PLAYER_SIZE, 4, 22);
      addBurst(state, state.px + 4, state.py + PLAYER_SIZE, "#FFFFFF", 3);
      sfxOut.push("jump");
    } else if (state.jumpsLeft > 0) {
      state.vy = -effectiveJump * 0.94;
      state.bounceLaunch = false;
      state.jumpsLeft -= 1;
      state.jumpBufferT = 0;
      state.squashX = 0.84;
      state.squashY = 1.18;
      addDust(state, state.px + 4, state.py + PLAYER_SIZE, 4, 20);
      addBurst(state, state.px + 4, state.py + PLAYER_SIZE, palette.accent, 4);
      sfxOut.push("doubleJump");
    }
  }

  // Variable jump cut when releasing early (only for player-initiated jumps, not bounce pads)
  if (!state.bounceLaunch && !input.jumpHeld && state.vy < -effectiveJump * 0.45) {
    state.vy *= 0.88;
  }

  // 6. Gravity & horizontal step
  const prevX = state.px;
  const prevY = state.py;
  state.px += state.vx * dt;

  if (subgenre === "jumper") {
    if (state.px < -PLAYER_SIZE + 2) state.px = level.width - 2;
    else if (state.px > level.width - 2) state.px = -PLAYER_SIZE + 2;
  } else {
    state.px = clamp(state.px, 0, level.width - PLAYER_SIZE);
  }

  if (state.dashT <= 0) {
    state.vy = Math.min(270, state.vy + hero.gravity * dt);
  }

  // 6b. Updraft wind zones (gentle lift + jump boost)
  const windZones = level.windZones ?? [];
  let inWindZone = false;
  for (const wz of windZones) {
    if (rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, wz.x, wz.y, wz.w, wz.h)) {
      inWindZone = true;
      state.vy -= (hero.gravity + wz.force * 0.55) * dt;
      const maxLiftVy = -Math.min(135, wz.force * 0.48);
      if (state.vy < maxLiftVy) state.vy = maxLiftVy;
      break;
    }
  }
  if (inWindZone && input.jumpPressed) {
    state.vy = Math.min(state.vy, -effectiveJump * 0.85);
    addBurst(state, state.px + 4, state.py + PLAYER_SIZE, "#E0F2FE", 4);
  }

  state.py += state.vy * dt;

  // 7. Platform collisions
  let hitHazard = false;
  let newGrounded = false;
  let newStandingIndex: number | null = null;
  let newOnIce = false;

  for (const p of state.platforms) {
    if (p.disappearPhase === "gone" || p.broken) continue;

    if (p.def.kind === "hazard") {
      if (
        rectsOverlap(
          state.px + 1,
          state.py + 1,
          PLAYER_SIZE - 2,
          PLAYER_SIZE - 1,
          p.x,
          p.y + 1,
          p.w,
          p.h
        )
      ) {
        hitHazard = true;
      }
      continue;
    }

    const isOneWay = subgenre === "jumper" && p.def.y < level.height - 22;
    const topSnapTol = p.def.kind === "moving" ? 6 : 4;
    const xMargin = state.standingPlatIndex === p.index && p.def.kind === "moving" ? 0 : 1;

    if (
      state.vy >= 0 &&
      prevY + PLAYER_SIZE <= p.prevY + topSnapTol &&
      state.py + PLAYER_SIZE >= p.y &&
      state.px + PLAYER_SIZE - xMargin > p.x &&
      state.px + xMargin < p.x + p.w
    ) {
      if (p.def.kind === "bounce") {
        state.py = p.y - PLAYER_SIZE;
        state.vy = -((p.def.bounceForce ?? 205) * 0.86);
        state.bounceLaunch = true;
        state.jumpsLeft = Math.max(1, hero.maxJumps - 1);
        p.bounceAnim = 0.22;
        addBurst(state, state.px + 4, p.y, palette.accent, 5);
        sfxOut.push("bounce");
        newGrounded = false;
        continue;
      }

      state.py = p.y - PLAYER_SIZE;
      state.vy = 0;
      state.bounceLaunch = false;
      newGrounded = true;
      newStandingIndex = p.index;
      if (p.def.kind === "ice") newOnIce = true;
      if (p.def.kind === "disappearing" && p.disappearPhase === "solid") {
        p.disappearPhase = "shaking";
        p.disappearTimer = DISAPPEAR_SHAKE_SEC;
      }
      continue;
    }

    if (isInteractiveBlock(p.def.kind)) {
      // Head-bonk from below
      if (
        state.vy < 0 &&
        prevY >= p.prevY + p.h - 4 &&
        state.py <= p.y + p.h &&
        state.px + PLAYER_SIZE - 1 > p.x &&
        state.px + 1 < p.x + p.w
      ) {
        state.py = p.y + p.h;
        state.vy = 18;
        if (p.def.kind === "mystery") {
          triggerMysteryBlock(state, p, level, palette, sfxOut);
        } else {
          breakBlock(state, p, palette, sfxOut);
          continue;
        }
      }
    }

    if (!isOneWay && (p.def.h >= 14 || isInteractiveBlock(p.def.kind))) {
      if (
        rectsOverlap(
          state.px,
          state.py + 1,
          PLAYER_SIZE,
          PLAYER_SIZE - 2,
          p.x,
          p.y,
          p.w,
          p.h
        )
      ) {
        if (state.dashT > 0 && isInteractiveBlock(p.def.kind)) {
          if (p.def.kind === "mystery") {
            triggerMysteryBlock(state, p, level, palette, sfxOut);
          } else {
            breakBlock(state, p, palette, sfxOut);
            continue;
          }
        }
        if (prevX + PLAYER_SIZE <= p.prevX + 2) {
          state.px = p.x - PLAYER_SIZE;
          state.vx = 0;
        } else if (prevX >= p.prevX + p.def.w - 2) {
          state.px = p.x + p.def.w;
          state.vx = 0;
        }
      }
    }
  }

  if (!wasGrounded && newGrounded) {
    state.squashX = 1.24;
    state.squashY = 0.78;
    emitDustBurst16Bit(state.particles, state.px + 4, state.py + PLAYER_SIZE, "#E4DCC8", 4, 0);
    addDust(state, state.px + 4, state.py + PLAYER_SIZE, 5, 26);
  }
  const curVxSign = Math.abs(state.vx) > 12 ? Math.sign(state.vx) : 0;
  if (newGrounded && curVxSign !== 0 && curVxSign !== state.prevVxSign) {
    emitDustBurst16Bit(
      state.particles,
      state.px + (curVxSign > 0 ? 1 : PLAYER_SIZE - 1),
      state.py + PLAYER_SIZE,
      newOnIce ? "#C8ECFF" : "#E4DCC8",
      3,
      -curVxSign
    );
  }
  if (newGrounded && newOnIce && Math.abs(state.vx) > 20 && state.trailCooldownT <= 0) {
    emitSlideTrail16Bit(state.particles, state.px + 4, state.py + PLAYER_SIZE, "#C8ECFF");
  }
  state.prevVxSign = curVxSign;
  state.grounded = newGrounded;
  state.standingPlatIndex = newStandingIndex;
  state.onIce = newOnIce;

  if (state.py > level.height + 16) {
    respawnPlayer(state, sfxOut);
    updateCamera(state, level, dt);
    updateSparks(state, dt);
    return sfxOut;
  }

  if (hitHazard && state.hurtFlashT <= 0) {
    handlePlayerHit(state, sfxOut, true);
    updateCamera(state, level, dt);
    updateSparks(state, dt);
    return sfxOut;
  }

  // 8. Checkpoints
  for (let i = 0; i < level.checkpoints.length; i += 1) {
    const cp = level.checkpoints[i];
    if (state.checkpointsHit[i] && state.checkpointsRaise[i] < 1) {
      state.checkpointsRaise[i] = Math.min(1, state.checkpointsRaise[i] + dt * 3.2);
    }
    if (
      !state.checkpointsHit[i] &&
      rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, cp.x - 2, cp.y - 6, 10, 14)
    ) {
      state.checkpointsHit[i] = true;
      state.respawnX = cp.x;
      state.respawnY = cp.y - 2;
      state.toastText = "CHECKPOINT";
      state.toastT = 1.2;
      addBurst(state, cp.x + 3, cp.y, "#6AA332", 6);
      sfxOut.push("checkpoint");
    }
  }

  // 9. Teleports
  if (state.teleportCooldownT <= 0) {
    for (const tp of level.teleports) {
      if (
        rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, tp.x - 1, tp.y - 1, 10, 10)
      ) {
        addBurst(state, state.px + 4, state.py + 4, tp.color ?? "#50B7F9", 6);
        state.px = tp.targetX;
        state.py = tp.targetY;
        state.vy = -40;
        state.grounded = false;
        state.standingPlatIndex = null;
        state.teleportCooldownT = 0.65;
        state.hurtFlashT = Math.max(state.hurtFlashT, 0.6);
        addBurst(state, state.px + 4, state.py + 4, tp.color ?? "#50B7F9", 6);
        sfxOut.push("teleport");
        break;
      }
    }
  }

  // 9b. Switches -> spawn solid bridges
  const switches = level.switches ?? [];
  for (let i = 0; i < switches.length; i += 1) {
    if (state.switchesActivated[i]) continue;
    const sw = switches[i];
    if (
      rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, sw.x - 1, sw.y - 1, 10, 10)
    ) {
      state.switchesActivated[i] = true;
      const bridgeDef: PlatformTile = {
        x: sw.bridgeX,
        y: sw.bridgeY,
        w: sw.bridgeW ?? 44,
        h: 7,
        kind: "solid",
      };
      state.platforms.push({
        def: bridgeDef,
        index: state.platforms.length,
        x: bridgeDef.x,
        y: bridgeDef.y,
        w: bridgeDef.w,
        h: bridgeDef.h,
        prevX: bridgeDef.x,
        prevY: bridgeDef.y,
        dir: 1,
        disappearPhase: "solid",
        disappearTimer: 0,
        bounceAnim: 0,
        used: false,
        broken: false,
        bumpAnim: 0,
        fromSwitchIndex: i,
      });
      state.score += 15;
      state.toastText = "МОСТ ОТКРЫТ";
      state.toastT = 1.4;
      triggerShake(state, 0.14, 1.5);
      addBurst(state, sw.x + 4, sw.y + 4, sw.color ?? palette.accent, 6);
      addBurst(state, sw.bridgeX + (sw.bridgeW ?? 44) * 0.5, sw.bridgeY + 3, sw.color ?? palette.accent, 6);
      sfxOut.push("switch");
    }
  }

  // 9c. Keys
  const keys = level.keys ?? [];
  for (let i = 0; i < keys.length; i += 1) {
    if (state.keysGot[i]) continue;
    const k = keys[i];
    if (rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, k.x - 4, k.y - 4, 10, 10)) {
      state.keysGot[i] = true;
      state.keysCollected += 1;
      state.keyBounceT = 0.15;
      state.score += 20;
      state.toastText =
        state.keysCollected >= state.totalKeys
          ? "ДВЕРЬ ОТКРЫТА!"
          : `КЛЮЧ ${state.keysCollected}/${state.totalKeys}`;
      state.toastT = 1.4;
      emitStarBurst16Bit(state.particles, k.x, k.y, "#F2C94C", 4);
      addBurst(state, k.x, k.y, "#F2C94C", 6);
      sfxOut.push("key");
    }
  }

  // 9d. Power-ups
  const powerUps = level.powerUps ?? [];
  for (let i = 0; i < powerUps.length; i += 1) {
    if (state.powerUpsGot[i]) continue;
    const pu = powerUps[i];
    if (rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, pu.x - 4, pu.y - 4, 10, 10)) {
      state.powerUpsGot[i] = true;
      applyPowerUpEffect(state, pu.kind, pu.x, pu.y, sfxOut);
    }
  }

  // 9e. Spawned power-ups from mystery blocks
  for (const sp of state.spawnedPowerUps) {
    if (sp.got) continue;
    if (sp.y < sp.baseY || sp.vy < 0) {
      sp.y += sp.vy * dt;
      sp.vy += 220 * dt;
      if (sp.y >= sp.baseY && sp.vy >= 0) {
        sp.y = sp.baseY;
        sp.vy = 0;
      }
    }
    if (rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, sp.x - 4, sp.y - 4, 10, 10)) {
      sp.got = true;
      applyPowerUpEffect(state, sp.kind, sp.x, sp.y, sfxOut);
    }
  }

  // 10. Coins (with magnet attraction)
  const playerCenterX = state.px + PLAYER_SIZE * 0.5;
  const playerCenterY = state.py + PLAYER_SIZE * 0.5;
  for (let i = 0; i < state.coinPositions.length; i += 1) {
    if (state.coinsGot[i]) continue;
    const c = state.coinPositions[i];
    if (state.magnetT > 0) {
      const dx = playerCenterX - c.x;
      const dy = playerCenterY - c.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.5 && dist < 46) {
        const pull = 125 * dt;
        c.x += (dx / dist) * pull;
        c.y += (dy / dist) * pull;
      }
    }
    if (rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, c.x - 4, c.y - 4, 8, 8)) {
      state.coinsGot[i] = true;
      state.coinsCollected += 1;
      state.levelCoinsGotCount += 1;
      state.coinBounceT = 0.15;
      state.score += 10;
      emitStarBurst16Bit(state.particles, c.x, c.y, palette.accent, 4);
      addBurst(state, c.x, c.y, palette.accent, 4);
      sfxOut.push("coin");
    }
  }

  // 10b. Update Projectiles & check hits on enemies/boss
  const activeProjectiles: RuntimeProjectile[] = [];
  for (const proj of state.projectiles) {
    if (!proj.trail) proj.trail = [];
    proj.trail.push({ x: proj.x, y: proj.y });
    if (proj.trail.length > 3) proj.trail.shift();
    proj.x += proj.vx * dt;
    if (proj.kind === "snowball") {
      proj.vy += 120 * dt;
    }
    proj.y += proj.vy * dt;
    proj.life -= dt;
    if (proj.life <= 0 || proj.x < -8 || proj.x > level.width + 8 || proj.y > level.height + 8) {
      continue;
    }

    let consumed = false;

    // Hit enemies
    for (let i = 0; i < state.enemies.length; i += 1) {
      const en = state.enemies[i];
      if (!en.alive) continue;
      if (rectsOverlap(proj.x, proj.y, 4, 4, en.x, en.y, 8, 8)) {
        en.alive = false;
        consumed = true;
        state.score += 25;
        state.deathEffects.push(
          createDeathEffect({
            kind: "enemy_blast",
            x: en.x - 2,
            y: en.y - 2,
            sprite: level.enemies[en.index]?.sprite ?? "slime",
            scale: 2,
            flipX: en.dir < 0,
            primary: palette.hazard,
            primaryLight: "#FFFFFF",
            primaryDark: "#7F1D1D",
            accent: palette.accent,
            outline: "#101418",
            scoreLabel: "+25",
          })
        );
        addBurst(state, en.x + 4, en.y + 4, "#FFFFFF", 6);
        sfxOut.push("stomp");
        break;
      }
    }

    // Hit boss
    if (!consumed && state.boss && state.boss.alive) {
      const b = state.boss;
      if (rectsOverlap(proj.x, proj.y, 4, 4, b.x, b.y, BOSS_SIZE, BOSS_SIZE)) {
        consumed = true;
        damageBoss(state, b, palette, sfxOut, level.boss?.sprite ?? "dragon");
      }
    }

    // Hit interactive mystery / breakable blocks
    if (!consumed) {
      for (const p of state.platforms) {
        if (p.broken || !isInteractiveBlock(p.def.kind)) continue;
        if (rectsOverlap(proj.x, proj.y, 4, 4, p.x, p.y, p.w, p.h)) {
          consumed = true;
          if (p.def.kind === "mystery") {
            triggerMysteryBlock(state, p, level, palette, sfxOut);
          } else {
            breakBlock(state, p, palette, sfxOut);
          }
          break;
        }
      }
    }

    if (!consumed) {
      activeProjectiles.push(proj);
    }
  }
  state.projectiles = activeProjectiles;

  // 11. Enemies (patrol, jumper, flyer + stomp)
  for (let i = 0; i < state.enemies.length; i += 1) {
    const en = state.enemies[i];
    if (!en.alive) continue;
    const edef = level.enemies[i];
    en.phase += dt * 3.2;

    if (edef.behavior === "flyer") {
      en.x += en.dir * edef.speed * dt;
      if (en.x >= en.baseX + edef.range) {
        en.x = en.baseX + edef.range;
        en.dir = -1;
      } else if (en.x <= en.baseX - edef.range) {
        en.x = en.baseX - edef.range;
        en.dir = 1;
      }
      en.y = en.baseY + Math.sin(en.phase) * 7;
    } else if (edef.behavior === "jumper") {
      en.x += en.dir * edef.speed * 0.7 * dt;
      if (en.x >= en.baseX + edef.range) {
        en.x = en.baseX + edef.range;
        en.dir = -1;
      } else if (en.x <= en.baseX - edef.range) {
        en.x = en.baseX - edef.range;
        en.dir = 1;
      }
      en.jumpCooldown -= dt;
      if (en.jumpCooldown <= 0 && en.y >= en.baseY - 0.5) {
        en.vy = -105;
        en.jumpCooldown = 1.1;
      }
      en.vy += hero.gravity * 0.85 * dt;
      en.y += en.vy * dt;
      if (en.y > en.baseY) {
        en.y = en.baseY;
        en.vy = 0;
      }
    } else {
      en.x += en.dir * edef.speed * dt;
      if (en.x >= en.baseX + edef.range) {
        en.x = en.baseX + edef.range;
        en.dir = -1;
      } else if (en.x <= en.baseX - edef.range) {
        en.x = en.baseX - edef.range;
        en.dir = 1;
      }
    }

    if (
      rectsOverlap(
        state.px + 1,
        state.py + 1,
        PLAYER_SIZE - 2,
        PLAYER_SIZE - 1,
        en.x + 1,
        en.y + 1,
        6,
        7
      )
    ) {
      const stomped = edef.stompable && state.vy > 0 && prevY + PLAYER_SIZE <= en.y + 5;
      if (stomped) {
        en.alive = false;
        state.vy = -125;
        state.jumpsLeft = Math.max(1, hero.maxJumps - 1);
        state.score += 25;
        state.hitstopT = Math.max(state.hitstopT, 0.04);
        state.deathEffects.push(
          createDeathEffect({
            kind: "enemy_stomp",
            x: en.x - 2,
            y: en.y - 2,
            sprite: edef.sprite,
            scale: 2,
            flipX: en.dir < 0,
            primary: palette.hazard,
            primaryLight: "#FFFFFF",
            primaryDark: "#7F1D1D",
            accent: palette.accent,
            outline: "#101418",
            scoreLabel: "+25",
          })
        );
        emitSparkBurst16Bit(state.particles, en.x + 4, en.y + 4, "#FFFFFF", palette.accent, 6);
        addBurst(state, en.x + 4, en.y + 4, "#FFFFFF", 6);
        sfxOut.push("stomp");
      } else if (state.hurtFlashT <= 0) {
        handlePlayerHit(state, sfxOut, true);
        break;
      }
    }
  }

  // 11b. Mini-boss (16x16 scaled)
  if (state.boss && state.boss.alive && level.boss) {
    const b = state.boss;
    const bdef = level.boss;
    const prevBossY = b.y;
    if (b.hitFlashT > 0) b.hitFlashT = Math.max(0, b.hitFlashT - dt);
    b.phase += dt * 2.4;

    if (bdef.pattern === "swoop") {
      const prevBossX = b.x;
      b.x += b.dir * bdef.speed * dt;
      if (b.x >= b.baseX + bdef.range) {
        b.x = b.baseX + bdef.range;
        b.dir = -1;
      } else if (b.x <= b.baseX - bdef.range) {
        b.x = b.baseX - bdef.range;
        b.dir = 1;
      }
      // Arc upward from baseY to baseY - 20 so swoop never plunges through the arena floor
      b.y = b.baseY - (1 - Math.cos(b.phase)) * 10;

      for (const p of state.platforms) {
        if (p.def.kind === "hazard" || p.disappearPhase === "gone" || p.broken) continue;
        if (!rectsOverlap(b.x, b.y, BOSS_SIZE, BOSS_SIZE, p.x, p.y, p.w, p.h)) {
          continue;
        }
        if (prevBossY + BOSS_SIZE <= p.y + 4) {
          b.y = p.y - BOSS_SIZE;
        } else if (p.y - BOSS_SIZE >= 18) {
          b.y = p.y - BOSS_SIZE;
        } else {
          b.x = prevBossX;
          b.dir = b.dir === 1 ? -1 : 1;
        }
      }
    } else if (bdef.pattern === "hop") {
      b.x += b.dir * bdef.speed * 0.85 * dt;
      if (b.x >= b.baseX + bdef.range) {
        b.x = b.baseX + bdef.range;
        b.dir = -1;
      } else if (b.x <= b.baseX - bdef.range) {
        b.x = b.baseX - bdef.range;
        b.dir = 1;
      }
      b.hopCooldown -= dt;
      if (b.hopCooldown <= 0 && b.y >= b.baseY - 0.5) {
        b.vy = -125;
        b.hopCooldown = 1.25;
      }
      b.vy += hero.gravity * 0.9 * dt;
      b.y += b.vy * dt;
      if (b.y > b.baseY) {
        b.y = b.baseY;
        b.vy = 0;
      }
    } else {
      b.x += b.dir * bdef.speed * dt;
      if (b.x >= b.baseX + bdef.range) {
        b.x = b.baseX + bdef.range;
        b.dir = -1;
      } else if (b.x <= b.baseX - bdef.range) {
        b.x = b.baseX - bdef.range;
        b.dir = 1;
      }
    }

    if (
      rectsOverlap(
        state.px + 1,
        state.py + 1,
        PLAYER_SIZE - 2,
        PLAYER_SIZE - 1,
        b.x + 1,
        b.y + 1,
        BOSS_SIZE - 2,
        BOSS_SIZE - 2
      )
    ) {
      const bossTopRef = Math.max(b.y, prevBossY);
      const stompedBoss =
        state.vy >= 0 &&
        (prevY + PLAYER_SIZE <= bossTopRef + 10 ||
          state.py + PLAYER_SIZE * 0.5 <= b.y + BOSS_SIZE * 0.55);
      if (stompedBoss) {
        state.py = Math.min(state.py, b.y - PLAYER_SIZE);
        state.vy = -155;
        state.hurtFlashT = Math.max(state.hurtFlashT, 0.35);
        state.jumpsLeft = Math.max(1, hero.maxJumps - 1);
        if (b.hitFlashT <= 0) {
          damageBoss(state, b, palette, sfxOut, level.boss?.sprite ?? "dragon");
        }
      } else if (state.hurtFlashT <= 0 && b.hitFlashT <= 0) {
        handlePlayerHit(state, sfxOut, true);
      }
    }
  }

  // 12. Goal check (locked by keys or living boss)
  if (
    rectsOverlap(
      state.px,
      state.py,
      PLAYER_SIZE,
      PLAYER_SIZE,
      level.goal.x - 1,
      level.goal.y - 1,
      10,
      10
    )
  ) {
    const coinsRequired = level.goalCoinsRequired ?? 0;
    const coinsLocked = coinsRequired > 0 && state.levelCoinsGotCount < coinsRequired;
    const keysLocked = state.totalKeys > 0 && state.keysCollected < state.totalKeys;
    const bossLocked = Boolean(state.boss && state.boss.alive);
    if (coinsLocked) {
      if (state.toastT <= 0) {
        state.toastText = `СОБЕРИ ЕЩЁ ${coinsRequired - state.levelCoinsGotCount}`;
        state.toastT = 1.2;
      }
    } else if (keysLocked) {
      if (state.toastT <= 0) {
        state.toastText = `КЛЮЧИ: ${state.keysCollected}/${state.totalKeys}`;
        state.toastT = 1.0;
      }
    } else if (bossLocked) {
      if (state.toastT <= 0) {
        state.toastText = "ПОБЕДИ БОССА";
        state.toastT = 1.0;
      }
    } else if (state.levelIndex + 1 < state.totalLevels) {
      state.score += 50;
      startLevelTransition(state);
      state.vy = -85;
      triggerShake(state, 0.18, 1.5);
      addBurst(state, level.goal.x + 4, level.goal.y + 4, palette.accent, 10);
      sfxOut.push("levelClear");
    } else {
      state.won = true;
      state.score += 50;
      state.toastText = "ПОБЕДА";
      state.toastT = 3;
      addBurst(state, level.goal.x + 4, level.goal.y + 4, palette.accent, 10);
      sfxOut.push("win");
    }
  }

  updateCamera(state, level, dt);
  updateSparks(state, dt);
  state.particles = stepParticles16Bit(state.particles, dt);
  state.deathEffects = stepDeathEffects(state.deathEffects, dt);
  return sfxOut;
}

function isInteractiveBlock(kind: PlatformTile["kind"]): boolean {
  return kind === "mystery" || kind === "breakable";
}

function applyPowerUpEffect(
  state: PlatformerSimState,
  kind: PowerUpType,
  x: number,
  y: number,
  sfxOut: RetroSfxKind[]
): void {
  state.score += 15;
  if (kind === "shield") {
    state.shieldActive = true;
    state.toastText = "ЩИТ";
  } else if (kind === "superJump") {
    state.superJumpT = 9;
    state.toastText = "СУПЕР-ПРЫЖОК";
  } else if (kind === "magnet") {
    state.magnetT = 9;
    state.toastText = "МАГНИТ";
  } else if (kind === "speed") {
    state.speedT = 9;
    state.toastText = "УСКОРЕНИЕ";
  }
  state.toastT = 1.4;
  emitStarBurst16Bit(state.particles, x, y, "#FFFFFF", 5);
  addBurst(state, x, y, "#FFFFFF", 7);
  sfxOut.push("powerup");
}

function triggerMysteryBlock(
  state: PlatformerSimState,
  p: RuntimePlatform,
  level: LevelDef,
  palette: WorldPalette,
  sfxOut: RetroSfxKind[]
): void {
  if (p.used) return;
  p.used = true;
  p.bumpAnim = 0.2;
  const reward = p.def.reward ?? "coin";
  const cx = p.x + p.w * 0.5;
  if (reward === "powerUp") {
    const kind: PowerUpType = level.powerUps?.[0]?.kind ?? "shield";
    state.spawnedPowerUps.push({
      x: cx,
      y: p.y - 6,
      vy: -75,
      baseY: p.y - 10,
      kind,
      got: false,
    });
    emitSparkBurst16Bit(state.particles, cx, p.y, "#FFF3B0", "#FFFFFF", 6);
    addBurst(state, cx, p.y, "#FFF3B0", 7);
    sfxOut.push("powerup");
  } else {
    state.score += 10;
    state.coinsCollected += 1;
    state.levelCoinsGotCount += 1;
    state.coinBounceT = 0.15;
    emitStarBurst16Bit(state.particles, cx, p.y - 2, palette.accent, 4);
    addBurst(state, cx, p.y - 2, palette.accent, 6);
    sfxOut.push("coin");
  }
}

function breakBlock(
  state: PlatformerSimState,
  p: RuntimePlatform,
  palette: WorldPalette,
  sfxOut: RetroSfxKind[]
): void {
  if (p.broken) return;
  p.broken = true;
  state.score += 5;
  state.hitstopT = Math.max(state.hitstopT, 0.04);
  emitSparkBurst16Bit(state.particles, p.x + p.w * 0.5, p.y + p.h * 0.5, palette.platform, "#E4DCC8", 7);
  addBurst(state, p.x + p.w * 0.5, p.y + p.h * 0.5, palette.platform, 8);
  sfxOut.push("stomp");
}

function damageBoss(
  state: PlatformerSimState,
  boss: RuntimeBoss,
  palette: WorldPalette,
  sfxOut: RetroSfxKind[],
  bossSprite: EnemySpriteId = "dragon"
): void {
  boss.hp -= 1;
  boss.hitFlashT = 0.25;
  state.hitstopT = Math.max(state.hitstopT, boss.hp <= 0 ? 0.07 : 0.04);
  triggerShake(state, 0.16, 2.2);
  emitSparkBurst16Bit(state.particles, boss.x + 8, boss.y + 8, palette.accent, "#FFF9E6", 7);
  addBurst(state, boss.x + 8, boss.y + 8, palette.accent, 7);
  sfxOut.push("bossHit");
  if (boss.hp <= 0) {
    boss.alive = false;
    state.score += 100;
    state.toastText = "БОСС ПОВЕРЖЕН!";
    state.toastT = 1.8;
    triggerShake(state, 0.24, 2.8);
    state.deathEffects.push(
      createDeathEffect({
        kind: "boss",
        x: boss.x - 1,
        y: boss.y - 1,
        sprite: bossSprite,
        scale: 3,
        flipX: boss.dir < 0,
        primary: palette.hazard,
        primaryLight: "#FFFFFF",
        primaryDark: "#7F1D1D",
        accent: palette.accent,
        outline: "#101418",
        scoreLabel: "+100",
      })
    );
    addBurst(state, boss.x + 8, boss.y + 8, "#FFFFFF", 12);
  }
}

function updateCamera(
  state: PlatformerSimState,
  level: LevelDef,
  dt: number
): void {
  const desiredLook = level.height > 200 && level.width <= 200 ? 0 : state.dir * 12;
  state.lookAheadX += (desiredLook - state.lookAheadX) * Math.min(1, dt * 4);
  const targetX = clamp(
    state.px + state.lookAheadX - VIEW_W * 0.42,
    0,
    Math.max(0, level.width - VIEW_W)
  );
  const targetY = clamp(state.py - VIEW_H * 0.55, 0, Math.max(0, level.height - VIEW_H));
  const lerp = Math.min(1, dt * 10);
  state.camX += (targetX - state.camX) * lerp;
  state.camY += (targetY - state.camY) * lerp;
}

function updateSparks(state: PlatformerSimState, dt: number): void {
  state.sparks = state.sparks.filter((s) => {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 90 * dt;
    s.life -= dt;
    return s.life > 0;
  });
  state.dusts = state.dusts.filter((d) => {
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.life -= dt;
    return d.life > 0;
  });
}

/** Renders the 16-bit Deluxe 320x240 game world and crisp 640x480 GBA HUD onto a 2D canvas. */
export function renderPlatformerFrame(
  ctx: CanvasRenderingContext2D,
  state: PlatformerSimState,
  def: GameDefinition,
  nowMs: number
): void {
  const { hero } = def;
  const level = getActiveLevel(def, state.levelIndex);
  const palette: WorldPalette = level.palette ?? def.palette;
  const biome = inferBiome(def, level);
  const weather = inferWeather(def, level, biome);
  const vs = resolveVisualStyle(biome, level.visualStyle);
  const vp = deriveVisualPalette(palette, biome, hero.color, vs);

  const shakeX =
    state.shakeT > 0
      ? Math.round(Math.sin(nowMs * 0.085) * state.shakeMag)
      : 0;
  const shakeY =
    state.shakeT > 0
      ? Math.round(Math.cos(nowMs * 0.11) * state.shakeMag)
      : 0;
  const cx = Math.round(state.camX + shakeX);
  const cy = Math.round(state.camY + shakeY);

  const scaleX =
    ctx.canvas && ctx.canvas.width >= VIEW_W * 2 ? ctx.canvas.width / VIEW_W : 1;
  const scaleY =
    ctx.canvas && ctx.canvas.height >= VIEW_H * 2 ? ctx.canvas.height / VIEW_H : 1;
  const s = Math.min(scaleX, scaleY);

  if (s >= 2 && typeof ctx.save === "function" && typeof ctx.scale === "function") {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.scale(scaleX / 2, scaleY / 2);
  }

  // 1. 3-band backdrop + celestial + 2-layer 16-bit parallax + weather (320x240)
  renderSkyAndParallax16Bit(ctx, vs, vp, cx, cy, nowMs);
  renderWeather16Bit(ctx, weather, vs, cx, cy, nowMs);

  // 2. Platforms, bridges, wind zones, and themed surface decor
  if (level.windZones && level.windZones.length > 0) {
    renderWindZones16Bit(ctx, level.windZones, cx, cy, state.animTime, vs, biome);
  }
  const switches = level.switches ?? [];
  const renderPlatforms = state.platforms.map((p) => {
    const shakeOff =
      p.disappearPhase === "shaking" ? (Math.floor(nowMs / 45) % 2 === 0 ? 1 : -1) : 0;
    const disappearProgress =
      p.disappearPhase === "shaking"
        ? clamp(1 - p.disappearTimer / DISAPPEAR_SHAKE_SEC, 0, 1)
        : 0;
    const respawnProgress =
      p.disappearPhase === "gone" && p.disappearTimer <= DISAPPEAR_RESPAWN_WARN_SEC
        ? clamp(1 - p.disappearTimer / DISAPPEAR_RESPAWN_WARN_SEC, 0, 1)
        : 0;
    return {
      ...p.def,
      baseX: p.def.x,
      baseY: p.def.y,
      x: p.x + shakeOff,
      y: p.y + (p.bounceAnim > 0 ? 1 : 0),
      w: p.w,
      h: p.h,
      visible: p.disappearPhase !== "gone" && !p.broken,
      blinkT: p.disappearPhase === "shaking" ? p.disappearTimer : 0,
      disappearProgress,
      respawnProgress,
      used: p.used,
      bumpAnim: p.bumpAnim,
    };
  });
  const occupiedPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < state.coinPositions.length; i += 1) {
    if (!state.coinsGot[i]) occupiedPoints.push(state.coinPositions[i]);
  }
  for (let i = 0; i < (level.keys?.length ?? 0); i += 1) {
    if (!state.keysGot[i] && level.keys?.[i]) occupiedPoints.push(level.keys[i]);
  }
  for (let i = 0; i < (level.powerUps?.length ?? 0); i += 1) {
    if (!state.powerUpsGot[i] && level.powerUps?.[i]) occupiedPoints.push(level.powerUps[i]);
  }
  for (const cp of level.checkpoints) occupiedPoints.push(cp);
  for (const sw of switches) occupiedPoints.push({ x: sw.x, y: sw.y });
  for (const tp of level.teleports) occupiedPoints.push({ x: tp.x, y: tp.y });

  renderPlatformsAndDecor16Bit(
    ctx,
    renderPlatforms,
    switches,
    state.switchesActivated,
    vs,
    vp,
    cx,
    cy,
    nowMs,
    weather,
    occupiedPoints
  );

  // 3. Teleports (320x240 with pixel glow)
  for (const tp of level.teleports) {
    const tx = Math.round((tp.x - cx) * 2);
    const ty = Math.round((tp.y - cy) * 2);
    const pulse = Math.floor(nowMs / 160) % 2 === 0;
    const tpColor = tp.color ?? "#50B7F9";
    renderPixelGlow16Bit(ctx, tx + 8, ty + 8, 12, tpColor, 0.24);
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(tx - 1, ty - 1, 18, 18);
    ctx.fillStyle = tpColor;
    ctx.fillRect(tx, ty, 16, 16);
    ctx.fillStyle = pulse ? "#FFFFFF" : vp.skyMid;
    ctx.fillRect(tx + 4, ty + 4, 8, 8);
    ctx.fillStyle = pulse ? vp.accentLight : tp.color ?? "#50B7F9";
    ctx.fillRect(tx + 6, ty + 6, 4, 4);
  }

  // 4. Switches (16x16 in 320x240)
  for (let i = 0; i < switches.length; i += 1) {
    const sw = switches[i];
    const active = state.switchesActivated[i];
    drawPixelSprite16Bit(
      ctx,
      active ? SWITCH_ON_MATRIX : SWITCH_OFF_MATRIX,
      (sw.x - cx) * 2,
      (sw.y - cy) * 2,
      {
        primary: sw.color ?? vp.accent,
        primaryLight: vp.accentLight,
        primaryDark: vp.accentDark,
        accent: "#6AA332",
        scale: 2,
      }
    );
  }

  // 5. Checkpoints (16-bit animated flag pole)
  for (let i = 0; i < level.checkpoints.length; i += 1) {
    const cp = level.checkpoints[i];
    const rx = Math.round((cp.x - cx) * 2);
    const ry = Math.round((cp.y - cy) * 2);
    renderAnimatedFlag16Bit(ctx, rx, ry, {
      active: state.checkpointsHit[i],
      raiseProgress: state.checkpointsRaise[i] ?? (state.checkpointsHit[i] ? 1 : 0),
      vp,
      nowMs,
    });
  }

  const bob2 = Math.round(Math.sin(nowMs / 190) * 2);

  // 6. Keys (16x16 with pixel glow)
  const keys = level.keys ?? [];
  for (let i = 0; i < keys.length; i += 1) {
    if (state.keysGot[i]) continue;
    const k = keys[i];
    const kx = (k.x - 4 - cx) * 2;
    const ky = (k.y - 4 - cy) * 2 + bob2;
    renderPixelGlow16Bit(ctx, kx + 8, ky + 8, 10, "#F2C94C", 0.22);
    drawPixelSprite16Bit(
      ctx,
      ITEM_MATRICES.key,
      kx,
      ky,
      {
        primary: "#F2C94C",
        primaryLight: "#FFF7C2",
        primaryDark: "#B5841A",
        accent: "#FFF4C2",
        scale: 2,
      }
    );
    if (Math.floor(nowMs / 180 + i * 3) % 7 === 0) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(Math.round(kx + 11), Math.round(ky + 2), 3, 1);
      ctx.fillRect(Math.round(kx + 12), Math.round(ky + 1), 1, 3);
    }
  }

  // 7. Power-ups (16x16 with aura)
  const powerUps = level.powerUps ?? [];
  const powerUpColors: Record<string, { main: string; light: string; dark: string }> = {
    shield: { main: "#50B7F9", light: "#BCE8FF", dark: "#226FA3" },
    superJump: { main: "#6AA332", light: "#B8EB81", dark: "#3D6914" },
    magnet: { main: "#C9483B", light: "#F59A90", dark: "#7D231B" },
    speed: { main: "#F2C94C", light: "#FFF5B8", dark: "#B08618" },
  };
  for (let i = 0; i < powerUps.length; i += 1) {
    if (state.powerUpsGot[i]) continue;
    const pu = powerUps[i];
    const mat = POWERUP_MATRICES[pu.kind] ?? POWERUP_MATRICES.shield;
    const pcol = powerUpColors[pu.kind] ?? {
      main: vp.accent,
      light: vp.accentLight,
      dark: vp.accentDark,
    };
    const px = Math.round((pu.x - 4 - cx) * 2);
    const py = Math.round((pu.y - 4 - cy) * 2 + bob2);
    renderPixelGlow16Bit(ctx, px + 8, py + 8, 10, pcol.light, 0.24);
    drawPixelSprite16Bit(ctx, mat, px, py, {
      primary: pcol.main,
      primaryLight: pcol.light,
      primaryDark: pcol.dark,
      accent: "#FFFFFF",
      scale: 2,
    });
  }
  for (const sp of state.spawnedPowerUps) {
    if (sp.got) continue;
    const mat = POWERUP_MATRICES[sp.kind] ?? POWERUP_MATRICES.shield;
    const pcol = powerUpColors[sp.kind] ?? {
      main: vp.accent,
      light: vp.accentLight,
      dark: vp.accentDark,
    };
    const px = Math.round((sp.x - 4 - cx) * 2);
    const py = Math.round((sp.y - 4 - cy) * 2 + bob2);
    renderPixelGlow16Bit(ctx, px + 8, py + 8, 10, pcol.light, 0.24);
    drawPixelSprite16Bit(ctx, mat, px, py, {
      primary: pcol.main,
      primaryLight: pcol.light,
      primaryDark: pcol.dark,
      accent: "#FFFFFF",
      scale: 2,
    });
  }

  // 8. Coins / Collectibles (16x16)
  const defaultItemMatrix = ITEM_MATRICES[level.itemSprite] ?? ITEM_MATRICES.coin;
  for (let i = 0; i < state.coinPositions.length; i += 1) {
    if (state.coinsGot[i]) continue;
    const c = state.coinPositions[i];
    const rx = Math.round((c.x - 4 - cx) * 2);
    const ry = Math.round((c.y - 4 - cy) * 2 + bob2);
    if (rx < -20 || rx > 340 || ry < -20 || ry > 260) continue;
    const coinSprite = level.coins[i]?.sprite;
    const itemMatrix =
      (coinSprite ? ITEM_MATRICES[coinSprite] : undefined) ?? defaultItemMatrix;
    drawPixelSprite16Bit(ctx, itemMatrix, rx, ry, {
      primary: vp.accent,
      primaryLight: vp.accentLight,
      primaryDark: vp.accentDark,
      accent: "#FFF4C2",
      scale: 2,
    });
    if (Math.floor(nowMs / 180 + i * 3) % 7 === 0) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(rx + 11, ry + 2, 3, 1);
      ctx.fillRect(rx + 12, ry + 1, 1, 3);
    }
  }

  // 9. Goal (+ lock overlay when keys or boss block exit)
  const goalLocked =
    (state.totalKeys > 0 && state.keysCollected < state.totalKeys) ||
    Boolean(state.boss && state.boss.alive);
  if (!goalLocked) {
    renderPixelGlow16Bit(
      ctx,
      (level.goal.x - cx) * 2 + 8,
      (level.goal.y - cy) * 2 + 8,
      14,
      vp.accentLight,
      0.26
    );
  }
  if (level.goal.sprite === "flag") {
    renderAnimatedFlag16Bit(
      ctx,
      Math.round((level.goal.x - cx) * 2),
      Math.round((level.goal.y - cy) * 2),
      {
        active: !goalLocked,
        raiseProgress: 1,
        checkered: true,
        vp,
        nowMs,
      }
    );
  } else {
    const goalMatrix = GOAL_MATRICES[level.goal.sprite] ?? GOAL_MATRICES.flag;
    drawPixelSprite16Bit(
      ctx,
      goalMatrix,
      (level.goal.x - cx) * 2,
      (level.goal.y - cy) * 2,
      {
        primary: goalLocked ? "#7E8C92" : vp.accent,
        primaryLight: goalLocked ? "#A8B5BC" : vp.accentLight,
        primaryDark: goalLocked ? "#4E5A60" : vp.accentDark,
        accent: "#FFFFFF",
        scale: 2,
      }
    );
  }
  if (goalLocked) {
    drawPixelSprite16Bit(
      ctx,
      LOCK_MATRIX,
      (level.goal.x - cx) * 2,
      (level.goal.y - cy - 7) * 2,
      {
        primary: "#D9A414",
        primaryLight: "#FFF4C2",
        primaryDark: "#8C6514",
        accent: "#FFF4C2",
        scale: 2,
      }
    );
  }

  const walkFrame: 0 | 1 = Math.floor(nowMs / 160) % 2 === 0 ? 0 : 1;

  // 10. Enemies (12x12 at scale 2 = 24x24, aligned to 16x16 hitbox feet)
  for (let i = 0; i < state.enemies.length; i += 1) {
    const en = state.enemies[i];
    if (!en.alive) continue;
    const edef = level.enemies[i];
    const em = ENEMY_MATRICES[edef.sprite] ?? ENEMY_MATRICES.slime;
    const ex = (en.x - cx) * 2;
    const ey = (en.y - cy) * 2;
    if (edef.behavior !== "flyer") {
      renderContactShadow16Bit(ctx, ex + 8, ey + 16, 16);
    }
    drawPixelSprite16Bit(ctx, em, ex - 4, ey - 8, {
      primary: vp.hazard,
      primaryLight: vp.hazardLight,
      primaryDark: vp.hazardDark,
      accent: vp.accent,
      flipX: en.dir < 0,
      scale: 2,
      walkFrame,
    });
  }

  // 11. Mini-boss (native 24x24 at scale 2 when available, else 12x12 at scale 3)
  if (state.boss && state.boss.alive && level.boss) {
    const b = state.boss;
    const boss24 = getBossMatrix24(level.boss.sprite);
    const bm = boss24 ?? ENEMY_MATRICES[level.boss.sprite] ?? ENEMY_MATRICES.dragon;
    const bossScale = boss24 ? 2 : 3;
    const bx = Math.round((b.x - cx) * 2);
    const by = Math.round((b.y - cy) * 2);
    renderContactShadow16Bit(ctx, bx + 16, by + 32, 30);
    drawPixelSprite16Bit(ctx, bm, boss24 ? bx - 8 : bx - 2, boss24 ? by - 16 : by - 4, {
      primary: vp.hazard,
      primaryLight: vp.hazardLight,
      primaryDark: vp.hazardDark,
      accent: vp.accent,
      flipX: b.dir < 0,
      scale: bossScale,
      walkFrame,
      flashWhite: b.hitFlashT > 0,
      crown: true,
      blink: shouldSpriteBlink(nowMs, level.boss.sprite, 1700),
    });
  }

  // 11c. Enemy & boss death animations (16-bit stomp puffs, blasts, cascading boss finale)
  renderDeathEffects16Bit(ctx, state.deathEffects, cx, cy, 2);

  // 12. Projectiles (high-contrast dark-outlined bolts, radial halo, 3-step comet trail, white core)
  const projPulse = Math.floor(nowMs / 90) % 2 === 0;
  for (const proj of state.projectiles) {
    const projPrimary =
      proj.kind === "snowball"
        ? "#38BDF8"
        : proj.kind === "laser"
          ? "#38BDF8"
          : proj.kind === "fireball"
            ? "#FF5722"
            : "#FACC15";
    const glowColor =
      proj.kind === "snowball" || proj.kind === "laser"
        ? "#38BDF8"
        : proj.kind === "fireball"
          ? "#FF6B2B"
          : "#FDE047";
    const projPx = (proj.x - cx) * 2;
    const projPy = (proj.y - cy) * 2;
    const centerPx = Math.round(projPx + 4);
    const centerPy = Math.round(projPy + 4);

    // 2-3 dark-backed fading trail pixels behind projectile
    if (proj.trail && proj.trail.length > 0) {
      const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
      for (let ti = 0; ti < proj.trail.length; ti += 1) {
        const tp = proj.trail[ti];
        const ratio = (ti + 1) / (proj.trail.length + 1);
        const ts = ti === 0 ? 3 : 4;
        const tpx = Math.round((tp.x - cx) * 2) + 2;
        const tpy = Math.round((tp.y - cy) * 2) + 2;
        ctx.globalAlpha = prevAlpha * (0.72 * ratio);
        if (ti >= proj.trail.length - 2) {
          ctx.fillStyle = "#090D16";
          ctx.fillRect(tpx - 1, tpy - 1, ts + 2, ts + 2);
        }
        ctx.fillStyle = ti === proj.trail.length - 1 ? "#FFFFFF" : projPrimary;
        ctx.fillRect(tpx, tpy, ts, ts);
      }
      ctx.globalAlpha = prevAlpha;
    }

    renderPixelGlow16Bit(ctx, centerPx, centerPy, 10, glowColor, 0.38);

    if (proj.kind === "laser") {
      const dirSign = proj.vx >= 0 ? 1 : -1;
      const flareX = dirSign > 0 ? centerPx - 9 : centerPx + 6;
      ctx.fillStyle = "#090D16";
      ctx.fillRect(centerPx - 7, centerPy - 4, 14, 8);
      ctx.fillStyle = projPulse ? "#00E5FF" : "#38BDF8";
      ctx.fillRect(centerPx - 6, centerPy - 3, 12, 6);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(centerPx - 4, centerPy - 1, 8, 2);
      ctx.fillStyle = projPulse ? "#FFFFFF" : "#7DD3FC";
      ctx.fillRect(flareX, centerPy - 1, 3, 2);
      continue;
    }

    const pm = PROJECTILE_MATRICES[proj.kind] ?? PROJECTILE_MATRICES.star;
    const drawW = (pm[0]?.length ?? 4) * 2;
    const drawH = pm.length * 2;
    const drawX = Math.round(centerPx - drawW / 2);
    const drawY = Math.round(centerPy - drawH / 2);

    ctx.fillStyle = "#090D16";
    ctx.fillRect(drawX - 1, drawY, drawW + 2, drawH);
    ctx.fillRect(drawX, drawY - 1, drawW, drawH + 2);

    drawPixelSprite16Bit(ctx, pm, drawX, drawY, {
      primary: projPrimary,
      primaryLight: "#FFFFFF",
      primaryDark:
        proj.kind === "snowball"
          ? "#0369A1"
          : proj.kind === "fireball"
            ? "#9A3412"
            : "#B45309",
      accent: proj.kind === "snowball" ? "#0284C7" : "#FDE047",
      outline: "#090D16",
      flipX: proj.vx < 0,
      scale: 2,
    });
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(centerPx - 1, centerPy - 1, 2, 2);
  }

  // 13. Hero (12x12 at scale 2 = 24x24, customSpriteHalf fallback, paper-doll gear, ghost trail, contact shadow)
  const validCustomHalf = normalizeCustomSpriteHalf(hero.customSpriteHalf);
  const hm = validCustomHalf
    ? expandCustomSpriteHalf(validCustomHalf)
    : (HERO_MATRICES[hero.sprite] ?? HERO_MATRICES.cat);
  const headRowOffset = validCustomHalf
    ? detectMatrixHeadRow(hm)
    : (HERO_HEAD_Y_OFFSET[hero.sprite] ?? 1);
  for (const tr of state.trails) {
    drawPixelSprite16Bit(ctx, hm, (tr.x - cx) * 2 - 4, (tr.y - cy) * 2 - 8, {
      primary: vp.accentLight,
      primaryLight: vp.accentLight,
      primaryDark: vp.accent,
      accent: "#FFFFFF",
      outline: vp.accentDark,
      flipX: tr.dir < 0,
      scale: 2,
      alpha: (tr.life / tr.maxLife) * 0.42,
    });
  }
  if (state.hurtFlashT <= 0 || Math.floor(nowMs / 70) % 2 === 0) {
    const hx = (state.px - cx) * 2;
    const hy = (state.py - cy) * 2;
    if (state.grounded) {
      renderContactShadow16Bit(ctx, hx + 8, hy + 16, 16);
    }
    if (state.shieldActive) {
      const sx = Math.round(hx - 6);
      const sy = Math.round(hy - 10);
      renderPixelGlow16Bit(ctx, hx + 8, hy + 4, 15, "#50B7F9", 0.22);
      ctx.fillStyle = "#BCE8FF";
      ctx.fillRect(sx, sy, 5, 2);
      ctx.fillRect(sx, sy, 2, 5);
      ctx.fillRect(sx + 23, sy, 5, 2);
      ctx.fillRect(sx + 26, sy, 2, 5);
      ctx.fillRect(sx, sy + 26, 5, 2);
      ctx.fillRect(sx, sy + 23, 2, 5);
      ctx.fillRect(sx + 23, sy + 26, 5, 2);
      ctx.fillRect(sx + 26, sy + 23, 2, 5);
    }
    const heroWalkFrame: 0 | 1 =
      state.grounded && Math.abs(state.vx) > 6 && Math.floor(state.animTime) % 2 === 1
        ? 1
        : 0;
    const airborne = state.grounded ? "none" : state.vy < 0 ? "jump" : "fall";
    const airSquashX =
      state.grounded ? 1 : state.vy < -30 ? 0.92 : state.vy > 45 ? 0.95 : 1;
    const airSquashY =
      state.grounded ? 1 : state.vy < -30 ? 1.09 : state.vy > 45 ? 1.06 : 1;
    const idleOffsetY =
      state.grounded && Math.abs(state.vx) <= 6 && Math.floor(nowMs / 420) % 2 === 1
        ? 1
        : 0;
    const walkBobY = state.grounded && Math.abs(state.vx) > 8 && heroWalkFrame === 1 ? -1 : 0;
    const heroDrawX = hx - 4 + Math.round(state.recoilX * 2);
    const heroDrawY = hy - 8 + walkBobY;
    renderHeroWithGear16Bit(ctx, hm, heroDrawX, heroDrawY, {
      primary: vp.heroPrimary,
      primaryLight: vp.heroLight,
      primaryDark: vp.heroDark,
      accent: vp.accent,
      flipX: state.dir < 0,
      scale: 2,
      walkFrame: heroWalkFrame,
      airborne,
      idleOffsetY,
      squashX: state.squashX * airSquashX,
      squashY: state.squashY * airSquashY,
      hat: hero.hat,
      accessory: hero.accessory,
      accessoryColor: hero.accessoryColor,
      headRowOffset,
      grounded: state.grounded,
      vx: state.vx,
      vy: state.vy,
      nowMs,
      spriteId: hero.sprite,
    });
    if (state.muzzleFlashT > 0) {
      const fx = Math.round(hx + (state.dir > 0 ? 15 : -5));
      const fy = Math.round(hy + 4);
      ctx.fillStyle = "#FFF9E6";
      ctx.fillRect(fx, fy, 6, 4);
      ctx.fillStyle = vp.accentLight;
      ctx.fillRect(fx + (state.dir > 0 ? 4 : -2), fy + 1, 3, 2);
    }
  }

  // 14. Dust puffs, Sparks, 16-bit shared particles & subtle foreground parallax
  for (const d of state.dusts) {
    ctx.fillStyle = d.color;
    ctx.fillRect(Math.round((d.x - cx) * 2), Math.round((d.y - cy) * 2), d.size, d.size);
  }
  for (const sp of state.sparks) {
    ctx.fillStyle = sp.color;
    ctx.fillRect(Math.round((sp.x - cx) * 2), Math.round((sp.y - cy) * 2), 3, 3);
  }
  renderParticles16Bit(ctx, state.particles, cx, cy, 2);

  renderForeground16Bit(ctx, vs, vp, cx);

  if (s >= 2 && typeof ctx.restore === "function") {
    ctx.restore();
  }

  // 15. Native 640x480 16-bit GBA HUD, Boss HP Bar, Toasts & Overlays
  renderHudAndOverlays16Bit(
    ctx,
    {
      ...state,
      boss: state.boss
        ? {
            alive: state.boss.alive,
            hp: state.boss.hp,
            maxHp: state.boss.maxHp,
            ghostHp: state.bossGhostHp,
          }
        : null,
      coinBounceT: state.coinBounceT,
      keyBounceT: state.keyBounceT,
      heroScreenX: clamp(state.px + 4 - cx, 8, VIEW_W - 8),
      heroScreenY: clamp(state.py + 4 - cy, 8, VIEW_H - 8),
    },
    def,
    vp,
    scaleX,
    scaleY,
    nowMs
  );
}
