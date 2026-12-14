import type {
  StickerActDef,
  StickerBossPattern,
  StickerGameDef,
  StickerPlatform,
  StickerQBlockReward,
  StickerTrap,
} from "@kids-game/shared";
import type { RetroSfxKind } from "../retroAudio.ts";

export const STICKER_VIEW_W = 800;
export const STICKER_VIEW_H = 450;

export interface StickerInputState {
  moveX: number;
  moveY?: number;
  diveHeld?: boolean;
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
  crumbleFallAnim: number;
  crumbleRespawnAnim: number;
  crumbleDustTimer: number;
  bounceAnimTimer: number;
  broken: boolean;
  bridgeOpen: boolean;
  bridgeAnim: number;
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
  activateAnim: number;
}

export const BOSS_DEATH_DURATION = 1.65;

export type BossState = "chase" | "telegraph" | "attack" | "recover" | "stunned";

export type BossAttackKind =
  | "ceiling_laser"
  | "floor_geyser"
  | "aimed_laser"
  | "energy_bomb"
  | "shockwave";

export interface RuntimeBossHazard {
  id: string;
  kind: BossAttackKind;
  x: number;
  y: number;
  w: number;
  h: number;
  startY?: number;
  targetX?: number;
  targetY?: number;
  vx?: number;
  vy?: number;
  warnTimer: number;
  maxWarnTime: number;
  activeTimer: number;
  maxActiveTime: number;
  color: string;
  exploded?: boolean;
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
  dying: boolean;
  deathTimer: number;
  deathBurstCooldown: number;
  deathPopTriggered: boolean;
  dir: 1 | -1;
  vx: number;
  vy: number;
  state: BossState;
  phase: 1 | 2;
  attackStep: number;
  attackSubKind: string;
  telegraph: number;
  enraged: boolean;
  stunTimer: number;
  shieldActive: boolean;
  shieldFlash: number;
  tauntText: string;
  tauntTimer: number;
  tauntCooldown: number;
  phase2BonusSpawned: boolean;
  comboCount: number;
  subTimer: number;
  hoverPhase: number;
  swoopStartX: number;
  swoopTargetX: number;
  swoopProgress: number;
  teleportFlash: number;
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

export interface RuntimeRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface RuntimeAfterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  tilt: number;
  life: number;
  maxLife: number;
}

export interface RuntimeSwitch {
  id: string;
  x: number;
  y: number;
  targetId: string;
  color: string;
  pressed: boolean;
  pressAnim: number;
}

export interface RuntimeChest {
  id: string;
  x: number;
  y: number;
  reward: StickerQBlockReward;
  opened: boolean;
  openAnim: number;
}

export interface RuntimeTrap extends StickerTrap {
  state: "idle" | "warn" | "active";
  anim: number;
  ballX: number;
  ballY: number;
  fireCooldown: number;
}

export interface RuntimeConfetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vrot: number;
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
  bounceLaunch: boolean;
  spinTimer: number;
  spinDuration: number;
  spinDir: 1 | -1;
  afterimageTimer: number;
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
  wallSlideDir: -1 | 0 | 1;
  wallCoyoteTime: number;
  lastWallDir: -1 | 0 | 1;
  wallJumpLockTimer: number;
  diving: boolean;
  diveBounceTimer: number;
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
  respawnFreezeTimer: number;
  lives: number;
  maxLives: number;
  score: number;
  collectedTotal: number;
  totalItemsAvailable: number;
  chestsOpenedTotal: number;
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
  switches: RuntimeSwitch[];
  chests: RuntimeChest[];
  traps: RuntimeTrap[];
  boss: RuntimeBoss | null;
  bossHazards: RuntimeBossHazard[];
  projectiles: RuntimeProjectile[];
  particles: RuntimeParticle[];
  popups: RuntimePopup[];
  rings: RuntimeRing[];
  afterimages: RuntimeAfterimage[];
  confetti: RuntimeConfetti[];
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
  carryCollected: number,
  carryChests = 0
): StickerWorldState {
  const safeIndex = clamp(actIndex, 0, Math.max(0, game.acts.length - 1));
  const act = game.acts[safeIndex]!;

  const isBossAct = act.archetype === "boss";

  const platforms: RuntimePlatform[] = act.platforms
    .filter((p) => !(isBossAct && (p.kind === "breakable" || p.kind === "bridge")))
    .map((p, idx) => ({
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
      crumbleFallAnim: 0,
      crumbleRespawnAnim: 0,
      crumbleDustTimer: 0,
      bounceAnimTimer: 0,
      broken: false,
      bridgeOpen: p.kind === "bridge" ? !p.triggerId : true,
      bridgeAnim: p.kind === "bridge" && p.triggerId ? 0 : 1,
    }));

  // Separate any floating ledge overlapping the goal portal (e.g. boss arena right shelf)
  for (const p of platforms) {
    if (
      p.kind === "solid" &&
      p.h < 40 &&
      p.curX < act.goal.x + 46 &&
      p.curX + p.w > act.goal.x - 16 &&
      p.curY < act.goal.y + 52 &&
      p.curY + p.h > act.goal.y - 16
    ) {
      const shiftedX = Math.max(24, act.goal.x - p.w - 42);
      p.x = shiftedX;
      p.baseX = shiftedX;
      p.curX = shiftedX;
    }
  }

  const updrafts: RuntimeUpdraft[] = (act.updrafts ?? []).map((u) => ({ ...u }));
  const keys: RuntimeKey[] = (act.keys ?? []).map((k) => ({
    ...k,
    collected: false,
  }));
  const switches: RuntimeSwitch[] = isBossAct
    ? []
    : (act.switches ?? []).map((sw) => ({
        id: sw.id,
        x: sw.x,
        y: sw.y,
        targetId: sw.targetId,
        color: sw.color ?? "#FF5A36",
        pressed: false,
        pressAnim: 0,
      }));
  const chests: RuntimeChest[] = isBossAct
    ? []
    : (act.chests ?? []).map((ch) => ({
        id: ch.id,
        x: ch.x,
        y: ch.y,
        reward: ch.reward ?? "coins",
        opened: false,
        openAnim: 0,
      }));
  const traps: RuntimeTrap[] = isBossAct
    ? []
    : (act.traps ?? []).map((t) => ({
        ...t,
        state: "idle",
        anim: 0,
        ballX: t.x,
        ballY: t.y + (t.length ?? 92),
        fireCooldown: (t.period ?? 3.0) * 0.65,
      }));

  // Runtime flush auto-alignment for legacy bridges placed ~8px above their switch platform
  for (const p of platforms) {
    if (p.kind !== "bridge" || !p.triggerId) continue;
    const sw = switches.find((s) => s.targetId === p.triggerId);
    if (!sw) continue;
    if (Math.abs(p.y - sw.y) > 0 && Math.abs(p.y - sw.y) <= 14) {
      const oldY = p.y;
      const dy = sw.y - oldY;
      p.y = sw.y;
      p.baseY = sw.y;
      p.curY = sw.y;
      p.h = Math.max(p.h, 22);

      for (const o of platforms) {
        if (
          o.kind === "solid" &&
          o.w <= 130 &&
          Math.abs(o.y - oldY) <= 4 &&
          (Math.abs(o.x - (p.x + p.w)) <= 26 || Math.abs(p.x - (o.x + o.w)) <= 26)
        ) {
          o.y += dy;
          o.baseY += dy;
          o.curY += dy;
        }
      }
      for (const ch of chests) {
        if (
          Math.abs(ch.y - oldY) <= 4 &&
          ch.x >= p.x - 130 &&
          ch.x <= p.x + p.w + 130
        ) {
          ch.y += dy;
        }
      }
    }
  }

  // Runtime auto-lift for legacy low boss-arena platforms so the boss walks cleanly underneath
  if (isBossAct && act.boss) {
    const bossClearBottom = act.boss.y - 10;
    let maxLiftApplied = 0;
    const liftedIds = new Set<string>();
    const lowerLiftedBottoms: number[] = [];

    for (const p of platforms) {
      if (p.h >= 40 || p.kind === "bounce" || p.kind === "boost") continue;
      const yRange = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 38) : 0;
      const lowestBottom = p.y + p.h + yRange;
      if (lowestBottom > bossClearBottom) {
        const lift = lowestBottom - bossClearBottom;
        p.y -= lift;
        p.baseY -= lift;
        p.curY -= lift;
        liftedIds.add(p.id);
        lowerLiftedBottoms.push(p.y);
        maxLiftApplied = Math.max(maxLiftApplied, lift);
      }
    }
    if (maxLiftApplied > 0) {
      for (const p of platforms) {
        if (liftedIds.has(p.id) || p.h >= 40 || p.kind === "bounce" || p.kind === "boost") continue;
        const tooCloseToLower = lowerLiftedBottoms.some((ly) => Math.abs(ly - (p.y + p.h)) < 74);
        if (tooCloseToLower) {
          const nextY = Math.max(150, p.y - maxLiftApplied);
          p.y = nextY;
          p.baseY = nextY;
          p.curY = nextY;
        }
      }
    }
  }

  // Runtime anti-overlap for legacy ?-blocks (never near boss spawn, never clipping inside solid/moving platforms)
  const platOverlapsBox = (
    x: number,
    y: number,
    w: number,
    h: number,
    other: RuntimePlatform,
    padX = 4,
    padY = 4
  ): boolean => {
    const rx = other.kind === "moving" && other.moveAxis === "x" ? (other.moveRange ?? 60) : 0;
    const ry = other.kind === "moving" && other.moveAxis === "y" ? (other.moveRange ?? 48) : 0;
    return (
      x + w + padX > other.x - rx &&
      x - padX < other.x + other.w + rx &&
      y + h + padY > other.y - ry &&
      y - padY < other.y + other.h + ry
    );
  };

  for (let i = platforms.length - 1; i >= 0; i -= 1) {
    const qb = platforms[i]!;
    if (qb.kind !== "qblock") continue;

    // 1. Legacy ?-block placed too close to spawn across ALL archetypes (run, obby, tower, boss)
    const cx = qb.x + qb.w / 2;
    const cy = qb.y + qb.h / 2;
    const nearSpawn =
      Math.hypot(cx - (act.spawn.x + 17), cy - (act.spawn.y + 22)) < 170 ||
      (qb.x < act.spawn.x + 130 && Math.abs(qb.y - act.spawn.y) < 160);
    if (nearSpawn) {
      if (isBossAct) {
        const targetTerrace = platforms.find(
          (p) =>
            p.kind === "solid" &&
            p.h < 40 &&
            p.x >= act.spawn.x + 220 &&
            p.x + p.w <= act.goal.x - 40 &&
            p.y >= 240
        );
        if (targetTerrace) {
          const nx = Math.round(targetTerrace.x + (targetTerrace.w - qb.w) / 2);
          const ny = targetTerrace.y - 106;
          const clear = !platforms.some(
            (o) => o.id !== qb.id && platOverlapsBox(nx, ny, qb.w, qb.h, o, 6, 6)
          );
          if (clear) {
            qb.x = nx;
            qb.baseX = nx;
            qb.curX = nx;
            qb.y = ny;
            qb.baseY = ny;
            qb.curY = ny;
            continue;
          }
        }
      }
      platforms.splice(i, 1);
      continue;
    }

    // 2. Legacy qblock clipping inside another solid/moving/crumbling/breakable/bridge platform
    const overlapsSolid = platforms.some(
      (o) =>
        o.id !== qb.id &&
        o.kind !== "bounce" &&
        o.kind !== "boost" &&
        platOverlapsBox(qb.x, qb.y, qb.w, qb.h, o, 3, 3)
    );
    if (overlapsSolid) {
      platforms.splice(i, 1);
    }
  }

  // Runtime anti-overlap for legacy updrafts slicing through platforms, spawn, or checkpoints
  // (updrafts merely seated flush on top of a floor, up.y + up.h <= p.y + 4, are valid wind vents)
  for (let i = updrafts.length - 1; i >= 0; i -= 1) {
    const up = updrafts[i]!;
    const hitsObstruction = (ux: number, uy: number, uw: number, uh: number): boolean => {
      if (
        ux + uw + 24 > act.spawn.x &&
        ux - 24 < act.spawn.x + 34 &&
        uy + uh + 10 > act.spawn.y &&
        uy - 10 < act.spawn.y + 48
      ) {
        return true;
      }
      if (
        act.checkpoints.some(
          (cp) =>
            ux + uw + 16 > cp.x - 10 &&
            ux - 16 < cp.x + 26 &&
            uy + uh + 8 > cp.y - 50 &&
            uy - 8 < cp.y + 6
        )
      ) {
        return true;
      }
      return platforms.some((p) => {
        if (p.kind === "bounce" || p.kind === "boost") return false;
        const rx = p.kind === "moving" && p.moveAxis === "x" ? (p.moveRange ?? 60) : 0;
        const ry = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 48) : 0;
        const pTop = p.y - ry;
        const pBot = p.y + p.h + ry;
        return (
          ux + uw > p.x - rx &&
          ux < p.x + p.w + rx &&
          uy + uh > pTop + 8 &&
          uy < pBot - 2
        );
      });
    };
    if (!hitsObstruction(up.x, up.y, up.w, up.h)) continue;

    let fixed = false;
    for (const dx of [48, -48, 96, -96, 160, -160, 240, -240, 280, -280]) {
      const nx = clamp(up.x + dx, 20, Math.max(20, act.worldWidth - up.w - 20));
      if (!hitsObstruction(nx, up.y, up.w, up.h)) {
        up.x = nx;
        fixed = true;
        break;
      }
    }
    if (!fixed) {
      updrafts.splice(i, 1);
    }
  }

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

  const items: RuntimeItem[] = isBossAct
    ? []
    : act.items.map((it, idx) => ({
        id: it.id,
        x: it.x,
        y: it.y,
        collected: false,
        bobPhase: idx * 0.7,
      }));

  const getPendulumBounds = (tr: RuntimeTrap) => {
    const len = tr.length ?? 92;
    const reach = Math.sin(tr.swingAngle ?? 0.75) * len + 22;
    return {
      left: tr.x - reach,
      right: tr.x + reach,
      top: tr.y - 10,
      bottom: tr.y + len + 28,
    };
  };

  const hasCannonOnHost = (plat: RuntimePlatform): boolean =>
    plat.w <= 360 &&
    traps.some(
      (tr) =>
        tr.kind === "cannon" &&
        tr.x >= plat.x - 24 &&
        tr.x <= plat.x + plat.w + 24 &&
        Math.abs(tr.y - plat.y) <= 28
    );

  const isCheckpointSpotUnsafe = (
    cx: number,
    cy: number,
    host?: RuntimePlatform
  ): boolean => {
    if (host && hasCannonOnHost(host)) return true;
    if (
      act.hazards.some(
        (hz) =>
          cx > hz.x - 28 &&
          cx < hz.x + hz.w + 28 &&
          Math.abs(hz.y + hz.h - cy) <= 24
      )
    ) {
      return true;
    }
    if (
      traps.some((tr) => {
        if (tr.kind === "pendulum") {
          const z = getPendulumBounds(tr);
          return cx >= z.left - 24 && cx <= z.right + 24 && cy >= tr.y && cy <= z.bottom + 75;
        }
        if (tr.kind === "cannon") {
          const laneLeft = tr.dir === 1 ? tr.x - 36 : tr.x - 160;
          const laneRight = tr.dir === 1 ? tr.x + 160 : tr.x + 36;
          return cx >= laneLeft && cx <= laneRight && Math.abs(tr.y - cy) <= 28;
        }
        return (
          cx > tr.x - 36 &&
          cx < tr.x + (tr.w ?? 48) + 36 &&
          Math.abs(tr.y - cy) <= 28
        );
      })
    ) {
      return true;
    }
    if (
      switches.some((sw) => Math.abs(sw.x - cx) < 42 && Math.abs(sw.y - cy) <= 24) ||
      chests.some((ch) => Math.abs(ch.x - cx) < 44 && Math.abs(ch.y - cy) <= 24) ||
      updrafts.some(
        (up) =>
          cx >= up.x - 26 &&
          cx <= up.x + up.w + 26 &&
          cy >= up.y - 24 &&
          cy <= up.y + up.h + 24
      ) ||
      platforms.some(
        (o) =>
          (o.kind === "breakable" || o.kind === "bounce" || o.kind === "boost") &&
          cx > o.x - 28 &&
          cx < o.x + o.w + 28 &&
          Math.abs(o.y + o.h - cy) <= 24
      )
    ) {
      return true;
    }
    return false;
  };

  const checkpoints: RuntimeCheckpoint[] = [];
  for (const cp of act.checkpoints) {
    const exactPlat = platforms.find(
      (p) =>
        p.kind === "solid" &&
        cp.x >= p.x - 16 &&
        cp.x <= p.x + p.w + 16 &&
        Math.abs(p.y - cp.y) <= 8
    );
    let belowPlat: RuntimePlatform | undefined;
    if (!exactPlat) {
      let bestDist = Infinity;
      for (const p of platforms) {
        if (
          p.kind === "solid" &&
          cp.x >= p.x - 16 &&
          cp.x <= p.x + p.w + 16 &&
          p.y >= cp.y - 8 &&
          p.y - cp.y <= 140
        ) {
          const dist = p.y - cp.y;
          if (dist < bestDist) {
            bestDist = dist;
            belowPlat = p;
          }
        }
      }
    }
    const hostPlat = exactPlat ?? belowPlat;
    let groundedY = hostPlat ? hostPlat.y : cp.y;
    let safeX =
      hostPlat && hostPlat.w >= 64
        ? clamp(cp.x, hostPlat.x + 18, hostPlat.x + hostPlat.w - 34)
        : cp.x;

    if (hostPlat && isCheckpointSpotUnsafe(safeX, groundedY, hostPlat)) {
      let resolved = false;
      if (!hasCannonOnHost(hostPlat) && hostPlat.w >= 90) {
        const candidates = [0.45, 0.22, 0.78, 0.16, 0.84].map((r) =>
          Math.round(clamp(hostPlat.x + hostPlat.w * r, hostPlat.x + 18, hostPlat.x + hostPlat.w - 34))
        );
        const clearX = candidates.find((cx) => !isCheckpointSpotUnsafe(cx, groundedY, hostPlat));
        if (clearX !== undefined) {
          safeX = clearX;
          resolved = true;
        }
      }

      if (!resolved) {
        const nearbyPlats = platforms
          .filter(
            (p) =>
              p.kind === "solid" &&
              p.w >= 110 &&
              p.id !== hostPlat.id &&
              Math.abs(p.x + p.w / 2 - cp.x) <= 700
          )
          .sort(
            (a, b) =>
              Math.abs(a.x + a.w / 2 - cp.x) - Math.abs(b.x + b.w / 2 - cp.x)
          );
        for (const altPlat of nearbyPlats) {
          if (hasCannonOnHost(altPlat)) continue;
          const altCandidates = [0.45, 0.22, 0.78, 0.16, 0.84].map((r) =>
            Math.round(clamp(altPlat.x + altPlat.w * r, altPlat.x + 20, altPlat.x + altPlat.w - 38))
          );
          const levelSpan = Math.max(400, act.goal.x - act.spawn.x);
          const minGoalDist =
            act.archetype !== "tower" && levelSpan > 1400
              ? Math.max(600, Math.round(levelSpan * 0.16))
              : 110;
          const clearAltX = altCandidates.find(
            (cx) =>
              Math.abs(cx - act.spawn.x) >= 120 &&
              Math.abs(cx - act.goal.x) >= minGoalDist &&
              checkpoints.every((other) => Math.abs(other.x - cx) >= 180) &&
              !isCheckpointSpotUnsafe(cx, altPlat.y, altPlat)
          );
          if (clearAltX !== undefined) {
            safeX = clearAltX;
            groundedY = altPlat.y;
            resolved = true;
            break;
          }
        }
      }

      // Last resort if no nearby clean solid platform exists: remove the conflicting trap on hostPlat
      if (!resolved) {
        for (let ti = traps.length - 1; ti >= 0; ti -= 1) {
          const tr = traps[ti]!;
          if (
            tr.kind === "cannon" &&
            tr.x >= hostPlat.x - 24 &&
            tr.x <= hostPlat.x + hostPlat.w + 24 &&
            Math.abs(tr.y - groundedY) <= 28
          ) {
            traps.splice(ti, 1);
          } else if (
            tr.kind === "timed_spikes" &&
            safeX > tr.x - 36 &&
            safeX < tr.x + (tr.w ?? 48) + 36 &&
            Math.abs(tr.y - groundedY) <= 28
          ) {
            traps.splice(ti, 1);
          } else if (tr.kind === "pendulum") {
            const z = getPendulumBounds(tr);
            if (safeX >= z.left - 24 && safeX <= z.right + 24 && groundedY >= tr.y && groundedY <= z.bottom + 75) {
              traps.splice(ti, 1);
            }
          }
        }
      }
    }

    checkpoints.push({
      ...cp,
      x: safeX,
      y: groundedY,
      activated: false,
      activateAnim: 0,
    });
  }

  // Switch vs Bounce/Boost de-confliction
  const surfacePads = platforms.filter((p) => p.kind === "bounce" || p.kind === "boost");
  for (const sw of switches) {
    const overlapPad = surfacePads.find(
      (pad) =>
        sw.x >= pad.x - 22 &&
        sw.x <= pad.x + pad.w + 22 &&
        Math.abs(pad.y + pad.h - sw.y) <= 22
    );
    if (!overlapPad) continue;
    const host = platforms.find(
      (p) =>
        p.kind === "solid" &&
        sw.x >= p.x - 16 &&
        sw.x <= p.x + p.w + 16 &&
        Math.abs(p.y - sw.y) <= 16
    );
    if (host && host.w >= 100) {
      const candidates = [
        host.x + 24,
        host.x + host.w - 24,
        host.x + host.w * 0.2,
        host.x + host.w * 0.8,
      ].map((cx) => Math.round(clamp(cx, host.x + 20, host.x + host.w - 20)));
      const clearX = candidates.find(
        (cx) =>
          !surfacePads.some(
            (pad) =>
              cx >= pad.x - 22 &&
              cx <= pad.x + pad.w + 22 &&
              Math.abs(pad.y + pad.h - sw.y) <= 22
          )
      );
      if (clearX !== undefined) {
        sw.x = clearX;
        continue;
      }
    }
    // If host is too narrow, nudge the bounce/boost pad away on the same host
    if (host && host.w >= overlapPad.w + 56) {
      const shiftedPadX =
        sw.x < host.x + host.w / 2
          ? Math.round(host.x + host.w - overlapPad.w - 12)
          : Math.round(host.x + 12);
      overlapPad.x = shiftedPadX;
      overlapPad.baseX = shiftedPadX;
      overlapPad.curX = shiftedPadX;
    }
  }

  // De-conflict ground enemies from checkpoint platforms AND traps/hazards/pads
  for (let i = enemies.length - 1; i >= 0; i -= 1) {
    const en = enemies[i]!;
    if (en.fly) continue;

    const enemyLeft = en.baseX - en.range;
    const enemyRight = en.baseX + en.w + en.range;
    const enemyFootY = en.baseY + en.h;

    const hasTrapOrHazard =
      traps.some((tr) => {
        if (tr.kind === "pendulum") {
          const z = getPendulumBounds(tr);
          return (
            enemyRight > z.left - 18 &&
            enemyLeft < z.right + 18 &&
            enemyFootY >= tr.y &&
            enemyFootY <= z.bottom + 70
          );
        }
        return (
          enemyRight > tr.x - 24 &&
          enemyLeft < tr.x + (tr.w ?? 52) + 24 &&
          Math.abs(tr.y - enemyFootY) <= 30
        );
      }) ||
      act.hazards.some(
        (hz) =>
          enemyRight > hz.x - 16 &&
          enemyLeft < hz.x + hz.w + 16 &&
          Math.abs(hz.y + hz.h - enemyFootY) <= 24
      ) ||
      platforms.some(
        (o) =>
          (o.kind === "bounce" || o.kind === "boost" || o.kind === "breakable") &&
          enemyRight > o.x - 12 &&
          enemyLeft < o.x + o.w + 12 &&
          Math.abs(o.y + o.h - enemyFootY) <= 22
      );
    if (hasTrapOrHazard) {
      enemies.splice(i, 1);
      continue;
    }

    const conflictCp = checkpoints.find(
      (cp) =>
        Math.abs(en.baseY + en.h - cp.y) <= 14 &&
        en.baseX - en.range <= cp.x + 42 &&
        en.baseX + en.w + en.range >= cp.x - 28
    );
    if (!conflictCp) continue;
    const host = platforms.find(
      (p) =>
        p.kind === "solid" &&
        conflictCp.x >= p.x - 16 &&
        conflictCp.x <= p.x + p.w + 16 &&
        Math.abs(p.y - conflictCp.y) <= 12
    );
    if (!host || host.w < 260) {
      enemies.splice(i, 1);
      continue;
    }
    const leftSpace = conflictCp.x - 60 - (host.x + 10);
    const rightSpace = host.x + host.w - en.w - 10 - (conflictCp.x + 60);
    if (rightSpace >= 24 && rightSpace >= leftSpace) {
      const minX = conflictCp.x + 60;
      const maxX = host.x + host.w - en.w - 10;
      en.baseX = Math.round((minX + maxX) / 2);
      en.x = en.baseX;
      en.range = Math.min(en.range, Math.max(12, Math.floor((maxX - minX) / 2)));
    } else if (leftSpace >= 24) {
      const minX = host.x + 10;
      const maxX = conflictCp.x - 60 - en.w;
      if (maxX > minX + 12) {
        en.baseX = Math.round((minX + maxX) / 2);
        en.x = en.baseX;
        en.range = Math.min(en.range, Math.max(12, Math.floor((maxX - minX) / 2)));
      } else {
        enemies.splice(i, 1);
      }
    } else {
      enemies.splice(i, 1);
    }
  }

  // Runtime anti-overlap safeguard so saved games with co-located keys/items/qblocks/updrafts render cleanly
  const qblocks = platforms.filter((p) => p.kind === "qblock");
  const specialPlats = platforms.filter(
    (p) =>
      p.kind === "qblock" ||
      p.kind === "bounce" ||
      p.kind === "boost" ||
      p.kind === "breakable" ||
      p.kind === "bridge"
  );
  const solidSupport = platforms.filter(
    (p) => p.kind === "solid" || p.kind === "crumbling"
  );
  const findHostPlatform = (x: number, y: number): RuntimePlatform | undefined =>
    solidSupport.find(
      (p) =>
        x >= p.x - 8 &&
        x <= p.x + p.w + 8 &&
        p.y - y >= 12 &&
        p.y - y <= 88
    );
  const overlapsQblock = (x: number, y: number): boolean =>
    qblocks.some(
      (qb) =>
        x > qb.x - 22 &&
        x < qb.x + qb.w + 22 &&
        y > qb.y - 32 &&
        y < qb.y + qb.h + 42
    );

  for (let kIdx = 0; kIdx < keys.length; kIdx += 1) {
    const key = keys[kIdx]!;
    if (!overlapsQblock(key.x, key.y)) continue;
    const host = findHostPlatform(key.x, key.y);
    const rawCandidates = host
      ? [host.x + host.w - 24, host.x + 24, host.x + host.w * 0.78, host.x + host.w * 0.22]
      : [key.x + 56, key.x - 56];
    const safeX = rawCandidates
      .map((cx) => clamp(cx, 24, act.worldWidth - 24))
      .find(
        (cx) =>
          !overlapsQblock(cx, key.y) &&
          keys.every((other, j) => j === kIdx || Math.hypot(other.x - cx, other.y - key.y) >= 46)
      );
    if (safeX !== undefined) {
      key.x = Math.round(safeX);
    }
  }

  const itemHasConflict = (ix: number, iy: number, skipIdx: number): boolean => {
    if (Math.hypot(ix - (act.goal.x + 12), iy - (act.goal.y + 22)) < 76) return true;
    if (Math.hypot(ix - (act.spawn.x + 17), iy - (act.spawn.y + 22)) < 48) return true;
    if (
      updrafts.some(
        (up) =>
          ix >= up.x - 22 &&
          ix <= up.x + up.w + 22 &&
          iy >= up.y - 22 &&
          iy <= up.y + up.h + 22
      )
    ) {
      return true;
    }
    if (
      specialPlats.some(
        (sp) =>
          ix > sp.x - 20 &&
          ix < sp.x + sp.w + 20 &&
          iy > sp.y - 48 &&
          iy < sp.y + sp.h + 28
      )
    ) {
      return true;
    }
    if (
      act.hazards.some(
        (hz) =>
          ix > hz.x - 18 &&
          ix < hz.x + hz.w + 18 &&
          iy > hz.y - 44 &&
          iy < hz.y + hz.h + 14
      )
    ) {
      return true;
    }
    if (
      traps.some((tr) => {
        if (tr.kind === "pendulum") {
          const z = getPendulumBounds(tr);
          return ix >= z.left - 22 && ix <= z.right + 22 && iy >= z.top - 22 && iy <= z.bottom + 22;
        }
        return (
          ix > tr.x - 24 &&
          ix < tr.x + (tr.w ?? 52) + 24 &&
          iy > tr.y - 48 &&
          iy < tr.y + (tr.h ?? 18) + 16
        );
      })
    ) {
      return true;
    }
    if (
      enemies.some(
        (en) =>
          !en.fly &&
          ix >= en.baseX - en.range - 16 &&
          ix <= en.baseX + en.w + en.range + 16 &&
          iy >= en.baseY - 22 &&
          iy <= en.baseY + en.h + 14
      )
    ) {
      return true;
    }
    if (keys.some((k) => Math.hypot(k.x - ix, k.y - iy) < 56)) return true;
    if (switches.some((sw) => Math.hypot(sw.x - ix, sw.y - 10 - iy) < 58)) return true;
    if (chests.some((ch) => Math.hypot(ch.x - ix, ch.y - 14 - iy) < 62)) return true;
    if (
      checkpoints.some(
        (cp) => Math.abs(ix - (cp.x + 8)) < 62 && iy >= cp.y - 80 && iy <= cp.y + 16
      )
    ) {
      return true;
    }
    return items.some(
      (other, j) => j !== skipIdx && Math.hypot(other.x - ix, other.y - iy) < 44
    );
  };

  for (let iIdx = items.length - 1; iIdx >= 0; iIdx -= 1) {
    const item = items[iIdx]!;
    const host = findHostPlatform(item.x, item.y);
    if (!itemHasConflict(item.x, item.y, iIdx) && host) continue;

    let relocated = false;
    if (host && host.w >= 84) {
      const cy = Math.max(60, host.y - 36);
      const minX = host.x + 26;
      const maxX = host.x + host.w - 26;
      const candidates = [0.5, 0.24, 0.76, 0.16, 0.84].map((r) => ({
        x: Math.round(clamp(host.x + host.w * r, minX, maxX)),
        y: cy,
      }));
      const chosen = candidates.find(
        (c) =>
          !itemHasConflict(c.x, c.y, iIdx) &&
          !platforms.some(
            (p) =>
              c.x > p.x - 14 &&
              c.x < p.x + p.w + 14 &&
              c.y > p.y - 18 &&
              c.y < p.y + p.h + 14
          )
      );
      if (chosen) {
        item.x = chosen.x;
        item.y = chosen.y;
        relocated = true;
      }
    }
    if (!relocated) {
      items.splice(iIdx, 1);
    }
  }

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
        dying: false,
        deathTimer: 0,
        deathBurstCooldown: 0,
        deathPopTriggered: false,
        dir: -1,
        vx: 0,
        vy: 0,
        state: "chase",
        phase: 1,
        attackStep: 0,
        attackSubKind: "",
        telegraph: 0,
        enraged: false,
        stunTimer: 0,
        shieldActive: false,
        shieldFlash: 0,
        tauntText: "",
        tauntTimer: 0,
        tauntCooldown: 0,
        phase2BonusSpawned: false,
        comboCount: 0,
        subTimer: 0,
        hoverPhase: 0,
        swoopStartX: act.boss.x,
        swoopTargetX: act.boss.x,
        swoopProgress: 0,
        teleportFlash: 0,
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
    bounceLaunch: false,
    spinTimer: 0,
    spinDuration: 0.36,
    spinDir: 1,
    afterimageTimer: 0,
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
    wallSlideDir: 0,
    wallCoyoteTime: 0,
    lastWallDir: 0,
    wallJumpLockTimer: 0,
    diving: false,
    diveBounceTimer: 0,
  };

  const totalItemsAvailable = game.acts.reduce(
    (sum, a) => sum + (a.archetype === "boss" ? 0 : a.index === safeIndex ? items.length : a.items.length),
    0
  );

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
    respawnFreezeTimer: 0,
    lives: carryLives,
    maxLives: game.lives,
    score: carryScore,
    collectedTotal: carryCollected,
    totalItemsAvailable,
    chestsOpenedTotal: carryChests,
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
    switches,
    chests,
    traps,
    boss,
    bossHazards: [],
    projectiles: [],
    particles: [],
    popups: [],
    rings: [],
    afterimages: [],
    confetti: [],
    sfxEvents: [],
  };
}

export function createStickerWorld(game: StickerGameDef): StickerWorldState {
  return initActState(game, 0, game.lives, 0, 0, 0);
}

export function resetCurrentAct(world: StickerWorldState): StickerWorldState {
  return initActState(
    world.game,
    world.actIndex,
    world.lives,
    world.score,
    world.collectedTotal,
    world.chestsOpenedTotal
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
    world.collectedTotal,
    world.chestsOpenedTotal
  );
}

export function computeVictoryStars(world: StickerWorldState): 1 | 2 | 3 {
  const ratio =
    world.totalItemsAvailable > 0 ? world.collectedTotal / world.totalItemsAvailable : 0;
  if ((ratio >= 0.65 || world.chestsOpenedTotal >= 2) && world.lives >= 2) {
    return 3;
  }
  if (ratio >= 0.35 || world.chestsOpenedTotal >= 1) {
    return 2;
  }
  return 1;
}

function shatterCrate(world: StickerWorldState, plat: RuntimePlatform): void {
  if (plat.broken) return;
  plat.broken = true;
  world.hitstop = 0.025;
  world.score += 150;
  world.sfxEvents.push("stomp");
  const cx = plat.curX + plat.w / 2;
  const cy = plat.curY + plat.h / 2;
  const splinters = ["#D97706", "#B45309", "#FDE68A"];
  for (let i = 0; i < 10; i += 1) {
    const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.35;
    const spd = 85 + Math.random() * 120;
    world.particles.push({
      x: cx + (Math.random() - 0.5) * 14,
      y: cy + (Math.random() - 0.5) * 14,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 65,
      size: 3.5 + Math.random() * 3.5,
      color: splinters[i % splinters.length]!,
      life: 0.44,
      maxLife: 0.44,
    });
  }
  spawnRing(world, cx, cy, 32, "#F59E0B", 0.25);

  const reward = plat.qReward ?? "coins";
  if (reward === "shield") {
    world.player.hasShield = true;
    world.sfxEvents.push("powerup");
    spawnPopup(world, cx, plat.curY - 12, "ЩИТ!", "#00A896");
  } else if (reward === "heart") {
    world.lives = Math.min(world.maxLives, world.lives + 1);
    world.sfxEvents.push("powerup");
    spawnPopup(world, cx, plat.curY - 12, "+1!", "#FF5A36");
  } else if (reward === "boost") {
    world.player.speedBoostTime = Math.max(world.player.speedBoostTime, 2.6);
    world.sfxEvents.push("dash");
    spawnPopup(world, cx, plat.curY - 12, "ТУРБО!", "#FF5A36");
  } else {
    world.collectedTotal += 2;
    world.score += 150;
    world.sfxEvents.push("coin");
    spawnPopup(world, cx, plat.curY - 12, "+2", "#D97706");
  }
}

function spawnVictoryConfetti(world: StickerWorldState): void {
  const colors = ["#FF5A36", "#00A896", "#FACC15", "#22D3EE", "#A855F7", "#FFFFFF"];
  for (let i = 0; i < 48; i += 1) {
    const life = 1.8 + Math.random() * 1.4;
    world.confetti.push({
      x: world.cameraX + Math.random() * STICKER_VIEW_W,
      y: world.cameraY + 20 + Math.random() * 160,
      vx: (Math.random() - 0.5) * 180,
      vy: -110 - Math.random() * 140,
      size: 5 + Math.random() * 5,
      color: colors[i % colors.length]!,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 10,
      life,
      maxLife: life,
    });
  }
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

function getEffectiveGravity(game: StickerGameDef, act: StickerActDef): number {
  const activeTwist = act.twist ?? game.twist ?? "classic";
  return activeTwist === "low_gravity"
    ? Math.max(840, game.gravity * 0.72)
    : game.gravity;
}

function spawnRing(
  world: StickerWorldState,
  x: number,
  y: number,
  maxRadius: number,
  color: string,
  maxLife = 0.28
): void {
  world.rings.push({
    x,
    y,
    radius: 6,
    maxRadius,
    color,
    life: maxLife,
    maxLife,
  });
  if (world.rings.length > 16) {
    world.rings.shift();
  }
}

function triggerDoubleJump(world: StickerWorldState): void {
  const { player, game } = world;
  const doubleJumpScale = game.ability === "double_jump" ? 0.96 : 0.9;
  player.vy = -game.jumpPower * doubleJumpScale;
  player.airJumpsUsed += 1;
  player.jumpBuffer = 0;
  player.bounceLaunch = false;
  player.squashX = 0.76;
  player.squashY = 1.28;
  player.spinDuration = 0.36;
  player.spinTimer = 0.36;
  player.spinDir = player.facing;
  player.afterimageTimer = 0;
  world.sfxEvents.push("doubleJump");

  const footX = player.x + player.w / 2;
  const footY = player.y + player.h - 4;
  spawnRing(world, footX, footY, 36, "#22D3EE", 0.3);
  spawnRing(world, footX, footY, 23, "#FFFFFF", 0.22);

  const sparkColors = ["#FFFFFF", "#22D3EE", "#FACC15"];
  for (let i = 0; i < 12; i += 1) {
    const spread = ((i / 11) - 0.5) * 2;
    const vx = spread * 170 + (Math.random() - 0.5) * 35;
    const vy = -55 + Math.random() * 95;
    const life = 0.28 + Math.random() * 0.16;
    world.particles.push({
      x: footX + spread * 10,
      y: footY,
      vx,
      vy,
      size: 3 + Math.random() * 3,
      color: sparkColors[i % sparkColors.length]!,
      life,
      maxLife: life,
    });
  }
}

function triggerBouncePad(
  world: StickerWorldState,
  plat: RuntimePlatform,
  effectiveGravity: number,
  activeTwist: string,
  fromDive = false
): void {
  const { player } = world;
  const baseHeight = activeTwist === "trampoline_chaos" ? 260 : 215;
  const desiredBounceHeight = fromDive ? baseHeight * 1.24 : baseHeight;
  const minBounceVy = fromDive ? 720 : 640;
  const maxBounceVy = Math.sqrt(2 * effectiveGravity * (fromDive ? 360 : 310));
  const bounceVy = clamp(
    Math.sqrt(2 * effectiveGravity * desiredBounceHeight),
    minBounceVy,
    maxBounceVy
  );
  player.y = plat.curY - player.h;
  player.vy = -bounceVy;
  player.bounceLaunch = true;
  player.diving = false;
  player.dashTime = 0;
  player.coyoteTime = 0;
  player.jumpBuffer = 0;
  player.onGround = false;
  player.standingPlatformId = null;
  player.wallSlideDir = 0;
  player.wallCoyoteTime = 0;
  player.lastWallDir = 0;
  player.wallJumpLockTimer = 0;
  player.airJumpsUsed = 0;
  player.spinTimer = fromDive ? 0.34 : 0;
  player.spinDuration = 0.34;
  player.spinDir = player.facing;
  player.squashX = fromDive ? 0.68 : 0.72;
  player.squashY = fromDive ? 1.38 : 1.34;
  plat.bounceAnimTimer = 0.24;
  world.sfxEvents.push("bounce");
  spawnRing(
    world,
    player.x + player.w / 2,
    plat.curY,
    fromDive ? 48 : 34,
    fromDive ? "#FF5A36" : "#FACC15",
    0.28
  );
  spawnParticles(world, player.x + player.w / 2, plat.curY, "#FACC15", fromDive ? 14 : 10, fromDive ? 200 : 160);
  if (fromDive) {
    spawnPopup(world, player.x + player.w / 2, plat.curY - 18, "СУПЕР!", "#FF5A36");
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
    player.diving = false;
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
  player.diving = false;
  player.vy = -world.game.jumpPower * 0.58;
  player.vx = -player.facing * world.game.speed * 0.65;
  player.bounceLaunch = false;
  player.spinTimer = 0;
  player.squashX = 1.28;
  player.squashY = 0.72;
  world.sfxEvents.push("hurt");
  spawnParticles(world, player.x + player.w / 2, player.y + player.h / 2, "#FF5A36", 10, 170);

  if (world.lives <= 0) {
    world.status = "gameover";
  }
}

const BOSS_PHASE2_TAUNTS: Record<StickerBossPattern, string> = {
  hop: "Теперь прыгну выше!",
  charge: "Включаю турбо-таран!",
  shoot: "Ускоряю прицел!",
  swoop: "Бомбы с неба!",
  laser: "Включаю энерго-щит!",
};

let bossHazardSeq = 0;

function clearBossSpecialAttacks(world: StickerWorldState): void {
  world.bossHazards.length = 0;
  world.projectiles = world.projectiles.filter((p) => p.fromPlayer);
}

function setBossTaunt(
  b: RuntimeBoss,
  text: string,
  duration = 1.9,
  force = false
): void {
  if (!force && b.tauntCooldown > 0) return;
  b.tauntText = text;
  b.tauntTimer = duration;
  b.tauntCooldown = force ? 0.9 : 2.1;
}

function enterBossStun(
  world: StickerWorldState,
  b: RuntimeBoss,
  duration: number,
  taunt: string
): void {
  b.state = "stunned";
  b.stunTimer = duration;
  b.timer = duration;
  b.vx = 0;
  b.telegraph = 0;
  b.attackSubKind = "";
  if (b.shieldActive) {
    b.shieldActive = false;
    b.shieldFlash = 0.35;
    spawnRing(world, b.x + b.w / 2, b.y + b.h / 2, 56, "#22D3EE", 0.32);
    spawnParticles(world, b.x + b.w / 2, b.y + b.h / 2, "#22D3EE", 12, 180);
  }
  setBossTaunt(b, taunt, Math.max(1.6, duration), true);
  spawnRing(world, b.x + b.w / 2, b.y + b.h * 0.25, 42, "#FACC15", 0.28);
}

function hasArenaGroundAt(
  world: StickerWorldState,
  cx: number,
  groundY: number,
  margin = 8
): boolean {
  return world.platforms.some(
    (p) =>
      p.kind === "solid" &&
      cx >= p.curX - margin &&
      cx <= p.curX + p.w + margin &&
      Math.abs(p.curY - groundY) <= 16
  );
}

function snapXToArenaGround(
  world: StickerWorldState,
  x: number,
  groundY: number,
  inset = 24
): number {
  if (hasArenaGroundAt(world, x, groundY, -Math.min(12, inset / 2))) {
    return x;
  }
  const floorPlats = world.platforms.filter(
    (p) => p.kind === "solid" && p.w >= inset * 2 + 12 && Math.abs(p.curY - groundY) <= 16
  );
  if (floorPlats.length === 0) return x;
  let bestX = x;
  let bestDist = Infinity;
  for (const p of floorPlats) {
    const clamped = clamp(x, p.curX + inset, p.curX + p.w - inset);
    const d = Math.abs(clamped - x);
    if (d < bestDist) {
      bestDist = d;
      bestX = clamped;
    }
  }
  return Math.round(bestX);
}

function spawnPhase2BonusQBlock(world: StickerWorldState, b: RuntimeBoss): void {
  if (b.phase2BonusSpawned || world.lives >= world.maxLives) return;
  b.phase2BonusSpawned = true;

  const { act, player } = world;
  const qbW = 46;
  const qbH = 36;
  const groundY = b.baseY + b.h;
  const minY = 84;
  const maxY = Math.min(groundY - 122, b.baseY - qbH - 12);
  if (maxY < minY) return;

  const isCleanSpot = (cx: number, cy: number): boolean => {
    if (cx < 72 || cx + qbW > act.worldWidth - 72 || cy < minY || cy > maxY) {
      return false;
    }
    const midX = cx + qbW / 2;
    const midY = cy + qbH / 2;
    if (Math.hypot(midX - (act.spawn.x + 17), midY - (act.spawn.y + 22)) < 165) {
      return false;
    }
    if (rectsOverlap(cx - 8, cy - 8, qbW + 16, qbH + 16, player.x, player.y, player.w, player.h)) {
      return false;
    }
    const hitsPlat = world.platforms.some((p) => {
      if (p.broken) return false;
      // Never obstruct the vertical launch lane above a bounce pad
      if (
        p.kind === "bounce" &&
        cx + qbW + 10 > p.baseX &&
        cx - 10 < p.baseX + p.w &&
        cy < p.baseY
      ) {
        return true;
      }
      const rx = p.kind === "moving" && p.moveAxis === "x" ? (p.moveRange ?? 60) : 0;
      const ry = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 48) : 0;
      const topClear = p.kind === "moving" ? 54 : 12;
      return (
        cx + qbW + 12 > p.baseX - rx &&
        cx - 12 < p.baseX + p.w + rx &&
        cy + qbH + topClear > p.baseY - ry &&
        cy - 12 < p.baseY + p.h + ry
      );
    });
    if (hitsPlat) return false;

    const hitsUpdraft = world.updrafts.some(
      (u) =>
        cx + qbW + 12 > u.x &&
        cx - 12 < u.x + u.w &&
        cy + qbH + 12 > u.y &&
        cy - 12 < u.y + u.h
    );
    if (hitsUpdraft) return false;

    return true;
  };

  const candidates: Array<{ x: number; y: number }> = [];
  const arenaMidX = act.worldWidth * 0.5;
  const elevatedLedges = world.platforms
    .filter(
      (p) =>
        p.kind === "solid" &&
        p.h < 40 &&
        p.w >= 110 &&
        p.baseY >= 190 &&
        p.baseY <= groundY - 60
    )
    .sort(
      (a, c) =>
        Math.abs(a.baseX + a.w / 2 - arenaMidX) - Math.abs(c.baseX + c.w / 2 - arenaMidX)
    );

  for (const ledge of elevatedLedges) {
    const baseCx = Math.round(ledge.baseX + (ledge.w - qbW) / 2);
    const cy = Math.round(ledge.baseY - 104);
    candidates.push({ x: baseCx, y: cy });
    candidates.push({ x: baseCx - 48, y: cy });
    candidates.push({ x: baseCx + 48, y: cy });
  }

  const singleJumpY = Math.min(maxY, Math.max(minY, groundY - 136));
  for (const ry of [singleJumpY, 204, 248, 224, 148]) {
    for (const frac of [0.54, 0.42, 0.62, 0.34, 0.72, 0.25]) {
      candidates.push({ x: Math.round(act.worldWidth * frac - qbW / 2), y: ry });
    }
  }

  const chosen = candidates.find((c) => isCleanSpot(c.x, c.y));
  if (!chosen) return;

  const reward: StickerQBlockReward =
    world.lives <= 1 || player.hasShield ? "heart" : "shield";
  world.platforms.push({
    id: "phase2-bonus-qb",
    x: chosen.x,
    y: chosen.y,
    w: qbW,
    h: qbH,
    kind: "qblock",
    qReward: reward,
    baseX: chosen.x,
    baseY: chosen.y,
    curX: chosen.x,
    curY: chosen.y,
    dx: 0,
    dy: 0,
    phase: 0,
    crumbleState: "idle",
    crumbleTimer: 0,
    qUsed: false,
    qBumpTimer: 0.26,
    crumbleFallAnim: 0,
    crumbleRespawnAnim: 0,
    crumbleDustTimer: 0,
    bounceAnimTimer: 0,
    broken: false,
    bridgeOpen: true,
    bridgeAnim: 1,
  });
  spawnRing(world, chosen.x + qbW / 2, chosen.y + qbH / 2, 42, "#FACC15", 0.34);
  spawnParticles(world, chosen.x + qbW / 2, chosen.y + qbH / 2, "#00A896", 12, 160);
  spawnPopup(world, chosen.x + qbW / 2, chosen.y - 12, "БОНУС!", "#00A896");
}

function spawnSafeColumnPattern(
  world: StickerWorldState,
  kind: "ceiling_laser" | "floor_geyser",
  count: number,
  colW: number,
  warnTime: number,
  activeTime: number,
  color: string
): void {
  const { act, player, boss } = world;
  const groundY = boss ? boss.baseY + boss.h : act.worldHeight - 60;
  const leftBound = 72;
  const rightBound = Math.max(leftBound + colW + 80, act.worldWidth - 72 - colW);
  const span = rightBound - leftBound;
  const safeCount = Math.max(2, Math.min(4, count));
  const minStride = colW + (safeCount >= 4 ? 148 : 185);
  const stride = Math.max(minStride, Math.floor(span / safeCount));
  const playerCx = player.x + player.w / 2;
  const phaseOffset =
    (((playerCx - colW / 2 - leftBound) % stride) + stride) % stride;

  const xs: number[] = [];
  for (let x = leftBound + phaseOffset; x <= rightBound; x += stride) {
    xs.push(Math.round(clamp(x, leftBound, rightBound)));
    if (xs.length >= safeCount) break;
  }
  // Ensure at least 2 columns even on narrow arenas
  if (xs.length < 2) {
    xs.length = 0;
    xs.push(Math.round(leftBound + span * 0.25));
    xs.push(Math.round(leftBound + span * 0.75));
  }

  // Floor geysers must erupt from solid arena floor, never floating over canyon pits
  const finalXs: number[] = [];
  for (const rawColX of xs) {
    let colX = rawColX;
    if (kind === "floor_geyser") {
      const mid = colX + colW / 2;
      const halfSpan = Math.max(12, Math.floor(colW / 2) - 4);
      const grounded =
        hasArenaGroundAt(world, mid - halfSpan, groundY, 0) &&
        hasArenaGroundAt(world, mid + halfSpan, groundY, 0);
      if (!grounded) {
        const snappedMid = snapXToArenaGround(world, mid, groundY, Math.ceil(colW / 2) + 8);
        colX = Math.round(clamp(snappedMid - colW / 2, leftBound, rightBound));
      }
      const tooClose = finalXs.some((prev) => Math.abs(prev - colX) < colW + 115);
      if (tooClose) continue;
    }
    finalXs.push(colX);
  }
  if (finalXs.length === 0) {
    finalXs.push(xs[0]!);
  }

  for (const colX of finalXs) {
    bossHazardSeq += 1;
    const h = kind === "ceiling_laser" ? groundY : 128;
    const y = kind === "ceiling_laser" ? 0 : groundY - h;
    world.bossHazards.push({
      id: `bh-${bossHazardSeq}`,
      kind,
      x: colX,
      y,
      w: colW,
      h,
      targetY: groundY,
      warnTimer: warnTime,
      maxWarnTime: warnTime,
      activeTimer: activeTime,
      maxActiveTime: activeTime,
      color,
    });
  }
}

function spawnBossShockwavePair(
  world: StickerWorldState,
  centerX: number,
  groundY: number,
  speed: number,
  warnTime: number,
  color: string,
  spawnOffset = 24
): void {
  const w = 32;
  const h = 24;
  for (const dir of [-1, 1] as const) {
    bossHazardSeq += 1;
    world.bossHazards.push({
      id: `bh-${bossHazardSeq}`,
      kind: "shockwave",
      x: centerX + dir * spawnOffset - w / 2,
      y: groundY - h,
      w,
      h,
      targetY: groundY,
      vx: dir * speed,
      warnTimer: warnTime,
      maxWarnTime: Math.max(0.01, warnTime),
      activeTimer: 1.65,
      maxActiveTime: 1.65,
      color,
    });
  }
}

function respawnAtCheckpoint(world: StickerWorldState): void {
  const { player } = world;
  if (world.lives <= 0) {
    world.status = "gameover";
    return;
  }
  clearBossSpecialAttacks(world);
  if (world.boss && world.boss.alive) {
    world.boss.vx = 0;
    world.boss.telegraph = 0;
    world.boss.attackSubKind = "";
    if (world.boss.state === "attack" || world.boss.state === "telegraph") {
      world.boss.state = "chase";
      world.boss.timer = 0.85;
    }
  }
  for (const plat of world.platforms) {
    if (
      plat.kind === "crumbling" &&
      world.respawnX + player.w > plat.curX &&
      world.respawnX < plat.curX + plat.w &&
      Math.abs(plat.curY - (world.respawnY + player.h)) <= 24
    ) {
      plat.crumbleState = "idle";
      plat.crumbleTimer = 0;
      plat.crumbleFallAnim = 0;
    }
  }
  player.x = world.respawnX;
  player.y = Math.max(20, world.respawnY - 12);
  player.vx = 0;
  player.vy = 0;
  player.dashTime = 0;
  player.bounceLaunch = false;
  player.spinTimer = 0;
  player.airJumpsUsed = 0;
  player.coyoteTime = 0;
  player.jumpBuffer = 0;
  player.wallSlideDir = 0;
  player.wallCoyoteTime = 0;
  player.lastWallDir = 0;
  player.wallJumpLockTimer = 0;
  player.diving = false;
  player.diveBounceTimer = 0;
  player.invulnTime = 1.4;
  world.chaseX = Math.min(world.chaseX, world.respawnX - 220);
  world.lavaY = Math.max(world.lavaY, world.respawnY + 190);
  spawnRing(world, player.x + player.w / 2, player.y + player.h / 2, 34, "#00A896", 0.3);
  spawnParticles(world, player.x + player.w / 2, player.y + player.h / 2, "#00A896", 8, 120);
}

export function continueFromCheckpoint(world: StickerWorldState): void {
  world.lives = world.maxLives;
  world.status = "playing";
  world.hitstop = 0;
  world.shakeTime = 0;
  world.projectiles.length = 0;
  world.bossHazards.length = 0;
  world.meteors.length = 0;

  for (let i = world.platforms.length - 1; i >= 0; i -= 1) {
    const plat = world.platforms[i]!;
    if (plat.id === "phase2-bonus-qb") {
      world.platforms.splice(i, 1);
      continue;
    }
    if (plat.kind === "crumbling") {
      plat.crumbleState = "idle";
      plat.crumbleTimer = 0;
      plat.crumbleFallAnim = 0;
      plat.crumbleRespawnAnim = 0;
    }
  }

  if (world.boss && world.boss.alive) {
    world.boss.x = world.boss.anchorX;
    world.boss.y = world.boss.baseY;
    world.boss.vx = 0;
    world.boss.vy = 0;
    world.boss.hp = world.boss.maxHp;
    world.boss.state = "chase";
    world.boss.phase = 1;
    world.boss.attackStep = 0;
    world.boss.attackSubKind = "";
    world.boss.telegraph = 0;
    world.boss.enraged = false;
    world.boss.stunTimer = 0;
    world.boss.shieldActive = false;
    world.boss.shieldFlash = 0;
    world.boss.tauntText = "";
    world.boss.tauntTimer = 0;
    world.boss.tauntCooldown = 0;
    world.boss.phase2BonusSpawned = false;
    world.boss.comboCount = 0;
    world.boss.subTimer = 0;
    world.boss.hoverPhase = 0;
    world.boss.swoopStartX = world.boss.anchorX;
    world.boss.swoopTargetX = world.boss.anchorX;
    world.boss.swoopProgress = 0;
    world.boss.teleportFlash = 0;
    world.boss.timer = 0.9;
    world.boss.hurtFlash = 0;
    world.boss.invulnTimer = 0;
    world.boss.campTimer = 0;
  }

  respawnAtCheckpoint(world);
  world.player.y = world.respawnY;
  world.player.onGround = true;
  world.player.invulnTime = 1.8;
  world.respawnFreezeTimer = 0.55;
  spawnRing(
    world,
    world.player.x + world.player.w / 2,
    world.player.y + world.player.h / 2,
    46,
    "#00A896",
    0.42
  );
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
  for (let i = world.rings.length - 1; i >= 0; i -= 1) {
    const ring = world.rings[i]!;
    ring.life -= dt;
    const progress = 1 - Math.max(0, ring.life / ring.maxLife);
    ring.radius = 6 + (ring.maxRadius - 6) * progress;
    if (ring.life <= 0) {
      world.rings.splice(i, 1);
    }
  }
  for (let i = world.afterimages.length - 1; i >= 0; i -= 1) {
    const img = world.afterimages[i]!;
    img.life -= dt;
    if (img.life <= 0) {
      world.afterimages.splice(i, 1);
    }
  }
  for (let i = world.confetti.length - 1; i >= 0; i -= 1) {
    const cf = world.confetti[i]!;
    cf.life -= dt;
    cf.vy += 140 * dt;
    cf.x += (cf.vx + Math.sin(world.time * 6 + cf.rot) * 28) * dt;
    cf.y += cf.vy * dt;
    cf.rot += cf.vrot * dt;
    if (cf.life <= 0) {
      world.confetti.splice(i, 1);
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

  if (world.respawnFreezeTimer > 0) {
    const targetCamX = clamp(
      world.player.x + world.player.w / 2 - STICKER_VIEW_W * 0.38,
      0,
      Math.max(0, world.act.worldWidth - STICKER_VIEW_W)
    );
    const targetCamY = clamp(
      world.player.y + world.player.h / 2 - STICKER_VIEW_H * 0.55,
      0,
      Math.max(0, world.act.worldHeight - STICKER_VIEW_H)
    );
    world.cameraX += (targetCamX - world.cameraX) * Math.min(1, dt * 9);
    world.cameraY += (targetCamY - world.cameraY) * Math.min(1, dt * 9);

    const hasPlayerInput =
      Math.abs(input.moveX) > 0.12 || input.jumpPressed || input.abilityPressed;
    if (hasPlayerInput) {
      world.respawnFreezeTimer = 0;
    } else {
      world.respawnFreezeTimer = Math.max(0, world.respawnFreezeTimer - dt);
      return;
    }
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
        plat.crumbleDustTimer -= dt;
        if (plat.crumbleDustTimer <= 0) {
          plat.crumbleDustTimer = 0.11;
          for (let d = 0; d < 2; d += 1) {
            world.particles.push({
              x: plat.curX + Math.random() * plat.w,
              y: plat.curY + plat.h,
              vx: (Math.random() - 0.5) * 40,
              vy: 25 + Math.random() * 45,
              size: 2.5 + Math.random() * 2.5,
              color: "#D99B58",
              life: 0.35,
              maxLife: 0.35,
            });
          }
        }
        if (plat.crumbleTimer <= 0) {
          plat.crumbleState = "fallen";
          plat.crumbleTimer = 2.45;
          plat.crumbleFallAnim = 0.36;
          const breakColors = ["#E5A96D", "#B45309", "#FEF3C7"];
          for (let c = 0; c < 10; c += 1) {
            const frac = (c + 0.5) / 10;
            world.particles.push({
              x: plat.curX + plat.w * frac,
              y: plat.curY + plat.h * 0.5,
              vx: (Math.random() - 0.5) * 140,
              vy: -40 + Math.random() * 80,
              size: 3.5 + Math.random() * 3.5,
              color: breakColors[c % breakColors.length]!,
              life: 0.48,
              maxLife: 0.48,
            });
          }
        }
      } else if (plat.crumbleState === "fallen") {
        if (plat.crumbleFallAnim > 0) {
          plat.crumbleFallAnim = Math.max(0, plat.crumbleFallAnim - dt);
        }
        plat.crumbleTimer -= dt;
        if (plat.crumbleTimer <= 0) {
          plat.crumbleState = "idle";
          plat.crumbleTimer = 0;
          plat.crumbleRespawnAnim = 0.34;
          const puffColors = ["#FEF3C7", "#FFFFFF"];
          for (let p = 0; p < 8; p += 1) {
            const frac = (p + 0.5) / 8;
            world.particles.push({
              x: plat.curX + plat.w * frac,
              y: plat.curY + plat.h * 0.5,
              vx: (Math.random() - 0.5) * 90,
              vy: -55 + Math.random() * 45,
              size: 3 + Math.random() * 3,
              color: puffColors[p % puffColors.length]!,
              life: 0.36,
              maxLife: 0.36,
            });
          }
        }
      }
    }

    if (plat.kind === "bridge" && plat.bridgeOpen && plat.bridgeAnim < 1) {
      plat.bridgeAnim = Math.min(1, plat.bridgeAnim + dt / 0.42);
    }
    if (plat.crumbleRespawnAnim > 0) {
      plat.crumbleRespawnAnim = Math.max(0, plat.crumbleRespawnAnim - dt);
    }
    if (plat.bounceAnimTimer > 0) {
      plat.bounceAnimTimer = Math.max(0, plat.bounceAnimTimer - dt);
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
  if (player.wallJumpLockTimer > 0) player.wallJumpLockTimer = Math.max(0, player.wallJumpLockTimer - dt);
  if (player.wallCoyoteTime > 0) player.wallCoyoteTime = Math.max(0, player.wallCoyoteTime - dt);
  if (player.diveBounceTimer > 0) player.diveBounceTimer = Math.max(0, player.diveBounceTimer - dt);
  if (player.comboTimer > 0) {
    player.comboTimer = Math.max(0, player.comboTimer - dt);
    if (player.comboTimer === 0) player.combo = 0;
  }

  if (player.spinTimer > 0) {
    player.spinTimer = Math.max(0, player.spinTimer - dt);
  }
  if (player.spinTimer > 0 || player.dashTime > 0) {
    player.afterimageTimer -= dt;
    if (player.afterimageTimer <= 0) {
      player.afterimageTimer = 0.055;
      const spinProgress =
        player.spinTimer > 0 && player.spinDuration > 0
          ? 1 - player.spinTimer / player.spinDuration
          : 0;
      const eased = 1 - Math.pow(1 - spinProgress, 3);
      const tilt = player.spinTimer > 0 ? eased * Math.PI * 2 * player.spinDir : 0;
      world.afterimages.push({
        x: player.x + player.w / 2,
        y: player.y + player.h / 2 - 2,
        facing: player.facing,
        tilt,
        life: 0.22,
        maxLife: 0.22,
      });
      if (world.afterimages.length > 8) {
        world.afterimages.shift();
      }
    }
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
  if (input.abilityPressed && player.abilityCooldown <= 0) {
    if (game.ability === "double_jump") {
      // Star Spin Dash: distinct burst move even though double jump is universal on A
      player.dashTime = 0.15;
      player.abilityCooldown = 0.85;
      player.diving = false;
      player.vx = player.facing * game.speed * 2.15;
      player.vy = Math.min(player.vy, 0);
      player.spinDuration = 0.24;
      player.spinTimer = 0.24;
      player.spinDir = player.facing;
      player.squashX = 1.28;
      player.squashY = 0.78;
      world.sfxEvents.push("dash");
      spawnRing(world, player.x + player.w / 2, player.y + player.h / 2, 38, "#FACC15", 0.26);
      spawnParticles(world, player.x + player.w / 2, player.y + player.h / 2, "#22D3EE", 10, 150);
    } else if (game.ability === "dash") {
      player.dashTime = 0.17;
      player.abilityCooldown = 0.72;
      player.diving = false;
      player.vx = player.facing * game.speed * 2.4;
      player.vy = Math.min(player.vy, 0);
      player.squashX = 1.32;
      player.squashY = 0.76;
      world.sfxEvents.push("dash");
      spawnParticles(world, player.x + player.w / 2, player.y + player.h / 2, "#FF5A36", 8, 130);
    } else if (game.ability === "shoot") {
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
  if (player.dashTime <= 0 && player.wallJumpLockTimer <= 0) {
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

  // Jump execution (ground/coyote + dash-jump + dive-rebound, wall-jump with wall-coyote, or universal double jump)
  if (player.jumpBuffer > 0) {
    if (player.onGround || player.coyoteTime > 0) {
      const fromDash = player.dashTime > 0;
      const fromDiveRebound = player.diveBounceTimer > 0;
      const boostMul = fromDiveRebound ? 1.08 : player.speedBoostTime > 0 ? 1.07 : fromDash ? 1.04 : 1.0;
      player.vy = -game.jumpPower * boostMul;
      if (fromDash) {
        player.dashTime = 0;
        player.vx = player.facing * game.speed * 1.38;
        player.spinDuration = 0.3;
        player.spinTimer = 0.3;
        player.spinDir = player.facing;
        spawnRing(world, player.x + player.w / 2, player.y + player.h, 36, "#22D3EE", 0.25);
      } else {
        player.spinTimer = 0;
      }
      player.onGround = false;
      player.standingPlatformId = null;
      player.coyoteTime = 0;
      player.jumpBuffer = 0;
      player.bounceLaunch = false;
      player.diving = false;
      player.diveBounceTimer = 0;
      player.wallSlideDir = 0;
      player.wallCoyoteTime = 0;
      player.squashX = 0.78;
      player.squashY = 1.26;
      world.sfxEvents.push("jump");
      spawnParticles(
        world,
        player.x + player.w / 2,
        player.y + player.h,
        player.speedBoostTime > 0 || fromDiveRebound ? "#FACC15" : "#FFFFFF",
        player.speedBoostTime > 0 || fromDiveRebound ? 9 : 5,
        player.speedBoostTime > 0 || fromDiveRebound ? 135 : 90
      );
    } else if (player.wallSlideDir !== 0 || (player.wallCoyoteTime > 0 && player.lastWallDir !== 0)) {
      const wallDir = player.wallSlideDir !== 0 ? player.wallSlideDir : player.lastWallDir;
      const kickDir = (-wallDir) as 1 | -1;
      player.vx = kickDir * game.speed * 1.18;
      player.vy = -game.jumpPower * 0.96;
      player.facing = kickDir;
      player.airJumpsUsed = 0;
      player.wallSlideDir = 0;
      player.wallCoyoteTime = 0;
      player.lastWallDir = 0;
      player.wallJumpLockTimer = 0.14;
      player.diving = false;
      player.jumpBuffer = 0;
      player.bounceLaunch = false;
      player.spinTimer = 0;
      player.squashX = 0.76;
      player.squashY = 1.26;
      world.sfxEvents.push("jump");
      spawnRing(world, player.x + player.w / 2, player.y + player.h / 2, 30, "#22D3EE", 0.24);
      spawnParticles(world, player.x + player.w / 2, player.y + player.h / 2, "#FFFFFF", 7, 120);
    } else if (player.airJumpsUsed < 1) {
      player.diving = false;
      triggerDoubleJump(world);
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
      player.diving = false;
    }
  }

  // Air-Dive / Ground-Pound (explicit keyboard Down or predominantly downward joystick cone to prevent accidental diagonal dives)
  const moveY = clamp(input.moveY ?? 0, -1, 1);
  const diveRequested =
    Boolean(input.diveHeld) || (moveY > 0.74 && Math.abs(moveX) < 0.5);
  if (
    !player.onGround &&
    !player.diving &&
    player.dashTime <= 0 &&
    activeUpdraftPower === 0 &&
    diveRequested &&
    player.vy > -180
  ) {
    player.diving = true;
    player.vy = Math.max(player.vy, 640);
    player.vx *= 0.45;
    player.bounceLaunch = false;
    player.spinTimer = 0;
    player.squashX = 0.72;
    player.squashY = 1.32;
    world.sfxEvents.push("dash");
    spawnRing(world, player.x + player.w / 2, player.y + player.h / 2, 28, "#FACC15", 0.2);
  }
  if (player.diving) {
    player.vy = Math.max(player.vy, 680);
    if (Math.random() < 0.35) {
      world.particles.push({
        x: player.x + player.w * (0.25 + Math.random() * 0.5),
        y: player.y + 4,
        vx: (Math.random() - 0.5) * 30,
        vy: -80 - Math.random() * 50,
        size: 3,
        color: "#FACC15",
        life: 0.18,
        maxLife: 0.18,
      });
    }
  }

  // Gentle consistent jump release + non-doubled low_gravity
  const effectiveGravity = getEffectiveGravity(game, act);
  const releaseExtraGravity =
    !input.jumpHeld &&
    !player.bounceLaunch &&
    player.vy < -220 &&
    player.dashTime <= 0 &&
    activeUpdraftPower === 0
      ? effectiveGravity * 0.14
      : 0;

  const preGravityVy = player.vy;
  if (player.dashTime > 0) {
    player.vy = 0;
  } else if (activeUpdraftPower > 0) {
    player.vy = Math.max(player.vy - activeUpdraftPower * 0.85 * dt, -340);
  } else {
    player.vy = Math.min(820, player.vy + (effectiveGravity + releaseExtraGravity) * dt);
  }

  if (player.vy >= 0) {
    player.bounceLaunch = false;
  }

  // 3. Move & resolve collisions X then Y
  const prevX = player.x;
  player.x = clamp(player.x + player.vx * dt, 0, act.worldWidth - player.w);
  let touchedWallDir: -1 | 0 | 1 = 0;

  // Swept side collision for thick solid blocks (pillars/walls h >= 44), ?-blocks, and breakable crates.
  // Resolve blocking walls along movement direction BEFORE dash-shattering breakables so crates behind walls are protected.
  const initSweepLeft = Math.min(prevX, player.x);
  const initSweepRight = Math.max(prevX, player.x) + player.w;
  const sideBlockers: RuntimePlatform[] = [];
  const dashBreakables: RuntimePlatform[] = [];
  for (const plat of world.platforms) {
    if (plat.crumbleState === "fallen" || plat.broken) continue;
    if (plat.kind === "bridge" && !plat.bridgeOpen) continue;
    const isSideSolid =
      (plat.kind === "solid" && plat.h >= 44) ||
      plat.kind === "qblock" ||
      plat.kind === "breakable";
    if (!isSideSolid) continue;
    const topForgive = plat.kind === "qblock" || plat.kind === "breakable" ? 10 : 8;
    const botForgive = plat.kind === "qblock" || plat.kind === "breakable" ? 3 : 4;
    if (
      initSweepRight > plat.curX &&
      initSweepLeft < plat.curX + plat.w &&
      player.y + player.h > plat.curY + topForgive &&
      player.y < plat.curY + plat.h - botForgive
    ) {
      if (plat.kind === "breakable" && player.dashTime > 0) {
        dashBreakables.push(plat);
      } else {
        sideBlockers.push(plat);
      }
    }
  }

  if (sideBlockers.length > 1) {
    const movingRight = player.x >= prevX;
    sideBlockers.sort((a, b) =>
      movingRight ? a.curX - b.curX : b.curX + b.w - (a.curX + a.w)
    );
  }

  for (const plat of sideBlockers) {
    const curSweepLeft = Math.min(prevX, player.x);
    const curSweepRight = Math.max(prevX, player.x) + player.w;
    if (curSweepRight <= plat.curX || curSweepLeft >= plat.curX + plat.w) continue;

    const fromLeft =
      prevX + player.w <= plat.curX + 6 ||
      (prevX < plat.curX + plat.w - 6 &&
        prevX + player.w / 2 < plat.curX + plat.w / 2);
    if (fromLeft) {
      const targetX = Math.max(0, plat.curX - player.w);
      if (player.x > targetX || (player.x === targetX && player.vx >= 0)) {
        player.x = targetX;
        player.vx = 0;
        if (plat.kind === "solid" && plat.h >= 60) touchedWallDir = 1;
      }
    } else {
      const targetX = Math.min(act.worldWidth - player.w, plat.curX + plat.w);
      if (player.x < targetX || (player.x === targetX && player.vx <= 0)) {
        player.x = targetX;
        player.vx = 0;
        if (plat.kind === "solid" && plat.h >= 60) touchedWallDir = -1;
      }
    }
  }

  if (dashBreakables.length > 0) {
    const postSolidLeft = Math.min(prevX, player.x);
    const postSolidRight = Math.max(prevX, player.x) + player.w;
    for (const plat of dashBreakables) {
      if (
        !plat.broken &&
        postSolidRight > plat.curX &&
        postSolidLeft < plat.curX + plat.w
      ) {
        shatterCrate(world, plat);
      }
    }
  }

  const prevTop = player.y;
  const prevBottom = player.y + player.h;
  player.y += player.vy * dt;
  const wasOnGround = player.onGround;
  player.onGround = false;
  player.standingPlatformId = null;

  // Dedicated swept bounce pass runs BEFORE solid platforms so dash/dive triggers on first contact
  // with zero solid-floor interference, zero tunneling, and at most 1 bounce trigger per frame.
  const sweepLeftX = Math.min(prevX, player.x);
  const sweepRightX = Math.max(prevX, player.x) + player.w;
  for (const plat of world.platforms) {
    if (plat.kind !== "bounce" || plat.crumbleState === "fallen" || plat.broken) continue;
    const platSweepLeft = Math.min(plat.curX, plat.curX - plat.dx) + 3;
    const platSweepRight = Math.max(plat.curX, plat.curX - plat.dx) + plat.w - 3;
    if (sweepRightX <= platSweepLeft || sweepLeftX >= platSweepRight) continue;
    const platTopMax = Math.max(plat.curY, plat.curY - plat.dy);
    const wasHorizontalEntry =
      prevX + player.w <= platSweepLeft || prevX >= platSweepRight;
    const canEnterFlushSide =
      (wasOnGround && preGravityVy >= 0) ||
      (player.dashTime > 0 && (wasHorizontalEntry || prevBottom <= platTopMax + 6));
    const approachingDown =
      player.vy >= 0 || (plat.dy < 0 && player.vy * dt >= plat.dy);
    const maxPrevBottom = canEnterFlushSide
      ? plat.h <= 28
        ? platTopMax + plat.h + 1e-6
        : platTopMax + 6
      : preGravityVy >= 0 && (wasHorizontalEntry || plat.dy < 0)
        ? platTopMax + 2
        : platTopMax + 1e-6;
    if (
      approachingDown &&
      player.y + player.h >= plat.curY - 1 &&
      prevBottom <= maxPrevBottom
    ) {
      triggerBouncePad(world, plat, effectiveGravity, activeTwist, player.diving);
      break;
    }
  }

  for (const plat of world.platforms) {
    if (plat.kind === "bounce" || plat.crumbleState === "fallen" || plat.broken) continue;
    if (plat.kind === "bridge" && !plat.bridgeOpen) continue;
    const xInset = plat.kind === "qblock" || plat.kind === "breakable" ? 0 : 3;
    const overlapX =
      player.x + player.w > plat.curX + xInset &&
      player.x < plat.curX + plat.w - xInset;
    if (!overlapX) continue;

    // Surface pad triggers (boost overlays work cleanly when walking onto them)
    if (
      plat.kind === "boost" &&
      player.vy >= 0 &&
      player.y + player.h >= plat.curY - 1 &&
      player.y + player.h <= plat.curY + plat.h + 4
    ) {
      player.y = plat.curY - player.h;
      player.vy = 0;
      player.onGround = true;
      player.diving = false;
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
    const headTolerance = Math.max(16, Math.abs(player.vy * dt) + 6);
    if (
      plat.kind === "qblock" &&
      player.vy < 0 &&
      prevTop >= plat.curY + plat.h - headTolerance &&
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

    // Breakable crate hit from below
    if (
      plat.kind === "breakable" &&
      player.vy < 0 &&
      prevTop >= plat.curY + plat.h - headTolerance &&
      player.y <= plat.curY + plat.h
    ) {
      player.y = plat.curY + plat.h + 1;
      player.vy = 80;
      shatterCrate(world, plat);
      continue;
    }

    // Landing on top of platform
    const landingTolerance = plat.kind === "qblock" || plat.kind === "breakable" ? 22 : 14;
    if (
      player.vy >= 0 &&
      prevBottom <= plat.curY + landingTolerance + Math.max(0, plat.dy) &&
      player.y + player.h >= plat.curY
    ) {
      if (
        plat.kind === "breakable" &&
        (player.diving || player.airJumpsUsed > 0 || player.spinTimer > 0) &&
        player.vy > 120
      ) {
        const wasDiving = player.diving;
        shatterCrate(world, plat);
        player.diving = false;
        player.vy = -game.jumpPower * (wasDiving ? 0.72 : 0.62);
        player.airJumpsUsed = 0;
        continue;
      }
      player.y = plat.curY - player.h;

      const landedFromDive = player.diving;
      player.diving = false;
      if (landedFromDive) {
        player.squashX = 1.34;
        player.squashY = 0.68;
        player.diveBounceTimer = 0.18;
        world.shakeTime = Math.max(world.shakeTime, 0.08);
        world.sfxEvents.push("stomp");
        spawnRing(world, player.x + player.w / 2, plat.curY, 42, "#FFFFFF", 0.24);
        spawnParticles(world, player.x + player.w / 2, plat.curY, "#FACC15", 8, 150);
      } else if (!wasOnGround && player.vy > 180) {
        player.squashX = 1.22;
        player.squashY = 0.8;
      }
      player.vy = 0;
      player.onGround = true;
      player.standingPlatformId = plat.id;
      player.bounceLaunch = false;
      player.spinTimer = 0;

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
        plat.crumbleTimer = 0.5;
        plat.crumbleDustTimer = 0.08;
      }
    }
  }

  // Smooth wall-slide detection on tall solid walls/pillars (h >= 60) when pushing into wall mid-air
  if (player.onGround || player.dashTime > 0) {
    player.wallSlideDir = 0;
  } else {
    let slideDir: -1 | 0 | 1 = touchedWallDir;
    if (slideDir === 0 && Math.abs(moveX) > 0.2) {
      const pushDir = (moveX > 0 ? 1 : -1) as 1 | -1;
      const probeX = pushDir > 0 ? player.x + player.w + 2 : player.x - 2;
      const touchingTallWall = world.platforms.some(
        (p) =>
          p.kind === "solid" &&
          p.h >= 60 &&
          probeX >= p.curX &&
          probeX <= p.curX + p.w &&
          player.y + player.h > p.curY + 10 &&
          player.y < p.curY + p.h - 8
      );
      if (touchingTallWall) slideDir = pushDir;
    }
    if (slideDir !== 0 && ((slideDir === 1 && moveX > 0.2) || (slideDir === -1 && moveX < -0.2))) {
      player.wallSlideDir = slideDir;
      player.wallCoyoteTime = 0.14;
      player.lastWallDir = slideDir;
      player.diving = false;
      if (player.vy > 135) {
        player.vy = 135;
        if (Math.random() < 0.28) {
          world.particles.push({
            x: slideDir > 0 ? player.x + player.w : player.x,
            y: player.y + player.h * 0.6,
            vx: -slideDir * (18 + Math.random() * 22),
            vy: -15 - Math.random() * 20,
            size: 2.5 + Math.random() * 2,
            color: "#FFFFFF",
            life: 0.22,
            maxLife: 0.22,
          });
        }
      }
    } else {
      player.wallSlideDir = 0;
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
    const chaseCap = Math.max(0, Math.min(act.worldWidth - 260, act.goal.x - 150));
    const maxChaseX = Math.max(0, player.x - 180);
    world.chaseX = Math.min(chaseCap, Math.max(world.chaseX + chaseRate * dt, maxChaseX - 240));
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
  const isTowerAct = act.archetype === "tower";
  const cpHitTopOffset = isTowerAct ? 72 : 160;
  const cpHitHeight = isTowerAct ? 90 : 184;
  for (const cp of world.checkpoints) {
    if (cp.activateAnim > 0) {
      cp.activateAnim = Math.max(0, cp.activateAnim - dt);
    }
    if (
      !cp.activated &&
      rectsOverlap(player.x, player.y, player.w, player.h, cp.x - 26, cp.y - cpHitTopOffset, 82, cpHitHeight)
    ) {
      cp.activated = true;
      cp.activateAnim = 0.48;
      const hostPlat = world.platforms.find(
        (p) =>
          (p.kind === "solid" || p.kind === "crumbling") &&
          cp.x >= p.x - 16 &&
          cp.x <= p.x + p.w + 16 &&
          Math.abs(p.y - cp.y) <= 12
      );
      world.respawnX = hostPlat
        ? clamp(
            cp.x - player.w * 0.25,
            hostPlat.x + 12,
            Math.max(hostPlat.x + 12, hostPlat.x + hostPlat.w - player.w - 12)
          )
        : clamp(cp.x, 12, act.worldWidth - player.w - 12);
      world.respawnY = cp.y - player.h;
      world.sfxEvents.push("checkpoint");
      spawnRing(world, cp.x + 6, cp.y - 26, 42, "#00A896", 0.34);
      spawnParticles(world, cp.x + 8, cp.y - 28, "#00A896", 12, 160);
      spawnParticles(world, cp.x + 8, cp.y - 34, "#FACC15", 6, 130);
      spawnPopup(world, cp.x + 12, cp.y - 54, "ЧЕКПОИНТ!", "#00A896");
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

  // 6b. Pressure Switches -> Extend Bridges
  for (const sw of world.switches) {
    if (sw.pressAnim > 0) {
      sw.pressAnim = Math.max(0, sw.pressAnim - dt);
    }
    if (
      !sw.pressed &&
      rectsOverlap(player.x, player.y, player.w, player.h, sw.x - 18, sw.y - 26, 36, 30)
    ) {
      sw.pressed = true;
      sw.pressAnim = 0.35;
      world.sfxEvents.push("switch");
      spawnRing(world, sw.x, sw.y - 6, 34, "#00A896", 0.3);
      spawnParticles(world, sw.x, sw.y - 6, "#00A896", 10, 140);
      spawnPopup(world, sw.x, sw.y - 32, "МОСТ!", "#00A896");
      for (const plat of world.platforms) {
        if (plat.kind === "bridge" && plat.triggerId === sw.targetId) {
          plat.bridgeOpen = true;
          plat.bridgeAnim = 0.05;
          spawnRing(
            world,
            plat.curX + plat.w / 2,
            plat.curY + plat.h / 2,
            40,
            "#00A896",
            0.35
          );
          spawnParticles(
            world,
            plat.curX + plat.w / 2,
            plat.curY + plat.h / 2,
            "#5EEAD4",
            10,
            150
          );
        }
      }
    }
  }

  // 6c. Secret Treasure Chests
  for (const ch of world.chests) {
    if (ch.openAnim > 0) {
      ch.openAnim = Math.max(0, ch.openAnim - dt);
    }
    const onClosedBridge = world.platforms.some(
      (p) =>
        p.kind === "bridge" &&
        !p.bridgeOpen &&
        ch.x >= p.x - 10 &&
        ch.x <= p.x + p.w + 10 &&
        Math.abs(ch.y - p.y) <= 10
    );
    if (
      !ch.opened &&
      !onClosedBridge &&
      rectsOverlap(player.x, player.y, player.w, player.h, ch.x - 20, ch.y - 34, 44, 38)
    ) {
      ch.opened = true;
      ch.openAnim = 0.55;
      world.chestsOpenedTotal += 1;
      world.score += 400;
      world.collectedTotal += 4;
      world.sfxEvents.push("powerup");
      spawnRing(world, ch.x, ch.y - 14, 44, "#FACC15", 0.36);
      spawnParticles(world, ch.x, ch.y - 16, "#FACC15", 10, 190);
      spawnParticles(world, ch.x, ch.y - 16, "#00A896", 6, 170);

      if (ch.reward === "shield") {
        player.hasShield = true;
        spawnPopup(world, ch.x, ch.y - 40, "СУНДУК: ЩИТ!", "#00A896");
      } else if (ch.reward === "heart") {
        world.lives = Math.min(world.maxLives, world.lives + 1);
        spawnPopup(world, ch.x, ch.y - 40, "СУНДУК: +1!", "#FF5A36");
      } else if (ch.reward === "boost") {
        player.speedBoostTime = Math.max(player.speedBoostTime, 3.2);
        spawnPopup(world, ch.x, ch.y - 40, "СУНДУК: ТУРБО!", "#FF5A36");
      } else {
        world.collectedTotal += 3;
        spawnPopup(world, ch.x, ch.y - 40, "СУНДУК +400!", "#D97706");
      }
    }
  }

  // 6d. Rhythm Traps (timed_spikes, pendulum, cannon)
  for (const trap of world.traps) {
    if (trap.kind === "timed_spikes") {
      const period = Math.max(1.2, trap.period ?? 3.0);
      const frac = ((world.time + (trap.phase ?? 0)) % period) / period;
      const tw = trap.w ?? 52;
      const th = trap.h ?? 18;
      if (frac < 0.52) {
        trap.state = "idle";
        trap.anim = 0;
      } else if (frac < 0.72) {
        trap.state = "warn";
        trap.anim = (frac - 0.52) / 0.2;
      } else if (frac < 0.94) {
        trap.state = "active";
        trap.anim = 1;
        if (
          rectsOverlap(
            player.x + 4,
            player.y + 4,
            player.w - 8,
            player.h - 4,
            trap.x + 2,
            trap.y + 2,
            tw - 4,
            th - 2
          )
        ) {
          damagePlayer(world);
          if (world.status === "playing") {
            player.vy = -game.jumpPower * 0.65;
          }
        }
      } else {
        trap.state = "idle";
        trap.anim = Math.max(0, (1 - frac) / 0.06);
      }
    } else if (trap.kind === "pendulum") {
      const period = Math.max(1.2, trap.period ?? 3.0);
      const len = trap.length ?? 92;
      const swing = trap.swingAngle ?? 0.75;
      const ang = Math.sin((world.time * Math.PI * 2) / period + (trap.phase ?? 0)) * swing;
      trap.ballX = trap.x + Math.sin(ang) * len;
      trap.ballY = trap.y + Math.cos(ang) * len;
      trap.state = "active";
      if (
        rectsOverlap(
          player.x + 4,
          player.y + 4,
          player.w - 8,
          player.h - 4,
          trap.ballX - 10,
          trap.ballY - 10,
          20,
          20
        )
      ) {
        damagePlayer(world);
      }
    } else if (trap.kind === "cannon") {
      trap.fireCooldown -= dt;
      if (trap.fireCooldown <= 0.55 && trap.fireCooldown > 0) {
        trap.state = "warn";
        trap.anim = 1 - trap.fireCooldown / 0.55;
      } else if (trap.fireCooldown <= 0) {
        trap.fireCooldown = trap.period ?? 3.2;
        trap.state = "active";
        trap.anim = 0;
        if (Math.abs(player.x - trap.x) <= 620) {
          const dir = trap.dir ?? -1;
          world.projectiles.push({
            x: trap.x + dir * 18,
            y: trap.y - 16,
            vx: dir * 195,
            vy: 0,
            r: 8,
            fromPlayer: false,
            ttl: 2.6,
          });
          spawnParticles(world, trap.x + dir * 16, trap.y - 16, "#F97316", 6, 95);
        }
      } else {
        trap.state = "idle";
        trap.anim = 0;
      }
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
      const stomped = (player.vy > 0 && prevBottom <= en.y + en.h * 0.52) || player.diving;
      const dashed = player.dashTime > 0;
      if (stomped || dashed) {
        en.alive = false;
        if (stomped) {
          const superBounce = input.jumpHeld || player.diving;
          player.diving = false;
          player.vy = -game.jumpPower * (superBounce ? 1.04 : 0.85);
          player.airJumpsUsed = 0;
          if (superBounce) {
            spawnRing(world, en.x + en.w / 2, en.y + en.h / 2, 38, "#FACC15", 0.24);
          }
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

  function triggerBossDefeat(w: StickerWorldState, b: RuntimeBoss): void {
    b.alive = false;
    b.dying = true;
    b.deathTimer = BOSS_DEATH_DURATION;
    b.deathBurstCooldown = 0.14;
    b.deathPopTriggered = false;
    b.vx = 0;
    b.vy = 0;
    b.stunTimer = 0;
    b.shieldActive = false;
    b.tauntTimer = 0;
    b.tauntText = "";
    b.hurtFlash = 0.4;
    w.score += 500;
    w.hitstop = 0.08;
    w.shakeTime = 0.35;
    clearBossSpecialAttacks(w);
    w.player.invulnTime = Math.max(w.player.invulnTime, BOSS_DEATH_DURATION + 0.5);
    const bCx = b.x + b.w / 2;
    const bCy = b.y + b.h / 2;
    spawnPopup(w, bCx, b.y - 14, "БОСС ПОВЕРЖЕН!", "#FACC15");
    spawnRing(w, bCx, bCy, 58, "#FACC15", 0.36);
    spawnParticles(w, bCx, bCy, "#00A896", 22, 240);
  }

  function triggerBossPhase2(w: StickerWorldState, b: RuntimeBoss): void {
    if (b.phase !== 1 || !b.alive || b.hp <= 0 || b.hp > Math.ceil(b.maxHp / 2)) {
      return;
    }
    b.phase = 2;
    b.enraged = true;
    b.attackStep = 0;
    b.comboCount = 0;
    b.subTimer = 0;
    b.stunTimer = 0;
    b.telegraph = 0;
    b.attackSubKind = "";
    b.vx = 0;
    b.state = "recover";
    b.timer = 0.52;
    clearBossSpecialAttacks(w);
    if (b.pattern === "laser") {
      b.shieldActive = true;
      b.shieldFlash = 0.35;
    }
    const bCx = b.x + b.w / 2;
    const bCy = b.y + b.h / 2;
    spawnPopup(w, bCx, b.y - 16, "ФАЗА 2!", "#DC2626");
    spawnRing(w, bCx, bCy, 62, "#DC2626", 0.34);
    spawnParticles(w, bCx, bCy, "#FF5A36", 16, 200);
    setBossTaunt(b, BOSS_PHASE2_TAUNTS[b.pattern], 2.2, true);
    spawnPhase2BonusQBlock(w, b);
  }

  function applyBossDamage(
    w: StickerWorldState,
    b: RuntimeBoss,
    source: "stomp" | "air_dive" | "shoot" | "dash_stun"
  ): boolean {
    if (!b.alive || b.dying) return false;
    const bCx = b.x + b.w / 2;
    const bCy = b.y + b.h / 2;

    let brokeShield = false;
    if (b.shieldActive) {
      if (source === "air_dive") {
        b.shieldActive = false;
        b.shieldFlash = 0.38;
        brokeShield = true;
        spawnRing(w, bCx, bCy, 64, "#22D3EE", 0.34);
        spawnParticles(w, bCx, bCy, "#22D3EE", 16, 220);
      } else {
        const showHint = b.shieldFlash <= 0.04;
        b.shieldFlash = 0.28;
        w.sfxEvents.push("switch");
        spawnRing(w, bCx, bCy, 44, "#22D3EE", 0.24);
        spawnParticles(w, bCx, bCy, "#22D3EE", 8, 150);
        if (showHint) {
          spawnPopup(w, bCx, b.y - 12, "ЩИТ! УДАР ВНИЗ!", "#0891B2");
        }
        return false;
      }
    }

    if (!brokeShield && b.invulnTimer > 0) return false;

    const dmg = source === "air_dive" ? 2 : 1;
    b.hp = Math.max(0, b.hp - dmg);
    b.hurtFlash = 0.28;
    b.invulnTimer = source === "air_dive" ? 0.32 : 0.26;
    w.sfxEvents.push("bossHit");

    if (source === "air_dive") {
      w.hitstop = 0.065;
      w.shakeTime = Math.max(w.shakeTime, 0.26);
      w.score += 150;
      spawnParticles(w, bCx, bCy, "#FACC15", 18, 210);
      spawnRing(w, bCx, bCy, 54, "#FF5A36", 0.28);
      spawnPopup(w, bCx, b.y - 14, brokeShield ? "ЩИТ ПРОБИТ! -2" : "КРИТ -2!", "#FF5A36");
    } else if (source === "dash_stun") {
      w.hitstop = 0.05;
      w.shakeTime = Math.max(w.shakeTime, 0.2);
      w.score += 100;
      spawnParticles(w, bCx, bCy, "#22D3EE", 14, 195);
      spawnRing(w, bCx, bCy, 46, "#FACC15", 0.26);
      spawnPopup(w, bCx, b.y - 14, "РЫВОК -1!", "#00A896");
    } else if (source === "stomp") {
      w.hitstop = 0.05;
      w.shakeTime = Math.max(w.shakeTime, 0.18);
      w.score += 75;
      spawnParticles(w, bCx, bCy, "#FACC15", 12, 185);
      spawnPopup(w, bCx, b.y - 12, "-1", "#D97706");
    } else {
      w.shakeTime = Math.max(w.shakeTime, 0.09);
      spawnParticles(w, bCx, bCy, "#FACC15", 10, 180);
    }

    if (b.hp <= 0) {
      triggerBossDefeat(w, b);
      return true;
    }

    triggerBossPhase2(w, b);
    return true;
  }

  // 8. Active Full-Arena Boss AI (5 Archetypes, 2 Phases, Telegraphs, Stun & Shield) + Boss Death Sequence
  if (world.boss && world.boss.dying) {
    const b = world.boss;
    b.deathTimer = Math.max(0, b.deathTimer - dt);
    b.deathBurstCooldown -= dt;
    const bCx = b.x + b.w / 2;
    const bCy = b.y + b.h / 2;

    if (b.deathTimer > 0.55) {
      if (b.deathBurstCooldown <= 0) {
        b.deathBurstCooldown = 0.18;
        const rx = b.x + b.w * (0.2 + Math.random() * 0.6);
        const ry = b.y + b.h * (0.2 + Math.random() * 0.6);
        const sparkColors = ["#FACC15", "#FF5A36", "#FFFFFF"];
        const col = sparkColors[Math.floor(Math.random() * sparkColors.length)]!;
        spawnParticles(world, rx, ry, col, 9, 175);
        spawnRing(world, rx, ry, 34, col, 0.24);
        world.shakeTime = Math.max(world.shakeTime, 0.07);
        world.sfxEvents.push("stomp");
      }
    } else if (!b.deathPopTriggered) {
      b.deathPopTriggered = true;
      world.shakeTime = 0.28;
      world.sfxEvents.push("bossHit");
      spawnParticles(world, bCx, bCy, "#FACC15", 28, 270);
      spawnParticles(world, bCx, bCy, "#00A896", 18, 230);
      spawnRing(world, bCx, bCy, 72, "#FACC15", 0.36);
      spawnRing(world, bCx, bCy, 96, "#00A896", 0.42);
      spawnVictoryConfetti(world);
    }

    if (b.deathTimer <= 0) {
      b.dying = false;
      world.score += 300;
      if (world.actIndex + 1 >= game.acts.length) {
        world.status = "victory";
        world.sfxEvents.push("win");
        spawnVictoryConfetti(world);
      } else {
        world.status = "act_clear";
        world.actClearTimer = 1.55;
        world.actTransitionSwapped = false;
        world.sfxEvents.push("levelClear");
      }
    }
  } else if (world.boss && world.boss.alive) {
    const b = world.boss;
    const prevBossY = b.y;
    if (b.hurtFlash > 0) b.hurtFlash = Math.max(0, b.hurtFlash - dt);
    if (b.invulnTimer > 0) b.invulnTimer = Math.max(0, b.invulnTimer - dt);
    if (b.shieldFlash > 0) b.shieldFlash = Math.max(0, b.shieldFlash - dt);
    if (b.teleportFlash > 0) b.teleportFlash = Math.max(0, b.teleportFlash - dt);
    if (b.tauntTimer > 0) b.tauntTimer = Math.max(0, b.tauntTimer - dt);
    if (b.tauntCooldown > 0) b.tauntCooldown = Math.max(0, b.tauntCooldown - dt);
    b.hoverPhase += dt * 3.4;

    if (b.phase === 1 && b.hp <= Math.ceil(b.maxHp / 2)) {
      triggerBossPhase2(world, b);
    }

    const groundY = b.baseY + b.h;
    const minX = 44;
    const maxX = Math.max(minX + 60, act.worldWidth - b.w - 44);
    const hoverY = Math.max(76, b.baseY - 196);
    const pCx = player.x + player.w / 2;
    const bCx = b.x + b.w / 2;
    const bCy = b.y + b.h / 2;
    const toPlayer = pCx - bCx;
    const absDist = Math.abs(toPlayer);
    const isPhase2 = b.phase === 2;
    const speedMul = isPhase2 ? 1.24 : 1;

    // Anti-camping vertical awareness for grounded bosses
    if (b.pattern !== "swoop" && player.y + player.h < b.y - 24) {
      b.campTimer += dt;
    } else {
      b.campTimer = Math.max(0, b.campTimer - dt * 1.5);
    }

    const hasGroundAt = (cx: number, margin = 8): boolean =>
      hasArenaGroundAt(world, cx, groundY, margin);

    b.timer -= dt;

    if (b.state === "stunned") {
      b.stunTimer = Math.max(0, b.stunTimer - dt);
      b.timer = b.stunTimer;
      b.vx *= Math.max(0, 1 - dt * 8);
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      if (b.pattern === "swoop") {
        const lowStunY = b.baseY - 14 + Math.sin(b.hoverPhase * 1.6) * 3;
        b.y += (lowStunY - b.y) * Math.min(1, dt * 8);
        b.vy = 0;
      }
      if (b.stunTimer <= 0) {
        b.state = "chase";
        b.timer = isPhase2 ? 0.56 : 0.78;
        b.vx = 0;
      }
    } else if (b.state === "chase") {
      if (b.pattern === "swoop") {
        const targetHoverY = hoverY + Math.sin(b.hoverPhase) * 8;
        b.y += (targetHoverY - b.y) * Math.min(1, dt * 6);
        b.vy = 0;
        if (b.x <= minX + 36) b.dir = 1;
        else if (b.x >= maxX - 36) b.dir = -1;
        b.vx = b.dir * (isPhase2 ? 205 : 170);
        b.x = clamp(b.x + b.vx * dt, minX, maxX);
      } else {
        b.dir = toPlayer >= 0 ? 1 : -1;
        if (b.pattern === "shoot" || b.pattern === "laser") {
          const moveSign = absDist > 320 ? b.dir : absDist < 170 ? -b.dir : 0;
          b.vx = moveSign * 110 * speedMul;
        } else {
          b.vx = b.dir * (b.pattern === "charge" ? 96 : 108) * speedMul;
        }
        const nextBx = clamp(b.x + b.vx * dt, minX, maxX);
        if (b.y >= b.baseY - 2 && !hasGroundAt(nextBx + b.w / 2)) {
          b.vy = -360;
        }
        b.x = nextBx;

        if (b.campTimer > 1.9) {
          b.campTimer = 0;
          if (b.pattern === "shoot" || b.pattern === "laser") {
            const dx = pCx - bCx;
            const dy = player.y + player.h / 2 - (b.y + b.h * 0.45);
            const mag = Math.max(1, Math.hypot(dx, dy));
            world.projectiles.push({
              x: bCx,
              y: b.y + b.h * 0.45,
              vx: (dx / mag) * 255 * speedMul,
              vy: (dy / mag) * 255 * speedMul,
              r: 9,
              fromPlayer: false,
              ttl: 2.3,
            });
            world.sfxEvents.push("shoot");
          } else if (b.y >= b.baseY - 2) {
            b.vy = -505;
            b.vx = b.dir * clamp(absDist * 0.9, 110, 225);
          }
        }
      }

      if (b.timer <= 0) {
        b.state = "telegraph";
        b.vx = 0;
        if (b.pattern === "hop") {
          if (b.attackStep % 2 === 0) {
            b.attackSubKind = "hop_slam";
            b.telegraph = isPhase2 ? 0.38 : 0.44;
            b.comboCount = isPhase2 ? 2 : 1;
            setBossTaunt(b, "Лови волну!", 1.5);
          } else {
            b.attackSubKind = "ceiling_lasers";
            const warn = isPhase2 ? 0.84 : 0.88;
            b.telegraph = warn;
            spawnSafeColumnPattern(
              world,
              "ceiling_laser",
              isPhase2 ? 4 : 3,
              42,
              warn,
              0.42,
              "#FF5A36"
            );
            setBossTaunt(b, "Сверху лучи!", 1.7);
          }
          b.timer = b.telegraph;
        } else if (b.pattern === "charge") {
          if (!isPhase2 || b.attackStep % 2 === 0) {
            b.attackSubKind = "charge_ram";
            b.dir = toPlayer >= 0 ? 1 : -1;
            b.telegraph = isPhase2 ? 0.8 : 0.84;
            setBossTaunt(b, "Берегись тарана!", 1.6);
          } else {
            b.attackSubKind = "floor_geysers";
            const warn = 0.88;
            b.telegraph = warn;
            spawnSafeColumnPattern(world, "floor_geyser", 4, 52, warn, 0.48, "#F97316");
            setBossTaunt(b, "Пол вспыхнет!", 1.7);
          }
          b.timer = b.telegraph;
        } else if (b.pattern === "shoot") {
          if (b.attackStep % 2 === 0) {
            b.attackSubKind = isPhase2 ? "teleport_hop" : "fan_volley";
            if (isPhase2) {
              // Phase 2 teleport-hop to a solid grounded spot (both feet clear of canyon lips!)
              const oldCx = bCx;
              const oldCy = bCy;
              const candidates = [
                minX + 36,
                maxX - 36,
                Math.round(act.worldWidth * 0.28 - b.w / 2),
                Math.round(act.worldWidth * 0.5 - b.w / 2),
                Math.round(act.worldWidth * 0.72 - b.w / 2),
              ]
                .map((cx) => clamp(cx, minX + 16, maxX - 16))
                .filter(
                  (cx) =>
                    hasGroundAt(cx + 12, 0) &&
                    hasGroundAt(cx + b.w - 12, 0)
                )
                .sort(
                  (a, c) =>
                    Math.abs(c + b.w / 2 - pCx) - Math.abs(a + b.w / 2 - pCx)
                );
              const bestX = candidates[0];
              if (bestX !== undefined && Math.abs(bestX + b.w / 2 - pCx) >= 180) {
                spawnRing(world, oldCx, oldCy, 48, "#A855F7", 0.3);
                spawnParticles(world, oldCx, oldCy, "#A855F7", 12, 170);
                b.x = bestX;
                b.y = b.baseY;
                b.vy = -210;
                b.teleportFlash = 0.45;
                spawnRing(world, b.x + b.w / 2, b.y + b.h / 2, 52, "#22D3EE", 0.32);
                world.sfxEvents.push("teleport");
              }
              b.dir = pCx >= b.x + b.w / 2 ? 1 : -1;
              b.telegraph = 0.46;
              setBossTaunt(b, "Угадай, где я!", 1.6);
            } else {
              b.dir = toPlayer >= 0 ? 1 : -1;
              b.telegraph = 0.42;
              setBossTaunt(b, "Лови залп!", 1.5);
            }
          } else {
            b.attackSubKind = "aimed_laser";
            b.dir = toPlayer >= 0 ? 1 : -1;
            const warn = 0.85;
            b.telegraph = warn;
            const beamH = 26;
            const lockY = clamp(
              player.y + player.h * 0.5,
              Math.max(150, b.baseY - 185),
              groundY - 26
            );
            const emitterX = b.dir > 0 ? bCx + 14 : bCx - 14;
            const beamX = b.dir > 0 ? emitterX : 0;
            const beamW = b.dir > 0 ? Math.max(40, act.worldWidth - beamX) : Math.max(40, emitterX);
            bossHazardSeq += 1;
            world.bossHazards.push({
              id: `bh-${bossHazardSeq}`,
              kind: "aimed_laser",
              x: beamX,
              y: lockY - beamH / 2,
              w: beamW,
              h: beamH,
              targetX: emitterX,
              targetY: lockY,
              warnTimer: warn,
              maxWarnTime: warn,
              activeTimer: isPhase2 ? 0.42 : 0.38,
              maxActiveTime: isPhase2 ? 0.42 : 0.38,
              color: "#EF4444",
            });
            setBossTaunt(b, "Беру на прицел!", 1.7);
          }
          b.timer = b.telegraph;
        } else if (b.pattern === "swoop") {
          if (b.attackStep % 2 === 0) {
            b.attackSubKind = "bomb_run";
            b.telegraph = 0.34;
            b.comboCount = isPhase2 ? 4 : 3;
            b.subTimer = 0.06;
            setBossTaunt(b, "Сбрасываю бомбы!", 1.7);
          } else {
            b.attackSubKind = "swoop_dive";
            b.telegraph = isPhase2 ? 0.8 : 0.84;
            b.swoopStartX = b.x;
            const rawTargetX = b.x < act.worldWidth * 0.5 ? maxX - 44 : minX + 44;
            const snappedMid = snapXToArenaGround(
              world,
              rawTargetX + b.w / 2,
              groundY,
              Math.ceil(b.w / 2) + 8
            );
            b.swoopTargetX = clamp(snappedMid - b.w / 2, minX + 12, maxX - 12);
            b.swoopProgress = 0;
            b.dir = b.swoopTargetX >= b.swoopStartX ? 1 : -1;
            setBossTaunt(b, "Пикирую вниз!", 1.7);
          }
          b.timer = b.telegraph;
        } else {
          // laser (Storm Boss)
          if (b.attackStep % 2 === 0) {
            if (isPhase2 && !b.shieldActive && b.attackStep >= 2) {
              b.shieldActive = true;
              b.shieldFlash = 0.35;
              spawnRing(world, bCx, bCy, 56, "#22D3EE", 0.3);
            }
            b.attackSubKind = "laser_columns";
            const warn = isPhase2 ? 0.84 : 0.88;
            b.telegraph = warn;
            spawnSafeColumnPattern(
              world,
              "ceiling_laser",
              isPhase2 ? 4 : 3,
              42,
              warn,
              0.44,
              "#22D3EE"
            );
            setBossTaunt(b, "Лазерный шторм!", 1.7);
          } else {
            b.attackSubKind = "energy_waves";
            const warn = 0.82;
            b.telegraph = warn;
            b.comboCount = isPhase2 ? 1 : 0;
            b.subTimer = 0.22;
            const waveOffset = Math.round(b.w * 0.5 + 14);
            spawnBossShockwavePair(
              world,
              bCx,
              groundY,
              isPhase2 ? 250 : 215,
              warn,
              "#22D3EE",
              waveOffset
            );
            setBossTaunt(b, "Энерго-волна!", 1.7);
          }
          b.timer = b.telegraph;
        }
      }
    } else if (b.state === "telegraph") {
      if (b.pattern === "swoop") {
        const targetHoverY = hoverY + Math.sin(b.hoverPhase * 1.4) * 5;
        b.y += (targetHoverY - b.y) * Math.min(1, dt * 8);
        b.vy = 0;
      } else if (b.attackSubKind === "aimed_laser") {
        const activeBeam = world.bossHazards.find((h) => h.kind === "aimed_laser");
        if (activeBeam && activeBeam.targetY !== undefined) {
          const desiredY = clamp(activeBeam.targetY - b.h * 0.5, 112, b.baseY);
          b.y += (desiredY - b.y) * Math.min(1, dt * 11);
          b.vy = 0;
        }
      } else if (b.attackSubKind !== "charge_ram") {
        b.dir = toPlayer >= 0 ? 1 : -1;
      }

      if (b.timer <= 0) {
        b.state = "attack";
        b.telegraph = 0;

        if (b.pattern === "hop") {
          if (b.attackSubKind === "hop_slam") {
            b.vy = isPhase2 ? -515 : -475;
            b.vx = b.dir * clamp(absDist * 1.05, 130, 265) * speedMul;
            b.timer = 1.35;
          } else {
            // ceiling_lasers firing now
            b.vy = -260;
            b.vx = 0;
            b.timer = 0.46;
          }
        } else if (b.pattern === "charge") {
          if (b.attackSubKind === "charge_ram") {
            b.vx = b.dir * (isPhase2 ? 440 : 380);
            b.timer = 3.2;
          } else {
            // floor_geysers erupting now
            b.vx = 0;
            b.timer = 0.52;
          }
        } else if (b.pattern === "shoot") {
          if (b.attackSubKind === "aimed_laser") {
            b.vx = 0;
            b.timer = isPhase2 ? 0.44 : 0.4;
          } else {
            // Fan volley (3 shots in Phase 1, 4 shots in Phase 2)
            const aimX = toPlayer >= 0 ? 1 : -1;
            const angles = isPhase2 ? [-0.36, -0.12, 0.12, 0.36] : [-0.28, 0, 0.28];
            const spd = isPhase2 ? 270 : 240;
            for (const ang of angles) {
              world.projectiles.push({
                x: bCx + aimX * 14,
                y: b.y + b.h * 0.48,
                vx: aimX * Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 9,
                fromPlayer: false,
                ttl: 2.6,
              });
            }
            world.sfxEvents.push("shoot");
            b.attackStep += 1;
            b.state = "recover";
            b.timer = isPhase2 ? 0.62 : 0.78;
          }
        } else if (b.pattern === "swoop") {
          if (b.attackSubKind === "bomb_run") {
            b.vx = b.dir * (isPhase2 ? 245 : 195);
            b.timer = isPhase2 ? 1.85 : 1.45;
          } else {
            b.swoopProgress = 0;
            b.timer = isPhase2 ? 0.82 : 0.95;
          }
        } else {
          // laser
          b.vx = 0;
          b.timer = b.attackSubKind === "energy_waves" ? (isPhase2 ? 1.18 : 0.56) : 0.48;
        }
      }
    } else if (b.state === "attack") {
      if (b.pattern === "hop") {
        if (b.attackSubKind === "hop_slam") {
          b.x = clamp(b.x + b.vx * dt, minX, maxX);
          b.vy += 1060 * dt;
          b.y += b.vy * dt;
          if (b.y >= b.baseY) {
            b.y = b.baseY;
            b.vy = 0;
            b.vx = 0;
            world.shakeTime = Math.max(world.shakeTime, 0.16);
            spawnParticles(world, bCx, groundY, "#F59E0B", 10, 165);
            spawnBossShockwavePair(
              world,
              bCx,
              groundY,
              isPhase2 ? 245 : 210,
              0,
              "#F59E0B",
              Math.round(b.w * 0.5 + 4)
            );
            b.comboCount -= 1;
            if (b.comboCount > 0) {
              b.dir = toPlayer >= 0 ? 1 : -1;
              b.vy = -495;
              b.vx = b.dir * clamp(absDist * 1.05, 130, 265) * speedMul;
            } else {
              b.attackStep += 1;
              b.state = "recover";
              b.timer = isPhase2 ? 0.55 : 0.72;
            }
          }
        } else if (b.timer <= 0) {
          b.attackStep += 1;
          enterBossStun(
            world,
            b,
            isPhase2 ? 1.25 : 1.35,
            "Ой, голова кружится!"
          );
        }
      } else if (b.pattern === "charge") {
        if (b.attackSubKind === "charge_ram") {
          const nextBx = b.x + b.vx * dt;
          if (b.y >= b.baseY - 2 && !hasGroundAt(clamp(nextBx, minX, maxX) + b.w / 2)) {
            b.vy = -340;
          }
          b.x = nextBx;
          const hitWall = b.x <= minX || b.x >= maxX;
          const timedOutOnGround =
            b.timer <= 0 && hasGroundAt(clamp(b.x, minX, maxX) + b.w / 2, 0);
          if (hitWall || timedOutOnGround) {
            b.x = clamp(b.x, minX, maxX);
            if (hitWall) {
              b.x = clamp(b.x - b.dir * 14, minX + 4, maxX - 4);
            }
            world.shakeTime = Math.max(world.shakeTime, 0.24);
            spawnParticles(world, b.x + b.w / 2, bCy, "#FACC15", 14, 210);
            spawnRing(world, b.x + b.w / 2, bCy, 48, "#FF5A36", 0.28);
            world.sfxEvents.push("stomp");
            b.attackStep += 1;
            enterBossStun(
              world,
              b,
              isPhase2 ? 1.75 : 1.8,
              hitWall ? "Ой, стена крепкая!" : "Уф, выдохся!"
            );
          }
        } else if (b.timer <= 0) {
          b.attackStep += 1;
          b.state = "recover";
          b.timer = 0.6;
        }
      } else if (b.pattern === "shoot") {
        if (b.attackSubKind === "aimed_laser") {
          const activeBeam = world.bossHazards.find((h) => h.kind === "aimed_laser");
          if (activeBeam && activeBeam.targetY !== undefined) {
            b.y = clamp(activeBeam.targetY - b.h * 0.5, 112, b.baseY);
            b.vy = 0;
          }
        }
        if (b.timer <= 0) {
          b.attackStep += 1;
          enterBossStun(
            world,
            b,
            isPhase2 ? 1.45 : 1.25,
            "Перезарядка..."
          );
        }
      } else if (b.pattern === "swoop") {
        if (b.attackSubKind === "bomb_run") {
          const targetHoverY = hoverY + Math.sin(b.hoverPhase) * 8;
          b.y += (targetHoverY - b.y) * Math.min(1, dt * 6);
          b.vy = 0;
          b.x += b.vx * dt;
          if (b.x <= minX + 32) {
            b.x = minX + 32;
            b.dir = 1;
            b.vx = Math.abs(b.vx);
          } else if (b.x >= maxX - 32) {
            b.x = maxX - 32;
            b.dir = -1;
            b.vx = -Math.abs(b.vx);
          }
          b.subTimer -= dt;
          if (b.subTimer <= 0 && b.comboCount > 0) {
            b.comboCount -= 1;
            b.subTimer = isPhase2 ? 0.38 : 0.42;
            const rawDropX = clamp(b.x + b.w / 2 + b.vx * 0.14, 72, act.worldWidth - 72);
            const dropX = snapXToArenaGround(world, rawDropX, groundY, 26);
            const dropStartY = b.y + b.h * 0.85;
            const warn = isPhase2 ? 0.82 : 0.86;
            bossHazardSeq += 1;
            world.bossHazards.push({
              id: `bh-${bossHazardSeq}`,
              kind: "energy_bomb",
              x: dropX - 13,
              y: dropStartY,
              startY: dropStartY,
              w: 26,
              h: 26,
              targetX: dropX,
              targetY: groundY,
              warnTimer: warn,
              maxWarnTime: warn,
              activeTimer: 0.26,
              maxActiveTime: 0.26,
              color: "#F97316",
              exploded: false,
            });
            world.sfxEvents.push("shoot");
          }
          if (b.comboCount <= 0 && b.timer <= 0) {
            b.attackStep += 1;
            b.state = "recover";
            b.timer = isPhase2 ? 0.46 : 0.56;
          }
        } else {
          // swoop_dive
          const diveDuration = isPhase2 ? 0.82 : 0.95;
          b.swoopProgress = Math.min(1, b.swoopProgress + dt / diveDuration);
          b.x = clamp(
            b.swoopStartX + (b.swoopTargetX - b.swoopStartX) * b.swoopProgress,
            minX,
            maxX
          );
          const drop =
            b.swoopProgress < 0.65
              ? Math.sin((b.swoopProgress / 0.65) * (Math.PI / 2))
              : 1 - ((b.swoopProgress - 0.65) / 0.35) * 0.04;
          b.y = hoverY + (b.baseY - 8 - hoverY) * drop;
          b.vy = 0;
          if (b.swoopProgress >= 1) {
            b.attackStep += 1;
            b.y = b.baseY - 12;
            enterBossStun(
              world,
              b,
              isPhase2 ? 1.55 : 1.6,
              "Ой, перегрев!"
            );
          }
        }
      } else {
        // laser (Storm Boss)
        if (b.attackSubKind === "energy_waves" && b.comboCount > 0) {
          b.subTimer -= dt;
          if (b.subTimer <= 0) {
            b.comboCount -= 1;
            const waveOffset = Math.round(b.w * 0.5 + 14);
            spawnBossShockwavePair(world, bCx, groundY, 255, 0.8, "#38BDF8", waveOffset);
          }
        }
        if (b.timer <= 0) {
          b.attackStep += 1;
          if (b.attackSubKind === "energy_waves" && (isPhase2 || b.attackStep % 4 === 2)) {
            enterBossStun(
              world,
              b,
              isPhase2 ? 1.7 : 1.45,
              isPhase2 ? "Перегрев! Щит упал!" : "Ой, перегрев!"
            );
          } else {
            b.state = "recover";
            b.timer = isPhase2 ? 0.5 : 0.62;
          }
        }
      }
    } else {
      // recover
      if (b.pattern === "swoop") {
        const targetHoverY = hoverY + Math.sin(b.hoverPhase) * 6;
        b.y += (targetHoverY - b.y) * Math.min(1, dt * 6);
        b.vy = 0;
      } else if (b.y < b.baseY) {
        b.vy += 1060 * dt;
        b.y = Math.min(b.baseY, b.y + b.vy * dt);
        if (b.y >= b.baseY) b.vy = 0;
      }
      if (b.timer <= 0) {
        b.state = "chase";
        b.timer = isPhase2 ? 0.55 : 0.78;
      }
    }

    // Apply gravity for grounded bosses (swoop boss flies freely; shoot holds hover during aimed_laser)
    if (
      b.pattern !== "swoop" &&
      b.attackSubKind !== "aimed_laser" &&
      (b.state !== "attack" || b.attackSubKind !== "hop_slam")
    ) {
      if (b.y < b.baseY || b.vy < 0) {
        b.vy += 1060 * dt;
        b.y = Math.min(b.baseY, b.y + b.vy * dt);
        if (b.y >= b.baseY) b.vy = 0;
      }
    }

    // Player vs Boss interaction (Stomp = 1 HP, Air-Dive = crit 2 HP + breaks shield, Dash on Stunned = 1 HP)
    if (
      rectsOverlap(
        player.x + 2,
        player.y + 2,
        player.w - 4,
        player.h - 4,
        b.x + 4,
        b.y + 4,
        b.w - 8,
        b.h - 8
      )
    ) {
      const refBossY = Math.max(b.y, prevBossY);
      const stompedBoss =
        (player.vy > 0 && prevBottom <= refBossY + b.h * 0.52) ||
        (player.diving && prevBottom <= refBossY + b.h * 0.72);
      if (stompedBoss) {
        const fromDive = player.diving;
        player.diving = false;
        applyBossDamage(world, b, fromDive ? "air_dive" : "stomp");
        player.y = Math.min(player.y, b.y - player.h + 2);
        player.vy = -game.jumpPower * (fromDive ? 1.04 : 0.94);
        player.airJumpsUsed = 0;
        player.invulnTime = Math.max(player.invulnTime, 0.34);
      } else if (player.dashTime > 0 && b.stunTimer > 0) {
        const landed = applyBossDamage(world, b, "dash_stun");
        if (landed) {
          player.dashTime = 0;
          player.invulnTime = Math.max(player.invulnTime, 0.45);
          const pushDir = pCx < bCx ? -1 : 1;
          player.vx = pushDir * game.speed * 0.9;
          player.vy = -game.jumpPower * 0.48;
        }
      } else if (b.stunTimer > 0) {
        // Stunned boss is safe to bump; nudge hero gently out so kids aren't punished during stun window
        const pushDir = pCx < bCx ? -1 : 1;
        player.vx = pushDir * game.speed * 0.55;
      } else {
        damagePlayer(world);
      }
    }
  }

  // 8b. Update Telegraphed Boss Special Attacks (bossHazards)
  let playedHazardShootSfx = false;
  let playedHazardStompSfx = false;
  for (let i = world.bossHazards.length - 1; i >= 0; i -= 1) {
    const hz = world.bossHazards[i]!;
    if (hz.kind === "shockwave") {
      if (hz.warnTimer > 0) {
        hz.warnTimer = Math.max(0, hz.warnTimer - dt);
        if (hz.warnTimer <= 0 && !playedHazardShootSfx) {
          playedHazardShootSfx = true;
          world.sfxEvents.push("shoot");
        }
        continue;
      }
      hz.x += (hz.vx ?? 0) * dt;
      hz.activeTimer -= dt;
      if (
        rectsOverlap(
          player.x + 5,
          player.y + 4,
          player.w - 10,
          player.h - 4,
          hz.x + 3,
          hz.y + 4,
          Math.max(8, hz.w - 6),
          Math.max(8, hz.h - 4)
        )
      ) {
        damagePlayer(world);
      }
      if (hz.activeTimer <= 0 || hz.x + hz.w < -16 || hz.x > act.worldWidth + 16) {
        world.bossHazards.splice(i, 1);
      }
    } else if (hz.kind === "energy_bomb") {
      const tx = hz.targetX ?? hz.x + hz.w / 2;
      const ty = hz.targetY ?? act.worldHeight - 60;
      if (hz.warnTimer > 0) {
        hz.warnTimer = Math.max(0, hz.warnTimer - dt);
        const progress = 1 - hz.warnTimer / Math.max(0.01, hz.maxWarnTime);
        const startY = hz.startY ?? 120;
        hz.y = startY + (ty - hz.h / 2 - startY) * (progress * progress);
        if (hz.warnTimer <= 0) {
          hz.exploded = true;
          hz.y = ty - hz.h;
          world.shakeTime = Math.max(world.shakeTime, 0.11);
          if (!playedHazardStompSfx) {
            playedHazardStompSfx = true;
            world.sfxEvents.push("stomp");
          }
          spawnRing(world, tx, ty, 44, hz.color, 0.26);
          spawnParticles(world, tx, ty - 10, hz.color, 10, 175);
        }
      } else {
        hz.activeTimer -= dt;
        if (
          hz.activeTimer > 0.05 &&
          rectsOverlap(
            player.x + 4,
            player.y + 4,
            player.w - 8,
            player.h - 4,
            tx - 24,
            ty - 38,
            48,
            38
          )
        ) {
          damagePlayer(world);
        }
        if (hz.activeTimer <= 0) {
          world.bossHazards.splice(i, 1);
        }
      }
    } else {
      // ceiling_laser, floor_geyser, aimed_laser
      if (hz.warnTimer > 0) {
        hz.warnTimer = Math.max(0, hz.warnTimer - dt);
        if (hz.warnTimer <= 0) {
          world.shakeTime = Math.max(world.shakeTime, 0.12);
          if (!playedHazardShootSfx) {
            playedHazardShootSfx = true;
            world.sfxEvents.push("shoot");
          }
          const sparkX = hz.x + hz.w / 2;
          const sparkY = hz.targetY ?? hz.y + hz.h;
          spawnParticles(world, sparkX, sparkY - 6, hz.color, 8, 165);
        }
      } else {
        hz.activeTimer -= dt;
        if (
          rectsOverlap(
            player.x + 5,
            player.y + 5,
            player.w - 10,
            player.h - 8,
            hz.x + 5,
            hz.y + 4,
            Math.max(8, hz.w - 10),
            Math.max(8, hz.h - 8)
          )
        ) {
          damagePlayer(world);
        }
        if (hz.activeTimer <= 0) {
          world.bossHazards.splice(i, 1);
        }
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
      // Break crates or stop player shots against thick solid walls/pillars
      const hitCrate = world.platforms.find(
        (p) =>
          !p.broken &&
          p.kind === "breakable" &&
          rectsOverlap(pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2, p.curX, p.curY, p.w, p.h)
      );
      if (hitCrate) {
        shatterCrate(world, hitCrate);
        remove = true;
      } else {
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
          applyBossDamage(world, b, "shoot");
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

  // 10. Goal portal check (unlocked when no living/dying boss and all keys collected; boss arenas auto-complete on boss death)
  const goalLocked =
    Boolean(world.boss && (world.boss.alive || world.boss.dying)) ||
    world.keys.some((k) => !k.collected);
  if (
    !(act.archetype === "boss" && world.boss !== null) &&
    !goalLocked &&
    rectsOverlap(player.x, player.y, player.w, player.h, act.goal.x - 16, act.goal.y - 8, 52, 62)
  ) {
    world.score += 300;
    spawnParticles(world, act.goal.x + 12, act.goal.y + 20, "#00A896", 18, 220);
    if (world.actIndex + 1 >= game.acts.length) {
      world.status = "victory";
      world.sfxEvents.push("win");
      spawnVictoryConfetti(world);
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
