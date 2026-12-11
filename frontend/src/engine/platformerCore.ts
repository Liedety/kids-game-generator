import {
  getGameLevels,
  type BiomeType,
  type GameDefinition,
  type LevelDef,
  type PlatformTile,
  type ProjectileKind,
  type WeatherType,
  type WorldPalette,
} from "@kids-game/shared";
import {
  drawPixelSprite,
  ENEMY_MATRICES,
  GOAL_MATRICES,
  HERO_MATRICES,
  ITEM_MATRICES,
  LOCK_MATRIX,
  POWERUP_MATRICES,
  PROJECTILE_MATRICES,
  SWITCH_OFF_MATRIX,
  SWITCH_ON_MATRIX,
} from "./pixelSprites.ts";
import type { RetroSfxKind } from "./retroAudio.ts";

export const VIEW_W = 160;
export const VIEW_H = 120;
export const RENDER_SCALE = 4;
const PLAYER_SIZE = 8;
const BOSS_SIZE = 16;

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
  fromSwitchIndex?: number;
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

export interface PlatformerSimState {
  levelIndex: number;
  totalLevels: number;
  levelTransitionT: number;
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
  keysCollected: number;
  totalKeys: number;
  elapsed: number;
  won: boolean;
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
  checkpointsHit: boolean[];
  sparks: RuntimeSpark[];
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

  return {
    levelIndex: idx,
    totalLevels: levels.length,
    levelTransitionT: 0,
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
    keysCollected: 0,
    totalKeys: keys.length,
    elapsed: carry?.elapsed ?? 0,
    won: false,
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
    boss: level.boss
      ? {
          x: level.boss.x,
          y: level.boss.y,
          baseX: level.boss.x,
          baseY: level.boss.y,
          vy: 0,
          dir: -1,
          hp: level.boss.hp,
          maxHp: level.boss.hp,
          phase: 0,
          hopCooldown: 0.8,
          hitFlashT: 0,
          alive: true,
        }
      : null,
    projectiles: [],
    coinsGot: level.coins.map(() => false),
    coinPositions: level.coins.map((c) => ({ x: c.x, y: c.y })),
    keysGot: keys.map(() => false),
    switchesActivated: switches.map(() => false),
    powerUpsGot: powerUps.map(() => false),
    checkpointsHit: level.checkpoints.map(() => false),
    sparks: [],
  };
}

export function createPlatformerState(
  def: GameDefinition,
  levelIndex = 0
): PlatformerSimState {
  return buildLevelFields(def, levelIndex);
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
  Object.assign(state, next);
}

function respawnPlayer(state: PlatformerSimState, sfxOut: RetroSfxKind[]): void {
  state.px = state.respawnX;
  state.py = state.respawnY - 2;
  state.vx = 0;
  state.vy = 0;
  state.dashT = 0;
  state.hurtFlashT = 0.5;
  state.grounded = false;
  state.standingPlatIndex = null;
  state.projectiles = [];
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
    updateSparks(state, dt);
    return sfxOut;
  }

  // Handle inter-level transition countdown
  if (state.levelTransitionT > 0) {
    state.levelTransitionT = Math.max(0, state.levelTransitionT - dt);
    updateSparks(state, dt);
    if (state.levelTransitionT <= 0 && state.levelIndex + 1 < state.totalLevels) {
      loadNextLevelInPlace(state, def, state.levelIndex + 1);
    }
    return sfxOut;
  }

  state.elapsed += dt;
  if (state.hurtFlashT > 0) state.hurtFlashT = Math.max(0, state.hurtFlashT - dt);
  if (state.dashCooldownT > 0) state.dashCooldownT = Math.max(0, state.dashCooldownT - dt);
  if (state.shootCooldownT > 0) state.shootCooldownT = Math.max(0, state.shootCooldownT - dt);
  if (state.teleportCooldownT > 0) state.teleportCooldownT = Math.max(0, state.teleportCooldownT - dt);
  if (state.superJumpT > 0) state.superJumpT = Math.max(0, state.superJumpT - dt);
  if (state.magnetT > 0) state.magnetT = Math.max(0, state.magnetT - dt);
  if (state.speedT > 0) state.speedT = Math.max(0, state.speedT - dt);
  if (state.toastT > 0) state.toastT = Math.max(0, state.toastT - dt);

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
          p.disappearTimer = 2.0;
        }
      } else if (p.disappearPhase === "gone") {
        p.disappearTimer -= dt;
        if (p.disappearTimer <= 0) {
          p.disappearPhase = "solid";
          p.disappearTimer = 0;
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

  if (input.jumpPressed) {
    state.jumpBufferT = 0.1;
  } else {
    state.jumpBufferT = Math.max(0, state.jumpBufferT - dt);
  }

  // 3. Button B action: Shoot OR Dash
  if (input.dashPressed) {
    if (heroAction === "shoot") {
      if (state.shootCooldownT <= 0 && state.projectiles.length < 5) {
        const kind = hero.projectileKind ?? "star";
        state.shootCooldownT = 0.26;
        state.projectiles.push({
          x: state.px + (state.dir > 0 ? PLAYER_SIZE : -4),
          y: state.py + 2,
          vx: state.dir * 160,
          vy: kind === "snowball" ? -26 : 0,
          kind,
          life: 1.25,
        });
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
  if (state.jumpBufferT > 0) {
    if (state.coyoteT > 0) {
      state.vy = -effectiveJump;
      state.grounded = false;
      state.standingPlatIndex = null;
      state.coyoteT = 0;
      state.jumpBufferT = 0;
      state.jumpsLeft = Math.max(0, hero.maxJumps - 1);
      addBurst(state, state.px + 4, state.py + PLAYER_SIZE, "#FFFFFF", 3);
      sfxOut.push("jump");
    } else if (state.jumpsLeft > 0) {
      state.vy = -effectiveJump * 0.94;
      state.jumpsLeft -= 1;
      state.jumpBufferT = 0;
      addBurst(state, state.px + 4, state.py + PLAYER_SIZE, palette.accent, 4);
      sfxOut.push("doubleJump");
    }
  }

  // Variable jump cut when releasing early
  if (!input.jumpHeld && state.vy < -effectiveJump * 0.45) {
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
  state.py += state.vy * dt;

  // 7. Platform collisions
  let hitHazard = false;
  let newGrounded = false;
  let newStandingIndex: number | null = null;
  let newOnIce = false;

  for (const p of state.platforms) {
    if (p.disappearPhase === "gone") continue;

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

    if (
      state.vy >= 0 &&
      prevY + PLAYER_SIZE <= p.prevY + 4 &&
      state.py + PLAYER_SIZE >= p.y &&
      state.px + PLAYER_SIZE - 1 > p.x &&
      state.px + 1 < p.x + p.w
    ) {
      if (p.def.kind === "bounce") {
        state.py = p.y - PLAYER_SIZE;
        state.vy = -(p.def.bounceForce ?? 220);
        state.jumpsLeft = Math.max(1, hero.maxJumps - 1);
        p.bounceAnim = 0.22;
        addBurst(state, state.px + 4, p.y, palette.accent, 5);
        sfxOut.push("bounce");
        newGrounded = false;
        continue;
      }

      state.py = p.y - PLAYER_SIZE;
      state.vy = 0;
      newGrounded = true;
      newStandingIndex = p.index;
      if (p.def.kind === "ice") newOnIce = true;
      if (p.def.kind === "disappearing" && p.disappearPhase === "solid") {
        p.disappearPhase = "shaking";
        p.disappearTimer = 0.45;
      }
      continue;
    }

    if (!isOneWay && p.def.h >= 14) {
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
        fromSwitchIndex: i,
      });
      state.score += 15;
      state.toastText = "МОСТ ОТКРЫТ";
      state.toastT = 1.4;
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
      state.score += 20;
      state.toastText =
        state.keysCollected >= state.totalKeys
          ? "ДВЕРЬ ОТКРЫТА!"
          : `КЛЮЧ ${state.keysCollected}/${state.totalKeys}`;
      state.toastT = 1.4;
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
      state.score += 15;
      if (pu.kind === "shield") {
        state.shieldActive = true;
        state.toastText = "ЩИТ";
      } else if (pu.kind === "superJump") {
        state.superJumpT = 9;
        state.toastText = "СУПЕР-ПРЫЖОК";
      } else if (pu.kind === "magnet") {
        state.magnetT = 9;
        state.toastText = "МАГНИТ";
      } else if (pu.kind === "speed") {
        state.speedT = 9;
        state.toastText = "УСКОРЕНИЕ";
      }
      state.toastT = 1.4;
      addBurst(state, pu.x, pu.y, "#FFFFFF", 7);
      sfxOut.push("powerup");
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
      state.score += 10;
      addBurst(state, c.x, c.y, palette.accent, 4);
      sfxOut.push("coin");
    }
  }

  // 10b. Update Projectiles & check hits on enemies/boss
  const activeProjectiles: RuntimeProjectile[] = [];
  for (const proj of state.projectiles) {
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
        damageBoss(state, b, palette, sfxOut);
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
      b.x += b.dir * bdef.speed * dt;
      if (b.x >= b.baseX + bdef.range) {
        b.x = b.baseX + bdef.range;
        b.dir = -1;
      } else if (b.x <= b.baseX - bdef.range) {
        b.x = b.baseX - bdef.range;
        b.dir = 1;
      }
      b.y = b.baseY + Math.sin(b.phase) * 14;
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
          damageBoss(state, b, palette, sfxOut);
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
    const keysLocked = state.totalKeys > 0 && state.keysCollected < state.totalKeys;
    const bossLocked = Boolean(state.boss && state.boss.alive);
    if (keysLocked) {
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
      state.levelTransitionT = 1.5;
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
  return sfxOut;
}

function damageBoss(
  state: PlatformerSimState,
  boss: RuntimeBoss,
  palette: WorldPalette,
  sfxOut: RetroSfxKind[]
): void {
  boss.hp -= 1;
  boss.hitFlashT = 0.25;
  addBurst(state, boss.x + 8, boss.y + 8, palette.accent, 7);
  sfxOut.push("bossHit");
  if (boss.hp <= 0) {
    boss.alive = false;
    state.score += 100;
    state.toastText = "БОСС ПОВЕРЖЕН!";
    state.toastT = 1.8;
    addBurst(state, boss.x + 8, boss.y + 8, "#FFFFFF", 12);
  }
}

function updateCamera(
  state: PlatformerSimState,
  level: LevelDef,
  dt: number
): void {
  const targetX = clamp(state.px - VIEW_W * 0.42, 0, Math.max(0, level.width - VIEW_W));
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
}

function renderBiomeParallax(
  ctx: CanvasRenderingContext2D,
  biome: BiomeType,
  palette: WorldPalette,
  cx: number,
  cy: number
): void {
  const farShift = Math.floor(cx * 0.16);
  const midShift = Math.floor(cx * 0.34);

  // Layer 1: Far silhouettes
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  if (biome === "space") {
    // Distant ringed planet + moon
    const px = ((118 - farShift) % 200 + 200) % 200 - 20;
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(px, 16, 16, 16);
    ctx.fillRect(px - 5, 22, 26, 3);
    ctx.fillStyle = "rgba(255,255,255,0.09)";
    const mx = ((34 - Math.floor(cx * 0.1)) % 200 + 200) % 200 - 16;
    ctx.fillRect(mx, 34, 8, 8);
  } else if (biome === "castle") {
    // Distant battlements / towers
    for (let i = 0; i < 6; i += 1) {
      const tx = ((i * 38 - farShift) % 228 + 228) % 228 - 30;
      const h = i % 2 === 0 ? 44 : 32;
      ctx.fillRect(tx, VIEW_H - h, 18, h);
      ctx.fillRect(tx, VIEW_H - h - 4, 5, 4);
      ctx.fillRect(tx + 13, VIEW_H - h - 4, 5, 4);
    }
  } else if (biome === "desert") {
    // Pyramids
    for (let i = 0; i < 4; i += 1) {
      const px = ((i * 56 - farShift) % 224 + 224) % 224 - 30;
      for (let step = 0; step < 6; step += 1) {
        ctx.fillRect(px + step * 3, VIEW_H - 12 - step * 4, 36 - step * 6, 4);
      }
    }
  } else if (biome === "lava") {
    // Volcano cones
    for (let i = 0; i < 4; i += 1) {
      const vx = ((i * 54 - farShift) % 216 + 216) % 216 - 28;
      ctx.fillStyle = "rgba(255,140,80,0.1)";
      ctx.fillRect(vx + 8, VIEW_H - 42, 16, 42);
      ctx.fillRect(vx, VIEW_H - 26, 32, 26);
    }
  } else if (biome === "snow") {
    // Sharp icy peaks
    ctx.fillStyle = "rgba(220,245,255,0.13)";
    for (let i = 0; i < 5; i += 1) {
      const mx = ((i * 44 - farShift) % 220 + 220) % 220 - 24;
      ctx.fillRect(mx + 10, VIEW_H - 46, 8, 46);
      ctx.fillRect(mx + 4, VIEW_H - 34, 20, 34);
      ctx.fillRect(mx, VIEW_H - 20, 28, 20);
    }
  } else if (biome === "underwater") {
    // Coral arches
    ctx.fillStyle = "rgba(120,220,210,0.1)";
    for (let i = 0; i < 5; i += 1) {
      const rx = ((i * 42 - farShift) % 210 + 210) % 210 - 20;
      ctx.fillRect(rx, VIEW_H - 34, 8, 34);
      ctx.fillRect(rx + 14, VIEW_H - 28, 8, 28);
      ctx.fillRect(rx, VIEW_H - 36, 22, 5);
    }
  } else if (biome === "sky") {
    // Distant cloud islands
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    for (let i = 0; i < 4; i += 1) {
      const ix = ((i * 52 - farShift) % 208 + 208) % 208 - 24;
      const iy = 38 + (i % 2) * 16;
      ctx.fillRect(ix, iy, 28, 7);
      ctx.fillRect(ix + 5, iy - 4, 18, 4);
    }
  } else {
    // Forest distant hills
    for (let i = 0; i < 5; i += 1) {
      const hx = ((i * 46 - farShift) % 230 + 230) % 230 - 30;
      ctx.fillRect(hx, VIEW_H - 34, 34, 34);
      ctx.fillRect(hx + 6, VIEW_H - 40, 22, 6);
    }
  }

  // Layer 2: Mid-ground silhouettes
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  if (biome === "forest" || biome === "snow") {
    for (let i = 0; i < 7; i += 1) {
      const tx = ((i * 30 - midShift) % 210 + 210) % 210 - 20;
      ctx.fillRect(tx + 4, VIEW_H - 24, 4, 24);
      ctx.fillRect(tx, VIEW_H - 22, 12, 10);
      ctx.fillRect(tx + 2, VIEW_H - 28, 8, 6);
    }
  } else if (biome === "space") {
    // Floating mid asteroids
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    for (let i = 0; i < 6; i += 1) {
      const ax = ((i * 34 - midShift) % 204 + 204) % 204 - 16;
      const ay = ((i * 29 - Math.floor(cy * 0.25)) % VIEW_H + VIEW_H) % VIEW_H;
      ctx.fillRect(ax, ay, 6, 4);
    }
  } else if (biome === "underwater") {
    // Swaying kelp
    ctx.fillStyle = "rgba(60,160,120,0.22)";
    for (let i = 0; i < 8; i += 1) {
      const kx = ((i * 26 - midShift) % 208 + 208) % 208 - 10;
      ctx.fillRect(kx, VIEW_H - 22, 3, 22);
      ctx.fillRect(kx + 2, VIEW_H - 16, 3, 6);
    }
  } else if (biome === "lava" || biome === "castle") {
    // Stone pillars
    for (let i = 0; i < 6; i += 1) {
      const px = ((i * 36 - midShift) % 216 + 216) % 216 - 18;
      ctx.fillRect(px, VIEW_H - 26, 8, 26);
      ctx.fillStyle = palette.accent;
      ctx.fillRect(px + 2, VIEW_H - 28, 4, 2);
      ctx.fillStyle = "rgba(0,0,0,0.18)";
    }
  } else if (biome === "desert") {
    // Cacti silhouettes
    for (let i = 0; i < 6; i += 1) {
      const dx = ((i * 34 - midShift) % 204 + 204) % 204 - 16;
      ctx.fillRect(dx + 3, VIEW_H - 20, 4, 20);
      ctx.fillRect(dx, VIEW_H - 14, 3, 5);
      ctx.fillRect(dx + 7, VIEW_H - 16, 3, 5);
    }
  } else if (biome === "sky") {
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    for (let i = 0; i < 4; i += 1) {
      const sx = ((i * 48 - midShift) % 192 + 192) % 192 - 20;
      ctx.fillRect(sx, 72 + (i % 2) * 14, 22, 5);
    }
  }
}

function renderWeather(
  ctx: CanvasRenderingContext2D,
  weather: WeatherType,
  cx: number,
  cy: number,
  nowMs: number
): void {
  if (weather === "none") return;
  const t = nowMs / 1000;

  if (weather === "stars") {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 16; i += 1) {
      const sx = (i * 37 + 11) % VIEW_W;
      const sy = ((i * 53 - Math.floor(cy * 0.25)) % VIEW_H + VIEW_H) % VIEW_H;
      const twinkle = (Math.floor(t * 2 + i) % 3) === 0 ? 2 : 1;
      ctx.fillRect(sx, sy, twinkle, twinkle);
    }
  } else if (weather === "clouds") {
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    for (let i = 0; i < 3; i += 1) {
      const x = (((i * 64 + 14 - Math.floor(cx * 0.22 + t * 5)) % 200) + 200) % 200 - 24;
      const y = 12 + i * 9;
      ctx.fillRect(x, y, 22, 5);
      ctx.fillRect(x + 4, y - 3, 12, 3);
    }
  } else if (weather === "snow") {
    ctx.fillStyle = "rgba(240,250,255,0.75)";
    for (let i = 0; i < 20; i += 1) {
      const sx = (((i * 23 + Math.sin(t + i) * 8 - cx * 0.15) % VIEW_W) + VIEW_W) % VIEW_W;
      const sy = (((i * 19 + t * (16 + (i % 3) * 6)) % VIEW_H) + VIEW_H) % VIEW_H;
      ctx.fillRect(Math.round(sx), Math.round(sy), i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    }
  } else if (weather === "rain") {
    ctx.fillStyle = "rgba(170,225,245,0.5)";
    for (let i = 0; i < 22; i += 1) {
      const rx = (((i * 19 - t * 28 - cx * 0.2) % VIEW_W) + VIEW_W) % VIEW_W;
      const ry = (((i * 29 + t * 92) % VIEW_H) + VIEW_H) % VIEW_H;
      ctx.fillRect(Math.round(rx), Math.round(ry), 1, 4);
    }
  } else if (weather === "embers") {
    for (let i = 0; i < 16; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(245,168,62,0.8)" : "rgba(225,85,48,0.7)";
      const ex = (((i * 29 + Math.sin(t * 2 + i) * 6 - cx * 0.18) % VIEW_W) + VIEW_W) % VIEW_W;
      const ey = (((VIEW_H - ((i * 21 + t * (18 + (i % 4) * 5)) % VIEW_H)) % VIEW_H) + VIEW_H) % VIEW_H;
      ctx.fillRect(Math.round(ex), Math.round(ey), 1, 1);
    }
  }
}

/** Renders the 160x120 GBC pixel-art game viewport cleanly onto a 2D canvas. */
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
  const cx = Math.round(state.camX);
  const cy = Math.round(state.camY);

  const scaleX =
    ctx.canvas && ctx.canvas.width >= VIEW_W * 2 ? ctx.canvas.width / VIEW_W : 1;
  const scaleY =
    ctx.canvas && ctx.canvas.height >= VIEW_H * 2 ? ctx.canvas.height / VIEW_H : 1;
  const s = Math.min(scaleX, scaleY);

  if (s !== 1 && typeof ctx.save === "function" && typeof ctx.scale === "function") {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.scale(scaleX, scaleY);
  }

  // Sky
  ctx.fillStyle = palette.sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // 2-layer Biome Parallax + Weather
  renderBiomeParallax(ctx, biome, palette, cx, cy);
  renderWeather(ctx, weather, cx, cy, nowMs);

  // Inactive Switch Bridges (dotted outline)
  const switches = level.switches ?? [];
  for (let i = 0; i < switches.length; i += 1) {
    if (state.switchesActivated[i]) continue;
    const sw = switches[i];
    const bx = Math.round(sw.bridgeX - cx);
    const by = Math.round(sw.bridgeY - cy);
    const bw = sw.bridgeW ?? 44;
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    for (let x = bx; x < bx + bw; x += 6) {
      ctx.fillRect(x, by, 3, 2);
      ctx.fillRect(x, by + 5, 3, 1);
    }
  }

  // Platforms
  for (const p of state.platforms) {
    if (p.disappearPhase === "gone") continue;
    const shake =
      p.disappearPhase === "shaking" ? (Math.floor(nowMs / 45) % 2 === 0 ? 1 : -1) : 0;
    const rx = Math.round(p.x - cx + shake);
    const ry = Math.round(p.y - cy + (p.bounceAnim > 0 ? 1 : 0));
    if (rx + p.w < -4 || rx > VIEW_W + 4 || ry + p.h < -4 || ry > VIEW_H + 4) continue;

    if (p.def.kind === "hazard") {
      ctx.fillStyle = palette.hazard;
      ctx.fillRect(rx, ry, p.w, p.h);
      ctx.fillStyle = "#F2B650";
      const waveOffset = Math.floor(nowMs / 180) % 6;
      for (let x = rx + waveOffset; x < rx + p.w - 2; x += 6) {
        ctx.fillRect(x, ry, 3, 2);
      }
    } else if (p.def.kind === "bounce") {
      ctx.fillStyle = palette.platform;
      ctx.fillRect(rx, ry + 2, p.w, Math.max(3, p.h - 2));
      ctx.fillStyle = palette.accent;
      ctx.fillRect(rx + 2, ry, p.w - 4, 3);
    } else if (p.def.kind === "ice") {
      ctx.fillStyle = "#7EB5BD";
      ctx.fillRect(rx, ry, p.w, p.h);
      ctx.fillStyle = "#D4F0F2";
      ctx.fillRect(rx, ry, p.w, 2);
    } else if (p.def.kind === "conveyor") {
      ctx.fillStyle = "#485258";
      ctx.fillRect(rx, ry, p.w, p.h);
      ctx.fillStyle = palette.accent;
      const dirSign = (p.def.conveyorSpeed ?? 25) >= 0 ? 1 : -1;
      const shift = Math.floor((nowMs / 80) * dirSign) % 6;
      for (let x = rx + ((shift + 6) % 6); x < rx + p.w - 2; x += 6) {
        ctx.fillRect(x, ry + 1, 2, 2);
      }
    } else if (p.fromSwitchIndex !== undefined) {
      const swColor = switches[p.fromSwitchIndex]?.color ?? palette.accent;
      ctx.fillStyle = swColor;
      ctx.fillRect(rx, ry, p.w, p.h);
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.fillRect(rx, ry, p.w, 2);
    } else {
      ctx.fillStyle = p.def.h >= 14 ? palette.ground : palette.platform;
      ctx.fillRect(rx, ry, p.w, p.h);
      ctx.fillStyle =
        p.def.kind === "disappearing" ? palette.accent : "rgba(255,255,255,0.22)";
      ctx.fillRect(rx, ry, p.w, 2);
    }
  }

  // Teleports
  for (const tp of level.teleports) {
    const tx = Math.round(tp.x - cx);
    const ty = Math.round(tp.y - cy);
    const pulse = Math.floor(nowMs / 160) % 2 === 0;
    ctx.fillStyle = tp.color ?? "#50B7F9";
    ctx.fillRect(tx, ty, 8, 8);
    ctx.fillStyle = pulse ? "#FFFFFF" : palette.sky;
    ctx.fillRect(tx + 2, ty + 2, 4, 4);
  }

  // Switches
  for (let i = 0; i < switches.length; i += 1) {
    const sw = switches[i];
    const active = state.switchesActivated[i];
    drawPixelSprite(
      ctx,
      active ? SWITCH_ON_MATRIX : SWITCH_OFF_MATRIX,
      sw.x - cx,
      sw.y - cy,
      sw.color ?? palette.accent,
      "#6AA332",
      false,
      1
    );
  }

  // Checkpoints
  for (let i = 0; i < level.checkpoints.length; i += 1) {
    const cp = level.checkpoints[i];
    const rx = Math.round(cp.x - cx);
    const ry = Math.round(cp.y - cy);
    ctx.fillStyle = "#DCEAE5";
    ctx.fillRect(rx + 1, ry - 4, 2, 12);
    ctx.fillStyle = state.checkpointsHit[i] ? "#6AA332" : palette.hazard;
    ctx.fillRect(rx + 3, ry - 4, 5, 4);
  }

  const bob = Math.round(Math.sin(nowMs / 200));

  // Keys
  const keys = level.keys ?? [];
  for (let i = 0; i < keys.length; i += 1) {
    if (state.keysGot[i]) continue;
    const k = keys[i];
    drawPixelSprite(
      ctx,
      ITEM_MATRICES.key,
      Math.round(k.x - 4 - cx),
      Math.round(k.y - 4 - cy + bob),
      "#F2C94C",
      "#FFF4C2",
      false,
      1
    );
  }

  // Power-ups
  const powerUps = level.powerUps ?? [];
  const powerUpColors: Record<string, string> = {
    shield: "#50B7F9",
    superJump: "#6AA332",
    magnet: "#C9483B",
    speed: "#F2C94C",
  };
  for (let i = 0; i < powerUps.length; i += 1) {
    if (state.powerUpsGot[i]) continue;
    const pu = powerUps[i];
    const mat = POWERUP_MATRICES[pu.kind] ?? POWERUP_MATRICES.shield;
    drawPixelSprite(
      ctx,
      mat,
      Math.round(pu.x - 4 - cx),
      Math.round(pu.y - 4 - cy + bob),
      powerUpColors[pu.kind] ?? palette.accent,
      "#FFFFFF",
      false,
      1
    );
  }

  // Coins / Collectibles
  const defaultItemMatrix = ITEM_MATRICES[level.itemSprite] ?? ITEM_MATRICES.coin;
  for (let i = 0; i < state.coinPositions.length; i += 1) {
    if (state.coinsGot[i]) continue;
    const c = state.coinPositions[i];
    const rx = Math.round(c.x - 4 - cx);
    const ry = Math.round(c.y - 4 - cy + bob);
    if (rx < -10 || rx > VIEW_W + 10 || ry < -10 || ry > VIEW_H + 10) continue;
    const coinSprite = level.coins[i]?.sprite;
    const itemMatrix =
      (coinSprite ? ITEM_MATRICES[coinSprite] : undefined) ?? defaultItemMatrix;
    drawPixelSprite(ctx, itemMatrix, rx, ry, palette.accent, "#FFF4C2", false, 1);
  }

  // Goal (+ lock overlay when keys missing)
  const goalMatrix = GOAL_MATRICES[level.goal.sprite] ?? GOAL_MATRICES.flag;
  const goalLocked =
    (state.totalKeys > 0 && state.keysCollected < state.totalKeys) ||
    Boolean(state.boss && state.boss.alive);
  drawPixelSprite(
    ctx,
    goalMatrix,
    level.goal.x - cx,
    level.goal.y - cy,
    goalLocked ? "#7E8C92" : palette.accent,
    "#FFFFFF",
    false,
    1
  );
  if (goalLocked) {
    drawPixelSprite(
      ctx,
      LOCK_MATRIX,
      level.goal.x - cx,
      level.goal.y - cy - 7,
      "#D9A414",
      "#FFF4C2",
      false,
      1
    );
  }

  // Enemies
  for (let i = 0; i < state.enemies.length; i += 1) {
    const en = state.enemies[i];
    if (!en.alive) continue;
    const edef = level.enemies[i];
    const em = ENEMY_MATRICES[edef.sprite] ?? ENEMY_MATRICES.slime;
    drawPixelSprite(
      ctx,
      em,
      en.x - cx,
      en.y - cy,
      palette.hazard,
      palette.accent,
      en.dir < 0,
      1
    );
  }

  // Mini-boss (16x16 scaled + HP bar)
  if (state.boss && state.boss.alive && level.boss) {
    const b = state.boss;
    const bm = ENEMY_MATRICES[level.boss.sprite] ?? ENEMY_MATRICES.dragon;
    const bx = Math.round(b.x - cx);
    const by = Math.round(b.y - cy);
    drawPixelSprite(
      ctx,
      bm,
      bx,
      by,
      b.hitFlashT > 0 ? "#FFFFFF" : palette.hazard,
      palette.accent,
      b.dir < 0,
      2
    );
    // Boss HP bar
    const barW = 18;
    const fillW = Math.max(0, Math.round((b.hp / Math.max(1, b.maxHp)) * barW));
    ctx.fillStyle = "#14181C";
    ctx.fillRect(bx - 1, by - 5, barW + 2, 4);
    ctx.fillStyle = "#C9483B";
    ctx.fillRect(bx, by - 4, fillW, 2);
  }

  // Projectiles
  for (const proj of state.projectiles) {
    const pm = PROJECTILE_MATRICES[proj.kind] ?? PROJECTILE_MATRICES.star;
    const projPrimary =
      proj.kind === "snowball"
        ? "#D4F0F2"
        : proj.kind === "laser"
          ? "#50B7F9"
          : proj.kind === "fireball"
            ? "#D95724"
            : palette.accent;
    drawPixelSprite(
      ctx,
      pm,
      proj.x - cx,
      proj.y - cy,
      projPrimary,
      "#FFF4C2",
      proj.vx < 0,
      1
    );
  }

  // Hero (blinks briefly after hurt flash; shield outline when active)
  if (state.hurtFlashT <= 0 || Math.floor(nowMs / 70) % 2 === 0) {
    const hm = HERO_MATRICES[hero.sprite] ?? HERO_MATRICES.cat;
    if (state.dashT > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fillRect(
        Math.round(state.px - cx - state.dir * 5),
        Math.round(state.py - cy + 1),
        6,
        6
      );
    }
    if (state.shieldActive) {
      ctx.strokeStyle = "#50B7F9";
      ctx.lineWidth = 1;
      ctx.strokeRect(
        Math.round(state.px - cx) - 1,
        Math.round(state.py - cy) - 1,
        PLAYER_SIZE + 2,
        PLAYER_SIZE + 2
      );
    }
    drawPixelSprite(
      ctx,
      hm,
      state.px - cx,
      state.py - cy,
      hero.color,
      palette.accent,
      state.dir < 0,
      1
    );
  }

  // Sparks
  for (const s of state.sparks) {
    ctx.fillStyle = s.color;
    ctx.fillRect(Math.round(s.x - cx), Math.round(s.y - cy), 2, 2);
  }

  if (s !== 1 && typeof ctx.restore === "function") {
    ctx.restore();
  }

  const fontStack = "ui-monospace, 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace";
  const measure = (text: string, fallbackCharW: number): number =>
    typeof ctx.measureText === "function"
      ? ctx.measureText(text).width
      : text.length * fallbackCharW;

  // Crisp native-resolution HUD
  const hudParts: string[] = [`PTS:${state.score}`];
  if (state.totalLevels > 1) {
    hudParts.push(`L${state.levelIndex + 1}/${state.totalLevels}`);
  }
  if (state.totalKeys > 0) {
    hudParts.push(`K:${state.keysCollected}/${state.totalKeys}`);
  }
  const hudLine = hudParts.join(" ");
  ctx.font = `700 ${Math.round(6.5 * s)}px ${fontStack}`;
  const hudW = Math.min(
    (VIEW_W - 6) * scaleX,
    Math.max(54 * scaleX, measure(hudLine, 4.5 * s) + 10 * scaleX)
  );
  ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
  ctx.fillRect(3 * scaleX, 3 * scaleY, hudW, 12 * scaleY);
  ctx.fillStyle = "#F7F4E8";
  ctx.textBaseline = "middle";
  ctx.fillText(hudLine, 7 * scaleX, 9 * scaleY);

  // Active power-up micro badges on top-right
  let badgeX = VIEW_W * scaleX - 13 * scaleX;
  const drawBadge = (letter: string, bg: string) => {
    ctx.fillStyle = bg;
    ctx.fillRect(badgeX, 3 * scaleY, 10 * scaleX, 11 * scaleY);
    ctx.fillStyle = "#14181C";
    ctx.font = `700 ${Math.round(6.5 * s)}px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letter, badgeX + 5 * scaleX, 8.5 * scaleY);
    badgeX -= 12 * scaleX;
  };
  if (state.shieldActive) drawBadge("S", "#50B7F9");
  if (state.superJumpT > 0) drawBadge("J", "#6AA332");
  if (state.magnetT > 0) drawBadge("M", "#C9483B");
  if (state.speedT > 0) drawBadge("V", "#F2C94C");
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // Toast message
  if (state.toastT > 0 && state.toastText && !state.won && state.levelTransitionT <= 0) {
    ctx.font = `700 ${Math.round(6.5 * s)}px ${fontStack}`;
    const toastW = Math.min(
      (VIEW_W - 12) * scaleX,
      Math.max(76 * scaleX, measure(state.toastText, 4.5 * s) + 14 * scaleX)
    );
    const toastX = (VIEW_W * scaleX - toastW) / 2;
    ctx.fillStyle = "rgba(0, 0, 0, 0.74)";
    ctx.fillRect(toastX, 18 * scaleY, toastW, 13 * scaleY);
    ctx.fillStyle = palette.accent;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.toastText, (VIEW_W * scaleX) / 2, 24.5 * scaleY);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  // Level transition overlay
  if (state.levelTransitionT > 0 && !state.won) {
    const nextNum = Math.min(state.totalLevels, state.levelIndex + 2);
    const nextLevel = getActiveLevel(def, state.levelIndex + 1);
    ctx.fillStyle = "rgba(10, 18, 20, 0.86)";
    ctx.fillRect(14 * scaleX, 28 * scaleY, 132 * scaleX, 62 * scaleY);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2 * s;
    ctx.strokeRect(15 * scaleX, 29 * scaleY, 130 * scaleX, 60 * scaleY);

    ctx.textAlign = "center";
    ctx.fillStyle = palette.accent;
    ctx.font = `700 ${Math.round(9 * s)}px ${fontStack}`;
    ctx.fillText(`УРОВЕНЬ ${nextNum}/${state.totalLevels}`, (VIEW_W * scaleX) / 2, 48 * scaleY);

    ctx.fillStyle = "#F7F4E8";
    ctx.font = `700 ${Math.round(6.5 * s)}px ${fontStack}`;
    if (nextLevel.name) {
      ctx.fillText(nextLevel.name.slice(0, 20), (VIEW_W * scaleX) / 2, 62 * scaleY);
    }
    ctx.fillText(`ОЧКИ: ${state.score}`, (VIEW_W * scaleX) / 2, 76 * scaleY);
    ctx.textAlign = "left";
  }

  // Win overlay
  if (state.won) {
    ctx.fillStyle = "rgba(10, 18, 20, 0.82)";
    ctx.fillRect(18 * scaleX, 30 * scaleY, 124 * scaleX, 58 * scaleY);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2 * s;
    ctx.strokeRect(19 * scaleX, 31 * scaleY, 122 * scaleX, 56 * scaleY);

    ctx.textAlign = "center";
    ctx.fillStyle = palette.accent;
    ctx.font = `700 ${Math.round(9 * s)}px ${fontStack}`;
    ctx.fillText("ПОБЕДА!", (VIEW_W * scaleX) / 2, 48 * scaleY);

    ctx.fillStyle = "#F7F4E8";
    ctx.font = `700 ${Math.round(6.5 * s)}px ${fontStack}`;
    ctx.fillText(`ОЧКИ: ${state.score}`, (VIEW_W * scaleX) / 2, 62 * scaleY);
    ctx.fillText("START — ЕЩЁ РАЗ", (VIEW_W * scaleX) / 2, 76 * scaleY);
    ctx.textAlign = "left";
  }
}
