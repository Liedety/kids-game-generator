import type { GameDefinition, PlatformTile } from "@kids-game/shared";
import {
  drawPixelSprite,
  ENEMY_MATRICES,
  GOAL_MATRICES,
  HERO_MATRICES,
  ITEM_MATRICES,
} from "./pixelSprites.ts";
import type { RetroSfxKind } from "./retroAudio.ts";

export const VIEW_W = 160;
export const VIEW_H = 120;
const PLAYER_SIZE = 8;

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

export interface RuntimeSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface PlatformerSimState {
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
  teleportCooldownT: number;
  hurtFlashT: number;
  respawnX: number;
  respawnY: number;
  camX: number;
  camY: number;
  score: number;
  coinsCollected: number;
  elapsed: number;
  won: boolean;
  toastText: string;
  toastT: number;
  platforms: RuntimePlatform[];
  enemies: RuntimeEnemy[];
  coinsGot: boolean[];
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

export function createPlatformerState(def: GameDefinition): PlatformerSimState {
  const { level, hero } = def;
  const startCamX = clamp(level.spawn.x - VIEW_W * 0.4, 0, Math.max(0, level.width - VIEW_W));
  const startCamY = clamp(level.spawn.y - VIEW_H * 0.6, 0, Math.max(0, level.height - VIEW_H));

  return {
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
    teleportCooldownT: 0,
    hurtFlashT: 0,
    respawnX: level.spawn.x,
    respawnY: level.spawn.y,
    camX: startCamX,
    camY: startCamY,
    score: 0,
    coinsCollected: 0,
    elapsed: 0,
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
    coinsGot: level.coins.map(() => false),
    checkpointsHit: level.checkpoints.map(() => false),
    sparks: [],
  };
}

function respawnPlayer(state: PlatformerSimState, sfxOut: RetroSfxKind[]): void {
  state.px = state.respawnX;
  state.py = state.respawnY - 2;
  state.vx = 0;
  state.vy = 0;
  state.dashT = 0;
  state.hurtFlashT = 0.45;
  state.grounded = false;
  state.standingPlatIndex = null;
  for (const p of state.platforms) {
    if (p.def.kind === "disappearing") {
      p.disappearPhase = "solid";
      p.disappearTimer = 0;
    }
  }
  sfxOut.push("hurt");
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

  state.elapsed += dt;
  if (state.hurtFlashT > 0) state.hurtFlashT = Math.max(0, state.hurtFlashT - dt);
  if (state.dashCooldownT > 0) state.dashCooldownT = Math.max(0, state.dashCooldownT - dt);
  if (state.teleportCooldownT > 0) state.teleportCooldownT = Math.max(0, state.teleportCooldownT - dt);
  if (state.toastT > 0) state.toastT = Math.max(0, state.toastT - dt);

  const { hero, level, subgenre } = def;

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

  // 3. Dash trigger
  if (input.dashPressed && hero.dashEnabled && state.dashCooldownT <= 0 && state.dashT <= 0) {
    state.dashT = 0.14;
    state.dashCooldownT = 0.45;
    state.vx = state.dir * Math.max(150, hero.speed * 2.15);
    state.vy = Math.min(state.vy, 0);
    addBurst(state, state.px + 4, state.py + 4, hero.color, 4);
    sfxOut.push("dash");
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
    const targetVx = moveAxis * hero.speed;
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
      state.vy = -hero.jumpForce;
      state.grounded = false;
      state.standingPlatIndex = null;
      state.coyoteT = 0;
      state.jumpBufferT = 0;
      state.jumpsLeft = Math.max(0, hero.maxJumps - 1);
      addBurst(state, state.px + 4, state.py + PLAYER_SIZE, "#FFFFFF", 3);
      sfxOut.push("jump");
    } else if (state.jumpsLeft > 0) {
      state.vy = -hero.jumpForce * 0.94;
      state.jumpsLeft -= 1;
      state.jumpBufferT = 0;
      addBurst(state, state.px + 4, state.py + PLAYER_SIZE, def.palette.accent, 4);
      sfxOut.push("doubleJump");
    }
  }

  // Variable jump cut when releasing early
  if (!input.jumpHeld && state.vy < -hero.jumpForce * 0.45) {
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
      if (rectsOverlap(state.px + 1, state.py + 1, PLAYER_SIZE - 2, PLAYER_SIZE - 1, p.x, p.y + 1, p.w, p.h)) {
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
        addBurst(state, state.px + 4, p.y, def.palette.accent, 5);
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
      if (rectsOverlap(state.px, state.py + 1, PLAYER_SIZE, PLAYER_SIZE - 2, p.x, p.y, p.w, p.h)) {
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

  if (hitHazard || state.py > level.height + 16) {
    respawnPlayer(state, sfxOut);
    updateCamera(state, def, dt);
    updateSparks(state, dt);
    return sfxOut;
  }

  // 8. Checkpoints
  for (let i = 0; i < level.checkpoints.length; i += 1) {
    const cp = level.checkpoints[i];
    if (!state.checkpointsHit[i] && rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, cp.x - 2, cp.y - 6, 10, 14)) {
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
      if (rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, tp.x - 1, tp.y - 1, 10, 10)) {
        addBurst(state, state.px + 4, state.py + 4, tp.color ?? "#50B7F9", 6);
        state.px = tp.targetX;
        state.py = tp.targetY;
        state.vy = -40;
        state.teleportCooldownT = 0.65;
        addBurst(state, state.px + 4, state.py + 4, tp.color ?? "#50B7F9", 6);
        sfxOut.push("teleport");
        break;
      }
    }
  }

  // 10. Coins
  for (let i = 0; i < level.coins.length; i += 1) {
    if (state.coinsGot[i]) continue;
    const c = level.coins[i];
    if (rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, c.x - 4, c.y - 4, 8, 8)) {
      state.coinsGot[i] = true;
      state.coinsCollected += 1;
      state.score += 10;
      addBurst(state, c.x, c.y, def.palette.accent, 4);
      sfxOut.push("coin");
    }
  }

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

    if (rectsOverlap(state.px + 1, state.py + 1, PLAYER_SIZE - 2, PLAYER_SIZE - 1, en.x + 1, en.y + 1, 6, 7)) {
      const stomped = edef.stompable && state.vy > 0 && prevY + PLAYER_SIZE <= en.y + 5;
      if (stomped) {
        en.alive = false;
        state.vy = -125;
        state.jumpsLeft = Math.max(1, hero.maxJumps - 1);
        state.score += 25;
        addBurst(state, en.x + 4, en.y + 4, "#FFFFFF", 6);
        sfxOut.push("stomp");
      } else {
        respawnPlayer(state, sfxOut);
        break;
      }
    }
  }

  // 12. Goal check
  if (rectsOverlap(state.px, state.py, PLAYER_SIZE, PLAYER_SIZE, level.goal.x - 1, level.goal.y - 1, 10, 10)) {
    state.won = true;
    state.score += 50;
    state.toastText = "ПОБЕДА";
    state.toastT = 3;
    addBurst(state, level.goal.x + 4, level.goal.y + 4, def.palette.accent, 10);
    sfxOut.push("win");
  }

  updateCamera(state, def, dt);
  updateSparks(state, dt);
  return sfxOut;
}

function updateCamera(
  state: PlatformerSimState,
  def: GameDefinition,
  dt: number
): void {
  const targetX = clamp(state.px - VIEW_W * 0.42, 0, Math.max(0, def.level.width - VIEW_W));
  const targetY = clamp(state.py - VIEW_H * 0.55, 0, Math.max(0, def.level.height - VIEW_H));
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

/** Renders the 160x120 GBC pixel-art game viewport cleanly onto a 2D canvas. */
export function renderPlatformerFrame(
  ctx: CanvasRenderingContext2D,
  state: PlatformerSimState,
  def: GameDefinition,
  nowMs: number
): void {
  const { palette, level, hero, subgenre } = def;
  const cx = Math.round(state.camX);
  const cy = Math.round(state.camY);

  // Sky
  ctx.fillStyle = palette.sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Parallax stars or pixel clouds
  if (subgenre === "jumper") {
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    for (let i = 0; i < 14; i += 1) {
      const sx = (i * 37 + 11) % VIEW_W;
      const sy = ((i * 53 - Math.floor(cy * 0.3)) % VIEW_H + VIEW_H) % VIEW_H;
      ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
    }
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    const c1 = ((18 - Math.floor(cx * 0.25)) % 200 + 200) % 200 - 20;
    const c2 = ((112 - Math.floor(cx * 0.25)) % 200 + 200) % 200 - 20;
    ctx.fillRect(c1, 14, 24, 6);
    ctx.fillRect(c1 + 4, 11, 14, 3);
    ctx.fillRect(c2, 22, 26, 6);
    ctx.fillRect(c2 + 6, 19, 12, 3);
  }

  // Platforms
  for (const p of state.platforms) {
    if (p.disappearPhase === "gone") continue;
    const shake = p.disappearPhase === "shaking" ? (Math.floor(nowMs / 45) % 2 === 0 ? 1 : -1) : 0;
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
    } else {
      ctx.fillStyle = p.def.h >= 14 ? palette.ground : palette.platform;
      ctx.fillRect(rx, ry, p.w, p.h);
      ctx.fillStyle = p.def.kind === "disappearing" ? palette.accent : "rgba(255,255,255,0.22)";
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

  // Coins / Collectibles
  const itemMatrix = ITEM_MATRICES[level.itemSprite] ?? ITEM_MATRICES.coin;
  const bob = Math.round(Math.sin(nowMs / 200));
  for (let i = 0; i < level.coins.length; i += 1) {
    if (state.coinsGot[i]) continue;
    const c = level.coins[i];
    const rx = Math.round(c.x - 4 - cx);
    const ry = Math.round(c.y - 4 - cy + bob);
    if (rx < -10 || rx > VIEW_W + 10 || ry < -10 || ry > VIEW_H + 10) continue;
    drawPixelSprite(ctx, itemMatrix, rx, ry, palette.accent, "#FFF4C2", false, 1);
  }

  // Goal
  const goalMatrix = GOAL_MATRICES[level.goal.sprite] ?? GOAL_MATRICES.flag;
  drawPixelSprite(
    ctx,
    goalMatrix,
    level.goal.x - cx,
    level.goal.y - cy,
    palette.accent,
    "#FFFFFF",
    false,
    1
  );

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

  // Hero (blinks briefly after respawn hurt flash)
  if (state.hurtFlashT <= 0 || Math.floor(nowMs / 70) % 2 === 0) {
    const hm = HERO_MATRICES[hero.sprite] ?? HERO_MATRICES.cat;
    if (state.dashT > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fillRect(Math.round(state.px - cx - state.dir * 5), Math.round(state.py - cy + 1), 6, 6);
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

  // Crisp micro HUD
  ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
  ctx.fillRect(3, 3, 66, 11);
  ctx.fillStyle = "#F7F4E8";
  ctx.font = "bold 7px monospace";
  ctx.fillText(`PTS:${state.score}`, 6, 11);

  if (state.toastT > 0 && state.toastText && !state.won) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    ctx.fillRect(46, 16, 68, 12);
    ctx.fillStyle = palette.accent;
    ctx.textAlign = "center";
    ctx.fillText(state.toastText, VIEW_W / 2, 24);
    ctx.textAlign = "left";
  }

  // Win overlay
  if (state.won) {
    ctx.fillStyle = "rgba(10, 18, 20, 0.82)";
    ctx.fillRect(18, 30, 124, 58);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(19, 31, 122, 56);

    ctx.textAlign = "center";
    ctx.fillStyle = palette.accent;
    ctx.font = "bold 9px monospace";
    ctx.fillText("ПОБЕДА!", VIEW_W / 2, 48);

    ctx.fillStyle = "#F7F4E8";
    ctx.font = "bold 7px monospace";
    ctx.fillText(`ОЧКИ: ${state.score}`, VIEW_W / 2, 62);
    ctx.fillText("START — ЕЩЁ РАЗ", VIEW_W / 2, 76);
    ctx.textAlign = "left";
  }
}
