import type {
  StickerActDef,
  StickerBossPattern,
  StickerGameDef,
  StickerPlatform,
} from "@kids-game/shared";
import type { RetroSfxKind } from "../retroAudio.ts";

export const STICKER_VIEW_W = 800;
export const STICKER_VIEW_H = 450;

export interface StickerInputState {
  moveX: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  abilityPressed: boolean;
}

export interface RuntimePlatform extends StickerPlatform {
  baseX: number;
  baseY: number;
  curX: number;
  curY: number;
  dx: number;
  dy: number;
  phase: number;
  crumbleState: "idle" | "shaking" | "fallen";
  crumbleTimer: number;
  qUsed: boolean;
  qBumpTimer: number;
}

export interface RuntimeEnemy {
  id: string;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  range: number;
  fly: boolean;
  behavior: "patrol" | "fly" | "hop" | "shooter";
  vy: number;
  actionTimer: number;
  dir: 1 | -1;
  alive: boolean;
  bobPhase: number;
}

export interface RuntimeMeteor {
  x: number;
  y: number;
  vy: number;
  warnTimer: number;
  r: number;
}

export interface RuntimeItem {
  id: string;
  x: number;
  y: number;
  collected: boolean;
  bobPhase: number;
}

export interface RuntimeCheckpoint {
  id: string;
  x: number;
  y: number;
  activated: boolean;
}

export interface RuntimeBoss {
  name: string;
  x: number;
  y: number;
  baseY: number;
  anchorX: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  pattern: StickerBossPattern;
  alive: boolean;
  dir: 1 | -1;
  vx: number;
  vy: number;
  state: "chase" | "telegraph" | "attack" | "recover";
  telegraph: number;
  enraged: boolean;
  timer: number;
  hurtFlash: number;
  invulnTimer: number;
  campTimer: number;
}

export interface RuntimeProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  fromPlayer: boolean;
  ttl: number;
}

export interface RuntimeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface RuntimeKey {
  id: string;
  x: number;
  y: number;
  collected: boolean;
}

export interface RuntimeUpdraft {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  power: number;
}

export interface RuntimePopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface PlayerState {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  standingPlatformId: string | null;
  coyoteTime: number;
  jumpBuffer: number;
  airJumpsUsed: number;
  dashTime: number;
  speedBoostTime: number;
  hasShield: boolean;
  combo: number;
  comboTimer: number;
  abilityCooldown: number;
  invulnTime: number;
  squashX: number;
  squashY: number;
  walkCycle: number;
}

export type GamePlayStatus = "playing" | "act_clear" | "victory" | "gameover";

export interface StickerWorldState {
  game: StickerGameDef;
  actIndex: number;
  act: StickerActDef;
  status: GamePlayStatus;
  time: number;
  actClearTimer: number;
  actTransitionSwapped: boolean;
  actIntroTimer: number;
  lavaY: number;
  chaseX: number;
  meteorSpawnTimer: number;
  meteors: RuntimeMeteor[];
  hitstop: number;
  shakeTime: number;
  lives: number;
  maxLives: number;
  score: number;
  collectedTotal: number;
  respawnX: number;
  respawnY: number;
  cameraX: number;
  cameraY: number;
  player: PlayerState;
  platforms: RuntimePlatform[];
  enemies: RuntimeEnemy[];
  items: RuntimeItem[];
  checkpoints: RuntimeCheckpoint[];
  updrafts: RuntimeUpdraft[];
  keys: RuntimeKey[];
  boss: RuntimeBoss | null;
  projectiles: RuntimeProjectile[];
  particles: RuntimeParticle[];
  popups: RuntimePopup[];
  sfxEvents: RetroSfxKind[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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

function initActState(
  game: StickerGameDef,
  actIndex: number,
  carryLives: number,
  carryScore: number,
  carryCollected: number
): StickerWorldState {
  const safeIndex = clamp(actIndex, 0, Math.max(0, game.acts.length - 1));
  const act = game.acts[safeIndex]!;

  const platforms: RuntimePlatform[] = act.platforms.map((p, idx) => ({
    ...p,
    baseX: p.x,
    baseY: p.y,
    curX: p.x,
    curY: p.y,
    dx: 0,
    dy: 0,
    phase: idx * 0.9,
    crumbleState: "idle",
    crumbleTimer: 0,
    qUsed: false,
    qBumpTimer: 0,
  }));

  const updrafts: RuntimeUpdraft[] = (act.updrafts ?? []).map((u) => ({ ...u }));
  const keys: RuntimeKey[] = (act.keys ?? []).map((k) => ({
    ...k,
    collected: false,
  }));

  const enemies: RuntimeEnemy[] = act.enemies.map((e, idx) => ({
    ...e,
    baseX: e.x,
    baseY: e.y,
    behavior: e.behavior ?? (e.fly ? "fly" : "patrol"),
    vy: 0,
    actionTimer: 1.1 + (idx % 3) * 0.45,
    dir: idx % 2 === 0 ? 1 : -1,
    alive: true,
    bobPhase: idx * 1.1,
  }));

  const items: RuntimeItem[] = act.items.map((it, idx) => ({
    id: it.id,
    x: it.x,
    y: it.y,
    collected: false,
    bobPhase: idx * 0.7,
  }));

  const checkpoints: RuntimeCheckpoint[] = act.checkpoints.map((cp) => {
    // Auto-ground legacy floating checkpoints (y = plat.y - 48) onto the solid platform below
    const hostPlat = platforms.find(
      (p) =>
        p.kind === "solid" &&
        cp.x >= p.x - 16 &&
        cp.x <= p.x + p.w + 16 &&
        p.y - cp.y >= 24 &&
        p.y - cp.y <= 64
    );
    return {
      ...cp,
      y: hostPlat ? hostPlat.y : cp.y,
      activated: false,
    };
  });

  const boss: RuntimeBoss | null = act.boss
    ? {
        name: act.boss.name,
        x: act.boss.x,
        y: act.boss.y,
        baseY: act.boss.y,
        anchorX: act.boss.x,
        w: act.boss.w,
        h: act.boss.h,
        hp: act.boss.hp,
        maxHp: act.boss.hp,
        pattern: act.boss.pattern,
        alive: true,
        dir: -1,
        vx: 0,
        vy: 0,
        state: "chase",
        telegraph: 0,
        enraged: false,
        timer: 0.9,
        hurtFlash: 0,
        invulnTimer: 0,
        campTimer: 0,
      }
    : null;

  const heroScale = game.heroScale ?? 1;
  const playerW = Math.round(34 * heroScale);
  const playerH = Math.round(44 * heroScale);
  const adjustedSpawnY = Math.max(20, act.spawn.y - (playerH - 44));

  const player: PlayerState = {
    x: act.spawn.x,
    y: adjustedSpawnY,
    w: playerW,
    h: playerH,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    standingPlatformId: null,
    coyoteTime: 0,
    jumpBuffer: 0,
    airJumpsUsed: 0,
    dashTime: 0,
    abilityCooldown: 0,
    speedBoostTime: 0,
    hasShield: false,
    combo: 0,
    comboTimer: 0,
    invulnTime: 0,
    squashX: 1,
    squashY: 1,
    walkCycle: 0,
  };

  return {
    game,
    actIndex: safeIndex,
    act,
    status: "playing",
    time: 0,
    actClearTimer: 0,
    actTransitionSwapped: false,
    actIntroTimer: 2.6,
    lavaY: act.worldHeight + 40,
    chaseX: -80,
    meteorSpawnTimer: 1.4,
    meteors: [],
    hitstop: 0,
    shakeTime: 0,
    lives: carryLives,
    maxLives: game.lives,
    score: carryScore,
    collectedTotal: carryCollected,
    respawnX: act.spawn.x,
    respawnY: adjustedSpawnY,
    cameraX: clamp(player.x - STICKER_VIEW_W * 0.35, 0, Math.max(0, act.worldWidth - STICKER_VIEW_W)),
    cameraY: clamp(player.y - STICKER_VIEW_H * 0.55, 0, Math.max(0, act.worldHeight - STICKER_VIEW_H)),
    player,
    platforms,
    enemies,
    items,
    checkpoints,
    updrafts,
    keys,
    boss,
    projectiles: [],
    particles: [],
    popups: [],
    sfxEvents: [],
  };
}

export function createStickerWorld(game: StickerGameDef): StickerWorldState {
  return initActState(game, 0, game.lives, 0, 0);
}

export function resetCurrentAct(world: StickerWorldState): StickerWorldState {
  return initActState(
    world.game,
    world.actIndex,
    world.lives,
    world.score,
    world.collectedTotal
  );
}

export function advanceNextAct(world: StickerWorldState): StickerWorldState {
  if (world.actIndex + 1 >= world.game.acts.length) {
    world.status = "victory";
    return world;
  }
  return initActState(
    world.game,
    world.actIndex + 1,
    world.lives,
    world.score,
    world.collectedTotal
  );
}

function spawnParticles(
  world: StickerWorldState,
  x: number,
  y: number,
  color: string,
  count = 8,
  speedScale = 140
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const mag = (0.45 + Math.random() * 0.65) * speedScale;
    world.particles.push({
      x,
      y,
      vx: Math.cos(angle) * mag,
      vy: Math.sin(angle) * mag - 45,
      size: 4 + Math.random() * 4,
      color,
      life: 0.45,
      maxLife: 0.45,
    });
  }
}

function spawnPopup(
  world: StickerWorldState,
  x: number,
  y: number,
  text: string,
  color = "#1F2329"
): void {
  world.popups.push({
    x,
    y,
    vy: -48,
    text,
    color,
    life: 0.9,
    maxLife: 0.9,
  });
}

function damagePlayer(world: StickerWorldState): void {
  const { player } = world;
  if (player.invulnTime > 0 || player.dashTime > 0 || world.status !== "playing") {
    return;
  }

  if (player.hasShield) {
    player.hasShield = false;
    player.invulnTime = 1.25;
    player.vy = -world.game.jumpPower * 0.52;
    player.squashX = 1.24;
    player.squashY = 0.78;
    world.shakeTime = 0.16;
    world.sfxEvents.push("switch");
    spawnParticles(world, player.x + player.w / 2, player.y + player.h / 2, "#00A896", 12, 180);
    spawnPopup(world, player.x + player.w / 2, player.y - 8, "ЩИТ!", "#00A896");
    return;
  }

  world.lives = Math.max(0, world.lives - 1);
  player.combo = 0;
  player.comboTimer = 0;
  world.shakeTime = 0.25;
  world.hitstop = 0.05;
  player.invulnTime = 1.2;
  player.vy = -world.game.jumpPower * 0.58;
  player.vx = -player.facing * world.game.speed * 0.65;
  player.squashX = 1.28;
  player.squashY = 0.72;
  world.sfxEvents.push("hurt");
  spawnParticles(world, player.x + player.w / 2, player.y + player.h / 2, "#FF5A36", 10, 170);

  if (world.lives <= 0) {
    world.status = "gameover";
  }
}

function respawnAtCheckpoint(world: StickerWorldState): void {
  const { player } = world;
  if (world.lives <= 0) {
    world.status = "gameover";
    return;
  }
  player.x = world.respawnX;
  player.y = Math.max(20, world.respawnY - 12);
  player.vx = 0;
  player.vy = 0;
  player.dashTime = 0;
  player.invulnTime = 1.1;
  world.chaseX = Math.min(world.chaseX, world.respawnX - 220);
  world.lavaY = Math.max(world.lavaY, world.respawnY + 190);
}

export function stepStickerWorld(
  world: StickerWorldState,
  input: StickerInputState,
  rawDt: number
): void {
  const dt = clamp(rawDt, 0, 0.05);
  world.sfxEvents.length = 0;

  // Tick particles and popups even during brief hitstop or banners
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const pt = world.particles[i]!;
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 320 * dt;
    if (pt.life <= 0) {
      world.particles.splice(i, 1);
    }
  }
  for (let i = world.popups.length - 1; i >= 0; i -= 1) {
    const pp = world.popups[i]!;
    pp.life -= dt;
    pp.y += pp.vy * dt;
    if (pp.life <= 0) {
      world.popups.splice(i, 1);
    }
  }

  if (world.shakeTime > 0) {
    world.shakeTime = Math.max(0, world.shakeTime - dt);
  }
  if (world.actIntroTimer > 0) {
    world.actIntroTimer = Math.max(0, world.actIntroTimer - dt);
  }

  if (world.status === "act_clear") {
    world.actClearTimer -= dt;
    if (!world.actTransitionSwapped && world.actClearTimer <= 0.78) {
      const remaining = world.actClearTimer;
      const next = advanceNextAct(world);
      Object.assign(world, next);
      if (next.status !== "victory") {
        world.status = "act_clear";
        world.actClearTimer = remaining;
        world.actTransitionSwapped = true;
      }
      return;
    }
    if (world.actClearTimer <= 0) {
      world.status = "playing";
      world.actClearTimer = 0;
      world.actIntroTimer = 2.6;
    }
    return;
  }

  if (world.status !== "playing") {
    return;
  }

  if (world.hitstop > 0) {
    world.hitstop = Math.max(0, world.hitstop - dt);
    return;
  }

  world.time += dt;
  const { player, act, game } = world;

  // 1. Update platforms (moving & crumbling)
  for (const plat of world.platforms) {
    const prevX = plat.curX;
    const prevY = plat.curY;

    if (plat.kind === "moving") {
      const range = plat.moveRange ?? 80;
      const speed = plat.moveSpeed ?? 65;
      const offset = Math.sin(world.time * (speed / Math.max(24, range)) + plat.phase) * range;
      if (plat.moveAxis === "y") {
        plat.curY = plat.baseY + offset;
      } else {
        plat.curX = plat.baseX + offset;
      }
    } else if (plat.kind === "crumbling") {
      if (plat.crumbleState === "shaking") {
        plat.crumbleTimer -= dt;
        if (plat.crumbleTimer <= 0) {
          plat.crumbleState = "fallen";
          plat.crumbleTimer = 2.6;
        }
      } else if (plat.crumbleState === "fallen") {
        plat.crumbleTimer -= dt;
        if (plat.crumbleTimer <= 0) {
          plat.crumbleState = "idle";
          plat.crumbleTimer = 0;
        }
      }
    }

    if (plat.qBumpTimer > 0) {
      plat.qBumpTimer = Math.max(0, plat.qBumpTimer - dt);
    }

    plat.dx = plat.curX - prevX;
    plat.dy = plat.curY - prevY;
  }

  // Carry player if standing on a moving platform
  if (player.onGround && player.standingPlatformId) {
    const carriedBy = world.platforms.find((p) => p.id === player.standingPlatformId);
    if (carriedBy && carriedBy.crumbleState !== "fallen") {
      player.x += carriedBy.dx;
      player.y += carriedBy.dy;
    }
  }

  // 2. Player timers & input
  if (player.invulnTime > 0) player.invulnTime = Math.max(0, player.invulnTime - dt);
  if (player.abilityCooldown > 0) player.abilityCooldown = Math.max(0, player.abilityCooldown - dt);
  if (player.dashTime > 0) player.dashTime = Math.max(0, player.dashTime - dt);
  if (player.speedBoostTime > 0) player.speedBoostTime = Math.max(0, player.speedBoostTime - dt);
  if (player.comboTimer > 0) {
    player.comboTimer = Math.max(0, player.comboTimer - dt);
    if (player.comboTimer === 0) player.combo = 0;
  }

  player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
  player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);

  if (player.onGround) {
    player.coyoteTime = 0.11;
    player.airJumpsUsed = 0;
  } else {
    player.coyoteTime = Math.max(0, player.coyoteTime - dt);
  }

  if (input.jumpPressed) {
    player.jumpBuffer = 0.12;
  } else {
    player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
  }

  const moveX = clamp(input.moveX, -1, 1);
  if (Math.abs(moveX) > 0.08) {
    player.facing = moveX > 0 ? 1 : -1;
  }

  // Trigger ability (B button)
  if (input.abilityPressed) {
    if (game.ability === "double_jump") {
      if (player.onGround || player.coyoteTime > 0) {
        player.jumpBuffer = 0.12;
      } else if (player.airJumpsUsed < 1) {
        player.vy = -game.jumpPower * 0.94;
        player.airJumpsUsed += 1;
        player.squashX = 0.82;
        player.squashY = 1.24;
        world.sfxEvents.push("doubleJump");
        spawnParticles(world, player.x + player.w / 2, player.y + player.h, "#00A896", 6, 110);
      }
    } else if (game.ability === "dash" && player.abilityCooldown <= 0) {
      player.dashTime = 0.16;
      player.abilityCooldown = 0.8;
      player.vx = player.facing * game.speed * 2.35;
      player.vy = Math.min(player.vy, 0);
      player.squashX = 1.32;
      player.squashY = 0.76;
      world.sfxEvents.push("dash");
      spawnParticles(world, player.x + player.w / 2, player.y + player.h / 2, "#FF5A36", 8, 130);
    } else if (game.ability === "shoot" && player.abilityCooldown <= 0) {
      player.abilityCooldown = 0.36;
      world.projectiles.push({
        x: player.x + (player.facing > 0 ? player.w + 4 : -4),
        y: player.y + player.h * 0.45,
        vx: player.facing * 520,
        vy: 0,
        r: 9,
        fromPlayer: true,
        ttl: 1.4,
      });
      player.squashX = 1.15;
      player.squashY = 0.88;
      world.sfxEvents.push("shoot");
    }
  }

  // Horizontal movement (slippery ice inertia when twist === "ice_slip")
  const activeTwist = act.twist ?? game.twist ?? "classic";
  if (player.dashTime <= 0) {
    const maxSpeed = player.speedBoostTime > 0 ? game.speed * 1.62 : game.speed;
    const targetVx = moveX * maxSpeed;
    const isIce = activeTwist === "ice_slip" && player.onGround;
    const accel = isIce ? (Math.abs(moveX) < 0.05 ? 2.4 : 6.5) : player.onGround ? 19 : 15;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * accel);
    if (Math.abs(moveX) < 0.05 && Math.abs(player.vx) < 6) {
      player.vx = 0;
    }
  }

  if (player.onGround && Math.abs(player.vx) > 25) {
    player.walkCycle += dt * (Math.abs(player.vx) / 22);
  }

  // Jump execution (coyote or double jump)
  if (player.jumpBuffer > 0) {
    if (player.onGround || player.coyoteTime > 0) {
      player.vy = -game.jumpPower;
      player.onGround = false;
      player.standingPlatformId = null;
      player.coyoteTime = 0;
      player.jumpBuffer = 0;
      player.squashX = 0.78;
      player.squashY = 1.26;
      world.sfxEvents.push("jump");
      spawnParticles(world, player.x + player.w / 2, player.y + player.h, "#FFFFFF", 5, 90);
    } else if (game.ability === "double_jump" && player.airJumpsUsed < 1) {
      player.vy = -game.jumpPower * 0.94;
      player.airJumpsUsed += 1;
      player.jumpBuffer = 0;
      player.squashX = 0.8;
      player.squashY = 1.24;
      world.sfxEvents.push("doubleJump");
      spawnParticles(world, player.x + player.w / 2, player.y + player.h, "#00A896", 6, 110);
    }
  }

  // Updrafts (gentle rising wind columns)
  let activeUpdraftPower = 0;
  for (const up of world.updrafts) {
    if (
      rectsOverlap(player.x + 4, player.y + 4, player.w - 8, player.h - 8, up.x, up.y, up.w, up.h)
    ) {
      activeUpdraftPower = Math.max(activeUpdraftPower, up.power);
      player.airJumpsUsed = 0;
    }
  }

  // Variable jump height cut
  if (!input.jumpHeld && player.vy < -180 && player.dashTime <= 0 && activeUpdraftPower === 0) {
    player.vy *= Math.pow(0.45, dt * 12);
  }

  // Gravity (or buoyant wind lift inside updrafts + low-gravity twist)
  const gravMul = activeTwist === "low_gravity" ? 0.58 : 1;
  if (player.dashTime > 0) {
    player.vy = 0;
  } else if (activeUpdraftPower > 0) {
    player.vy = Math.max(player.vy - activeUpdraftPower * 0.85 * dt, -340);
  } else {
    player.vy = Math.min(820, player.vy + game.gravity * gravMul * dt);
  }

  // 3. Move & resolve collisions X then Y
  player.x = clamp(player.x + player.vx * dt, 0, act.worldWidth - player.w);

  // Soft side collision for thick solid blocks (pillars/walls h >= 44) with 8px ledge forgiveness
  for (const plat of world.platforms) {
    if (plat.kind !== "solid" || plat.h < 44) continue;
    if (
      player.x + player.w > plat.curX &&
      player.x < plat.curX + plat.w &&
      player.y + player.h > plat.curY + 8 &&
      player.y < plat.curY + plat.h - 4
    ) {
      const pCx = player.x + player.w / 2;
      const platCx = plat.curX + plat.w / 2;
      if (pCx < platCx) {
        player.x = Math.max(0, plat.curX - player.w);
      } else {
        player.x = Math.min(act.worldWidth - player.w, plat.curX + plat.w);
      }
      player.vx = 0;
    }
  }

  const prevTop = player.y;
  const prevBottom = player.y + player.h;
  player.y += player.vy * dt;
  const wasOnGround = player.onGround;
  player.onGround = false;
  player.standingPlatformId = null;

  for (const plat of world.platforms) {
    if (plat.crumbleState === "fallen") continue;
    const overlapX = player.x + player.w > plat.curX + 3 && player.x < plat.curX + plat.w - 3;
    if (!overlapX) continue;

    // Surface pad triggers (bounce & boost overlays work cleanly when walking onto them!)
    if (
      plat.kind === "bounce" &&
      player.vy >= -40 &&
      player.y + player.h >= plat.curY - 1 &&
      player.y + player.h <= plat.curY + plat.h + 4
    ) {
      const bounceScale = activeTwist === "trampoline_chaos" ? 1.72 : 1.52;
      player.y = plat.curY - player.h;
      player.vy = -game.jumpPower * bounceScale;
      player.airJumpsUsed = 0;
      player.squashX = 0.74;
      player.squashY = 1.32;
      world.sfxEvents.push("bounce");
      spawnParticles(world, player.x + player.w / 2, plat.curY, "#FACC15", 8, 150);
      continue;
    }

    if (
      plat.kind === "boost" &&
      player.vy >= 0 &&
      player.y + player.h >= plat.curY - 1 &&
      player.y + player.h <= plat.curY + plat.h + 4
    ) {
      player.y = plat.curY - player.h;
      player.vy = 0;
      player.onGround = true;
      player.standingPlatformId = plat.id;
      const freshBoost = player.speedBoostTime <= 0.12;
      player.speedBoostTime = 0.78;
      player.vx = player.facing * game.speed * 1.75;
      if (freshBoost) {
        world.sfxEvents.push("dash");
        spawnParticles(world, player.x + player.w / 2, plat.curY, "#FF5A36", 8, 140);
        spawnPopup(world, player.x + player.w / 2, player.y - 10, "ТУРБО!", "#FF5A36");
      }
      continue;
    }

    // Question block hit from below
    if (
      plat.kind === "qblock" &&
      player.vy < 0 &&
      prevTop >= plat.curY + plat.h - 14 &&
      player.y <= plat.curY + plat.h
    ) {
      player.y = plat.curY + plat.h + 1;
      player.vy = 95;
      if (!plat.qUsed) {
        plat.qUsed = true;
        plat.qBumpTimer = 0.24;
        const reward = plat.qReward ?? "coins";
        if (reward === "shield") {
          player.hasShield = true;
          world.score += 150;
          world.sfxEvents.push("powerup");
          spawnParticles(world, plat.curX + plat.w / 2, plat.curY, "#00A896", 12, 160);
          spawnPopup(world, plat.curX + plat.w / 2, plat.curY - 12, "ЩИТ!", "#00A896");
        } else if (reward === "heart") {
          world.lives = Math.min(world.maxLives, world.lives + 1);
          world.score += 150;
          world.sfxEvents.push("powerup");
          spawnParticles(world, plat.curX + plat.w / 2, plat.curY, "#FF5A36", 12, 160);
          spawnPopup(world, plat.curX + plat.w / 2, plat.curY - 12, "+1", "#FF5A36");
        } else {
          world.score += 300;
          world.collectedTotal += 3;
          world.sfxEvents.push("coin");
          spawnParticles(world, plat.curX + plat.w / 2, plat.curY, "#FACC15", 12, 170);
          spawnPopup(world, plat.curX + plat.w / 2, plat.curY - 12, "+300", "#D97706");
        }
      }
      continue;
    }

    // Landing on top of platform
    if (
      player.vy >= 0 &&
      prevBottom <= plat.curY + 14 + Math.max(0, plat.dy) &&
      player.y + player.h >= plat.curY
    ) {
      player.y = plat.curY - player.h;

      if (plat.kind === "bounce") {
        const bounceScale = activeTwist === "trampoline_chaos" ? 1.72 : 1.52;
        player.vy = -game.jumpPower * bounceScale;
        player.airJumpsUsed = 0;
        player.squashX = 0.74;
        player.squashY = 1.32;
        world.sfxEvents.push("bounce");
        spawnParticles(world, player.x + player.w / 2, plat.curY, "#FACC15", 8, 150);
      } else {
        if (!wasOnGround && player.vy > 180) {
          player.squashX = 1.22;
          player.squashY = 0.8;
        }
        player.vy = 0;
        player.onGround = true;
        player.standingPlatformId = plat.id;

        if (plat.kind === "boost") {
          const freshBoost = player.speedBoostTime <= 0.12;
          player.speedBoostTime = 0.78;
          player.vx = player.facing * game.speed * 1.75;
          if (freshBoost) {
            world.sfxEvents.push("dash");
            spawnParticles(world, player.x + player.w / 2, plat.curY, "#FF5A36", 8, 140);
            spawnPopup(world, player.x + player.w / 2, player.y - 10, "ТУРБО!", "#FF5A36");
          }
        } else if (plat.kind === "crumbling" && plat.crumbleState === "idle") {
          plat.crumbleState = "shaking";
          plat.crumbleTimer = 0.45;
        }
      }
    }
  }

  // Fall out of world bounds -> lose 1 heart & respawn
  if (player.y > act.worldHeight + 80) {
    damagePlayer(world);
    if (world.status === "playing") {
      respawnAtCheckpoint(world);
    }
  }

  // Twists: Rising Lava, Speed Chase Wave, & Falling Meteors
  if (activeTwist === "floor_is_lava" && world.time > 1.5) {
    const minSafeY = act.goal.y + 72;
    const distBelow = world.lavaY - (player.y + player.h);
    const rateMul = distBelow > 240 ? 1.35 : distBelow < 55 && game.lives >= 4 ? 0.75 : 1.0;
    const lavaRate = (act.lavaSpeed ?? 22) * rateMul;
    if (world.lavaY > minSafeY) {
      world.lavaY = Math.max(minSafeY, world.lavaY - lavaRate * dt);
    }
    if (player.y + player.h >= world.lavaY + 4) {
      damagePlayer(world);
      if (world.status === "playing") {
        player.vy = -game.jumpPower * 1.12;
        world.lavaY = Math.min(act.worldHeight + 40, world.lavaY + 95);
      }
    }
  }

  if (activeTwist === "speed_chase" && world.time > 1.5) {
    const chaseRate = act.chaseSpeed ?? 115;
    const maxChaseX = Math.max(0, player.x - 180);
    world.chaseX = Math.min(act.worldWidth - 260, Math.max(world.chaseX + chaseRate * dt, maxChaseX - 240));
    if (player.x <= world.chaseX + 12) {
      damagePlayer(world);
      if (world.status === "playing") {
        player.vx = game.speed * 1.45;
        player.vy = -game.jumpPower * 0.65;
        world.chaseX = Math.max(-40, player.x - 160);
      }
    }
  }

  if (act.meteors) {
    world.meteorSpawnTimer -= dt;
    if (world.meteorSpawnTimer <= 0) {
      world.meteorSpawnTimer = 1.65;
      const mx = clamp(player.x + player.vx * 0.45 + (Math.random() - 0.5) * 140, 60, act.worldWidth - 60);
      world.meteors.push({ x: mx, y: Math.max(0, world.cameraY - 24), vy: 0, warnTimer: 0.9, r: 14 });
    }
    for (let i = world.meteors.length - 1; i >= 0; i -= 1) {
      const mt = world.meteors[i]!;
      if (mt.warnTimer > 0) {
        mt.warnTimer -= dt;
        continue;
      }
      mt.vy = Math.min(460, mt.vy + 520 * dt);
      mt.y += mt.vy * dt;
      if (rectsOverlap(player.x + 4, player.y + 4, player.w - 8, player.h - 4, mt.x - mt.r, mt.y - mt.r, mt.r * 2, mt.r * 2)) {
        damagePlayer(world);
        spawnParticles(world, mt.x, mt.y, "#FF5A36", 10, 170);
        world.meteors.splice(i, 1);
        continue;
      }
      if (mt.y > world.cameraY + STICKER_VIEW_H + 80) {
        world.meteors.splice(i, 1);
      }
    }
  }

  // 4. Hazards
  for (const hz of act.hazards) {
    if (
      rectsOverlap(
        player.x + 4,
        player.y + 4,
        player.w - 8,
        player.h - 4,
        hz.x + 2,
        hz.y + 2,
        hz.w - 4,
        hz.h - 2
      )
    ) {
      damagePlayer(world);
      if (world.status === "playing") {
        player.vy = -game.jumpPower * 0.65;
      }
      break;
    }
  }

  // 5. Checkpoints
  for (const cp of world.checkpoints) {
    if (!cp.activated && rectsOverlap(player.x, player.y, player.w, player.h, cp.x - 10, cp.y - 46, 36, 48)) {
      cp.activated = true;
      world.respawnX = cp.x;
      world.respawnY = cp.y - player.h;
      world.sfxEvents.push("checkpoint");
      spawnParticles(world, cp.x + 8, cp.y - 24, "#00A896", 10, 140);
    }
  }

  // 6. Collectible items + combo + Keys
  for (const it of world.items) {
    if (it.collected) continue;
    if (rectsOverlap(player.x - 4, player.y - 4, player.w + 8, player.h + 8, it.x - 14, it.y - 14, 28, 28)) {
      it.collected = true;
      player.combo = Math.min(5, player.combo + 1);
      player.comboTimer = 2.4;
      const pts = 100 * player.combo;
      world.score += pts;
      world.collectedTotal += 1;
      world.sfxEvents.push("coin");
      spawnParticles(world, it.x, it.y, "#FACC15", 7, 130);
      spawnPopup(
        world,
        it.x,
        it.y - 10,
        player.combo > 1 ? `+${pts} x${player.combo}` : `+${pts}`,
        "#D97706"
      );
    }
  }

  for (const k of world.keys) {
    if (k.collected) continue;
    if (rectsOverlap(player.x - 4, player.y - 4, player.w + 8, player.h + 8, k.x - 16, k.y - 16, 32, 32)) {
      k.collected = true;
      world.score += 250;
      world.sfxEvents.push("key");
      spawnParticles(world, k.x, k.y, "#FACC15", 14, 180);
      const allKeysReady = world.keys.every((item) => item.collected);
      spawnPopup(world, k.x, k.y - 14, allKeysReady ? "ОТКРЫТО!" : "КЛЮЧ!", "#00A896");
    }
  }

  // 7. Enemies
  for (const en of world.enemies) {
    if (!en.alive) continue;
    en.x += en.dir * en.speed * dt;
    if (en.x > en.baseX + en.range) {
      en.x = en.baseX + en.range;
      en.dir = -1;
    } else if (en.x < en.baseX - en.range) {
      en.x = en.baseX - en.range;
      en.dir = 1;
    }
    if (en.fly || en.behavior === "fly") {
      en.y = en.baseY + Math.sin(world.time * 3.2 + en.bobPhase) * 20;
    } else if (en.behavior === "hop") {
      en.actionTimer -= dt;
      if (en.actionTimer <= 0 && en.y >= en.baseY - 1) {
        en.vy = -310;
        en.actionTimer = 1.35;
      }
      en.vy += 960 * dt;
      en.y = Math.min(en.baseY, en.y + en.vy * dt);
      if (en.y >= en.baseY) en.vy = 0;
    } else if (en.behavior === "shooter") {
      en.actionTimer -= dt;
      const dist = Math.abs(player.x - en.x);
      if (en.actionTimer <= 0 && dist < 420) {
        en.actionTimer = 2.25;
        const aimDir = player.x < en.x ? -1 : 1;
        world.projectiles.push({
          x: en.x + en.w / 2,
          y: en.y + en.h * 0.45,
          vx: aimDir * 210,
          vy: 0,
          r: 8,
          fromPlayer: false,
          ttl: 2.2,
        });
      }
    }

    if (rectsOverlap(player.x + 2, player.y + 2, player.w - 4, player.h - 4, en.x + 2, en.y + 2, en.w - 4, en.h - 4)) {
      const stomped = player.vy > 0 && prevBottom <= en.y + en.h * 0.52;
      const dashed = player.dashTime > 0;
      if (stomped || dashed) {
        en.alive = false;
        if (stomped) {
          player.vy = -game.jumpPower * 0.85;
          player.airJumpsUsed = 0;
        }
        world.hitstop = 0.045;
        world.score += 200;
        player.squashX = 1.24;
        player.squashY = 0.76;
        world.sfxEvents.push("stomp");
        spawnParticles(world, en.x + en.w / 2, en.y + en.h / 2, "#FF5A36", 10, 170);
      } else {
        damagePlayer(world);
      }
    }
  }

  // 8. Active Full-Arena Boss AI
  if (world.boss && world.boss.alive) {
    const b = world.boss;
    if (b.hurtFlash > 0) b.hurtFlash = Math.max(0, b.hurtFlash - dt);
    if (b.invulnTimer > 0) b.invulnTimer = Math.max(0, b.invulnTimer - dt);

    if (!b.enraged && b.hp <= Math.ceil(b.maxHp / 2)) {
      b.enraged = true;
      spawnPopup(world, b.x + b.w / 2, b.y - 12, "ЯРОСТЬ!", "#DC2626");
      spawnParticles(world, b.x + b.w / 2, b.y + b.h / 2, "#FF5A36", 12, 180);
    }

    const minX = 40;
    const maxX = Math.max(minX + 60, act.worldWidth - b.w - 40);
    const pCx = player.x + player.w / 2;
    const bCx = b.x + b.w / 2;
    const toPlayer = pCx - bCx;
    const absDist = Math.abs(toPlayer);
    const speedMul = b.enraged ? 1.24 : 1;

    // Anti-camping vertical awareness if player camps on upper ledges above the boss
    if (player.y + player.h < b.y - 24) {
      b.campTimer += dt;
    } else {
      b.campTimer = Math.max(0, b.campTimer - dt * 1.5);
    }

    const hasGroundAt = (cx: number): boolean =>
      world.platforms.some(
        (p) =>
          p.kind === "solid" &&
          cx >= p.curX - 8 &&
          cx <= p.curX + p.w + 8 &&
          Math.abs(p.curY - (b.baseY + b.h)) <= 16
      );

    b.timer -= dt;

    if (b.state === "chase") {
      b.dir = toPlayer >= 0 ? 1 : -1;
      if (b.pattern === "shoot") {
        // Keep comfortable combat spacing (175..320px) across full arena
        const moveSign = absDist > 310 ? b.dir : absDist < 165 ? -b.dir : 0;
        b.vx = moveSign * 110 * speedMul;
      } else {
        b.vx = b.dir * (b.pattern === "charge" ? 95 : 105) * speedMul;
      }
      const nextBx = clamp(b.x + b.vx * dt, minX, maxX);
      if (b.y >= b.baseY - 2 && !hasGroundAt(nextBx + b.w / 2)) {
        // Leap across arena canyon gaps instead of floating in mid-air
        b.vy = -360;
      }
      b.x = nextBx;

      if (b.campTimer > 1.8) {
        b.campTimer = 0;
        if (b.pattern === "shoot") {
          const dx = pCx - bCx;
          const dy = player.y + player.h / 2 - (b.y + b.h * 0.45);
          const mag = Math.max(1, Math.hypot(dx, dy));
          world.projectiles.push({
            x: bCx,
            y: b.y + b.h * 0.45,
            vx: (dx / mag) * 260 * speedMul,
            vy: (dy / mag) * 260 * speedMul,
            r: 9,
            fromPlayer: false,
            ttl: 2.4,
          });
          world.sfxEvents.push("shoot");
        } else if (b.y >= b.baseY - 2) {
          b.vy = -510;
          b.vx = b.dir * clamp(absDist * 0.9, 110, 230);
        }
      }

      if (b.timer <= 0) {
        b.state = "telegraph";
        b.telegraph = b.pattern === "charge" ? 0.42 : 0.34;
        b.timer = b.telegraph;
        b.vx = 0;
      }
    } else if (b.state === "telegraph") {
      b.dir = toPlayer >= 0 ? 1 : -1;
      if (b.timer <= 0) {
        b.state = "attack";
        b.telegraph = 0;
        if (b.pattern === "hop") {
          b.vy = -440;
          b.vx = b.dir * clamp(absDist * 1.1, 130, 265) * speedMul;
          b.timer = 1.2;
        } else if (b.pattern === "charge") {
          b.vx = b.dir * 295 * speedMul;
          b.timer = 0.9;
        } else {
          // shoot
          const aimX = toPlayer >= 0 ? 1 : -1;
          world.projectiles.push({
            x: bCx,
            y: b.y + b.h * 0.54,
            vx: aimX * 255 * speedMul,
            vy: 0,
            r: 10,
            fromPlayer: false,
            ttl: 2.8,
          });
          if (b.enraged) {
            world.projectiles.push({
              x: bCx,
              y: b.y + b.h * 0.42,
              vx: aimX * 220,
              vy: -90,
              r: 9,
              fromPlayer: false,
              ttl: 2.6,
            });
          }
          world.sfxEvents.push("shoot");
          b.state = "recover";
          b.timer = b.enraged ? 0.72 : 0.95;
        }
      }
    } else if (b.state === "attack") {
      b.x += b.vx * dt;
      if (b.x <= minX) {
        b.x = minX;
        if (b.pattern === "charge") b.timer = 0;
      } else if (b.x >= maxX) {
        b.x = maxX;
        if (b.pattern === "charge") b.timer = 0;
      }

      if (b.pattern === "hop") {
        b.vy += 1060 * dt;
        b.y += b.vy * dt;
        if (b.y >= b.baseY) {
          b.y = b.baseY;
          b.vy = 0;
          b.vx = 0;
          world.shakeTime = Math.max(world.shakeTime, 0.14);
          spawnParticles(world, bCx, b.baseY + b.h, "#F59E0B", 8, 150);
          // Side low spark waves
          world.projectiles.push(
            { x: bCx - 20, y: b.baseY + b.h - 12, vx: -185, vy: 0, r: 7, fromPlayer: false, ttl: 0.65 },
            { x: bCx + 20, y: b.baseY + b.h - 12, vx: 185, vy: 0, r: 7, fromPlayer: false, ttl: 0.65 }
          );
          b.state = "recover";
          b.timer = b.enraged ? 0.58 : 0.8;
        }
      } else if (b.timer <= 0) {
        b.vx = 0;
        b.state = "recover";
        b.timer = b.enraged ? 0.65 : 0.85;
      }
    } else {
      // recover
      if (b.y < b.baseY) {
        b.vy += 1060 * dt;
        b.y = Math.min(b.baseY, b.y + b.vy * dt);
        if (b.y >= b.baseY) b.vy = 0;
      }
      if (b.timer <= 0) {
        b.state = "chase";
        b.timer = b.enraged ? 0.65 : 0.9;
      }
    }

    // Apply gravity if boss jumped during chase/charge
    if (b.state !== "attack" || b.pattern !== "hop") {
      if (b.y < b.baseY || b.vy < 0) {
        b.vy += 1060 * dt;
        b.y = Math.min(b.baseY, b.y + b.vy * dt);
        if (b.y >= b.baseY) b.vy = 0;
      }
    }

    if (rectsOverlap(player.x + 2, player.y + 2, player.w - 4, player.h - 4, b.x + 4, b.y + 4, b.w - 8, b.h - 8)) {
      const stompedBoss = player.vy > 0 && prevBottom <= b.y + b.h * 0.48;
      if (stompedBoss) {
        if (b.invulnTimer <= 0) {
          b.hp -= 1;
          b.hurtFlash = 0.25;
          b.invulnTimer = 0.28;
          world.hitstop = 0.05;
          world.shakeTime = 0.2;
          world.sfxEvents.push("bossHit");
          spawnParticles(world, b.x + b.w / 2, b.y + b.h / 2, "#FACC15", 12, 190);
          if (b.hp <= 0) {
            b.alive = false;
            world.score += 500;
            spawnParticles(world, b.x + b.w / 2, b.y + b.h / 2, "#00A896", 20, 240);
          }
        }
        player.vy = -game.jumpPower * 0.92;
        player.airJumpsUsed = 0;
      } else {
        damagePlayer(world);
      }
    }
  }

  // 9. Projectiles
  for (let i = world.projectiles.length - 1; i >= 0; i -= 1) {
    const pr = world.projectiles[i]!;
    pr.ttl -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;

    let remove = pr.ttl <= 0 || pr.x < 0 || pr.x > act.worldWidth;

    if (!remove && pr.fromPlayer) {
      // Stop player shots against thick solid walls/pillars
      const hitWall = world.platforms.some(
        (p) =>
          p.kind === "solid" &&
          p.h >= 44 &&
          rectsOverlap(pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2, p.curX, p.curY, p.w, p.h)
      );
      if (hitWall) {
        remove = true;
      }
    }

    if (!remove && pr.fromPlayer) {
      for (const en of world.enemies) {
        if (!en.alive) continue;
        if (rectsOverlap(pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2, en.x, en.y, en.w, en.h)) {
          en.alive = false;
          remove = true;
          world.score += 200;
          world.sfxEvents.push("stomp");
          spawnParticles(world, en.x + en.w / 2, en.y + en.h / 2, "#FF5A36", 10, 170);
          break;
        }
      }
      if (!remove && world.boss && world.boss.alive) {
        const b = world.boss;
        if (rectsOverlap(pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2, b.x, b.y, b.w, b.h)) {
          remove = true;
          if (b.invulnTimer <= 0) {
            b.hp -= 1;
            b.hurtFlash = 0.25;
            b.invulnTimer = 0.28;
            world.sfxEvents.push("bossHit");
            spawnParticles(world, b.x + b.w / 2, b.y + b.h / 2, "#FACC15", 10, 180);
            if (b.hp <= 0) {
              b.alive = false;
              world.score += 500;
              spawnParticles(world, b.x + b.w / 2, b.y + b.h / 2, "#00A896", 20, 240);
            }
          }
        }
      }
    } else if (!remove && !pr.fromPlayer) {
      if (rectsOverlap(pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2, player.x, player.y, player.w, player.h)) {
        remove = true;
        damagePlayer(world);
      }
    }

    if (remove) {
      world.projectiles.splice(i, 1);
    }
  }

  // 10. Goal portal check (unlocked when no living boss and all keys collected)
  const goalLocked =
    Boolean(world.boss && world.boss.alive) ||
    world.keys.some((k) => !k.collected);
  if (
    !goalLocked &&
    rectsOverlap(player.x, player.y, player.w, player.h, act.goal.x - 16, act.goal.y - 8, 52, 62)
  ) {
    world.score += 300;
    spawnParticles(world, act.goal.x + 12, act.goal.y + 20, "#00A896", 18, 220);
    if (world.actIndex + 1 >= game.acts.length) {
      world.status = "victory";
      world.sfxEvents.push("win");
    } else {
      world.status = "act_clear";
      world.actClearTimer = 1.55;
      world.actTransitionSwapped = false;
      world.sfxEvents.push("levelClear");
    }
  }

  // 11. Smooth camera tracking
  const targetCamX = clamp(
    player.x + player.w / 2 - STICKER_VIEW_W * 0.38,
    0,
    Math.max(0, act.worldWidth - STICKER_VIEW_W)
  );
  const targetCamY = clamp(
    player.y + player.h / 2 - STICKER_VIEW_H * 0.55,
    0,
    Math.max(0, act.worldHeight - STICKER_VIEW_H)
  );
  world.cameraX += (targetCamX - world.cameraX) * Math.min(1, dt * 8);
  world.cameraY += (targetCamY - world.cameraY) * Math.min(1, dt * 8);
}
