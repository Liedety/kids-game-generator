import {
  createFreeStageState,
  expandCustomSpriteHalf,
  FREE_FIXED_DT,
  FREE_PULSE_RADIUS,
  FREE_TILE_SIZE,
  getFreeTile,
  normalizeCustomSpriteHalf,
  normalizeFreeCustomSpriteHalf,
  resolveVisualStyle,
  stepFreeStage,
  type FreeEntityRuntime,
  type FreeHeroAction,
  type FreeStageDef,
  type FreeStageState,
  type GameDefinition,
} from "@kids-game/shared";
import {
  renderLevelTransition16Bit,
  startLevelReveal,
  startLevelTransition,
  stepLevelTransition,
  type LevelTransitionState,
} from "./levelTransition.ts";
import { deriveVisualPalette, shadeHex, type VisualPalette } from "./paletteShade.ts";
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
  HERO_HEAD_Y_OFFSET,
  HERO_MATRICES,
  ITEM_MATRICES,
  renderHeroWithGear16Bit,
} from "./pixelSprites.ts";
import type { RetroSfxKind } from "./retroAudio.ts";
import {
  renderStoryIntroCard16Bit,
  stepStoryIntroCard,
} from "./storyIntroCard.ts";
import { renderVictoryScreen16Bit } from "./victoryScreen.ts";

export const FREE_VIEW_W = 160;
export const FREE_VIEW_H = 120;
export const FREE_RENDER_SCALE = 4;
const RENDER_W = 320;
const RENDER_H = 240;
const HUD_H = 24;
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
  hitstopT: number;
  shakeT: number;
  shakeMag: number;
  hudBounceT: number;
  muzzleT: number;
  stageLost: boolean;
  stageLostElapsed: number;
  loseText: string;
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
    aLabel: heroAction === "shoot" ? "ОГОНЬ" : "ИМПУЛЬС",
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
    hitstopT: 0,
    shakeT: 0,
    shakeMag: 0,
    hudBounceT: 0,
    muzzleT: 0,
    stageLost: false,
    stageLostElapsed: 0,
    loseText: "",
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
  state.dashGhosts = [];
  state.hitstopT = 0;
  state.shakeT = 0;
  state.muzzleT = 0;
  state.stageLost = false;
  state.stageLostElapsed = 0;
  state.loseText = "";
  state.toastText = "";
  state.toastT = 0;
  startLevelReveal(state);
}

function mapLoseReason(reason: FreeStageState["loseReason"]): string {
  if (reason === "timer_out") return "ВРЕМЯ ВЫШЛО!";
  if (reason === "caught") return "ТЕБЯ ПОЙМАЛИ!";
  return "КОНЧИЛИСЬ СЕРДЦА!";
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

export function stepFreeGame(
  state: FreeGameSimState,
  def: GameDefinition,
  input: FreeGameInput,
  rawDt: number
): RetroSfxKind[] {
  const dt = Math.max(0, Math.min(0.05, rawDt));
  state.animTime += dt;
  if (state.toastT > 0) state.toastT = Math.max(0, state.toastT - dt);
  if (state.shakeT > 0) state.shakeT = Math.max(0, state.shakeT - dt);
  if (state.hudBounceT > 0) state.hudBounceT = Math.max(0, state.hudBounceT - dt);
  if (state.muzzleT > 0) state.muzzleT = Math.max(0, state.muzzleT - dt);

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
    state.dashGhosts = [];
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

    if (events.pulseFired) {
      pushSfx("switch");
      emitSparkBurst16Bit(state.particles, hx, hy, "#FFE066", "#7DD3FC", 8);
    }

    if (events.collected > 0) {
      pushSfx("coin");
      state.score += events.collected * 25;
      state.totalCollected += events.collected;
      state.hudBounceT = 0.15;
      emitStarBurst16Bit(state.particles, hx, hy, "#FFE066", 5);
    }

    if (events.defeated > 0) {
      pushSfx("stomp");
      state.score += events.defeated * 40;
      state.totalDefeated += events.defeated;
      state.hitstopT = 0.035;
      emitSparkBurst16Bit(state.particles, hx, hy, "#FF8A3D", "#FFF9E6", 7);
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
      state.loseText = mapLoseReason(state.stageState.loseReason);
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

function renderTopDownTiles(
  ctx: CanvasRenderingContext2D,
  stageState: FreeStageState,
  vp: VisualPalette,
  offX: number,
  offY: number,
  nowMs: number
): void {
  const stage = stageState.stage;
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
        // 3/4 shaded top-down wall
        ctx.fillStyle = vp.platBodyDark;
        ctx.fillRect(sx, sy, FREE_TILE_SIZE, FREE_TILE_SIZE);
        ctx.fillStyle = vp.platTopLight;
        ctx.fillRect(sx + 1, sy + 1, FREE_TILE_SIZE - 2, 7);
        ctx.fillStyle = vp.platOutline;
        ctx.fillRect(sx, sy + 8, FREE_TILE_SIZE, 2);
        ctx.fillStyle = "rgba(0,0,0,0.24)";
        ctx.fillRect(sx + 1, sy + FREE_TILE_SIZE - 3, FREE_TILE_SIZE - 2, 2);
        continue;
      }

      if (ch === "~") {
        // Water / hazard pit
        ctx.fillStyle = stage.biome === "lava" ? "#9A3412" : "#1D4ED8";
        ctx.fillRect(sx, sy, FREE_TILE_SIZE, FREE_TILE_SIZE);
        ctx.fillStyle = stage.biome === "lava" ? "#FB923C" : "#60A5FA";
        const waveOff = (tx + waterFrame) % 2 === 0 ? 2 : 5;
        ctx.fillRect(sx + waveOff, sy + 4, 6, 2);
        ctx.fillRect(sx + (10 - waveOff), sy + 11, 5, 2);
        continue;
      }

      // Walkable floor base
      const checker = (tx + ty) % 2 === 0;
      ctx.fillStyle = checker ? vp.skyMid : shadeHex(vp.skyMid, -10);
      ctx.fillRect(sx, sy, FREE_TILE_SIZE, FREE_TILE_SIZE);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(sx + 2, sy + 2, 2, 2);

      // 2px drop shadow below walls
      if (getFreeTile(stage, tx, ty - 1) === "#") {
        ctx.fillStyle = "rgba(10, 14, 22, 0.32)";
        ctx.fillRect(sx, sy, FREE_TILE_SIZE, 2);
      }

      if (ch === "=") {
        // Plank bridge
        ctx.fillStyle = "#6B4423";
        ctx.fillRect(sx, sy + 1, FREE_TILE_SIZE, FREE_TILE_SIZE - 2);
        ctx.fillStyle = "#9C6635";
        ctx.fillRect(sx + 1, sy + 2, FREE_TILE_SIZE - 2, 4);
        ctx.fillRect(sx + 1, sy + 8, FREE_TILE_SIZE - 2, 4);
        ctx.fillStyle = "#3F2612";
        ctx.fillRect(sx, sy + 6, FREE_TILE_SIZE, 2);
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
  if (win.type === "defeat_n") {
    const cur =
      win.target !== undefined
        ? (stageState.defeatedByEntityId[win.target] ?? 0)
        : stageState.defeatedCount;
    return `ЦЕЛИ ${cur}/${win.n ?? 1}`;
  }
  if (win.type === "survive_seconds") {
    const left = Math.max(0, (win.seconds ?? 20) - stageState.elapsed);
    return `ДЕРЖИСЬ ${formatTimerClock(left)}`;
  }
  return stageState.exitLocked ? "ВЫХОД ЗАКРЫТ" : "К ВЫХОДУ!";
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

  const stageState = state.stageState;
  const stage = stageState.stage;
  const vp = resolveStagePalette(def, stage);

  ctx.fillStyle = "#0C1218";
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Single ctx.save/restore pair on 640x480 canvas scaling logical 320x240 world
  if (s >= 2 && typeof ctx.save === "function") {
    ctx.save();
    ctx.scale(scaleX / 2, scaleY / 2);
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

  // 5. Y-sorted entities + hero (scale: 1 -> 12x12 px inside 16x16 tiles, squash = 1)
  type DrawItem =
    | { kind: "hero"; ySort: number }
    | { kind: "ent"; ent: FreeEntityRuntime; ySort: number };
  const drawList: DrawItem[] = [{ kind: "hero", ySort: hero.y + hero.h }];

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
    if (item.kind === "hero") {
      const hx = Math.round(offX + hero.x - 1);
      const hy = Math.round(offY + hero.y - 2);
      if (hy + 12 >= HUD_H && hy < RENDER_H) {
        // Contact shadow
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(hx + 2, hy + 11, 8, 2);

        const invulnBlink =
          hero.invulnTimer > 0 && Math.floor(nowMs / 75) % 2 === 0;
        renderHeroWithGear16Bit(ctx, heroMatrix, hx, hy, {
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

        // Subtle 2px facing / aim pip
        const pipX = Math.round(heroCenterSx + hero.facingX * 9);
        const pipY = Math.round(heroCenterSy + hero.facingY * 9);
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
    const ex = Math.round(offX + ent.x - 1);
    const ey = Math.round(offY + ent.y - 2 + bobY);
    if (ey + 12 < HUD_H || ey > RENDER_H) continue;

    if (isItem) {
      renderPixelGlow16Bit(ctx, ex + 6, ey + 6, 8, vp.accentLight, 0.16);
    }

    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(ex + 2, ey + 11 - bobY, 8, 2);

    const matrix = resolveEntityMatrix(ent, def);
    const stunnedFlash = ent.stunTimer > 0 && Math.floor(nowMs / 90) % 2 === 0;
    const fleeingTint = stageState.enemiesFleeTimer > 0 && ent.role === "enemy";

    drawPixelSprite16Bit(ctx, matrix, ex, ey, {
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
      const orbitX = Math.round(ex + 6 + Math.cos(nowMs * 0.012) * 5);
      const orbitY = Math.round(ey - 1 + Math.sin(nowMs * 0.012) * 2);
      ctx.fillStyle = "#FFE066";
      ctx.fillRect(orbitX, orbitY, 2, 2);
    }

    if (ent.role === "enemy" && ent.maxHp > 1 && ent.hp < ent.maxHp) {
      const barW = 10;
      const fillW = Math.max(1, Math.round((ent.hp / ent.maxHp) * barW));
      ctx.fillStyle = "#121820";
      ctx.fillRect(ex + 1, ey - 4, barW, 2);
      ctx.fillStyle = "#EF4444";
      ctx.fillRect(ex + 1, ey - 4, fillW, 2);
    }
  }

  // 6. Projectiles with 2px fading trail
  for (let i = 0; i < stageState.projectiles.length; i += 1) {
    const p = stageState.projectiles[i];
    const px = Math.round(offX + p.x);
    const py = Math.round(offY + p.y);
    if (py < HUD_H || py >= RENDER_H) continue;

    const pLen = Math.hypot(p.vx, p.vy) || 1;
    const tx1 = Math.round(px - (p.vx / pLen) * 3);
    const ty1 = Math.round(py - (p.vy / pLen) * 3);
    ctx.fillStyle = p.fromHero ? "rgba(255, 224, 102, 0.45)" : "rgba(239, 68, 68, 0.45)";
    ctx.fillRect(tx1 - 1, ty1 - 1, 2, 2);

    ctx.fillStyle = "#121820";
    ctx.fillRect(px - 2, py - 2, 5, 5);
    ctx.fillStyle = p.fromHero ? "#FFE066" : "#FF5A5F";
    ctx.fillRect(px - 1, py - 1, 3, 3);
  }

  // 7. Offscreen unlocked exit indicator arrow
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

  // 8. Shared 16-bit particles
  renderParticles16Bit(ctx, state.particles, Math.round(state.camX), Math.round(state.camY) - HUD_H, 1);

  if (s >= 2 && typeof ctx.restore === "function") {
    ctx.restore();
  }

  // 9. Native 640x480 Top HUD Bar
  const hudPxH = Math.round(HUD_H * (scaleY / 2));
  ctx.fillStyle = "rgba(10, 16, 20, 0.92)";
  ctx.fillRect(0, 0, canvasW, hudPxH);
  ctx.fillStyle = vp.accentDark;
  ctx.fillRect(0, hudPxH - 2, canvasW, 2);

  const hudBounceY = state.hudBounceT > 0 ? -Math.round(1.5 * s) : 0;
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(5.4 * s)}px ${FONT_STACK}`;

  // Left: stage index + pixel hearts
  ctx.textAlign = "left";
  ctx.fillStyle = "#F7F4E8";
  ctx.fillText(`ЭТАП ${state.stageIndex + 1}/${state.totalStages}`, 5 * scaleX, 6 * scaleY);

  if (stageState.hasHpZeroLose) {
    for (let h = 0; h < hero.maxHp; h += 1) {
      const hx = Math.round((46 + h * 7) * scaleX);
      const hy = Math.round(4.2 * scaleY);
      const sz = Math.max(4, Math.round(3.8 * s));
      ctx.fillStyle = h < hero.hp ? "#EF4444" : "#334155";
      ctx.fillRect(hx, hy, sz, sz);
    }
  } else if (stageState.hasCaughtLose) {
    ctx.fillStyle = "#FBBF24";
    ctx.fillText("ОСТОРОЖНО", 44 * scaleX, 6 * scaleY);
  }

  // Center: objective progress
  ctx.textAlign = "center";
  ctx.fillStyle = "#FFE066";
  ctx.fillText(
    formatObjectiveHudText(stageState),
    86 * scaleX,
    6 * scaleY + hudBounceY
  );

  // Right: timer (if active) & score
  ctx.textAlign = "right";
  if (stageState.timeLimitSec !== undefined) {
    const left = Math.max(
      0,
      stageState.timeLimitSec - (stageState.elapsed + stageState.timePenaltySec)
    );
    ctx.fillStyle = left <= 10 ? "#FF5A5F" : "#7DD3FC";
    ctx.fillText(formatTimerClock(left), 130 * scaleX, 6 * scaleY);
  }
  ctx.fillStyle = "#F7F4E8";
  ctx.fillText(`ОЧК ${state.score}`, 155 * scaleX, 6 * scaleY + hudBounceY);

  // Toast banner
  if (state.toastT > 0 && state.toastText && !state.won && !state.stageLost && !state.introCardActive) {
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(10, 16, 20, 0.88)";
    ctx.fillRect(42 * scaleX, 15 * scaleY, 76 * scaleX, 10 * scaleY);
    ctx.strokeStyle = vp.accent;
    ctx.lineWidth = Math.max(1, s);
    ctx.strokeRect(42 * scaleX, 15 * scaleY, 76 * scaleX, 10 * scaleY);
    ctx.fillStyle = vp.accentLight;
    ctx.fillText(state.toastText, 80 * scaleX, 20 * scaleY);
  }

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // 10. Stage transition / iris wipe
  if (
    state.levelTransitionT > 0 ||
    (state.levelRevealT ?? 0) > 0 ||
    (state.levelBannerT ?? 0) > 0
  ) {
    const nodes = getFreeStages(def).map((st) => ({ name: st.name, hasBoss: false }));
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
    ctx.fillStyle = "rgba(8, 12, 18, 0.72)";
    ctx.fillRect(0, 0, canvasW, canvasH);

    const boxX = 24 * scaleX;
    const boxY = 38 * scaleY;
    const boxW = 112 * scaleX;
    const boxH = 44 * scaleY;
    ctx.fillStyle = "#0B1218";
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = Math.max(2, s);
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FF8A80";
    ctx.font = `700 ${Math.round(7.5 * s)}px ${FONT_STACK}`;
    ctx.fillText(state.loseText || "ПОПРОБУЙ ЕЩЁ!", 80 * scaleX, 54 * scaleY);

    ctx.fillStyle = "#F7F4E8";
    ctx.font = `700 ${Math.round(5.4 * s)}px ${FONT_STACK}`;
    ctx.fillText("A / ЗАНОВО — ЕЩЁ РАЗ", 80 * scaleX, 70 * scaleY);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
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
