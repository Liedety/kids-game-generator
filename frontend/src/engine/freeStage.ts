import {
  createFreeStageState,
  ENEMY_SPRITES,
  expandCustomSpriteHalf,
  FREE_FIXED_DT,
  FREE_PULSE_RADIUS,
  FREE_SLASH_DURATION,
  FREE_TILE_SIZE,
  getFreeTile,
  normalizeCustomSpriteHalf,
  normalizeFreeCustomSpriteHalf,
  resolveVisualStyle,
  stepFreeStage,
  type EnemySpriteId,
  type FreeCrateRuntime,
  type FreeEntityRuntime,
  type FreeHeroAction,
  type FreePickupRuntime,
  type FreePowerUpType,
  type FreeStageDef,
  type FreeStageState,
  type GameDefinition,
} from "@kids-game/shared";
import {
  createDeathEffect,
  renderDeathEffects16Bit,
  stepDeathEffects,
  type DeathEffect,
} from "./deathEffects.ts";
import {
  renderLevelTransition16Bit,
  startLevelReveal,
  startLevelTransition,
  stepLevelTransition,
  type LevelTransitionState,
} from "./levelTransition.ts";
import { deriveVisualPalette, type VisualPalette } from "./paletteShade.ts";
import {
  createParticlePool,
  emitDustBurst16Bit,
  emitGoalLockBurst16Bit,
  emitSparkBurst16Bit,
  emitStarBurst16Bit,
  renderParticles16Bit,
  stepParticles16Bit,
  type PixelParticle,
} from "./pixelParticles16Bit.ts";
import { renderPixelGlow16Bit } from "./pixelRenderer16Bit.ts";
import {
  detectMatrixHeadRow,
  drawPixelSprite16Bit,
  ENEMY_MATRICES,
  getBossMatrix24,
  HERO_HEAD_Y_OFFSET,
  HERO_MATRICES,
  ITEM_MATRICES,
  POWERUP_MATRICES,
  renderHeroWithGear16Bit,
} from "./pixelSprites.ts";
import type { RetroSfxKind } from "./retroAudio.ts";
import {
  renderStoryIntroCard16Bit,
  stepStoryIntroCard,
} from "./storyIntroCard.ts";
import {
  pickGameOverCopy,
  renderGameOverScreen16Bit,
} from "./gameOverScreen.ts";
import {
  renderTopDownFloor16Bit,
  renderTopDownWall16Bit,
  resolveTopDownWallTheme,
} from "./topDownTiles16Bit.ts";
import { renderVictoryScreen16Bit } from "./victoryScreen.ts";

export const FREE_VIEW_W = 160;
export const FREE_VIEW_H = 120;
export const FREE_RENDER_SCALE = 4;
const RENDER_W = 256;
const RENDER_H = 192;
const HUD_H = 20;
const PLAY_H = RENDER_H - HUD_H;
const FONT_STACK = "'JetBrains Mono', 'Press Start 2P', monospace";

export interface FreeGameInput {
  dx: number;
  dy: number;
  actionA: boolean;
  actionB: boolean;
  resetPressed?: boolean;
}

export interface FreeDashGhost {
  x: number;
  y: number;
  flipX: boolean;
  ttl: number;
}

export interface FreeFloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

export interface FreeGameSimState extends LevelTransitionState {
  stageIndex: number;
  totalStages: number;
  stageState: FreeStageState;
  dtAccum: number;
  camX: number;
  camY: number;
  score: number;
  totalCollected: number;
  totalDefeated: number;
  totalElapsed: number;
  animTime: number;
  particles: PixelParticle[];
  deathEffects: DeathEffect[];
  floatingPopups: FreeFloatingPopup[];
  objectiveBannerT: number;
  objectiveBannerText: string;
  bossGhostHp: number;
  bossVictoryDelayT: number;
  hitstopT: number;
  shakeT: number;
  shakeMag: number;
  hudBounceT: number;
  muzzleT: number;
  stageLost: boolean;
  stageLostElapsed: number;
  stageAttempts: number;
  loseReason?: FreeStageState["loseReason"];
  loseText: string;
  loseSubtitle: string;
  won: boolean;
  winElapsed: number;
  introCardActive: boolean;
  introCardElapsed: number;
  toastText: string;
  toastT: number;
  walkDist: number;
  walkFrame: 0 | 1;
  dashGhosts: FreeDashGhost[];
}

export function resolveFreeControlsLabel(def: GameDefinition): {
  aLabel: string;
  bLabel: string;
} {
  const heroAction: FreeHeroAction =
    def.free?.heroAction ?? def.freeBlueprint?.hero.freeAction ?? "pulse";
  return {
    aLabel:
      heroAction === "shoot"
        ? "ОГОНЬ"
        : heroAction === "slash"
          ? "УДАР"
          : "ИМПУЛЬС",
    bLabel: "РЫВОК",
  };
}

function getFallbackStage(): FreeStageDef {
  return {
    name: "Этап 1",
    biome: "forest",
    weather: "none",
    layout: "arena",
    width: 16,
    height: 12,
    tiles: [
      "################",
      "#..............#",
      "#..S...........#",
      "#..............#",
      "#..............#",
      "#..............#",
      "#..............#",
      "#..............#",
      "#..............#",
      "#............E.#",
      "#..............#",
      "################",
    ],
    spawn: { x: 3, y: 2 },
    exit: { x: 13, y: 9, locked: false },
    instances: [],
    win: { type: "reach_exit" },
    lose: [{ type: "hp_zero" }],
    triggers: [],
    difficulty: 1,
    seed: 101,
  };
}

function getFreeStages(def: GameDefinition): FreeStageDef[] {
  const stages = def.free?.stages;
  if (stages && stages.length > 0) {
    return stages;
  }
  return [getFallbackStage()];
}

function getStageHeroAction(def: GameDefinition): FreeHeroAction {
  return def.free?.heroAction ?? def.freeBlueprint?.hero.freeAction ?? "pulse";
}

function computeTargetCamera(stageState: FreeStageState): { x: number; y: number } {
  const worldW = stageState.stage.width * FREE_TILE_SIZE;
  const worldH = stageState.stage.height * FREE_TILE_SIZE;
  const heroCx = stageState.hero.x + stageState.hero.w / 2;
  const heroCy = stageState.hero.y + stageState.hero.h / 2;

  const camX =
    worldW <= RENDER_W
      ? -(RENDER_W - worldW) / 2
      : Math.max(0, Math.min(worldW - RENDER_W, heroCx - RENDER_W / 2));

  const camY =
    worldH <= PLAY_H
      ? -(PLAY_H - worldH) / 2
      : Math.max(0, Math.min(worldH - PLAY_H, heroCy - PLAY_H / 2));

  return { x: camX, y: camY };
}

function formatStageStartBanner(stage: FreeStageDef): string {
  const win = stage.win;
  switch (win.type) {
    case "collect_n":
      return `ЦЕЛЬ: СОБРАТЬ ${win.n ?? 1}`;
    case "deliver_n":
      return `ЦЕЛЬ: ДОСТАВИТЬ ${win.n ?? 1} НА БАЗУ`;
    case "defeat_n":
      return `ЦЕЛЬ: ОСТАНОВИТЬ ${win.n ?? 1}`;
    case "defeat_boss":
      return `ЦЕЛЬ: ПОБЕДИТЬ БОССА!`;
    case "survive_seconds":
      return `ЦЕЛЬ: ПРОДЕРЖАТЬСЯ ${win.seconds ?? 20} С`;
    case "reach_exit":
      return "ЦЕЛЬ: ДОЙТИ ДО ВЫХОДА";
  }
}

export function createFreeGameState(
  def: GameDefinition,
  stageIndex = 0,
  opts?: { showIntroCard?: boolean }
): FreeGameSimState {
  const stages = getFreeStages(def);
  const safeIdx = Math.max(0, Math.min(stages.length - 1, stageIndex));
  const stage = stages[safeIdx];
  const heroAction = getStageHeroAction(def);

  const stageState = createFreeStageState(stage, stage.seed, {
    heroAction,
    heroSpeed: def.hero.speed,
  });
  const cam = computeTargetCamera(stageState);

  const state: FreeGameSimState = {
    stageIndex: safeIdx,
    totalStages: stages.length,
    levelIndex: safeIdx,
    totalLevels: stages.length,
    levelTransitionT: 0,
    levelRevealT: 0,
    levelBannerT: 0,
    stageState,
    dtAccum: 0,
    camX: cam.x,
    camY: cam.y,
    score: 0,
    totalCollected: 0,
    totalDefeated: 0,
    totalElapsed: 0,
    animTime: 0,
    particles: createParticlePool(),
    deathEffects: [],
    floatingPopups: [],
    objectiveBannerT: 2.4,
    objectiveBannerText: formatStageStartBanner(stage),
    bossGhostHp: stageState.boss?.hp ?? 0,
    bossVictoryDelayT: 0,
    hitstopT: 0,
    shakeT: 0,
    shakeMag: 0,
    hudBounceT: 0,
    muzzleT: 0,
    stageLost: false,
    stageLostElapsed: 0,
    stageAttempts: 1,
    loseText: "",
    loseSubtitle: "",
    won: false,
    winElapsed: 0,
    introCardActive: Boolean(opts?.showIntroCard && def.introLine),
    introCardElapsed: 0,
    toastText: "",
    toastT: 0,
    walkDist: 0,
    walkFrame: 0,
    dashGhosts: [],
  };
  startLevelReveal(state);
  return state;
}

export function restartCurrentFreeStage(
  state: FreeGameSimState,
  def: GameDefinition
): void {
  const stages = getFreeStages(def);
  const stage = stages[Math.max(0, Math.min(stages.length - 1, state.stageIndex))];
  const heroAction = getStageHeroAction(def);
  state.stageState = createFreeStageState(stage, stage.seed, {
    heroAction,
    heroSpeed: def.hero.speed,
  });
  const cam = computeTargetCamera(state.stageState);
  state.camX = cam.x;
  state.camY = cam.y;
  state.dtAccum = 0;
  state.particles = createParticlePool();
  state.deathEffects = [];
  state.floatingPopups = [];
  state.objectiveBannerT = 2.4;
  state.objectiveBannerText = formatStageStartBanner(stage);
  state.bossGhostHp = state.stageState.boss?.hp ?? 0;
  state.bossVictoryDelayT = 0;
  state.dashGhosts = [];
  state.hitstopT = 0;
  state.shakeT = 0;
  state.muzzleT = 0;
  state.stageLost = false;
  state.stageLostElapsed = 0;
  state.stageAttempts += 1;
  state.loseReason = undefined;
  state.loseText = "";
  state.loseSubtitle = "";
  state.toastText = "";
  state.toastT = 0;
  startLevelReveal(state);
}

function mapTriggerToast(thenKind: string): string {
  switch (thenKind) {
    case "open_exit":
      return "ВЫХОД ОТКРЫТ!";
    case "enemies_flee":
      return "ВРАГИ УБЕГАЮТ!";
    case "speed_up":
      return "УСКОРЕНИЕ!";
    case "spawn":
      return "НОВЫЕ ВРАГИ!";
    default:
      return "СОБЫТИЕ!";
  }
}

function pushFloatingPopup(
  state: FreeGameSimState,
  x: number,
  y: number,
  text: string,
  color = "#FFE066",
  duration = 0.85
): void {
  if (state.floatingPopups.length >= 16) {
    state.floatingPopups.shift();
  }
  state.floatingPopups.push({ x, y, text, color, age: 0, duration });
}

function asEnemySpriteId(sprite: string): EnemySpriteId {
  return (ENEMY_SPRITES as readonly string[]).includes(sprite)
    ? (sprite as EnemySpriteId)
    : "slime";
}

function mapPlateToast(effect: string): string {
  switch (effect) {
    case "open_exit":
      return "ВЫХОД ОТКРЫТ!";
    case "enemies_flee":
      return "ВРАГИ УБЕГАЮТ!";
    case "speed_up":
      return "УСКОРЕНИЕ!";
    case "spawn_bonus":
      return "СЕКРЕТНЫЙ БОНУС!";
    default:
      return "ПЛИТА НАЖАТА!";
  }
}

export function stepFreeGame(
  state: FreeGameSimState,
  def: GameDefinition,
  input: FreeGameInput,
  rawDt: number
): RetroSfxKind[] {
  const dt = Math.max(0, Math.min(0.05, rawDt));
  state.animTime += dt;
  if (state.toastT > 0) state.toastT = Math.max(0, state.toastT - dt);
  if (state.objectiveBannerT > 0) state.objectiveBannerT = Math.max(0, state.objectiveBannerT - dt);
  if (state.shakeT > 0) state.shakeT = Math.max(0, state.shakeT - dt);
  if (state.hudBounceT > 0) state.hudBounceT = Math.max(0, state.hudBounceT - dt);
  if (state.muzzleT > 0) state.muzzleT = Math.max(0, state.muzzleT - dt);

  if (state.stageState.boss) {
    const targetHp = state.stageState.boss.hp;
    if (state.bossGhostHp > targetHp) {
      state.bossGhostHp = Math.max(targetHp, state.bossGhostHp - dt * 2.8);
    } else if (state.bossGhostHp < targetHp) {
      state.bossGhostHp = targetHp;
    }
  }

  if (state.floatingPopups.length > 0) {
    const nextPopups: FreeFloatingPopup[] = [];
    for (let i = 0; i < state.floatingPopups.length; i += 1) {
      const p = state.floatingPopups[i];
      p.age += dt;
      if (p.age < p.duration) {
        nextPopups.push(p);
      }
    }
    state.floatingPopups = nextPopups;
  }

  state.deathEffects = stepDeathEffects(state.deathEffects, dt);

  if (state.dashGhosts.length > 0) {
    const nextGhosts: FreeDashGhost[] = [];
    for (let i = 0; i < state.dashGhosts.length; i += 1) {
      const g = state.dashGhosts[i];
      const nextTtl = g.ttl - dt;
      if (nextTtl > 0) {
        g.ttl = nextTtl;
        nextGhosts.push(g);
      }
    }
    state.dashGhosts = nextGhosts;
  }

  stepParticles16Bit(state.particles, dt);

  if (state.introCardActive) {
    const anyInput =
      Math.abs(input.dx) > 0.1 ||
      Math.abs(input.dy) > 0.1 ||
      input.actionA ||
      input.actionB;
    stepStoryIntroCard(state, dt, anyInput);
    return [];
  }

  if (state.won) {
    state.winElapsed += dt;
    return [];
  }

  if (state.bossVictoryDelayT > 0) {
    state.bossVictoryDelayT = Math.max(0, state.bossVictoryDelayT - dt);
    if (state.bossVictoryDelayT <= 0) {
      state.score += 100;
      if (state.stageIndex + 1 < state.totalStages) {
        startLevelTransition(state);
        return ["levelClear"];
      }
      state.won = true;
      state.winElapsed = 0;
      return ["win"];
    }
    return [];
  }

  if (state.stageLost) {
    state.stageLostElapsed += dt;
    if (
      input.resetPressed ||
      (state.stageLostElapsed >= 0.45 && (input.actionA || input.actionB))
    ) {
      restartCurrentFreeStage(state, def);
      return ["switch"];
    }
    return [];
  }

  if (input.resetPressed) {
    restartCurrentFreeStage(state, def);
    return ["switch"];
  }

  const trans = stepLevelTransition(state, dt, input.actionA || input.actionB);
  if (trans.shouldLoadNext) {
    const stages = getFreeStages(def);
    state.stageIndex = Math.min(stages.length - 1, state.stageIndex + 1);
    state.levelIndex = state.stageIndex;
    const nextStage = stages[state.stageIndex];
    state.stageState = createFreeStageState(nextStage, nextStage.seed, {
      heroAction: getStageHeroAction(def),
      heroSpeed: def.hero.speed,
    });
    const cam = computeTargetCamera(state.stageState);
    state.camX = cam.x;
    state.camY = cam.y;
    state.dtAccum = 0;
    state.particles = createParticlePool();
    state.deathEffects = [];
    state.floatingPopups = [];
    state.objectiveBannerT = 2.4;
    state.objectiveBannerText = formatStageStartBanner(nextStage);
    state.bossGhostHp = state.stageState.boss?.hp ?? 0;
    state.bossVictoryDelayT = 0;
    state.dashGhosts = [];
    state.stageAttempts = 1;
    state.loseReason = undefined;
    state.loseText = "";
    state.loseSubtitle = "";
    state.toastText = "";
    state.toastT = 0;
    startLevelReveal(state);
  }
  if (trans.active) {
    return [];
  }

  if (state.hitstopT > 0) {
    state.hitstopT = Math.max(0, state.hitstopT - dt);
    return [];
  }

  const sfx: RetroSfxKind[] = [];
  const pushSfx = (kind: RetroSfxKind) => {
    if (!sfx.includes(kind)) sfx.push(kind);
  };

  state.dtAccum += dt;
  let steps = 0;
  const maxSteps = 4;

  while (state.dtAccum >= FREE_FIXED_DT && steps < maxSteps) {
    state.dtAccum -= FREE_FIXED_DT;
    steps += 1;
    state.totalElapsed += FREE_FIXED_DT;

    const prevX = state.stageState.hero.x;
    const prevY = state.stageState.hero.y;
    const events = stepFreeStage(
      state.stageState,
      {
        dx: input.dx,
        dy: input.dy,
        actionA: input.actionA,
        actionB: input.actionB,
      },
      FREE_FIXED_DT
    );

    const movedDist = Math.hypot(
      state.stageState.hero.x - prevX,
      state.stageState.hero.y - prevY
    );
    if (movedDist > 0.05) {
      state.walkDist += movedDist;
      if (state.walkDist >= 7) {
        state.walkDist = 0;
        state.walkFrame = state.walkFrame === 0 ? 1 : 0;
      }
    }

    const hx = state.stageState.hero.x + state.stageState.hero.w / 2;
    const hy = state.stageState.hero.y + state.stageState.hero.h / 2;

    if (state.stageState.hero.dashTimer > 0 && state.stageState.tickCount % 2 === 0) {
      state.dashGhosts.push({
        x: state.stageState.hero.x,
        y: state.stageState.hero.y,
        flipX: state.stageState.hero.facingX < -0.1,
        ttl: 0.14,
      });
    }

    if (events.dashStarted) {
      pushSfx("dash");
      emitDustBurst16Bit(
        state.particles,
        hx,
        state.stageState.hero.y + state.stageState.hero.h,
        "#E4DCC8",
        4,
        -state.stageState.hero.dashDirX
      );
    }

    if (events.shotFired) {
      pushSfx("shoot");
      state.muzzleT = 0.08;
    }

    if (events.slashFired) {
      pushSfx("jump");
      emitSparkBurst16Bit(
        state.particles,
        hx + state.stageState.hero.slashDirX * 10,
        hy + state.stageState.hero.slashDirY * 10,
        "#FFF9E6",
        "#FBBF24",
        4
      );
    }

    if (events.deflectedBullets > 0) {
      pushSfx("switch");
      state.score += 15 * events.deflectedBullets;
      state.hitstopT = Math.max(state.hitstopT, 0.03);
      pushFloatingPopup(state, hx, hy - 8, "ОТРАЗИЛ!", "#7DD3FC");
    }

    if (events.pulseFired) {
      pushSfx("switch");
      emitSparkBurst16Bit(state.particles, hx, hy, "#FFE066", "#7DD3FC", 8);
    }

    if (events.boostTriggered) {
      pushSfx("dash");
      emitDustBurst16Bit(state.particles, hx, hy + 4, "#FFE066", 4, 0);
    }

    for (let ci = 0; ci < events.crateBroken.length; ci += 1) {
      const cb = events.crateBroken[ci];
      pushSfx("stomp");
      emitDustBurst16Bit(state.particles, cb.x, cb.y, "#D9A414", 5, 0);
      emitSparkBurst16Bit(state.particles, cb.x, cb.y, "#FFE066", "#FFF9E6", 4);
      if (cb.drop === "coin") {
        state.score += 20;
        pushFloatingPopup(state, cb.x, cb.y - 6, "+20", "#FFE066");
      }
    }

    for (let pi = 0; pi < events.plateActivated.length; pi += 1) {
      const eff = events.plateActivated[pi];
      pushSfx("key");
      emitGoalLockBurst16Bit(state.particles, hx, hy, "#34D399");
      state.toastText = mapPlateToast(eff);
      state.toastT = 1.9;
    }

    for (let pkIdx = 0; pkIdx < events.pickupTaken.length; pkIdx += 1) {
      const pk = events.pickupTaken[pkIdx];
      pushSfx("powerup");
      state.hudBounceT = 0.15;
      emitStarBurst16Bit(state.particles, pk.x + 5, pk.y + 5, "#7DD3FC", 6);
      const label =
        pk.kind === "shield"
          ? "ЩИТ!"
          : pk.kind === "magnet"
            ? "МАГНИТ!"
            : pk.kind === "speed"
              ? "СКОРОСТЬ!"
              : "+1 HP";
      pushFloatingPopup(state, pk.x + 5, pk.y - 4, label, "#7DD3FC");
    }

    if (events.pickedUpCarry) {
      pushSfx("key");
      pushFloatingPopup(state, hx, hy - 8, "НА БАЗУ!", "#34D399");
    }

    if (events.delivered > 0) {
      pushSfx("coin");
      state.score += events.delivered * 50;
      state.hudBounceT = 0.18;
      emitGoalLockBurst16Bit(state.particles, hx, hy, "#34D399");
      pushFloatingPopup(state, hx, hy - 10, "+50 ДОСТАВЛЕНО!", "#34D399");
    }

    if (events.collected > 0) {
      pushSfx("coin");
      state.score += events.collected * 25;
      state.totalCollected += events.collected;
      state.hudBounceT = 0.15;
      emitStarBurst16Bit(state.particles, hx, hy, "#FFE066", 5);
      pushFloatingPopup(state, hx, hy - 6, `+${events.collected * 25}`, "#FFE066");
    }

    if (events.defeated > 0) {
      pushSfx("stomp");
      state.score += events.defeated * 40;
      state.totalDefeated += events.defeated;
      state.hitstopT = Math.max(state.hitstopT, 0.035);
      emitSparkBurst16Bit(state.particles, hx, hy, "#FF8A3D", "#FFF9E6", 7);
      for (let di = 0; di < events.defeatedList.length; di += 1) {
        const d = events.defeatedList[di];
        state.deathEffects.push(
          createDeathEffect({
            x: d.x,
            y: d.y,
            sprite: asEnemySpriteId(d.sprite),
            kind: "enemy_blast",
            scale: 1,
            primary: "#D9534F",
            primaryLight: "#F28B82",
            primaryDark: "#8F2422",
            accent: "#FFE066",
            outline: "#101418",
            scoreLabel: "+40",
          })
        );
      }
    }

    if (events.bossDamaged && state.stageState.boss) {
      const b = state.stageState.boss;
      pushSfx("bossHit");
      state.hitstopT = Math.max(state.hitstopT, 0.04);
      state.shakeT = Math.max(state.shakeT, 0.14);
      state.shakeMag = Math.max(state.shakeMag, 2);
      emitSparkBurst16Bit(
        state.particles,
        b.x + b.w / 2,
        b.y + b.h / 2,
        "#FFE066",
        "#EF4444",
        6
      );
    }

    if (events.bossDefeated && state.stageState.boss) {
      const b = state.stageState.boss;
      pushSfx("win");
      state.score += 200;
      state.hitstopT = Math.max(state.hitstopT, 0.07);
      state.shakeT = 0.35;
      state.shakeMag = 3;
      state.bossVictoryDelayT = 1.15;
      state.deathEffects.push(
        createDeathEffect({
          x: b.x - 3,
          y: b.y - 3,
          sprite: b.sprite,
          kind: "boss",
          scale: 2,
          primary: "#DC2626",
          primaryLight: "#FCA5A5",
          primaryDark: "#7F1D1D",
          accent: "#FFE066",
          outline: "#101418",
          scoreLabel: "+200",
        })
      );
      pushFloatingPopup(state, b.x + b.w / 2, b.y - 6, "БОСС ПОВЕРЖЕН!", "#FFE066", 1.15);
    }

    if (events.shieldBroken) {
      pushSfx("switch");
      state.shakeT = 0.15;
      state.shakeMag = 2;
      emitSparkBurst16Bit(state.particles, hx, hy, "#38BDF8", "#FFFFFF", 7);
      pushFloatingPopup(state, hx, hy - 8, "ЩИТ СПАС!", "#38BDF8");
    }

    if (events.heroDamaged) {
      pushSfx("hurt");
      state.shakeT = 0.22;
      state.shakeMag = 2.5;
      emitSparkBurst16Bit(state.particles, hx, hy, "#EF4444", "#FBBF24", 6);
    }

    for (const trigIdx of events.triggersFired) {
      pushSfx("key");
      const trig = state.stageState.stage.triggers[trigIdx];
      if (trig) {
        state.toastText = mapTriggerToast(trig.then);
        state.toastT = 2.0;
        if (trig.then === "open_exit") {
          emitGoalLockBurst16Bit(state.particles, hx, hy, "#FFE066");
        }
      }
    }

    if (state.stageState.status === "won") {
      if (events.bossDefeated || state.bossVictoryDelayT > 0) {
        break;
      }
      state.score += 100;
      if (state.stageIndex + 1 < state.totalStages) {
        pushSfx("levelClear");
        startLevelTransition(state);
      } else {
        state.won = true;
        state.winElapsed = 0;
        pushSfx("win");
      }
      break;
    }

    if (state.stageState.status === "lost") {
      state.stageLost = true;
      state.stageLostElapsed = 0;
      const copy = pickGameOverCopy(
        state.stageState.loseReason,
        def.hero.name,
        state.stageState.seed,
        state.stageAttempts
      );
      state.loseReason = state.stageState.loseReason;
      state.loseText = copy.headline;
      state.loseSubtitle = copy.subtitle;
      state.shakeT = 0.28;
      state.shakeMag = 3;
      emitSparkBurst16Bit(state.particles, hx, hy, "#EF4444", "#FBBF24", 8);
      pushSfx("hurt");
      break;
    }
  }

  const targetCam = computeTargetCamera(state.stageState);
  state.camX += (targetCam.x - state.camX) * 0.18;
  state.camY += (targetCam.y - state.camY) * 0.18;

  return sfx;
}

function resolveStagePalette(def: GameDefinition, stage: FreeStageDef): VisualPalette {
  const palette = stage.palette ?? def.palette;
  const style = resolveVisualStyle(stage.biome, stage.visualStyle);
  return deriveVisualPalette(palette, stage.biome, def.hero.color, style);
}

function formatTimerClock(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export interface MatrixVisibleBounds {
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  visW: number;
  visH: number;
}

export interface FreeEntityDrawLayout {
  spriteX: number;
  spriteY: number;
  visualCenterX: number;
  visualCenterY: number;
  shadowX: number;
  shadowY: number;
  shadowW: number;
  topY: number;
  visW: number;
  visH: number;
}

/**
 * Scans a pixel sprite matrix for the tight bounding box of non-empty cells.
 */
export function measureMatrixVisibleBounds(matrix: string[]): MatrixVisibleBounds {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  let minCol = cols;
  let maxCol = -1;
  let minRow = rows;
  let maxRow = -1;

  for (let r = 0; r < rows; r += 1) {
    const line = matrix[r];
    for (let c = 0; c < line.length; c += 1) {
      if (line[c] !== ".") {
        if (c < minCol) minCol = c;
        if (c > maxCol) maxCol = c;
        if (r < minRow) minRow = r;
        if (r > maxRow) maxRow = r;
      }
    }
  }

  if (maxCol < minCol || maxRow < minRow) {
    return {
      minCol: 0,
      maxCol: Math.max(0, cols - 1),
      minRow: 0,
      maxRow: Math.max(0, rows - 1),
      visW: Math.max(1, cols),
      visH: Math.max(1, rows),
    };
  }

  return {
    minCol,
    maxCol,
    minRow,
    maxRow,
    visW: maxCol - minCol + 1,
    visH: maxRow - minRow + 1,
  };
}

/**
 * Centers visible sprite pixels on the hitbox center and clamps against adjacent `~` water/void tiles.
 */
export function computeFreeEntityDrawLayout(
  stage: FreeStageDef,
  x: number,
  y: number,
  w: number,
  h: number,
  matrix: string[],
  offX: number,
  offY: number,
  bobY = 0
): FreeEntityDrawLayout {
  const bounds = measureMatrixVisibleBounds(matrix);
  const centerX = offX + x + w / 2;
  const centerY = offY + y + h / 2;

  let spriteX = Math.round(centerX - (bounds.minCol + bounds.visW / 2));
  let spriteY = Math.round(centerY - (bounds.minRow + bounds.visH / 2) + bobY);

  const tx = Math.floor((x + w / 2) / FREE_TILE_SIZE);
  const ty = Math.floor((y + h / 2) / FREE_TILE_SIZE);

  if (getFreeTile(stage, tx - 1, ty) === "~") {
    const minLeft = Math.round(offX + tx * FREE_TILE_SIZE + 1);
    if (spriteX + bounds.minCol < minLeft) {
      spriteX = minLeft - bounds.minCol;
    }
  }
  if (getFreeTile(stage, tx + 1, ty) === "~") {
    const maxRight = Math.round(offX + (tx + 1) * FREE_TILE_SIZE - 1);
    if (spriteX + bounds.maxCol + 1 > maxRight) {
      spriteX = maxRight - (bounds.maxCol + 1);
    }
  }
  if (getFreeTile(stage, tx, ty - 1) === "~") {
    const minTop = Math.round(offY + ty * FREE_TILE_SIZE + 1);
    if (spriteY + bounds.minRow < minTop) {
      spriteY = minTop - bounds.minRow;
    }
  }
  if (getFreeTile(stage, tx, ty + 1) === "~") {
    const maxBottom = Math.round(offY + (ty + 1) * FREE_TILE_SIZE - 1);
    if (spriteY + bounds.maxRow + 1 > maxBottom) {
      spriteY = maxBottom - (bounds.maxRow + 1);
    }
  }

  const visualCenterX = Math.round(spriteX + bounds.minCol + bounds.visW / 2);
  const visualCenterY = Math.round(spriteY + bounds.minRow + bounds.visH / 2);
  const shadowW = Math.max(6, Math.min(10, bounds.visW));
  const shadowX = Math.round(visualCenterX - shadowW / 2);
  const shadowY = Math.min(
    Math.round(offY + (ty + 1) * FREE_TILE_SIZE - 2),
    Math.round(spriteY - bobY + bounds.maxRow + 1)
  );

  return {
    spriteX,
    spriteY,
    visualCenterX,
    visualCenterY,
    shadowX,
    shadowY,
    shadowW,
    topY: spriteY + bounds.minRow,
    visW: bounds.visW,
    visH: bounds.visH,
  };
}

export function renderTopDownTiles(
  ctx: CanvasRenderingContext2D,
  stageState: FreeStageState,
  vp: VisualPalette,
  offX: number,
  offY: number,
  nowMs: number
): void {
  const stage = stageState.stage;
  const style = resolveVisualStyle(stage.biome, stage.visualStyle);
  const wallTheme = resolveTopDownWallTheme(stage.biome, style);

  const minTx = Math.max(0, Math.floor(-offX / FREE_TILE_SIZE) - 1);
  const maxTx = Math.min(
    stage.width - 1,
    Math.ceil((RENDER_W - offX) / FREE_TILE_SIZE) + 1
  );
  const minTy = Math.max(0, Math.floor((HUD_H - offY) / FREE_TILE_SIZE) - 1);
  const maxTy = Math.min(
    stage.height - 1,
    Math.ceil((RENDER_H - offY) / FREE_TILE_SIZE) + 1
  );

  const waterFrame = Math.floor(nowMs / 320) % 2;

  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      const sx = offX + tx * FREE_TILE_SIZE;
      const sy = offY + ty * FREE_TILE_SIZE;
      if (sy + FREE_TILE_SIZE <= HUD_H || sy >= RENDER_H) continue;

      const ch = getFreeTile(stage, tx, ty);
      if (ch === "#") {
        renderTopDownWall16Bit(ctx, {
          sx,
          sy,
          tileSize: FREE_TILE_SIZE,
          tx,
          ty,
          theme: wallTheme,
          style,
          vp,
          mode: "free",
          neighbors: {
            up: getFreeTile(stage, tx, ty - 1) === "#",
            down: getFreeTile(stage, tx, ty + 1) === "#",
            left: getFreeTile(stage, tx - 1, ty) === "#",
            right: getFreeTile(stage, tx + 1, ty) === "#",
          },
          nowMs,
        });
        continue;
      }

      if (ch === "~") {
        // Biome-themed water / magma / cosmic void / cloud abyss
        if (stage.biome === "space") {
          ctx.fillStyle = "#070B16";
          ctx.fillRect(sx, sy, FREE_TILE_SIZE, FREE_TILE_SIZE);
          const starHash = (tx * 7 + ty * 13) % 5;
          ctx.fillStyle = (starHash + waterFrame) % 2 === 0 ? "#E2E8F0" : "#38BDF8";
          ctx.fillRect(sx + 2 + starHash * 2, sy + 3 + ((tx * 3) % 9), 1, 1);
          if ((tx + ty) % 2 === 0) {
            ctx.fillStyle = "#94A3B8";
            ctx.fillRect(sx + 10, sy + 11, 2, 2);
          }
        } else if (stage.biome === "lava") {
          ctx.fillStyle = "#7C2D12";
          ctx.fillRect(sx, sy, FREE_TILE_SIZE, FREE_TILE_SIZE);
          const waveOff = (tx + waterFrame) % 2 === 0 ? 2 : 5;
          ctx.fillStyle = "#FB923C";
          ctx.fillRect(sx + waveOff, sy + 4, 6, 2);
          ctx.fillStyle = "#FDE047";
          ctx.fillRect(sx + (10 - waveOff), sy + 11, 4, 2);
        } else if (stage.biome === "sky") {
          ctx.fillStyle = "#1E3A5F";
          ctx.fillRect(sx, sy, FREE_TILE_SIZE, FREE_TILE_SIZE);
          const drift = (tx + waterFrame) % 2 === 0 ? 1 : 4;
          ctx.fillStyle = "#BAE6FD";
          ctx.fillRect(sx + drift, sy + 5, 8, 3);
          ctx.fillStyle = "#E0F2FE";
          ctx.fillRect(sx + (8 - drift), sy + 11, 6, 2);
        } else if (stage.biome === "snow") {
          ctx.fillStyle = "#0E4A6F";
          ctx.fillRect(sx, sy, FREE_TILE_SIZE, FREE_TILE_SIZE);
          ctx.fillStyle = "#BAE6FD";
          const floeOff = (tx + waterFrame) % 2 === 0 ? 2 : 4;
          ctx.fillRect(sx + floeOff, sy + 4, 6, 3);
          ctx.fillStyle = "#E0F2FE";
          ctx.fillRect(sx + 8, sy + 11, 5, 2);
        } else {
          ctx.fillStyle = "#154B7E";
          ctx.fillRect(sx, sy, FREE_TILE_SIZE, FREE_TILE_SIZE);
          ctx.fillStyle = "#38BDF8";
          const waveOff = (tx + waterFrame) % 2 === 0 ? 2 : 5;
          ctx.fillRect(sx + waveOff, sy + 4, 6, 2);
          ctx.fillRect(sx + (10 - waveOff), sy + 11, 5, 2);
        }

        // Subtle shoreline edge next to walkable ground
        ctx.fillStyle = "rgba(10, 14, 22, 0.28)";
        if (getFreeTile(stage, tx, ty - 1) === ".") {
          ctx.fillRect(sx, sy, FREE_TILE_SIZE, 1);
        }
        if (getFreeTile(stage, tx - 1, ty) === ".") {
          ctx.fillRect(sx, sy, 1, FREE_TILE_SIZE);
        }
        continue;
      }

      // Organic seamless floor matching wallTheme
      renderTopDownFloor16Bit(ctx, {
        sx,
        sy,
        tileSize: FREE_TILE_SIZE,
        tx,
        ty,
        theme: wallTheme,
        vp,
        mode: "free",
        wallAbove: getFreeTile(stage, tx, ty - 1) === "#",
      });

      if (ch === "=") {
        // Biome-themed bridge
        if (stage.biome === "space") {
          ctx.fillStyle = "#334155";
          ctx.fillRect(sx, sy + 1, FREE_TILE_SIZE, FREE_TILE_SIZE - 2);
          ctx.fillStyle = "#475569";
          ctx.fillRect(sx + 1, sy + 3, FREE_TILE_SIZE - 2, FREE_TILE_SIZE - 6);
          ctx.fillStyle = "#38BDF8";
          ctx.fillRect(sx, sy + 1, FREE_TILE_SIZE, 2);
          ctx.fillRect(sx, sy + FREE_TILE_SIZE - 3, FREE_TILE_SIZE, 2);
        } else if (stage.biome === "lava") {
          ctx.fillStyle = "#1E293B";
          ctx.fillRect(sx, sy + 1, FREE_TILE_SIZE, FREE_TILE_SIZE - 2);
          ctx.fillStyle = "#64748B";
          ctx.fillRect(sx + 1, sy + 2, 4, FREE_TILE_SIZE - 4);
          ctx.fillRect(sx + 7, sy + 2, 4, FREE_TILE_SIZE - 4);
          ctx.fillRect(sx + 12, sy + 2, 3, FREE_TILE_SIZE - 4);
        } else if (stage.biome === "sky") {
          ctx.fillStyle = "#CBD5E1";
          ctx.fillRect(sx, sy + 1, FREE_TILE_SIZE, FREE_TILE_SIZE - 2);
          ctx.fillStyle = "#F8FAFC";
          ctx.fillRect(sx + 1, sy + 3, FREE_TILE_SIZE - 2, FREE_TILE_SIZE - 6);
          ctx.fillStyle = "#F59E0B";
          ctx.fillRect(sx, sy + 1, FREE_TILE_SIZE, 1);
          ctx.fillRect(sx, sy + FREE_TILE_SIZE - 2, FREE_TILE_SIZE, 1);
        } else if (stage.biome === "snow") {
          ctx.fillStyle = "#475569";
          ctx.fillRect(sx, sy + 1, FREE_TILE_SIZE, FREE_TILE_SIZE - 2);
          ctx.fillStyle = "#BAE6FD";
          ctx.fillRect(sx + 1, sy + 2, FREE_TILE_SIZE - 2, 4);
          ctx.fillRect(sx + 1, sy + 8, FREE_TILE_SIZE - 2, 4);
          ctx.fillStyle = "#1E293B";
          ctx.fillRect(sx, sy + 6, FREE_TILE_SIZE, 2);
        } else {
          // Wooden plank bridge
          ctx.fillStyle = "#6B4423";
          ctx.fillRect(sx, sy + 1, FREE_TILE_SIZE, FREE_TILE_SIZE - 2);
          ctx.fillStyle = "#9C6635";
          ctx.fillRect(sx + 1, sy + 2, FREE_TILE_SIZE - 2, 4);
          ctx.fillRect(sx + 1, sy + 8, FREE_TILE_SIZE - 2, 4);
          ctx.fillStyle = "#3F2612";
          ctx.fillRect(sx, sy + 6, FREE_TILE_SIZE, 2);
        }
      } else if (ch === "I") {
        // Shimmering icy floor with diagonal pixel glints
        ctx.fillStyle = "rgba(186, 230, 253, 0.34)";
        ctx.fillRect(sx, sy, FREE_TILE_SIZE, FREE_TILE_SIZE);
        ctx.fillStyle = "rgba(224, 242, 254, 0.72)";
        const glintShift = (Math.floor(nowMs / 360) + tx + ty) % 3;
        ctx.fillRect(sx + 2 + glintShift, sy + 3, 4, 1);
        ctx.fillRect(sx + 3 + glintShift, sy + 4, 4, 1);
        ctx.fillRect(sx + 9, sy + 10, 4, 1);
        ctx.fillRect(sx + 10, sy + 11, 3, 1);
      } else if (ch === "+") {
        // Speed boost pad with animated chevrons
        renderPixelGlow16Bit(ctx, sx + 8, sy + 8, 9, "#38BDF8", 0.22);
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(sx + 1, sy + 1, FREE_TILE_SIZE - 2, FREE_TILE_SIZE - 2);
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(sx + 3, sy + 3, FREE_TILE_SIZE - 6, FREE_TILE_SIZE - 6);
        const chevPulse = Math.floor(nowMs / 160) % 2 === 0;
        ctx.fillStyle = chevPulse ? "#FFE066" : "#38BDF8";
        ctx.fillRect(sx + 6, sy + 4, 4, 2);
        ctx.fillRect(sx + 4, sy + 6, 8, 2);
        ctx.fillRect(sx + 6, sy + 9, 4, 2);
        ctx.fillRect(sx + 4, sy + 11, 8, 2);
      } else if (ch === "P") {
        // Pressure plate (raised amber before step, pressed emerald after)
        const plate = stageState.plates.find((p) => p.tx === tx && p.ty === ty);
        const activated = plate?.activated ?? false;
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(sx + 2, sy + 2, FREE_TILE_SIZE - 4, FREE_TILE_SIZE - 4);
        if (activated) {
          ctx.fillStyle = "#059669";
          ctx.fillRect(sx + 4, sy + 5, FREE_TILE_SIZE - 8, FREE_TILE_SIZE - 8);
          ctx.fillStyle = "#6EE7B7";
          ctx.fillRect(sx + 6, sy + 7, 4, 4);
        } else {
          ctx.fillStyle = "#D97706";
          ctx.fillRect(sx + 3, sy + 3, FREE_TILE_SIZE - 6, FREE_TILE_SIZE - 6);
          ctx.fillStyle = "#FDE047";
          ctx.fillRect(sx + 5, sy + 4, FREE_TILE_SIZE - 10, FREE_TILE_SIZE - 10);
        }
      } else if (ch === "B") {
        // Glowing Delivery Base pad
        renderPixelGlow16Bit(ctx, sx + 8, sy + 8, 10, "#34D399", 0.28);
        const basePulse = Math.floor(nowMs / 240) % 2 === 0;
        ctx.fillStyle = "#064E3B";
        ctx.fillRect(sx + 1, sy + 1, FREE_TILE_SIZE - 2, FREE_TILE_SIZE - 2);
        ctx.fillStyle = basePulse ? "#34D399" : "#10B981";
        ctx.fillRect(sx + 2, sy + 2, 3, 2);
        ctx.fillRect(sx + 11, sy + 2, 3, 2);
        ctx.fillRect(sx + 2, sy + 12, 3, 2);
        ctx.fillRect(sx + 11, sy + 12, 3, 2);
        ctx.fillStyle = "#FFF9E6";
        ctx.fillRect(sx + 6, sy + 6, 4, 4);
      } else if (ch === "E") {
        if (stageState.exitLocked) {
          ctx.fillStyle = "#3E2F29";
          ctx.fillRect(sx + 1, sy + 1, FREE_TILE_SIZE - 2, FREE_TILE_SIZE - 2);
          ctx.fillStyle = "#788591";
          ctx.fillRect(sx + 3, sy + 2, 2, FREE_TILE_SIZE - 4);
          ctx.fillRect(sx + 11, sy + 2, 2, FREE_TILE_SIZE - 4);
          ctx.fillStyle = "#D9A414";
          ctx.fillRect(sx + 6, sy + 6, 4, 5);
        } else {
          renderPixelGlow16Bit(
            ctx,
            sx + FREE_TILE_SIZE / 2,
            sy + FREE_TILE_SIZE / 2,
            10,
            "#FFE066",
            0.25
          );
          const pulse = Math.floor(nowMs / 200) % 2 === 0;
          ctx.fillStyle = pulse ? "#FFE066" : "#34D399";
          ctx.fillRect(sx + 2, sy + 2, FREE_TILE_SIZE - 4, FREE_TILE_SIZE - 4);
          ctx.fillStyle = "#FFF9E6";
          ctx.fillRect(sx + 5, sy + 5, FREE_TILE_SIZE - 10, FREE_TILE_SIZE - 10);
        }
      }
    }
  }
}

function renderTimedHazards(
  ctx: CanvasRenderingContext2D,
  entities: readonly FreeEntityRuntime[],
  offX: number,
  offY: number,
  nowMs: number
): void {
  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (!ent.alive || ent.behavior !== "timed_hazard") continue;
    const sx = Math.round(offX + ent.x);
    const sy = Math.round(offY + ent.y);
    if (sy + 12 < HUD_H || sy > RENDER_H) continue;

    if (ent.hazardPhase === "inactive") {
      ctx.fillStyle = "#2A3441";
      ctx.fillRect(sx - 1, sy - 1, 12, 12);
      ctx.fillStyle = "#475569";
      ctx.fillRect(sx + 2, sy + 2, 6, 6);
    } else if (ent.hazardPhase === "telegraph") {
      const flash = Math.floor(nowMs / 100) % 2 === 0;
      ctx.fillStyle = flash ? "#F59E0B" : "#78350F";
      ctx.fillRect(sx - 1, sy - 1, 12, 12);
      ctx.fillStyle = "#FEF3C7";
      ctx.fillRect(sx + 3, sy + 3, 4, 4);
    } else {
      renderPixelGlow16Bit(ctx, sx + 5, sy + 5, 9, "#EF4444", 0.3);
      ctx.fillStyle = "#DC2626";
      ctx.fillRect(sx - 1, sy - 1, 12, 12);
      ctx.fillStyle = "#FDE047";
      ctx.fillRect(sx + 2, sy + 2, 2, 2);
      ctx.fillRect(sx + 6, sy + 2, 2, 2);
      ctx.fillRect(sx + 4, sy + 6, 2, 2);
    }
  }
}

function resolveEntityMatrix(
  ent: FreeEntityRuntime,
  def: GameDefinition
): string[] {
  if (ent.sprite.startsWith("custom:")) {
    const idx = Number.parseInt(ent.sprite.slice("custom:".length), 10);
    const customList = def.free?.customSprites ?? def.freeBlueprint?.customSprites ?? [];
    const customEntry = Number.isInteger(idx) ? customList[idx] : undefined;
    const valid = customEntry ? normalizeFreeCustomSpriteHalf(customEntry.half) : undefined;
    if (valid) {
      return expandCustomSpriteHalf(valid);
    }
  }
  if (ent.role === "item") {
    return (
      ITEM_MATRICES[ent.sprite as keyof typeof ITEM_MATRICES] ??
      ENEMY_MATRICES[ent.sprite as keyof typeof ENEMY_MATRICES] ??
      ITEM_MATRICES.star
    );
  }
  return (
    ENEMY_MATRICES[ent.sprite as keyof typeof ENEMY_MATRICES] ??
    ITEM_MATRICES[ent.sprite as keyof typeof ITEM_MATRICES] ??
    ENEMY_MATRICES.slime
  );
}

function formatObjectiveHudText(stageState: FreeStageState): string {
  const win = stageState.stage.win;
  if (win.type === "collect_n") {
    const cur =
      win.target !== undefined
        ? (stageState.collectedByEntityId[win.target] ?? 0)
        : stageState.collectedCount;
    return `СБОР ${cur}/${win.n ?? 1}`;
  }
  if (win.type === "deliver_n") {
    if (stageState.hero.carryingEntityId !== null) {
      return "НЕСИ НА БАЗУ!";
    }
    const cur =
      win.target !== undefined
        ? (stageState.deliveredByEntityId[win.target] ?? 0)
        : stageState.deliveredCount;
    return `ДОСТАВКА ${cur}/${win.n ?? 1}`;
  }
  if (win.type === "defeat_n") {
    const cur =
      win.target !== undefined
        ? (stageState.defeatedByEntityId[win.target] ?? 0)
        : stageState.defeatedCount;
    return `ЦЕЛИ ${cur}/${win.n ?? 1}`;
  }
  if (win.type === "defeat_boss") {
    const b = stageState.boss;
    if (!b || !b.alive) return "БОСС ПОВЕРЖЕН!";
    return `БОСС ${b.hp}/${b.maxHp}`;
  }
  if (win.type === "survive_seconds") {
    const left = Math.max(0, (win.seconds ?? 20) - stageState.elapsed);
    return `ДЕРЖИСЬ ${formatTimerClock(left)}`;
  }
  return stageState.exitLocked ? "ВЫХОД ЗАКРЫТ" : "К ВЫХОДУ!";
}

function renderCrate16Bit(
  ctx: CanvasRenderingContext2D,
  crate: FreeCrateRuntime,
  wallTheme: ReturnType<typeof resolveTopDownWallTheme>,
  offX: number,
  offY: number
): void {
  const sx = Math.round(offX + crate.x);
  const sy = Math.round(offY + crate.y);
  if (sy + crate.h < HUD_H || sy > RENDER_H) return;

  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.fillRect(sx + 1, sy + crate.h - 1, crate.w - 2, 2);

  if (wallTheme === "forest_hedge") {
    ctx.fillStyle = "#166534";
    ctx.fillRect(sx, sy + 1, crate.w, crate.h - 1);
    ctx.fillStyle = "#22C55E";
    ctx.fillRect(sx + 1, sy, crate.w - 2, crate.h - 3);
    ctx.fillStyle = "#EF4444";
    ctx.fillRect(sx + 3, sy + 3, 2, 2);
    ctx.fillRect(sx + 7, sy + 5, 2, 2);
  } else if (wallTheme === "metal_hull") {
    ctx.fillStyle = "#334155";
    ctx.fillRect(sx, sy, crate.w, crate.h);
    ctx.fillStyle = "#64748B";
    ctx.fillRect(sx + 1, sy + 1, crate.w - 2, crate.h - 2);
    ctx.fillStyle = "#38BDF8";
    ctx.fillRect(sx + 3, sy + 5, crate.w - 6, 2);
  } else if (wallTheme === "ice_crystal") {
    ctx.fillStyle = "#0284C7";
    ctx.fillRect(sx + 1, sy + 1, crate.w - 2, crate.h - 1);
    ctx.fillStyle = "#7DD3FC";
    ctx.fillRect(sx + 2, sy, crate.w - 4, crate.h - 3);
    ctx.fillStyle = "#F0F9FF";
    ctx.fillRect(sx + 4, sy + 2, 3, 4);
  } else if (wallTheme === "volcanic_rock") {
    ctx.fillStyle = "#44403C";
    ctx.fillRect(sx, sy + 1, crate.w, crate.h - 1);
    ctx.fillStyle = "#78716C";
    ctx.fillRect(sx + 1, sy + 2, crate.w - 2, crate.h - 4);
    ctx.fillStyle = "#F97316";
    ctx.fillRect(sx + 4, sy + 4, 2, 4);
    ctx.fillRect(sx + 6, sy + 6, 2, 2);
  } else {
    ctx.fillStyle = "#5C3A1E";
    ctx.fillRect(sx, sy, crate.w, crate.h);
    ctx.fillStyle = "#9C6635";
    ctx.fillRect(sx + 1, sy + 1, crate.w - 2, crate.h - 2);
    ctx.fillStyle = "#3E2612";
    ctx.fillRect(sx + 1, sy + 5, crate.w - 2, 2);
    ctx.fillStyle = "#D9A414";
    ctx.fillRect(sx + 5, sy + 5, 2, 2);
  }
}

function renderPickup16Bit(
  ctx: CanvasRenderingContext2D,
  pk: FreePickupRuntime,
  offX: number,
  offY: number,
  nowMs: number
): void {
  const bobY = Math.floor(nowMs / 220 + pk.x) % 2 === 0 ? 0 : -1;
  const sx = Math.round(offX + pk.x);
  const sy = Math.round(offY + pk.y + bobY);
  if (sy + 10 < HUD_H || sy > RENDER_H) return;

  const matrix =
    pk.kind === "heart"
      ? ITEM_MATRICES.heart
      : POWERUP_MATRICES[pk.kind] ?? POWERUP_MATRICES.shield;
  const glowColor =
    pk.kind === "shield"
      ? "#38BDF8"
      : pk.kind === "magnet"
        ? "#FBBF24"
        : pk.kind === "speed"
          ? "#34D399"
          : "#EF4444";

  renderPixelGlow16Bit(ctx, sx + 4, sy + 4, 8, glowColor, 0.25);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fillRect(sx + 1, sy - bobY + 8, 7, 2);

  drawPixelSprite16Bit(ctx, matrix, sx, sy, {
    primary: glowColor,
    primaryLight: "#FFFFFF",
    primaryDark: "#1E293B",
    accent: "#FFE066",
    scale: 1,
    squashX: 1,
    squashY: 1,
  });
}

function renderFreeWeather16Bit(
  ctx: CanvasRenderingContext2D,
  weather: FreeStageDef["weather"],
  nowMs: number
): void {
  if (weather === "none") return;
  const t = nowMs * 0.001;
  if (weather === "rain") {
    ctx.fillStyle = "rgba(125, 211, 252, 0.45)";
    for (let i = 0; i < 20; i += 1) {
      const rx = ((i * 53 + Math.floor(t * 90)) % (RENDER_W + 20)) - 10;
      const ry = HUD_H + ((i * 37 + Math.floor(t * 170)) % PLAY_H);
      ctx.fillRect(rx, ry, 1, 5);
    }
  } else if (weather === "snow") {
    ctx.fillStyle = "rgba(241, 245, 249, 0.72)";
    for (let i = 0; i < 18; i += 1) {
      const sx = Math.round((i * 47 + Math.sin(t * 1.4 + i) * 14 + t * 18) % RENDER_W);
      const sy = HUD_H + ((i * 29 + Math.floor(t * 36)) % PLAY_H);
      ctx.fillRect(sx < 0 ? sx + RENDER_W : sx, sy, 2, 2);
    }
  } else if (weather === "embers") {
    for (let i = 0; i < 14; i += 1) {
      const ex = Math.round((i * 59 + Math.sin(t * 2 + i) * 12) % RENDER_W);
      const ey = HUD_H + PLAY_H - ((i * 31 + Math.floor(t * 42)) % PLAY_H);
      ctx.fillStyle = i % 2 === 0 ? "rgba(251, 146, 60, 0.75)" : "rgba(253, 224, 71, 0.75)";
      ctx.fillRect(ex < 0 ? ex + RENDER_W : ex, ey, 2, 2);
    }
  } else if (weather === "stars") {
    for (let i = 0; i < 12; i += 1) {
      const pulse = Math.floor(nowMs / 320 + i) % 3 !== 0;
      if (!pulse) continue;
      const sx = (i * 67 + 19) % RENDER_W;
      const sy = HUD_H + ((i * 41 + 11) % PLAY_H);
      ctx.fillStyle = "rgba(226, 232, 240, 0.48)";
      ctx.fillRect(sx, sy, 1, 1);
    }
  } else if (weather === "clouds") {
    for (let i = 0; i < 8; i += 1) {
      const fx = Math.round((i * 71 + Math.sin(t * 1.1 + i) * 18 + t * 10) % RENDER_W);
      const fy = HUD_H + ((i * 43 + Math.cos(t * 1.3 + i) * 10 + PLAY_H) % PLAY_H);
      ctx.fillStyle = "rgba(253, 224, 71, 0.42)";
      ctx.fillRect(fx < 0 ? fx + RENDER_W : fx, fy, 2, 2);
    }
  }
}

function renderFreeDarknessLightmap(
  ctx: CanvasRenderingContext2D,
  stageState: FreeStageState,
  offX: number,
  offY: number
): void {
  const lights: Array<{ x: number; y: number; r: number }> = [
    {
      x: offX + stageState.hero.x + stageState.hero.w / 2,
      y: offY + stageState.hero.y + stageState.hero.h / 2,
      r: 72,
    },
  ];
  if (stageState.stage.exit) {
    lights.push({
      x: offX + stageState.stage.exit.x * FREE_TILE_SIZE + 8,
      y: offY + stageState.stage.exit.y * FREE_TILE_SIZE + 8,
      r: 44,
    });
  }
  if (stageState.stage.base) {
    lights.push({
      x: offX + stageState.stage.base.x * FREE_TILE_SIZE + 8,
      y: offY + stageState.stage.base.y * FREE_TILE_SIZE + 8,
      r: 46,
    });
  }
  if (stageState.boss && stageState.boss.alive) {
    lights.push({
      x: offX + stageState.boss.x + stageState.boss.w / 2,
      y: offY + stageState.boss.y + stageState.boss.h / 2,
      r: 48,
    });
  }
  for (let i = 0; i < stageState.entities.length; i += 1) {
    const ent = stageState.entities[i];
    if (!ent.alive || ent.collected) continue;
    if (ent.behavior === "collectible" || (ent.behavior === "timed_hazard" && ent.hazardPhase !== "inactive")) {
      lights.push({
        x: offX + ent.x + ent.w / 2,
        y: offY + ent.y + ent.h / 2,
        r: ent.behavior === "timed_hazard" ? 36 : 26,
      });
    }
  }
  for (let i = 0; i < stageState.pickups.length; i += 1) {
    const pk = stageState.pickups[i];
    if (!pk.taken) {
      lights.push({ x: offX + pk.x + 5, y: offY + pk.y + 5, r: 26 });
    }
  }
  for (let i = 0; i < stageState.projectiles.length; i += 1) {
    const pr = stageState.projectiles[i];
    lights.push({ x: offX + pr.x, y: offY + pr.y, r: 22 });
  }

  const cell = 16;
  for (let py = HUD_H; py < RENDER_H; py += cell) {
    const cy = py + cell / 2;
    for (let px = 0; px < RENDER_W; px += cell) {
      const cx = px + cell / 2;
      let maxLit = 0;
      for (let li = 0; li < lights.length; li += 1) {
        const l = lights[li];
        const dist = Math.hypot(cx - l.x, cy - l.y);
        if (dist < l.r) {
          const lit = 1 - dist / l.r;
          if (lit > maxLit) maxLit = lit;
          if (maxLit >= 0.72) break;
        }
      }
      let alpha = 0.78;
      if (maxLit >= 0.65) alpha = 0;
      else if (maxLit >= 0.35) alpha = 0.32;
      else if (maxLit >= 0.12) alpha = 0.56;
      if (alpha > 0) {
        ctx.fillStyle = `rgba(6, 9, 18, ${alpha})`;
        ctx.fillRect(px, py, cell, cell);
      }
    }
  }
}

export function renderFreeFrame(
  ctx: CanvasRenderingContext2D,
  state: FreeGameSimState,
  def: GameDefinition,
  nowMs: number
): void {
  const canvasW = ctx.canvas?.width ?? 640;
  const canvasH = ctx.canvas?.height ?? 480;
  const scaleX = canvasW / FREE_VIEW_W;
  const scaleY = canvasH / FREE_VIEW_H;
  const s = Math.min(scaleX, scaleY);
  const worldScaleX = canvasW / RENDER_W;
  const worldScaleY = canvasH / RENDER_H;

  const stageState = state.stageState;
  const stage = stageState.stage;
  const vp = resolveStagePalette(def, stage);

  ctx.fillStyle = "#0C1218";
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Single ctx.save/restore pair on 640x480 canvas scaling logical 256x192 world (2.5x)
  if (s >= 2 && typeof ctx.save === "function") {
    ctx.save();
    ctx.scale(worldScaleX, worldScaleY);
  }

  const shakeX =
    state.shakeT > 0
      ? Math.round(Math.sin(nowMs * 0.09) * state.shakeMag)
      : 0;
  const shakeY =
    state.shakeT > 0
      ? Math.round(Math.cos(nowMs * 0.11) * state.shakeMag)
      : 0;

  const offX = -Math.round(state.camX) + shakeX;
  const offY = HUD_H - Math.round(state.camY) + shakeY;

  // 1. Tile map (3/4 top-down walls, floor, water, bridges, exit)
  renderTopDownTiles(ctx, stageState, vp, offX, offY, nowMs);

  // 2. Timed floor hazards
  renderTimedHazards(ctx, stageState.entities, offX, offY, nowMs);

  // 3. Expanding pulse ring around hero when active
  const hero = stageState.hero;
  const heroCenterSx = Math.round(offX + hero.x + hero.w / 2);
  const heroCenterSy = Math.round(offY + hero.y + hero.h / 2);
  if (hero.pulseTimer > 0) {
    const progress = 1 - Math.min(1, hero.pulseTimer / 0.25);
    const radius = Math.max(8, Math.round(FREE_PULSE_RADIUS * (0.35 + 0.65 * progress)));
    ctx.fillStyle = vp.accentLight;
    for (let i = 0; i < 16; i += 1) {
      const ang = (Math.PI * 2 * i) / 16;
      const rx = Math.round(heroCenterSx + Math.cos(ang) * radius);
      const ry = Math.round(heroCenterSy + Math.sin(ang) * radius);
      if (ry >= HUD_H && ry < RENDER_H) {
        ctx.fillRect(rx - 1, ry - 1, 3, 3);
      }
    }
  }

  // 4. Dash ghosts
  for (let i = 0; i < state.dashGhosts.length; i += 1) {
    const g = state.dashGhosts[i];
    const gx = Math.round(offX + g.x - 1);
    const gy = Math.round(offY + g.y - 2);
    if (gy + 12 < HUD_H || gy > RENDER_H) continue;
    ctx.fillStyle = "rgba(125, 211, 252, 0.36)";
    ctx.fillRect(gx + 2, gy + 2, 8, 9);
  }

  // 5. Y-sorted entities, crates, pickups, boss, and hero
  const style = resolveVisualStyle(stage.biome, stage.visualStyle);
  const wallTheme = resolveTopDownWallTheme(stage.biome, style);

  type DrawItem =
    | { kind: "hero"; ySort: number }
    | { kind: "ent"; ent: FreeEntityRuntime; ySort: number }
    | { kind: "crate"; crate: FreeCrateRuntime; ySort: number }
    | { kind: "pickup"; pickup: FreePickupRuntime; ySort: number }
    | { kind: "boss"; ySort: number };
  const drawList: DrawItem[] = [{ kind: "hero", ySort: hero.y + hero.h }];

  for (let i = 0; i < stageState.crates.length; i += 1) {
    const crate = stageState.crates[i];
    if (!crate.broken) {
      drawList.push({ kind: "crate", crate, ySort: crate.y + crate.h });
    }
  }
  for (let i = 0; i < stageState.pickups.length; i += 1) {
    const pickup = stageState.pickups[i];
    if (!pickup.taken) {
      drawList.push({ kind: "pickup", pickup, ySort: pickup.y + 10 });
    }
  }
  if (stageState.boss && stageState.boss.alive) {
    drawList.push({ kind: "boss", ySort: stageState.boss.y + stageState.boss.h });
  }
  for (let i = 0; i < stageState.entities.length; i += 1) {
    const ent = stageState.entities[i];
    if (!ent.alive || ent.collected || ent.behavior === "timed_hazard") continue;
    drawList.push({ kind: "ent", ent, ySort: ent.y + ent.h });
  }
  drawList.sort((a, b) => a.ySort - b.ySort);

  const validHeroHalf = normalizeCustomSpriteHalf(def.hero.customSpriteHalf);
  const heroMatrix = validHeroHalf
    ? expandCustomSpriteHalf(validHeroHalf)
    : HERO_MATRICES[def.hero.sprite] ?? HERO_MATRICES.fox;
  const headRowOffset = validHeroHalf
    ? detectMatrixHeadRow(heroMatrix)
    : HERO_HEAD_Y_OFFSET[def.hero.sprite] ?? 1;

  for (let i = 0; i < drawList.length; i += 1) {
    const item = drawList[i];
    if (item.kind === "crate") {
      renderCrate16Bit(ctx, item.crate, wallTheme, offX, offY);
      continue;
    }
    if (item.kind === "pickup") {
      renderPickup16Bit(ctx, item.pickup, offX, offY, nowMs);
      continue;
    }
    if (item.kind === "boss") {
      const boss = stageState.boss;
      if (!boss) continue;
      const boss24 = getBossMatrix24(boss.sprite);
      const bossMatrix = boss24 ?? ENEMY_MATRICES[boss.sprite] ?? ENEMY_MATRICES.golem;
      const bossScale = boss24 ? 1 : 2;
      const bx = Math.round(offX + boss.x + boss.w / 2 - 12);
      const by = Math.round(offY + boss.y + boss.h / 2 - 12);
      if (by + 24 >= HUD_H && by < RENDER_H) {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.fillRect(bx + 3, by + 22, 18, 3);
        const telegraphFlash =
          boss.aiState === "telegraph" && Math.floor(nowMs / 80) % 2 === 0;
        drawPixelSprite16Bit(ctx, bossMatrix, bx, by, {
          primary: "#DC2626",
          primaryLight: "#FCA5A5",
          primaryDark: "#7F1D1D",
          accent: "#FFE066",
          scale: bossScale,
          squashX: 1,
          squashY: 1,
          flashWhite: boss.hitFlashT > 0 || telegraphFlash,
          flipX: boss.dirX < -0.1,
          crown: !boss24,
          spriteId: boss.sprite,
        });
        if (boss.aiState === "telegraph") {
          ctx.fillStyle = "#101418";
          ctx.fillRect(bx + 10, by - 8, 4, 7);
          ctx.fillStyle = "#FBBF24";
          ctx.fillRect(bx + 11, by - 7, 2, 3);
          ctx.fillRect(bx + 11, by - 3, 2, 1);
        }
      }
      continue;
    }
    if (item.kind === "hero") {
      const heroLayout = computeFreeEntityDrawLayout(
        stage,
        hero.x,
        hero.y,
        hero.w,
        hero.h,
        heroMatrix,
        offX,
        offY,
        0
      );
      if (heroLayout.spriteY + heroMatrix.length >= HUD_H && heroLayout.spriteY < RENDER_H) {
        // Shield bubble aura behind hero
        if (hero.shieldActive) {
          renderPixelGlow16Bit(
            ctx,
            heroLayout.visualCenterX,
            heroLayout.visualCenterY,
            10,
            "#38BDF8",
            0.26
          );
          ctx.fillStyle = Math.floor(nowMs / 180) % 2 === 0 ? "#7DD3FC" : "#38BDF8";
          for (let si = 0; si < 8; si += 1) {
            const ang = (Math.PI * 2 * si) / 8 + nowMs * 0.004;
            const rx = Math.round(heroLayout.visualCenterX + Math.cos(ang) * 9);
            const ry = Math.round(heroLayout.visualCenterY + Math.sin(ang) * 9);
            if (ry >= HUD_H && ry < RENDER_H) ctx.fillRect(rx, ry, 2, 2);
          }
        }

        // Magnet sparkles
        if (hero.magnetTimer > 0) {
          ctx.fillStyle = "#FBBF24";
          for (let mi = 0; mi < 4; mi += 1) {
            const ang = (Math.PI * 2 * mi) / 4 - nowMs * 0.006;
            const rx = Math.round(heroLayout.visualCenterX + Math.cos(ang) * 11);
            const ry = Math.round(heroLayout.visualCenterY + Math.sin(ang) * 11);
            if (ry >= HUD_H && ry < RENDER_H) ctx.fillRect(rx, ry, 2, 2);
          }
        }

        // Contact shadow
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(heroLayout.shadowX, heroLayout.shadowY, heroLayout.shadowW, 2);

        const invulnBlink =
          hero.invulnTimer > 0 && Math.floor(nowMs / 75) % 2 === 0;
        renderHeroWithGear16Bit(ctx, heroMatrix, heroLayout.spriteX, heroLayout.spriteY, {
          primary: vp.heroPrimary,
          primaryLight: vp.heroLight,
          primaryDark: vp.heroDark,
          accent: vp.accent,
          hat: def.hero.hat,
          accessory: def.hero.accessory,
          accessoryColor: def.hero.accessoryColor,
          headRowOffset,
          flipX: hero.facingX < -0.1,
          scale: 1,
          squashX: 1,
          squashY: 1,
          grounded: true,
          walkFrame: state.walkFrame,
          alpha: invulnBlink ? 0.45 : 1,
          nowMs,
          spriteId: def.hero.sprite,
        });

        // Carried item floating above hero in deliver_n
        if (hero.carryingSprite) {
          const carryMatrix =
            ITEM_MATRICES[hero.carryingSprite as keyof typeof ITEM_MATRICES] ??
            ITEM_MATRICES.star;
          const bob = Math.floor(nowMs / 200) % 2 === 0 ? 0 : -1;
          const cx = heroLayout.visualCenterX - Math.floor((carryMatrix[0]?.length ?? 8) / 2);
          const cy = heroLayout.topY - 9 + bob;
          if (cy >= HUD_H) {
            drawPixelSprite16Bit(ctx, carryMatrix, cx, cy, {
              primary: vp.accent,
              primaryLight: vp.accentLight,
              primaryDark: vp.accentDark,
              accent: "#FFE066",
              scale: 1,
              squashX: 1,
              squashY: 1,
            });
          }
        }

        // Slash crescent arc in front of hero
        if (hero.slashTimer > 0) {
          const baseAng = Math.atan2(hero.slashDirY, hero.slashDirX);
          const prog = 1 - Math.min(1, hero.slashTimer / FREE_SLASH_DURATION);
          const arcRadius = 15 + prog * 4;
          for (let ai = -3; ai <= 3; ai += 1) {
            const a = baseAng + ai * 0.34;
            const ax = Math.round(heroLayout.visualCenterX + Math.cos(a) * arcRadius);
            const ay = Math.round(heroLayout.visualCenterY + Math.sin(a) * arcRadius);
            if (ay >= HUD_H && ay < RENDER_H) {
              ctx.fillStyle = Math.abs(ai) <= 1 ? "#FFFFFF" : "#FFE066";
              ctx.fillRect(ax - 1, ay - 1, 3, 3);
            }
          }
        }

        // Subtle 2px facing / aim pip
        const pipX = Math.round(heroLayout.visualCenterX + hero.facingX * 9);
        const pipY = Math.round(heroLayout.visualCenterY + hero.facingY * 9);
        if (pipY >= HUD_H && pipY < RENDER_H) {
          ctx.fillStyle = state.muzzleT > 0 ? "#FFF9E6" : vp.accentLight;
          ctx.fillRect(pipX - 1, pipY - 1, 2, 2);
        }
      }
      continue;
    }

    const ent = item.ent;
    const isItem = ent.role === "item" || ent.behavior === "collectible";
    const bobY = isItem ? (Math.floor(nowMs / 240 + ent.x) % 2 === 0 ? 0 : -1) : 0;
    const matrix = resolveEntityMatrix(ent, def);
    const layout = computeFreeEntityDrawLayout(
      stage,
      ent.x,
      ent.y,
      ent.w,
      ent.h,
      matrix,
      offX,
      offY,
      bobY
    );
    if (layout.spriteY + matrix.length < HUD_H || layout.spriteY > RENDER_H) continue;

    if (isItem) {
      const glowRadius = layout.visW <= 8 ? 7 : 8;
      renderPixelGlow16Bit(
        ctx,
        layout.visualCenterX,
        layout.visualCenterY,
        glowRadius,
        vp.accentLight,
        0.16
      );
    }

    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(layout.shadowX, layout.shadowY, layout.shadowW, 2);

    const stunnedFlash = ent.stunTimer > 0 && Math.floor(nowMs / 90) % 2 === 0;
    const fleeingTint = stageState.enemiesFleeTimer > 0 && ent.role === "enemy";

    drawPixelSprite16Bit(ctx, matrix, layout.spriteX, layout.spriteY, {
      primary: isItem
        ? vp.accent
        : fleeingTint
          ? "#60A5FA"
          : "#D9534F",
      primaryLight: isItem ? vp.accentLight : fleeingTint ? "#BFDBFE" : "#F28B82",
      primaryDark: isItem ? vp.accentDark : fleeingTint ? "#2563EB" : "#8F2422",
      accent: "#FFE066",
      scale: 1,
      squashX: 1,
      squashY: 1,
      flashWhite: stunnedFlash,
      flipX: ent.dirX < -0.1,
      spriteId: ent.sprite,
    });

    if (ent.stunTimer > 0) {
      const orbitX = Math.round(layout.visualCenterX + Math.cos(nowMs * 0.012) * 5);
      const orbitY = Math.round(layout.topY - 1 + Math.sin(nowMs * 0.012) * 2);
      ctx.fillStyle = "#FFE066";
      ctx.fillRect(orbitX, orbitY, 2, 2);
    }

    if (ent.role === "enemy" && ent.maxHp > 1 && ent.hp < ent.maxHp) {
      const barW = 10;
      const fillW = Math.max(1, Math.round((ent.hp / ent.maxHp) * barW));
      const barX = Math.round(layout.visualCenterX - barW / 2);
      const barY = layout.topY - 4;
      ctx.fillStyle = "#121820";
      ctx.fillRect(barX, barY, barW, 2);
      ctx.fillStyle = "#EF4444";
      ctx.fillRect(barX, barY, fillW, 2);
    }
  }

  // 6. Projectiles (high-contrast dark outline, radial halo, 3-step comet trail, blazing core)
  const pulseProj = Math.floor(nowMs / 90) % 2 === 0;
  for (let i = 0; i < stageState.projectiles.length; i += 1) {
    const p = stageState.projectiles[i];
    const px = Math.round(offX + p.x);
    const py = Math.round(offY + p.y);
    if (py < HUD_H || py >= RENDER_H) continue;

    const pLen = Math.hypot(p.vx, p.vy) || 1;
    const ux = p.vx / pLen;
    const uy = p.vy / pLen;

    renderPixelGlow16Bit(
      ctx,
      px,
      py,
      p.fromHero ? 8 : 9,
      p.fromHero ? "#FFE066" : "#FF2E63",
      p.fromHero ? 0.36 : 0.44
    );

    const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
    const trailSteps: ReadonlyArray<{ dist: number; size: number; alpha: number; backed: boolean }> = [
      { dist: 3, size: 4, alpha: 0.78, backed: true },
      { dist: 6, size: 3, alpha: 0.56, backed: true },
      { dist: 9, size: 2, alpha: 0.36, backed: false },
    ];
    for (let ti = 0; ti < trailSteps.length; ti += 1) {
      const ts = trailSteps[ti];
      const tx = Math.round(px - ux * ts.dist);
      const ty = Math.round(py - uy * ts.dist);
      if (ty < HUD_H || ty >= RENDER_H) continue;
      const half = Math.floor(ts.size / 2);
      ctx.globalAlpha = prevAlpha * ts.alpha;
      if (ts.backed) {
        ctx.fillStyle = "#090D16";
        ctx.fillRect(tx - half - 1, ty - half - 1, ts.size + 2, ts.size + 2);
      }
      ctx.fillStyle = p.fromHero
        ? ti === 0
          ? "#FFFFFF"
          : "#FFE066"
        : ti === 0
          ? "#FFE066"
          : "#FF2E63";
      ctx.fillRect(tx - half, ty - half, ts.size, ts.size);
    }
    ctx.globalAlpha = prevAlpha;

    if (p.fromHero) {
      ctx.fillStyle = "#090D16";
      ctx.fillRect(px - 3, py - 2, 7, 5);
      ctx.fillRect(px - 2, py - 3, 5, 7);
      ctx.fillStyle = pulseProj ? "#FFF176" : "#FFB300";
      ctx.fillRect(px - 2, py - 1, 5, 3);
      ctx.fillRect(px - 1, py - 2, 3, 5);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(px - 1, py - 1, 3, 3);
    } else {
      ctx.fillStyle = "#090D16";
      ctx.fillRect(px - 4, py - 3, 8, 6);
      ctx.fillRect(px - 3, py - 4, 6, 8);
      ctx.fillStyle = pulseProj ? "#FF2E63" : "#FF9F1C";
      ctx.fillRect(px - 3, py - 2, 6, 4);
      ctx.fillRect(px - 2, py - 3, 4, 6);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
  }

  // 7. Offscreen unlocked exit / delivery base indicator arrow
  if (stage.exit && !stageState.exitLocked) {
    const exScreen = offX + stage.exit.x * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
    const eyScreen = offY + stage.exit.y * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
    if (
      exScreen < 4 ||
      exScreen > RENDER_W - 4 ||
      eyScreen < HUD_H + 4 ||
      eyScreen > RENDER_H - 4
    ) {
      const ix = Math.max(10, Math.min(RENDER_W - 10, Math.round(exScreen)));
      const iy = Math.max(HUD_H + 10, Math.min(RENDER_H - 10, Math.round(eyScreen)));
      const pulse = Math.floor(nowMs / 180) % 2 === 0;
      ctx.fillStyle = "#121820";
      ctx.fillRect(ix - 4, iy - 4, 8, 8);
      ctx.fillStyle = pulse ? "#FFE066" : "#34D399";
      ctx.fillRect(ix - 3, iy - 3, 6, 6);
    }
  }
  if (stage.win.type === "deliver_n" && hero.carryingEntityId !== null) {
    const base = stage.base ?? stage.spawn;
    const bxScreen = offX + base.x * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
    const byScreen = offY + base.y * FREE_TILE_SIZE + FREE_TILE_SIZE / 2;
    if (
      bxScreen < 4 ||
      bxScreen > RENDER_W - 4 ||
      byScreen < HUD_H + 4 ||
      byScreen > RENDER_H - 4
    ) {
      const ix = Math.max(10, Math.min(RENDER_W - 10, Math.round(bxScreen)));
      const iy = Math.max(HUD_H + 10, Math.min(RENDER_H - 10, Math.round(byScreen)));
      const pulse = Math.floor(nowMs / 160) % 2 === 0;
      ctx.fillStyle = "#064E3B";
      ctx.fillRect(ix - 4, iy - 4, 8, 8);
      ctx.fillStyle = pulse ? "#34D399" : "#FFE066";
      ctx.fillRect(ix - 3, iy - 3, 6, 6);
    }
  }

  // 8. Death effects, weather, darkness lantern, floating popups, shared particles
  renderDeathEffects16Bit(
    ctx,
    state.deathEffects,
    Math.round(state.camX),
    Math.round(state.camY) - HUD_H,
    1
  );

  renderFreeWeather16Bit(ctx, stage.weather, nowMs);

  if (stage.lighting === "dark") {
    renderFreeDarknessLightmap(ctx, stageState, offX, offY);
  }

  renderParticles16Bit(ctx, state.particles, Math.round(state.camX), Math.round(state.camY) - HUD_H, 1);

  if (state.floatingPopups.length > 0) {
    const prevAlign = ctx.textAlign;
    ctx.textAlign = "center";
    ctx.font = `700 7px ${FONT_STACK}`;
    for (let pi = 0; pi < state.floatingPopups.length; pi += 1) {
      const fp = state.floatingPopups[pi];
      const p = Math.min(1, fp.age / fp.duration);
      const px = Math.round(offX + fp.x);
      const py = Math.round(offY + fp.y - p * 12);
      if (py < HUD_H + 6 || py > RENDER_H - 4) continue;
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, p - 0.45) / 0.55);
      ctx.fillStyle = "#101418";
      ctx.fillText(fp.text, px + 1, py + 1);
      ctx.fillStyle = fp.color;
      ctx.fillText(fp.text, px, py);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = prevAlign;
  }

  if (s >= 2 && typeof ctx.restore === "function") {
    ctx.restore();
  }

  // 9. Native 640x480 Top HUD Bar
  const hudPxH = Math.round(HUD_H * worldScaleY);
  ctx.fillStyle = "rgba(10, 16, 20, 0.92)";
  ctx.fillRect(0, 0, canvasW, hudPxH);
  ctx.fillStyle = vp.accentDark;
  ctx.fillRect(0, hudPxH - 2, canvasW, 2);

  const hudBounceY = state.hudBounceT > 0 ? -Math.round(1.5 * s) : 0;
  const hudTextY = Math.round(hudPxH * 0.52);
  const hudBoxY = Math.round(hudPxH * 0.34);
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(4.6 * s)}px ${FONT_STACK}`;

  // Left: stage index + pixel hearts + buff badges
  ctx.textAlign = "left";
  ctx.fillStyle = "#F7F4E8";
  ctx.fillText(`ЭТАП ${state.stageIndex + 1}/${state.totalStages}`, 4 * scaleX, hudTextY);

  if (stageState.hasHpZeroLose) {
    for (let h = 0; h < hero.maxHp; h += 1) {
      const hx = Math.round((32 + h * 5.5) * scaleX);
      const sz = Math.max(4, Math.round(3.4 * s));
      ctx.fillStyle = h < hero.hp ? "#EF4444" : "#334155";
      ctx.fillRect(hx, hudBoxY, sz, sz);
    }
  } else if (stageState.hasCaughtLose) {
    ctx.fillStyle = "#FBBF24";
    ctx.fillText("ОСТОРОЖНО", 32 * scaleX, hudTextY);
  }

  if (hero.shieldActive || hero.magnetTimer > 0) {
    let bx = Math.round(50 * scaleX);
    const bsz = Math.max(3, Math.round(2.8 * s));
    if (hero.shieldActive) {
      ctx.fillStyle = "#38BDF8";
      ctx.fillRect(bx, hudBoxY, bsz, bsz);
      bx += Math.round(4.5 * scaleX);
    }
    if (hero.magnetTimer > 0) {
      ctx.fillStyle = "#FBBF24";
      ctx.fillRect(bx, hudBoxY, bsz, bsz);
    }
  }

  // Center: objective progress (clean gap from buff badges & timer)
  ctx.textAlign = "center";
  ctx.fillStyle = "#FFE066";
  ctx.fillText(
    formatObjectiveHudText(stageState),
    (stageState.timeLimitSec !== undefined ? 85 : 92) * scaleX,
    hudTextY + hudBounceY
  );

  // Right: timer (if active) & score
  ctx.textAlign = "right";
  if (stageState.timeLimitSec !== undefined) {
    const left = Math.max(
      0,
      stageState.timeLimitSec - (stageState.elapsed + stageState.timePenaltySec)
    );
    ctx.fillStyle = left <= 10 ? "#FF5A5F" : "#7DD3FC";
    ctx.fillText(formatTimerClock(left), 128 * scaleX, hudTextY);
  }
  ctx.fillStyle = "#F7F4E8";
  ctx.fillText(`ОЧК ${state.score}`, 156 * scaleX, hudTextY + hudBounceY);

  // Toast banner or stage-start objective banner
  const activeBanner =
    state.toastT > 0 && state.toastText
      ? { text: state.toastText, color: vp.accentLight, border: vp.accent }
      : state.objectiveBannerT > 0 && state.objectiveBannerText
        ? { text: state.objectiveBannerText, color: "#FFE066", border: "#334155" }
        : null;
  if (activeBanner && !state.won && !state.stageLost && !state.introCardActive) {
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(10, 16, 20, 0.88)";
    ctx.fillRect(36 * scaleX, 15 * scaleY, 88 * scaleX, 10 * scaleY);
    ctx.strokeStyle = activeBanner.border;
    ctx.lineWidth = Math.max(1, s);
    ctx.strokeRect(36 * scaleX, 15 * scaleY, 88 * scaleX, 10 * scaleY);
    ctx.fillStyle = activeBanner.color;
    ctx.fillText(activeBanner.text, 80 * scaleX, 20 * scaleY);
  }

  // Boss HP Bar at bottom (with catching-up white ghost HP segment)
  if (
    stageState.boss &&
    stageState.boss.alive &&
    !state.won &&
    !state.stageLost &&
    !state.introCardActive
  ) {
    const boss = stageState.boss;
    const barX = Math.round(30 * scaleX);
    const barY = Math.round(110 * scaleY);
    const barW = Math.round(100 * scaleX);
    const barH = Math.round(5.5 * scaleY);
    ctx.textAlign = "center";
    ctx.font = `700 ${Math.round(4.4 * s)}px ${FONT_STACK}`;
    ctx.fillStyle = "#101418";
    ctx.fillText(boss.name, 80 * scaleX + 1, barY - Math.round(3 * scaleY) + 1);
    ctx.fillStyle = "#FCA5A5";
    ctx.fillText(boss.name, 80 * scaleX, barY - Math.round(3 * scaleY));

    ctx.fillStyle = "#0B0F17";
    ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
    ctx.fillStyle = "#27272A";
    ctx.fillRect(barX, barY, barW, barH);
    const ghostFrac = Math.max(0, Math.min(1, state.bossGhostHp / Math.max(1, boss.maxHp)));
    if (ghostFrac > 0) {
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(barX, barY, Math.round(barW * ghostFrac), barH);
    }
    const hpFrac = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    if (hpFrac > 0) {
      ctx.fillStyle = "#EF4444";
      ctx.fillRect(barX, barY, Math.round(barW * hpFrac), barH);
    }
  }

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // 10. Stage transition / iris wipe
  if (
    state.levelTransitionT > 0 ||
    (state.levelRevealT ?? 0) > 0 ||
    (state.levelBannerT ?? 0) > 0
  ) {
    const nodes = getFreeStages(def).map((st) => ({
      name: st.name,
      hasBoss: Boolean(st.boss),
    }));
    renderLevelTransition16Bit(ctx, {
      state,
      nodes,
      heroSprite: def.hero.sprite,
      vp,
      score: state.score,
      won: state.won,
      scaleX,
      scaleY,
      nowMs,
      fontStack: FONT_STACK,
    });
  }

  // 11. Stage lost overlay
  if (state.stageLost && !state.won) {
    const fallbackCopy = pickGameOverCopy(
      state.loseReason,
      def.hero.name,
      stageState.seed,
      state.stageAttempts
    );
    renderGameOverScreen16Bit(ctx, {
      vp,
      hero: def.hero,
      headline: state.loseText || fallbackCopy.headline,
      subtitle: state.loseSubtitle || fallbackCopy.subtitle,
      loseReason: state.loseReason,
      stageIndex: state.stageIndex,
      totalStages: state.totalStages,
      stageName: stage.name,
      attempt: state.stageAttempts,
      score: state.score,
      objectiveText: formatObjectiveHudText(stageState),
      elapsedSec: stageState.elapsed,
      lostElapsedSec: state.stageLostElapsed,
      scaleX,
      scaleY,
      nowMs,
      fontStack: FONT_STACK,
    });
  }

  // 12. Pre-level story intro card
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
      fontStack: FONT_STACK,
    });
  }

  // 13. Final victory screen
  if (state.won) {
    renderVictoryScreen16Bit(ctx, {
      vp,
      hero: def.hero,
      victoryLine: def.victoryLine,
      score: state.score,
      coinsCollected: state.totalCollected + state.totalStages,
      totalCoins: Math.max(1, state.totalCollected + state.totalStages),
      elapsedSec: state.totalElapsed,
      winTimeSec: state.winElapsed,
      scaleX,
      scaleY,
      nowMs,
      fontStack: FONT_STACK,
    });
  }
}
