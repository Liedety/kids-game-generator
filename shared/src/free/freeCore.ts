import type {
  FreeBossPattern,
  FreeCrateDrop,
  FreeEntityBehavior,
  FreeEntityRole,
  FreeEntitySprite,
  FreeHeroAction,
  FreeLoseType,
  FreePlateEffect,
  FreePowerUpType,
  FreeStageDef,
} from "../schemas/free.js";
import type { EnemySpriteId } from "../schemas/sprites.js";

export const FREE_TILE_SIZE = 16;
export const FREE_FIXED_DT = 1 / 60;
export const FREE_HERO_SIZE = 10;
export const FREE_ENTITY_SIZE = 10;
export const FREE_HERO_BASE_SPEED = 68;
export const FREE_CORNER_SLIDE_MAX_PX = 5;
export const FREE_AUTO_AIM_COS = Math.cos((35 * Math.PI) / 180);
export const FREE_AUTO_AIM_RANGE = 144;
export const FREE_DASH_DURATION = 0.18;
export const FREE_DASH_COOLDOWN = 1.2;
export const FREE_DASH_SPEED_MULT = 2.4;
export const FREE_SHOOT_COOLDOWN = 0.28;
export const FREE_PULSE_COOLDOWN = 0.85;
export const FREE_PULSE_RADIUS = 38;
export const FREE_PULSE_STUN_SEC = 1.2;
export const FREE_SLASH_COOLDOWN = 0.32;
export const FREE_SLASH_DURATION = 0.16;
export const FREE_SLASH_RANGE = 24;
export const FREE_ICE_ACCEL = 6.5;
export const FREE_BOOST_PAD_SEC = 1.6;
export const FREE_MAGNET_DURATION = 8.0;
export const FREE_MAGNET_RADIUS = 56;
export const FREE_BOSS_SIZE = 18;

export type FreeStageStatus = "playing" | "won" | "lost";
export type FreeHazardPhase = "inactive" | "telegraph" | "active";
export type FreeBossStateKind = "move" | "telegraph" | "attack" | "recover";

export interface FreeInputState {
  dx: number;
  dy: number;
  actionA: boolean;
  actionB: boolean;
}

export interface FreeHeroRuntime {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  hp: number;
  maxHp: number;
  baseSpeed: number;
  action: FreeHeroAction;
  actionCooldown: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  invulnTimer: number;
  pulseTimer: number;
  slashTimer: number;
  slashDirX: number;
  slashDirY: number;
  speedBoostTimer: number;
  shieldActive: boolean;
  magnetTimer: number;
  carryingEntityId: string | null;
  carryingSprite: FreeEntitySprite | null;
}

export interface FreeCrateRuntime {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  drop: FreeCrateDrop;
  broken: boolean;
}

export interface FreePlateRuntime {
  id: string;
  tx: number;
  ty: number;
  effect: FreePlateEffect;
  activated: boolean;
}

export interface FreePickupRuntime {
  id: string;
  x: number;
  y: number;
  kind: FreePowerUpType;
  taken: boolean;
}

export interface FreeBossRuntime {
  name: string;
  sprite: EnemySpriteId;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  pattern: FreeBossPattern;
  speed: number;
  aiState: FreeBossStateKind;
  stateTimer: number;
  dirX: number;
  dirY: number;
  hitFlashT: number;
  alive: boolean;
  stunTimer: number;
}

export interface FreeEntityRuntime {
  id: string;
  entityId: string;
  name: string;
  role: FreeEntityRole;
  behavior: FreeEntityBehavior;
  sprite: FreeEntitySprite;
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  collected: boolean;
  dirX: number;
  dirY: number;
  aiTimer: number;
  shootCooldown: number;
  stunTimer: number;
  hazardTimer: number;
  hazardPhase: FreeHazardPhase;
}

export interface FreeProjectileRuntime {
  id: number;
  fromHero: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
}

export interface FreeStageState {
  stage: FreeStageDef;
  seed: number;
  rngState: number;
  elapsed: number;
  tickCount: number;
  status: FreeStageStatus;
  loseReason?: FreeLoseType;
  hero: FreeHeroRuntime;
  entities: FreeEntityRuntime[];
  projectiles: FreeProjectileRuntime[];
  nextProjectileId: number;
  nextSpawnIndex: number;
  exitLocked: boolean;
  enemiesFleeTimer: number;
  enemySpeedBoost: Record<string, number>;
  collectedCount: number;
  collectedByEntityId: Record<string, number>;
  deliveredCount: number;
  deliveredByEntityId: Record<string, number>;
  defeatedCount: number;
  defeatedByEntityId: Record<string, number>;
  crates: FreeCrateRuntime[];
  plates: FreePlateRuntime[];
  pickups: FreePickupRuntime[];
  boss: FreeBossRuntime | null;
  nextPickupIndex: number;
  firedTriggers: boolean[];
  passiveThreats: boolean;
  timeLimitSec?: number;
  timePenaltySec: number;
  hasHpZeroLose: boolean;
  hasCaughtLose: boolean;
}

export interface CreateFreeStageOptions {
  heroAction?: FreeHeroAction;
  heroSpeed?: number;
  heroMaxHp?: number;
  passiveThreats?: boolean;
}

export interface FreeStepEvents {
  collected: number;
  defeated: number;
  defeatedList: Array<{ x: number; y: number; sprite: FreeEntitySprite }>;
  heroDamaged: boolean;
  shotFired: boolean;
  pulseFired: boolean;
  slashFired: boolean;
  dashStarted: boolean;
  triggersFired: number[];
  crateBroken: Array<{ x: number; y: number; drop: FreeCrateDrop }>;
  plateActivated: FreePlateEffect[];
  pickupTaken: Array<{ x: number; y: number; kind: FreePowerUpType }>;
  deflectedBullets: number;
  pickedUpCarry: boolean;
  delivered: number;
  bossDamaged: boolean;
  bossDefeated: boolean;
  shieldBroken: boolean;
  boostTriggered: boolean;
}

function nextRand(state: FreeStageState): number {
  let a = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function getFreeTile(stage: FreeStageDef, tx: number, ty: number): string {
  if (tx < 0 || ty < 0 || ty >= stage.height || tx >= stage.width) {
    return "#";
  }
  return stage.tiles[ty]?.[tx] ?? "#";
}

export function isFreeTileWalkable(
  stage: FreeStageDef,
  tx: number,
  ty: number
): boolean {
  const ch = getFreeTile(stage, tx, ty);
  return ch !== "#" && ch !== "~";
}

export function isFreeTileBlockingProjectile(
  stage: FreeStageDef,
  tx: number,
  ty: number
): boolean {
  return getFreeTile(stage, tx, ty) === "#";
}

export function hasFreeLineOfSight(
  stage: FreeStageDef,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): boolean {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / 2));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    const tx = Math.floor(px / FREE_TILE_SIZE);
    const ty = Math.floor(py / FREE_TILE_SIZE);
    if (isFreeTileBlockingProjectile(stage, tx, ty)) {
      return false;
    }
  }
  return true;
}

function rectHitsSolid(
  stage: FreeStageDef,
  x: number,
  y: number,
  w: number,
  h: number
): boolean {
  const eps = 0.001;
  const left = Math.floor(x / FREE_TILE_SIZE);
  const right = Math.floor((x + w - eps) / FREE_TILE_SIZE);
  const top = Math.floor(y / FREE_TILE_SIZE);
  const bottom = Math.floor((y + h - eps) / FREE_TILE_SIZE);

  for (let ty = top; ty <= bottom; ty += 1) {
    for (let tx = left; tx <= right; tx += 1) {
      if (!isFreeTileWalkable(stage, tx, ty)) {
        return true;
      }
    }
  }
  return false;
}

function moveBodyWithCollision(
  stage: FreeStageDef,
  body: { x: number; y: number; w: number; h: number },
  moveX: number,
  moveY: number,
  allowCornerSlide: boolean
): { blockedX: boolean; blockedY: boolean } {
  const maxX = stage.width * FREE_TILE_SIZE - body.w;
  const maxY = stage.height * FREE_TILE_SIZE - body.h;
  let blockedX = false;
  let blockedY = false;
  const eps = 0.001;

  if (moveX !== 0) {
    const nextX = Math.max(0, Math.min(maxX, body.x + moveX));
    if (!rectHitsSolid(stage, nextX, body.y, body.w, body.h)) {
      body.x = nextX;
    } else {
      blockedX = true;
      if (allowCornerSlide) {
        const leadTileX =
          moveX > 0
            ? Math.floor((nextX + body.w - eps) / FREE_TILE_SIZE)
            : Math.floor(nextX / FREE_TILE_SIZE);
        const topTileY = Math.floor(body.y / FREE_TILE_SIZE);
        const bottomTileY = Math.floor((body.y + body.h - eps) / FREE_TILE_SIZE);
        if (topTileY !== bottomTileY) {
          const topBlocked = !isFreeTileWalkable(stage, leadTileX, topTileY);
          const bottomBlocked = !isFreeTileWalkable(stage, leadTileX, bottomTileY);
          if (topBlocked && !bottomBlocked && moveY >= -0.001) {
            const overlap = (topTileY + 1) * FREE_TILE_SIZE - body.y;
            if (overlap > 0 && overlap <= FREE_CORNER_SLIDE_MAX_PX) {
              const nudge = Math.min(overlap + 0.05, Math.abs(moveX));
              const candY = Math.min(maxY, body.y + nudge);
              if (!rectHitsSolid(stage, body.x, candY, body.w, body.h)) {
                body.y = candY;
                if (!rectHitsSolid(stage, nextX, body.y, body.w, body.h)) {
                  body.x = nextX;
                  blockedX = false;
                }
              }
            }
          } else if (bottomBlocked && !topBlocked && moveY <= 0.001) {
            const overlap = body.y + body.h - bottomTileY * FREE_TILE_SIZE;
            if (overlap > 0 && overlap <= FREE_CORNER_SLIDE_MAX_PX) {
              const nudge = Math.min(overlap + 0.05, Math.abs(moveX));
              const candY = Math.max(0, body.y - nudge);
              if (!rectHitsSolid(stage, body.x, candY, body.w, body.h)) {
                body.y = candY;
                if (!rectHitsSolid(stage, nextX, body.y, body.w, body.h)) {
                  body.x = nextX;
                  blockedX = false;
                }
              }
            }
          }
        }
      }
      if (blockedX) {
        if (moveX > 0) {
          const leadTileX = Math.floor((nextX + body.w - eps) / FREE_TILE_SIZE);
          const snapped = leadTileX * FREE_TILE_SIZE - body.w;
          if (snapped >= body.x && !rectHitsSolid(stage, snapped, body.y, body.w, body.h)) {
            body.x = snapped;
          }
        } else {
          const leadTileX = Math.floor(nextX / FREE_TILE_SIZE);
          const snapped = (leadTileX + 1) * FREE_TILE_SIZE;
          if (snapped <= body.x && !rectHitsSolid(stage, snapped, body.y, body.w, body.h)) {
            body.x = snapped;
          }
        }
      }
    }
  }

  if (moveY !== 0) {
    const nextY = Math.max(0, Math.min(maxY, body.y + moveY));
    if (!rectHitsSolid(stage, body.x, nextY, body.w, body.h)) {
      body.y = nextY;
    } else {
      blockedY = true;
      if (allowCornerSlide) {
        const leadTileY =
          moveY > 0
            ? Math.floor((nextY + body.h - eps) / FREE_TILE_SIZE)
            : Math.floor(nextY / FREE_TILE_SIZE);
        const leftTileX = Math.floor(body.x / FREE_TILE_SIZE);
        const rightTileX = Math.floor((body.x + body.w - eps) / FREE_TILE_SIZE);
        if (leftTileX !== rightTileX) {
          const leftBlocked = !isFreeTileWalkable(stage, leftTileX, leadTileY);
          const rightBlocked = !isFreeTileWalkable(stage, rightTileX, leadTileY);
          if (leftBlocked && !rightBlocked && moveX >= -0.001) {
            const overlap = (leftTileX + 1) * FREE_TILE_SIZE - body.x;
            if (overlap > 0 && overlap <= FREE_CORNER_SLIDE_MAX_PX) {
              const nudge = Math.min(overlap + 0.05, Math.abs(moveY));
              const candX = Math.min(maxX, body.x + nudge);
              if (!rectHitsSolid(stage, candX, body.y, body.w, body.h)) {
                body.x = candX;
                if (!rectHitsSolid(stage, body.x, nextY, body.w, body.h)) {
                  body.y = nextY;
                  blockedY = false;
                }
              }
            }
          } else if (rightBlocked && !leftBlocked && moveX <= 0.001) {
            const overlap = body.x + body.w - rightTileX * FREE_TILE_SIZE;
            if (overlap > 0 && overlap <= FREE_CORNER_SLIDE_MAX_PX) {
              const nudge = Math.min(overlap + 0.05, Math.abs(moveY));
              const candX = Math.max(0, body.x - nudge);
              if (!rectHitsSolid(stage, candX, body.y, body.w, body.h)) {
                body.x = candX;
                if (!rectHitsSolid(stage, body.x, nextY, body.w, body.h)) {
                  body.y = nextY;
                  blockedY = false;
                }
              }
            }
          }
        }
      }
      if (blockedY) {
        if (moveY > 0) {
          const leadTileY = Math.floor((nextY + body.h - eps) / FREE_TILE_SIZE);
          const snapped = leadTileY * FREE_TILE_SIZE - body.h;
          if (snapped >= body.y && !rectHitsSolid(stage, body.x, snapped, body.w, body.h)) {
            body.y = snapped;
          }
        } else {
          const leadTileY = Math.floor(nextY / FREE_TILE_SIZE);
          const snapped = (leadTileY + 1) * FREE_TILE_SIZE;
          if (snapped <= body.y && !rectHitsSolid(stage, body.x, snapped, body.w, body.h)) {
            body.y = snapped;
          }
        }
      }
    }
  }

  return { blockedX, blockedY };
}

const CARDINAL_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function computeHazardPhase(timer: number): FreeHazardPhase {
  const cycle = timer % 3.8;
  if (cycle < 2.0) return "inactive";
  if (cycle < 2.6) return "telegraph";
  return "active";
}

export function createFreeStageState(
  stage: FreeStageDef,
  seed: number,
  options?: CreateFreeStageOptions
): FreeStageState {
  const scaledHeroSpeed =
    options?.heroSpeed !== undefined
      ? Math.max(56, Math.min(84, (FREE_HERO_BASE_SPEED * options.heroSpeed) / 74))
      : FREE_HERO_BASE_SPEED;
  const maxHp = options?.heroMaxHp ?? 3;
  const pad = (FREE_TILE_SIZE - FREE_HERO_SIZE) / 2;

  const timerLimits = stage.lose
    .filter((l) => l.type === "timer_out" && typeof l.seconds === "number")
    .map((l) => l.seconds as number);
  const timeLimitSec =
    timerLimits.length > 0 ? Math.min(...timerLimits) : undefined;
  const hasHpZeroLose = stage.lose.some((l) => l.type === "hp_zero");
  const hasCaughtLose = stage.lose.some((l) => l.type === "caught");

  const state: FreeStageState = {
    stage,
    seed: seed >>> 0,
    rngState: (seed ^ 0x9e3779b1) >>> 0,
    elapsed: 0,
    tickCount: 0,
    status: "playing",
    hero: {
      x: stage.spawn.x * FREE_TILE_SIZE + pad,
      y: stage.spawn.y * FREE_TILE_SIZE + pad,
      w: FREE_HERO_SIZE,
      h: FREE_HERO_SIZE,
      vx: 0,
      vy: 0,
      facingX: 1,
      facingY: 0,
      hp: maxHp,
      maxHp,
      baseSpeed: scaledHeroSpeed,
      action:
        options?.heroAction ??
        (stage.win.type === "defeat_n" ||
        stage.win.type === "defeat_boss" ||
        stage.triggers.some((t) => t.when === "defeated_n" && t.then === "open_exit")
          ? "shoot"
          : "pulse"),
      actionCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 1,
      dashDirY: 0,
      invulnTimer: 0,
      pulseTimer: 0,
      slashTimer: 0,
      slashDirX: 1,
      slashDirY: 0,
      speedBoostTimer: 0,
      shieldActive: false,
      magnetTimer: 0,
      carryingEntityId: null,
      carryingSprite: null,
    },
    entities: [],
    projectiles: [],
    nextProjectileId: 1,
    nextSpawnIndex: 1,
    exitLocked: stage.exit?.locked ?? false,
    enemiesFleeTimer: 0,
    enemySpeedBoost: {},
    collectedCount: 0,
    collectedByEntityId: {},
    deliveredCount: 0,
    deliveredByEntityId: {},
    defeatedCount: 0,
    defeatedByEntityId: {},
    crates: (stage.crates ?? []).map((c) => ({
      id: c.id,
      x: c.x * FREE_TILE_SIZE + 2,
      y: c.y * FREE_TILE_SIZE + 2,
      w: 12,
      h: 12,
      drop: c.drop,
      broken: false,
    })),
    plates: (stage.plates ?? []).map((p) => ({
      id: p.id,
      tx: p.x,
      ty: p.y,
      effect: p.effect,
      activated: false,
    })),
    pickups: (stage.pickups ?? []).map((pk) => ({
      id: pk.id,
      x: pk.x * FREE_TILE_SIZE + 3,
      y: pk.y * FREE_TILE_SIZE + 3,
      kind: pk.kind,
      taken: false,
    })),
    boss: stage.boss
      ? {
          name: stage.boss.name,
          sprite: stage.boss.sprite,
          x: stage.boss.x * FREE_TILE_SIZE + FREE_TILE_SIZE / 2 - FREE_BOSS_SIZE / 2,
          y: stage.boss.y * FREE_TILE_SIZE + FREE_TILE_SIZE / 2 - FREE_BOSS_SIZE / 2,
          w: FREE_BOSS_SIZE,
          h: FREE_BOSS_SIZE,
          hp: stage.boss.hp,
          maxHp: stage.boss.hp,
          pattern: stage.boss.pattern,
          speed: stage.boss.speed,
          aiState: "move",
          stateTimer: 1.3,
          dirX: -1,
          dirY: 0,
          hitFlashT: 0,
          alive: true,
          stunTimer: 0,
        }
      : null,
    nextPickupIndex: 1,
    firedTriggers: stage.triggers.map(() => false),
    passiveThreats: Boolean(options?.passiveThreats),
    ...(timeLimitSec !== undefined ? { timeLimitSec } : {}),
    timePenaltySec: 0,
    hasHpZeroLose,
    hasCaughtLose,
  };

  const entPad = (FREE_TILE_SIZE - FREE_ENTITY_SIZE) / 2;
  state.entities = stage.instances.map((inst, idx) => {
    const dir = CARDINAL_DIRS[Math.floor(nextRand(state) * CARDINAL_DIRS.length)];
    const initialHazardTimer = (idx * 0.65) % 1.9;
    return {
      id: inst.id,
      entityId: inst.entityId,
      name: inst.name,
      role: inst.role,
      behavior: inst.behavior,
      sprite: inst.sprite,
      x: inst.x * FREE_TILE_SIZE + entPad,
      y: inst.y * FREE_TILE_SIZE + entPad,
      w: FREE_ENTITY_SIZE,
      h: FREE_ENTITY_SIZE,
      speed: inst.speed,
      hp: inst.hp,
      maxHp: inst.hp,
      alive: true,
      collected: false,
      dirX: dir[0],
      dirY: dir[1],
      aiTimer: 0.4 + nextRand(state) * 1.2,
      shootCooldown: 0.9 + nextRand(state) * 0.8,
      stunTimer: 0,
      hazardTimer: initialHazardTimer,
      hazardPhase: computeHazardPhase(initialHazardTimer),
    };
  });

  return state;
}

function heroCenter(hero: FreeHeroRuntime): { cx: number; cy: number } {
  return { cx: hero.x + hero.w / 2, cy: hero.y + hero.h / 2 };
}

function entityCenter(ent: FreeEntityRuntime): { cx: number; cy: number } {
  return { cx: ent.x + ent.w / 2, cy: ent.y + ent.h / 2 };
}

function applyHeroThreatHit(
  state: FreeStageState,
  fromEnemyTouch: boolean,
  events: FreeStepEvents
): void {
  if (state.passiveThreats || state.status !== "playing") return;
  if (state.hero.invulnTimer > 0 || state.hero.dashTimer > 0) return;

  if (state.hero.shieldActive) {
    state.hero.shieldActive = false;
    state.hero.invulnTimer = 1.0;
    events.shieldBroken = true;
    return;
  }

  events.heroDamaged = true;

  if (state.hasCaughtLose && fromEnemyTouch) {
    state.hero.hp = 0;
    state.status = "lost";
    state.loseReason = "caught";
    return;
  }

  if (state.hasHpZeroLose) {
    state.hero.hp = Math.max(0, state.hero.hp - 1);
    state.hero.invulnTimer = 1.05;
    if (state.hero.hp <= 0) {
      state.status = "lost";
      state.loseReason = "hp_zero";
    }
    return;
  }

  // Only timer_out lose rule: apply brief invuln + small time penalty
  // without advancing state.elapsed (so survive_seconds is not sped up by taking hits)
  state.hero.invulnTimer = 1.05;
  state.timePenaltySec += 2.0;
}

function smashCrate(
  state: FreeStageState,
  crate: FreeCrateRuntime,
  events: FreeStepEvents
): void {
  if (crate.broken) return;
  crate.broken = true;
  events.crateBroken.push({
    x: crate.x + crate.w / 2,
    y: crate.y + crate.h / 2,
    drop: crate.drop,
  });
  if (crate.drop !== "coin") {
    state.pickups.push({
      id: `drop_${state.nextPickupIndex++}`,
      x: crate.x + 1,
      y: crate.y + 1,
      kind: crate.drop,
      taken: false,
    });
  }
}

function damageBoss(
  state: FreeStageState,
  amount: number,
  pushX: number,
  pushY: number,
  events: FreeStepEvents
): void {
  const boss = state.boss;
  if (!boss || !boss.alive) return;
  boss.hp = Math.max(0, boss.hp - amount);
  boss.hitFlashT = 0.16;
  events.bossDamaged = true;
  if (boss.hp <= 0) {
    boss.alive = false;
    events.bossDefeated = true;
  } else {
    moveBodyWithCollision(state.stage, boss, pushX * 4, pushY * 4, false);
  }
}

function fireHeroShoot(state: FreeStageState, events: FreeStepEvents): void {
  const { cx, cy } = heroCenter(state.hero);
  let aimX = state.hero.facingX;
  let aimY = state.hero.facingY;
  const aimLen = Math.hypot(aimX, aimY) || 1;
  aimX /= aimLen;
  aimY /= aimLen;

  // Soft auto-aim within ~35 deg cone toward nearest alive enemy or boss
  let bestDist = FREE_AUTO_AIM_RANGE;
  let bestDirX = aimX;
  let bestDirY = aimY;
  for (const ent of state.entities) {
    if (!ent.alive || ent.collected || ent.role !== "enemy") continue;
    const ec = entityCenter(ent);
    const dx = ec.cx - cx;
    const dy = ec.cy - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < 1 || dist > bestDist) continue;
    const nx = dx / dist;
    const ny = dy / dist;
    const dot = nx * aimX + ny * aimY;
    if (dot >= FREE_AUTO_AIM_COS && hasFreeLineOfSight(state.stage, cx, cy, ec.cx, ec.cy)) {
      bestDist = dist;
      bestDirX = nx;
      bestDirY = ny;
    }
  }
  if (state.boss && state.boss.alive) {
    const bcx = state.boss.x + state.boss.w / 2;
    const bcy = state.boss.y + state.boss.h / 2;
    const dx = bcx - cx;
    const dy = bcy - cy;
    const dist = Math.hypot(dx, dy);
    if (dist >= 1 && dist <= bestDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      const dot = nx * aimX + ny * aimY;
      if (dot >= FREE_AUTO_AIM_COS && hasFreeLineOfSight(state.stage, cx, cy, bcx, bcy)) {
        bestDist = dist;
        bestDirX = nx;
        bestDirY = ny;
      }
    }
  }

  const speed = 165;
  state.projectiles.push({
    id: state.nextProjectileId++,
    fromHero: true,
    x: cx,
    y: cy,
    vx: bestDirX * speed,
    vy: bestDirY * speed,
    ttl: 1.2,
  });
  state.hero.actionCooldown = FREE_SHOOT_COOLDOWN;
  events.shotFired = true;
}

function fireHeroPulse(state: FreeStageState, events: FreeStepEvents): void {
  const { cx, cy } = heroCenter(state.hero);
  state.hero.actionCooldown = FREE_PULSE_COOLDOWN;
  state.hero.pulseTimer = 0.25;
  events.pulseFired = true;

  for (const ent of state.entities) {
    if (!ent.alive || ent.collected || ent.role !== "enemy") continue;
    const ec = entityCenter(ent);
    const dx = ec.cx - cx;
    const dy = ec.cy - cy;
    const dist = Math.hypot(dx, dy);
    if (dist <= FREE_PULSE_RADIUS) {
      ent.stunTimer = Math.max(ent.stunTimer, FREE_PULSE_STUN_SEC);
      const nx = dist > 0.1 ? dx / dist : state.hero.facingX;
      const ny = dist > 0.1 ? dy / dist : state.hero.facingY;
      moveBodyWithCollision(state.stage, ent, nx * 14, ny * 14, false);
    }
  }

  for (const crate of state.crates) {
    if (crate.broken) continue;
    const ccx = crate.x + crate.w / 2;
    const ccy = crate.y + crate.h / 2;
    if (Math.hypot(ccx - cx, ccy - cy) <= FREE_PULSE_RADIUS) {
      smashCrate(state, crate, events);
    }
  }

  if (state.boss && state.boss.alive) {
    const bcx = state.boss.x + state.boss.w / 2;
    const bcy = state.boss.y + state.boss.h / 2;
    const dx = bcx - cx;
    const dy = bcy - cy;
    const dist = Math.hypot(dx, dy);
    if (dist <= FREE_PULSE_RADIUS + 4) {
      state.boss.stunTimer = Math.max(state.boss.stunTimer, 0.35);
      const nx = dist > 0.1 ? dx / dist : state.hero.facingX;
      const ny = dist > 0.1 ? dy / dist : state.hero.facingY;
      moveBodyWithCollision(state.stage, state.boss, nx * 8, ny * 8, false);
    }
  }

  // Clear nearby enemy projectiles
  const clearRadius = FREE_PULSE_RADIUS + 4;
  state.projectiles = state.projectiles.filter((p) => {
    if (p.fromHero) return true;
    return Math.hypot(p.x - cx, p.y - cy) > clearRadius;
  });
}

function fireHeroSlash(state: FreeStageState, events: FreeStepEvents): void {
  const hero = state.hero;
  const { cx, cy } = heroCenter(hero);
  const fLen = Math.hypot(hero.facingX, hero.facingY) || 1;
  const fx = hero.facingX / fLen;
  const fy = hero.facingY / fLen;

  hero.actionCooldown = FREE_SLASH_COOLDOWN;
  hero.slashTimer = FREE_SLASH_DURATION;
  hero.slashDirX = fx;
  hero.slashDirY = fy;
  events.slashFired = true;

  for (const ent of state.entities) {
    if (!ent.alive || ent.collected || ent.role !== "enemy") continue;
    const ec = entityCenter(ent);
    const dx = ec.cx - cx;
    const dy = ec.cy - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > FREE_SLASH_RANGE + 5) continue;
    const nx = dist > 0.1 ? dx / dist : fx;
    const ny = dist > 0.1 ? dy / dist : fy;
    const dot = nx * fx + ny * fy;
    if (dist <= 14 || dot >= 0.25) {
      ent.hp -= 1;
      if (ent.hp <= 0) {
        ent.alive = false;
        state.defeatedCount += 1;
        state.defeatedByEntityId[ent.entityId] =
          (state.defeatedByEntityId[ent.entityId] ?? 0) + 1;
        events.defeated += 1;
        events.defeatedList.push({ x: ent.x, y: ent.y, sprite: ent.sprite });
      } else {
        moveBodyWithCollision(state.stage, ent, nx * 12, ny * 12, false);
      }
    }
  }

  for (const crate of state.crates) {
    if (crate.broken) continue;
    const ccx = crate.x + crate.w / 2;
    const ccy = crate.y + crate.h / 2;
    const dx = ccx - cx;
    const dy = ccy - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > FREE_SLASH_RANGE + 4) continue;
    const nx = dist > 0.1 ? dx / dist : fx;
    const ny = dist > 0.1 ? dy / dist : fy;
    if (dist <= 15 || nx * fx + ny * fy >= 0.2) {
      smashCrate(state, crate, events);
    }
  }

  if (state.boss && state.boss.alive) {
    const bcx = state.boss.x + state.boss.w / 2;
    const bcy = state.boss.y + state.boss.h / 2;
    const dx = bcx - cx;
    const dy = bcy - cy;
    const dist = Math.hypot(dx, dy);
    if (dist <= FREE_SLASH_RANGE + 8) {
      const nx = dist > 0.1 ? dx / dist : fx;
      const ny = dist > 0.1 ? dy / dist : fy;
      if (dist <= 17 || nx * fx + ny * fy >= 0.2) {
        damageBoss(state, 1, nx, ny, events);
      }
    }
  }

  for (const proj of state.projectiles) {
    if (proj.fromHero) continue;
    const dx = proj.x - cx;
    const dy = proj.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > FREE_SLASH_RANGE + 4) continue;
    const nx = dist > 0.1 ? dx / dist : fx;
    const ny = dist > 0.1 ? dy / dist : fy;
    if (dist <= 15 || nx * fx + ny * fy >= 0.15) {
      proj.fromHero = true;
      proj.vx = -proj.vx * 1.45;
      proj.vy = -proj.vy * 1.45;
      proj.ttl = 1.0;
      events.deflectedBullets += 1;
    }
  }
}

function spawnEntityForTrigger(
  state: FreeStageState,
  entityId: string | undefined
): void {
  const template =
    (entityId ? state.stage.instances.find((i) => i.entityId === entityId) : undefined) ??
    state.stage.instances.find((i) => i.role === "enemy") ??
    state.stage.instances[0];
  if (!template || state.entities.length >= 40) return;

  const hc = heroCenter(state.hero);
  const heroTx = Math.floor(hc.cx / FREE_TILE_SIZE);
  const heroTy = Math.floor(hc.cy / FREE_TILE_SIZE);

  // Pick a walkable tile at least 5 tiles from hero (falling back to >= 2 on tiny maps)
  const candidates: Array<{ x: number; y: number }> = [];
  const nearCandidates: Array<{ x: number; y: number }> = [];
  for (let y = 1; y < state.stage.height - 1; y += 1) {
    for (let x = 1; x < state.stage.width - 1; x += 1) {
      if (!isFreeTileWalkable(state.stage, x, y)) continue;
      const md = Math.abs(x - heroTx) + Math.abs(y - heroTy);
      if (md >= 5) {
        candidates.push({ x, y });
      } else if (md >= 2) {
        nearCandidates.push({ x, y });
      }
    }
  }
  const pool = candidates.length > 0 ? candidates : nearCandidates;
  if (pool.length === 0) return;
  const pick = pool[Math.floor(nextRand(state) * pool.length)];
  const pad = (FREE_TILE_SIZE - FREE_ENTITY_SIZE) / 2;
  const dir = CARDINAL_DIRS[Math.floor(nextRand(state) * CARDINAL_DIRS.length)];
  state.entities.push({
    id: `${template.entityId}_spawn_${state.nextSpawnIndex++}`,
    entityId: template.entityId,
    name: template.name,
    role: template.role,
    behavior: template.behavior,
    sprite: template.sprite,
    x: pick.x * FREE_TILE_SIZE + pad,
    y: pick.y * FREE_TILE_SIZE + pad,
    w: FREE_ENTITY_SIZE,
    h: FREE_ENTITY_SIZE,
    speed: template.speed,
    hp: template.hp,
    maxHp: template.hp,
    alive: true,
    collected: false,
    dirX: dir[0],
    dirY: dir[1],
    aiTimer: 0.6,
    shootCooldown: 1.2,
    stunTimer: 0.4,
    hazardTimer: 0,
    hazardPhase: "inactive",
  });
}

function evaluateTriggers(state: FreeStageState, events: FreeStepEvents): void {
  for (let i = 0; i < state.stage.triggers.length; i += 1) {
    if (state.firedTriggers[i]) continue;
    const trig = state.stage.triggers[i];
    let shouldFire = false;

    if (trig.when === "collected_all") {
      // Only filter collectibles by trig.entityId if it actually refers to a collectible
      // (otherwise trig.entityId targets the `then` action such as spawn/speed_up)
      const filterCollectible =
        trig.entityId !== undefined &&
        state.entities.some(
          (e) => e.behavior === "collectible" && e.entityId === trig.entityId
        );
      const relevant = state.entities.filter(
        (e) =>
          e.behavior === "collectible" &&
          (!filterCollectible || e.entityId === trig.entityId)
      );
      shouldFire = relevant.length > 0 && relevant.every((e) => e.collected);
    } else if (trig.when === "collected_n") {
      const filterCollectible =
        trig.entityId !== undefined &&
        state.entities.some(
          (e) => e.behavior === "collectible" && e.entityId === trig.entityId
        );
      const count =
        filterCollectible && trig.entityId !== undefined
          ? (state.collectedByEntityId[trig.entityId] ?? 0)
          : state.collectedCount;
      shouldFire = count >= (trig.value ?? 1);
    } else if (trig.when === "timer") {
      shouldFire = state.elapsed + 1e-6 >= (trig.value ?? 10);
    } else if (trig.when === "defeated_n") {
      const filterEnemy =
        trig.entityId !== undefined &&
        state.entities.some(
          (e) =>
            e.role === "enemy" &&
            e.behavior !== "collectible" &&
            e.entityId === trig.entityId
        );
      const count =
        filterEnemy && trig.entityId !== undefined
          ? (state.defeatedByEntityId[trig.entityId] ?? 0)
          : state.defeatedCount;
      shouldFire = count >= (trig.value ?? 1);
    }

    if (!shouldFire) continue;

    state.firedTriggers[i] = true;
    events.triggersFired.push(i);

    if (trig.then === "open_exit") {
      state.exitLocked = false;
    } else if (trig.then === "enemies_flee") {
      state.enemiesFleeTimer = Math.max(state.enemiesFleeTimer, 8);
    } else if (trig.then === "speed_up") {
      if (
        trig.entityId &&
        state.entities.some((e) => e.entityId === trig.entityId && e.role === "enemy")
      ) {
        state.enemySpeedBoost[trig.entityId] = 1.2;
      } else {
        state.hero.speedBoostTimer = Math.max(state.hero.speedBoostTimer, 8);
      }
    } else if (trig.then === "spawn") {
      spawnEntityForTrigger(state, trig.entityId);
    }
  }
}

function checkWinCondition(state: FreeStageState): boolean {
  const win = state.stage.win;
  if (win.type === "collect_n") {
    const count =
      win.target !== undefined
        ? (state.collectedByEntityId[win.target] ?? 0)
        : state.collectedCount;
    return count >= (win.n ?? 1);
  }
  if (win.type === "deliver_n") {
    const count =
      win.target !== undefined
        ? (state.deliveredByEntityId[win.target] ?? 0)
        : state.deliveredCount;
    return count >= (win.n ?? 1);
  }
  if (win.type === "defeat_n") {
    const count =
      win.target !== undefined
        ? (state.defeatedByEntityId[win.target] ?? 0)
        : state.defeatedCount;
    return count >= (win.n ?? 1);
  }
  if (win.type === "defeat_boss") {
    return state.boss !== null && !state.boss.alive;
  }
  if (win.type === "survive_seconds") {
    return state.elapsed + 1e-6 >= (win.seconds ?? 20);
  }
  if (win.type === "reach_exit") {
    if (!state.stage.exit || state.exitLocked) return false;
    const hc = heroCenter(state.hero);
    const ex = state.stage.exit.x * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
    const ey = state.stage.exit.y * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
    return Math.hypot(hc.cx - ex, hc.cy - ey) <= 12;
  }
  return false;
}

function resolveBodyCrateCollision(
  state: FreeStageState,
  body: { x: number; y: number; w: number; h: number },
  smashOnTouch: boolean,
  events: FreeStepEvents
): boolean {
  let hitAny = false;
  for (let i = 0; i < state.crates.length; i += 1) {
    const crate = state.crates[i];
    if (crate.broken) continue;
    const overlapX =
      Math.min(body.x + body.w, crate.x + crate.w) - Math.max(body.x, crate.x);
    const overlapY =
      Math.min(body.y + body.h, crate.y + crate.h) - Math.max(body.y, crate.y);
    if (overlapX <= 0 || overlapY <= 0) continue;

    hitAny = true;
    if (smashOnTouch) {
      smashCrate(state, crate, events);
      continue;
    }

    if (overlapX < overlapY) {
      const pushX = body.x + body.w / 2 < crate.x + crate.w / 2 ? -overlapX : overlapX;
      moveBodyWithCollision(state.stage, body, pushX, 0, false);
    } else {
      const pushY = body.y + body.h / 2 < crate.y + crate.h / 2 ? -overlapY : overlapY;
      moveBodyWithCollision(state.stage, body, 0, pushY, false);
    }
  }
  return hitAny;
}

function stepFreeBoss(
  state: FreeStageState,
  dt: number,
  events: FreeStepEvents
): void {
  const boss = state.boss;
  if (!boss || !boss.alive) return;

  boss.hitFlashT = Math.max(0, boss.hitFlashT - dt);
  if (boss.stunTimer > 0) {
    boss.stunTimer = Math.max(0, boss.stunTimer - dt);
    return;
  }

  const hc = heroCenter(state.hero);
  const bcx = boss.x + boss.w / 2;
  const bcy = boss.y + boss.h / 2;
  const dx = hc.cx - bcx;
  const dy = hc.cy - bcy;
  const dist = Math.hypot(dx, dy);

  if (!state.passiveThreats) {
    boss.stateTimer -= dt;
    if (boss.aiState === "move") {
      if (dist > 1) {
        boss.dirX = dx / dist;
        boss.dirY = dy / dist;
        const moveSpd = boss.speed * state.hero.baseSpeed * 0.72;
        moveBodyWithCollision(
          state.stage,
          boss,
          boss.dirX * moveSpd * dt,
          boss.dirY * moveSpd * dt,
          true
        );
      }
      if (boss.stateTimer <= 0) {
        boss.aiState = "telegraph";
        boss.stateTimer = 0.55;
        if (dist > 1) {
          boss.dirX = dx / dist;
          boss.dirY = dy / dist;
        }
      }
    } else if (boss.aiState === "telegraph") {
      if (dist > 1) {
        boss.dirX = dx / dist;
        boss.dirY = dy / dist;
      }
      if (boss.stateTimer <= 0) {
        boss.aiState = "attack";
        boss.stateTimer = 0.5;
        if (boss.pattern === "burst") {
          const baseAng = Math.atan2(boss.dirY, boss.dirX);
          const offsets = [-0.35, 0, 0.35];
          for (const off of offsets) {
            const ang = baseAng + off;
            state.projectiles.push({
              id: state.nextProjectileId++,
              fromHero: false,
              x: bcx,
              y: bcy,
              vx: Math.cos(ang) * 96,
              vy: Math.sin(ang) * 96,
              ttl: 2.0,
            });
          }
        } else if (boss.pattern === "orbit") {
          const dirs: ReadonlyArray<readonly [number, number]> = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ];
          for (const [ox, oy] of dirs) {
            state.projectiles.push({
              id: state.nextProjectileId++,
              fromHero: false,
              x: bcx,
              y: bcy,
              vx: ox * 84,
              vy: oy * 84,
              ttl: 2.0,
            });
          }
        }
      }
    } else if (boss.aiState === "attack") {
      if (boss.pattern === "charge") {
        const chargeSpd = boss.speed * state.hero.baseSpeed * 2.0;
        moveBodyWithCollision(
          state.stage,
          boss,
          boss.dirX * chargeSpd * dt,
          boss.dirY * chargeSpd * dt,
          true
        );
      } else if (boss.pattern === "orbit") {
        const perpX = -boss.dirY;
        const perpY = boss.dirX;
        const orbSpd = boss.speed * state.hero.baseSpeed * 1.1;
        moveBodyWithCollision(
          state.stage,
          boss,
          perpX * orbSpd * dt,
          perpY * orbSpd * dt,
          true
        );
      }
      if (boss.stateTimer <= 0) {
        boss.aiState = "recover";
        boss.stateTimer = 0.65;
      }
    } else {
      if (boss.stateTimer <= 0) {
        boss.aiState = "move";
        boss.stateTimer = 1.35;
      }
    }
  }

  const bcxAfter = boss.x + boss.w / 2;
  const bcyAfter = boss.y + boss.h / 2;
  if (state.crates.length > 0) {
    resolveBodyCrateCollision(
      state,
      boss,
      boss.aiState === "attack" && boss.pattern === "charge",
      events
    );
  }
  if (Math.hypot(hc.cx - bcxAfter, hc.cy - bcyAfter) <= 13) {
    applyHeroThreatHit(state, true, events);
  }
}

export function stepFreeStage(
  state: FreeStageState,
  input: FreeInputState,
  dt = FREE_FIXED_DT
): FreeStepEvents {
  const events: FreeStepEvents = {
    collected: 0,
    defeated: 0,
    defeatedList: [],
    heroDamaged: false,
    shotFired: false,
    pulseFired: false,
    slashFired: false,
    dashStarted: false,
    triggersFired: [],
    crateBroken: [],
    plateActivated: [],
    pickupTaken: [],
    deflectedBullets: 0,
    pickedUpCarry: false,
    delivered: 0,
    bossDamaged: false,
    bossDefeated: false,
    shieldBroken: false,
    boostTriggered: false,
  };

  if (state.status !== "playing") {
    return events;
  }

  state.elapsed += dt;
  state.tickCount += 1;

  const hero = state.hero;
  hero.actionCooldown = Math.max(0, hero.actionCooldown - dt);
  hero.dashCooldown = Math.max(0, hero.dashCooldown - dt);
  hero.dashTimer = Math.max(0, hero.dashTimer - dt);
  hero.invulnTimer = Math.max(0, hero.invulnTimer - dt);
  hero.pulseTimer = Math.max(0, hero.pulseTimer - dt);
  hero.slashTimer = Math.max(0, hero.slashTimer - dt);
  hero.speedBoostTimer = Math.max(0, hero.speedBoostTimer - dt);
  hero.magnetTimer = Math.max(0, hero.magnetTimer - dt);
  state.enemiesFleeTimer = Math.max(0, state.enemiesFleeTimer - dt);

  // Normalize movement vector
  let inX = Number.isFinite(input.dx) ? Math.max(-1, Math.min(1, input.dx)) : 0;
  let inY = Number.isFinite(input.dy) ? Math.max(-1, Math.min(1, input.dy)) : 0;
  const inMag = Math.hypot(inX, inY);
  if (inMag > 0.001) {
    if (inMag > 1) {
      inX /= inMag;
      inY /= inMag;
    }
    hero.facingX = inX / Math.min(1, inMag);
    hero.facingY = inY / Math.min(1, inMag);
    const fLen = Math.hypot(hero.facingX, hero.facingY) || 1;
    hero.facingX /= fLen;
    hero.facingY /= fLen;
  }

  // Action B: Dash (always uses unit-normalized hero facing direction)
  if (input.actionB && hero.dashCooldown <= 0 && hero.dashTimer <= 0) {
    hero.dashTimer = FREE_DASH_DURATION;
    hero.dashCooldown = FREE_DASH_COOLDOWN;
    hero.invulnTimer = Math.max(hero.invulnTimer, FREE_DASH_DURATION + 0.06);
    hero.dashDirX = hero.facingX;
    hero.dashDirY = hero.facingY;
    events.dashStarted = true;
  }

  // Action A: Shoot, Slash, or Pulse
  if (input.actionA && hero.actionCooldown <= 0) {
    if (hero.action === "shoot") {
      fireHeroShoot(state, events);
    } else if (hero.action === "slash") {
      fireHeroSlash(state, events);
    } else {
      fireHeroPulse(state, events);
    }
  }

  // Tile under hero center (boost pad '+' and ice 'I')
  const preCenter = heroCenter(hero);
  const preTx = Math.floor(preCenter.cx / FREE_TILE_SIZE);
  const preTy = Math.floor(preCenter.cy / FREE_TILE_SIZE);
  const underTile = getFreeTile(state.stage, preTx, preTy);
  if (underTile === "+" && hero.speedBoostTimer < FREE_BOOST_PAD_SEC) {
    hero.speedBoostTimer = FREE_BOOST_PAD_SEC;
    events.boostTriggered = true;
  }

  // Move hero (smooth ice inertia on 'I', crisp response otherwise)
  const speedMult = hero.speedBoostTimer > 0 ? 1.32 : 1.0;
  if (hero.dashTimer > 0) {
    const dashSpeed = hero.baseSpeed * FREE_DASH_SPEED_MULT * speedMult;
    hero.vx = hero.dashDirX * dashSpeed;
    hero.vy = hero.dashDirY * dashSpeed;
    moveBodyWithCollision(
      state.stage,
      hero,
      hero.vx * dt,
      hero.vy * dt,
      true
    );
  } else {
    const moveSpeed = hero.baseSpeed * speedMult;
    const targetVx = inMag > 0.001 ? inX * moveSpeed : 0;
    const targetVy = inMag > 0.001 ? inY * moveSpeed : 0;
    if (underTile === "I") {
      const lerpAlpha = Math.min(1, FREE_ICE_ACCEL * dt);
      hero.vx += (targetVx - hero.vx) * lerpAlpha;
      hero.vy += (targetVy - hero.vy) * lerpAlpha;
    } else {
      hero.vx = targetVx;
      hero.vy = targetVy;
    }
    if (Math.abs(hero.vx) > 0.01 || Math.abs(hero.vy) > 0.01) {
      moveBodyWithCollision(
        state.stage,
        hero,
        hero.vx * dt,
        hero.vy * dt,
        true
      );
    }
  }

  if (state.crates.length > 0) {
    resolveBodyCrateCollision(state, hero, hero.dashTimer > 0, events);
  }

  // Pressure plates check
  if (state.plates.length > 0) {
    const hcPlate = heroCenter(hero);
    const ptx = Math.floor(hcPlate.cx / FREE_TILE_SIZE);
    const pty = Math.floor(hcPlate.cy / FREE_TILE_SIZE);
    for (let i = 0; i < state.plates.length; i += 1) {
      const plate = state.plates[i];
      if (!plate.activated && plate.tx === ptx && plate.ty === pty) {
        plate.activated = true;
        events.plateActivated.push(plate.effect);
        if (plate.effect === "enemies_flee") {
          state.enemiesFleeTimer = Math.max(state.enemiesFleeTimer, 7);
        } else if (plate.effect === "speed_up") {
          hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 6);
        } else if (plate.effect === "open_exit") {
          state.exitLocked = false;
        } else if (plate.effect === "spawn_bonus") {
          const kinds: readonly FreePowerUpType[] = ["shield", "speed", "heart", "magnet"];
          const kind = kinds[Math.floor(nextRand(state) * kinds.length)];
          const offsets = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
            [0, 0],
          ];
          for (const [ox, oy] of offsets) {
            const stx = plate.tx + ox;
            const sty = plate.ty + oy;
            if (isFreeTileWalkable(state.stage, stx, sty)) {
              state.pickups.push({
                id: `plate_bonus_${state.nextPickupIndex++}`,
                x: stx * FREE_TILE_SIZE + 3,
                y: sty * FREE_TILE_SIZE + 3,
                kind,
                taken: false,
              });
              break;
            }
          }
        }
      }
    }
  }

  // Update projectiles
  const nextProjectiles: FreeProjectileRuntime[] = [];
  const hc = heroCenter(hero);
  for (const proj of state.projectiles) {
    proj.ttl -= dt;
    if (proj.ttl <= 0) continue;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    const ptx = Math.floor(proj.x / FREE_TILE_SIZE);
    const pty = Math.floor(proj.y / FREE_TILE_SIZE);
    if (isFreeTileBlockingProjectile(state.stage, ptx, pty)) {
      continue;
    }

    let consumed = false;
    if (proj.fromHero) {
      for (const crate of state.crates) {
        if (crate.broken) continue;
        if (
          proj.x >= crate.x &&
          proj.x <= crate.x + crate.w &&
          proj.y >= crate.y &&
          proj.y <= crate.y + crate.h
        ) {
          smashCrate(state, crate, events);
          consumed = true;
          break;
        }
      }
      if (!consumed && state.boss && state.boss.alive) {
        const bcx = state.boss.x + state.boss.w / 2;
        const bcy = state.boss.y + state.boss.h / 2;
        if (Math.hypot(proj.x - bcx, proj.y - bcy) <= 13) {
          const len = Math.hypot(proj.vx, proj.vy) || 1;
          damageBoss(state, 1, proj.vx / len, proj.vy / len, events);
          consumed = true;
        }
      }
      if (!consumed) {
        for (const ent of state.entities) {
          if (!ent.alive || ent.collected || ent.role !== "enemy") continue;
          const ec = entityCenter(ent);
          if (Math.hypot(proj.x - ec.cx, proj.y - ec.cy) <= 9) {
            ent.hp -= 1;
            consumed = true;
            if (ent.hp <= 0) {
              ent.alive = false;
              state.defeatedCount += 1;
              state.defeatedByEntityId[ent.entityId] =
                (state.defeatedByEntityId[ent.entityId] ?? 0) + 1;
              events.defeated += 1;
              events.defeatedList.push({ x: ent.x, y: ent.y, sprite: ent.sprite });
            } else {
              // Light knockback
              const len = Math.hypot(proj.vx, proj.vy) || 1;
              moveBodyWithCollision(
                state.stage,
                ent,
                (proj.vx / len) * 6,
                (proj.vy / len) * 6,
                false
              );
            }
            break;
          }
        }
      }
    } else if (Math.hypot(proj.x - hc.cx, proj.y - hc.cy) <= 8) {
      consumed = true;
      applyHeroThreatHit(state, false, events);
    }

    if (!consumed) {
      nextProjectiles.push(proj);
    }
  }
  state.projectiles = nextProjectiles;

  // Update collectibles (with magnet & deliver_n support), pickups, and entities
  const hcNow = heroCenter(hero);
  const isDeliverMode = state.stage.win.type === "deliver_n";

  for (let i = 0; i < state.pickups.length; i += 1) {
    const pk = state.pickups[i];
    if (pk.taken) continue;
    const pcx = pk.x + 5;
    const pcy = pk.y + 5;
    if (Math.hypot(hcNow.cx - pcx, hcNow.cy - pcy) <= 11) {
      pk.taken = true;
      events.pickupTaken.push({ x: pk.x, y: pk.y, kind: pk.kind });
      if (pk.kind === "shield") {
        hero.shieldActive = true;
      } else if (pk.kind === "magnet") {
        hero.magnetTimer = Math.max(hero.magnetTimer, FREE_MAGNET_DURATION);
      } else if (pk.kind === "speed") {
        hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 6.0);
      } else if (pk.kind === "heart") {
        hero.hp = Math.min(hero.maxHp, hero.hp + 1);
      }
    }
  }

  for (const ent of state.entities) {
    if (!ent.alive || ent.collected) continue;

    if (ent.behavior === "collectible") {
      if (hero.magnetTimer > 0 && (!isDeliverMode || hero.carryingEntityId === null)) {
        const ecMag = entityCenter(ent);
        const mdx = hcNow.cx - ecMag.cx;
        const mdy = hcNow.cy - ecMag.cy;
        const mDist = Math.hypot(mdx, mdy);
        if (mDist > 2 && mDist <= FREE_MAGNET_RADIUS) {
          moveBodyWithCollision(
            state.stage,
            ent,
            (mdx / mDist) * 95 * dt,
            (mdy / mDist) * 95 * dt,
            true
          );
        }
      }
      const ec = entityCenter(ent);
      if (Math.hypot(hcNow.cx - ec.cx, hcNow.cy - ec.cy) <= 11) {
        if (
          isDeliverMode &&
          (state.stage.win.target === undefined || ent.entityId === state.stage.win.target)
        ) {
          if (hero.carryingEntityId === null) {
            ent.collected = true;
            state.collectedCount += 1;
            state.collectedByEntityId[ent.entityId] =
              (state.collectedByEntityId[ent.entityId] ?? 0) + 1;
            hero.carryingEntityId = ent.entityId;
            hero.carryingSprite = ent.sprite;
            events.pickedUpCarry = true;
          }
        } else {
          ent.collected = true;
          state.collectedCount += 1;
          state.collectedByEntityId[ent.entityId] =
            (state.collectedByEntityId[ent.entityId] ?? 0) + 1;
          events.collected += 1;
        }
      }
      continue;
    }

    if (ent.behavior === "timed_hazard") {
      ent.hazardTimer += dt;
      ent.hazardPhase = computeHazardPhase(ent.hazardTimer);
      if (ent.hazardPhase === "active") {
        const ec = entityCenter(ent);
        if (Math.hypot(hcNow.cx - ec.cx, hcNow.cy - ec.cy) <= 10) {
          applyHeroThreatHit(state, false, events);
        }
      }
      continue;
    }

    if (ent.stunTimer > 0) {
      ent.stunTimer = Math.max(0, ent.stunTimer - dt);
      continue;
    }

    const boost = state.enemySpeedBoost[ent.entityId] ?? 1.0;
    const effectiveSpeedFrac = Math.min(0.85, ent.speed * boost);
    const entPxSpeed = effectiveSpeedFrac * hero.baseSpeed;
    const ec = entityCenter(ent);
    const dxToHero = hcNow.cx - ec.cx;
    const dyToHero = hcNow.cy - ec.cy;
    const distToHero = Math.hypot(dxToHero, dyToHero);

    if (ent.behavior === "patrol") {
      if (
        state.enemiesFleeTimer > 0 &&
        !state.passiveThreats &&
        ent.role === "enemy" &&
        distToHero > 1 &&
        distToHero <= 144
      ) {
        const nx = -dxToHero / distToHero;
        const ny = -dyToHero / distToHero;
        moveBodyWithCollision(
          state.stage,
          ent,
          nx * entPxSpeed * dt,
          ny * entPxSpeed * dt,
          true
        );
      } else {
        ent.aiTimer -= dt;
        const moved = moveBodyWithCollision(
          state.stage,
          ent,
          ent.dirX * entPxSpeed * dt,
          ent.dirY * entPxSpeed * dt,
          false
        );
        if (moved.blockedX || moved.blockedY || ent.aiTimer <= 0) {
          ent.aiTimer = 0.8 + nextRand(state) * 1.4;
          const pickIdx = Math.floor(nextRand(state) * CARDINAL_DIRS.length);
          // Prefer reversing or turning
          const rev = [-ent.dirX, -ent.dirY] as const;
          if (moved.blockedX || moved.blockedY) {
            const candidates = CARDINAL_DIRS.filter(
              ([cx, cy]) => cx !== ent.dirX || cy !== ent.dirY
            );
            const chosen = candidates[pickIdx % candidates.length] ?? rev;
            ent.dirX = chosen[0];
            ent.dirY = chosen[1];
          } else {
            ent.dirX = CARDINAL_DIRS[pickIdx][0];
            ent.dirY = CARDINAL_DIRS[pickIdx][1];
          }
        }
      }
    } else if (ent.behavior === "chase") {
      if (!state.passiveThreats) {
        const fleeing = state.enemiesFleeTimer > 0;
        const detectRange = state.stage.layout === "arena" ? 360 : 176;
        if (distToHero > 1 && distToHero <= detectRange) {
          const sign = fleeing ? -1 : 1;
          const nx = (dxToHero / distToHero) * sign;
          const ny = (dyToHero / distToHero) * sign;
          const res = moveBodyWithCollision(
            state.stage,
            ent,
            nx * entPxSpeed * dt,
            ny * entPxSpeed * dt,
            true
          );
          if (res.blockedX && !res.blockedY && Math.abs(ny) < 0.5) {
            const slideY = dyToHero >= 0 ? sign : -sign;
            moveBodyWithCollision(state.stage, ent, 0, slideY * entPxSpeed * dt, false);
          } else if (res.blockedY && !res.blockedX && Math.abs(nx) < 0.5) {
            const slideX = dxToHero >= 0 ? sign : -sign;
            moveBodyWithCollision(state.stage, ent, slideX * entPxSpeed * dt, 0, false);
          }
        } else {
          // Gentle patrol when out of range
          const res = moveBodyWithCollision(
            state.stage,
            ent,
            ent.dirX * entPxSpeed * 0.6 * dt,
            ent.dirY * entPxSpeed * 0.6 * dt,
            false
          );
          if (res.blockedX || res.blockedY) {
            ent.dirX = -ent.dirX;
            ent.dirY = -ent.dirY;
          }
        }
      }
    } else if (ent.behavior === "flee") {
      if (distToHero > 1 && distToHero <= 112) {
        const nx = -dxToHero / distToHero;
        const ny = -dyToHero / distToHero;
        const res = moveBodyWithCollision(
          state.stage,
          ent,
          nx * entPxSpeed * dt,
          ny * entPxSpeed * dt,
          true
        );
        if (res.blockedX && res.blockedY) {
          const perp = nextRand(state) < 0.5 ? [-ny, nx] : [ny, -nx];
          moveBodyWithCollision(
            state.stage,
            ent,
            perp[0] * entPxSpeed * dt,
            perp[1] * entPxSpeed * dt,
            false
          );
        }
      } else {
        ent.aiTimer -= dt;
        const res = moveBodyWithCollision(
          state.stage,
          ent,
          ent.dirX * entPxSpeed * 0.45 * dt,
          ent.dirY * entPxSpeed * 0.45 * dt,
          false
        );
        if (res.blockedX || res.blockedY || ent.aiTimer <= 0) {
          ent.aiTimer = 1.0 + nextRand(state) * 1.2;
          const d = CARDINAL_DIRS[Math.floor(nextRand(state) * CARDINAL_DIRS.length)];
          ent.dirX = d[0];
          ent.dirY = d[1];
        }
      }
    } else if (ent.behavior === "turret") {
      if (!state.passiveThreats) {
        ent.shootCooldown -= dt;
        if (
          ent.shootCooldown <= 0 &&
          distToHero > 12 &&
          distToHero <= 144 &&
          hasFreeLineOfSight(state.stage, ec.cx, ec.cy, hcNow.cx, hcNow.cy)
        ) {
          const nx = dxToHero / distToHero;
          const ny = dyToHero / distToHero;
          const shotSpeed = 92;
          state.projectiles.push({
            id: state.nextProjectileId++,
            fromHero: false,
            x: ec.cx,
            y: ec.cy,
            vx: nx * shotSpeed,
            vy: ny * shotSpeed,
            ttl: 2.2,
          });
          ent.shootCooldown = Math.max(1.1, 2.0 - ent.speed * 0.6);
        }
      }
    }

    // Prevent mobile enemies from clipping behind or overlapping unbroken crates
    if (
      state.crates.length > 0 &&
      (ent.behavior === "patrol" || ent.behavior === "chase" || ent.behavior === "flee")
    ) {
      const hitCrate = resolveBodyCrateCollision(state, ent, false, events);
      if (hitCrate && ent.behavior === "patrol") {
        ent.dirX = -ent.dirX;
        ent.dirY = -ent.dirY;
        ent.aiTimer = 0.6;
      }
    }

    // Contact check with hero (only enemies and hazards hurt the hero)
    if (ent.role === "enemy" || ent.role === "hazard") {
      const ecAfter = entityCenter(ent);
      if (Math.hypot(hcNow.cx - ecAfter.cx, hcNow.cy - ecAfter.cy) <= 10) {
        applyHeroThreatHit(state, ent.role === "enemy", events);
        if (state.status !== "playing") break;
      }
    }
  }

  // Delivery base deposit check
  if (state.status === "playing" && isDeliverMode && hero.carryingEntityId !== null) {
    const base = state.stage.base ?? state.stage.spawn;
    const bx = base.x * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
    const by = base.y * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
    if (Math.hypot(hcNow.cx - bx, hcNow.cy - by) <= 14) {
      state.deliveredCount += 1;
      state.deliveredByEntityId[hero.carryingEntityId] =
        (state.deliveredByEntityId[hero.carryingEntityId] ?? 0) + 1;
      hero.carryingEntityId = null;
      hero.carryingSprite = null;
      events.delivered += 1;
    }
  }

  // Update Stage-3 mini-boss
  if (state.status === "playing") {
    stepFreeBoss(state, dt, events);
  }

  // Evaluate triggers
  if (state.status === "playing") {
    evaluateTriggers(state, events);
  }

  // Check win BEFORE timer_out so exact finish wins
  if (state.status === "playing" && checkWinCondition(state)) {
    state.status = "won";
    return events;
  }

  // Check timer_out lose condition (includes time penalties from hits)
  if (
    state.status === "playing" &&
    state.timeLimitSec !== undefined &&
    state.elapsed + state.timePenaltySec + 1e-6 >= state.timeLimitSec
  ) {
    state.status = "lost";
    state.loseReason = "timer_out";
  }

  return events;
}
