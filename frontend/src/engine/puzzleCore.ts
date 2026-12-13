import {
  applyPuzzleStep,
  coordKey,
  createInitialPuzzleSnapshot,
  expandCustomSpriteHalf,
  getRoomTile,
  isPuzzleRoomSolved,
  normalizeCustomSpriteHalf,
  resolvePuzzleCrateStyle,
  resolveVisualStyle,
  solvePuzzleRoomBfs,
  type GameDefinition,
  type PuzzleCoord,
  type PuzzleCrateStyle,
  type PuzzleDir,
  type PuzzleRoomDef,
  type PuzzleSimSnapshot,
} from "@kids-game/shared";
import {
  renderPixelIrisWipe16Bit,
  type LevelTransitionState,
} from "./levelTransition.ts";
import { deriveVisualPalette, shadeHex, type VisualPalette } from "./paletteShade.ts";
import {
  createParticlePool,
  emitDustBurst16Bit,
  emitGoalLockBurst16Bit,
  emitSlideTrail16Bit,
  emitUndoTrail16Bit,
  renderParticles16Bit,
  stepParticles16Bit,
  type PixelParticle,
} from "./pixelParticles16Bit.ts";
import { renderPixelGlow16Bit } from "./pixelRenderer16Bit.ts";
import {
  detectMatrixHeadRow,
  drawPixelSprite16Bit,
  HERO_HEAD_Y_OFFSET,
  HERO_MATRICES,
  renderHeroWithGear16Bit,
} from "./pixelSprites.ts";
import type { RetroSfxKind } from "./retroAudio.ts";
import {
  renderStoryIntroCard16Bit,
  stepStoryIntroCard,
} from "./storyIntroCard.ts";
import {
  renderTopDownFloor16Bit,
  renderTopDownWall16Bit,
  resolvePuzzleOuterFrameColor,
  resolveTopDownWallTheme,
} from "./topDownTiles16Bit.ts";
import { renderVictoryScreen16Bit } from "./victoryScreen.ts";

export const PUZZLE_VIEW_W = 160;
export const PUZZLE_VIEW_H = 120;
export const PUZZLE_RENDER_SCALE = 4;
const RENDER_W = 320;
const RENDER_H = 240;
const HUD_H = 24;
const MOVE_ANIM_SEC = 0.12;
const UNDO_ANIM_SEC = 0.08;
export const PUZZLE_CELEBRATE_SEC = 0.22;
export const PUZZLE_IRIS_CLOSE_SEC = 0.4;
export const PUZZLE_TRANSITION_DURATION =
  PUZZLE_CELEBRATE_SEC + PUZZLE_IRIS_CLOSE_SEC;
export const PUZZLE_IRIS_OPEN_SEC = 0.42;
export const PUZZLE_BANNER_SEC = 1.5;

export interface PuzzleInput {
  upPressed: boolean;
  downPressed: boolean;
  leftPressed: boolean;
  rightPressed: boolean;
  hintPressed: boolean;
  undoPressed: boolean;
  resetPressed: boolean;
}

export interface PuzzleSimState extends LevelTransitionState {
  roomIndex: number;
  totalRooms: number;
  px: number;
  py: number;
  facing: PuzzleDir;
  crates: PuzzleCoord[];
  broken: string[];
  keysCollected: string[];
  history: PuzzleSimSnapshot[];
  moves: number;
  totalMoves: number;
  totalParMoves: number;
  hintsUsed: number;
  hintDir: PuzzleDir | null;
  animT: number;
  animDur: number;
  animIsUndo: boolean;
  heroFromX: number;
  heroFromY: number;
  crateAnimIndex: number;
  crateFromX: number;
  crateFromY: number;
  particles: PixelParticle[];
  won: boolean;
  winElapsed: number;
  elapsed: number;
  animTime: number;
  introCardActive: boolean;
  introCardElapsed: number;
  toastText: string;
  toastT: number;
  queuedDir: PuzzleDir | null;
}

export function computePuzzleStars(
  totalMoves: number,
  totalParMoves: number,
  hintsUsed: number
): 1 | 2 | 3 {
  const safePar = Math.max(1, totalParMoves);
  const ratio = totalMoves / safePar;
  if (ratio <= 1.25 && hintsUsed <= 1) return 3;
  if (ratio <= 1.75 || hintsUsed <= 3) return 2;
  return 1;
}

export function getPuzzleRooms(def: GameDefinition): PuzzleRoomDef[] {
  return def.puzzle?.rooms ?? [];
}

function getRoomLayout(room: PuzzleRoomDef): {
  tileSize: number;
  boardW: number;
  boardH: number;
  offsetX: number;
  offsetY: number;
} {
  // Adaptive even tile size: 28x28 for 10x7 (280x196), 24x24 for 12x8 (288x192)
  const tileSize = room.width <= 10 && room.height <= 7 ? 28 : 24;
  const boardW = room.width * tileSize;
  const boardH = room.height * tileSize;
  const offsetX = Math.floor((RENDER_W - boardW) / 2);
  const offsetY = HUD_H + Math.floor((RENDER_H - HUD_H - boardH) / 2);
  return { tileSize, boardW, boardH, offsetX, offsetY };
}

function tileCenterPx(
  room: PuzzleRoomDef,
  tx: number,
  ty: number
): { x: number; y: number } {
  const { tileSize, offsetX, offsetY } = getRoomLayout(room);
  return {
    x: offsetX + tx * tileSize + tileSize / 2,
    y: offsetY + ty * tileSize + tileSize / 2,
  };
}

function loadRoomFields(
  state: PuzzleSimState,
  room: PuzzleRoomDef,
  roomIndex: number
): void {
  const snap = createInitialPuzzleSnapshot(room);
  state.roomIndex = roomIndex;
  state.px = snap.px;
  state.py = snap.py;
  state.facing = "down";
  state.crates = snap.crates;
  state.broken = snap.broken;
  state.keysCollected = snap.keysCollected;
  state.history = [];
  state.moves = 0;
  state.hintDir = null;
  state.animT = 0;
  state.animDur = MOVE_ANIM_SEC;
  state.animIsUndo = false;
  state.heroFromX = snap.px;
  state.heroFromY = snap.py;
  state.crateAnimIndex = -1;
  state.crateFromX = 0;
  state.crateFromY = 0;
  state.queuedDir = null;
  state.particles = createParticlePool();
}

export function createPuzzleState(
  def: GameDefinition,
  roomIndex = 0,
  options?: { showIntroCard?: boolean }
): PuzzleSimState {
  const rooms = getPuzzleRooms(def);
  const idx = Math.max(0, Math.min(Math.max(0, rooms.length - 1), roomIndex));
  const room = rooms[idx];
  const snap = room
    ? createInitialPuzzleSnapshot(room)
    : { px: 1, py: 1, crates: [], broken: [], keysCollected: [] };
  const totalParMoves = rooms.reduce((sum, r) => sum + Math.max(1, r.parMoves), 0);

  return {
    levelIndex: idx,
    totalLevels: rooms.length,
    roomIndex: idx,
    totalRooms: rooms.length,
    px: snap.px,
    py: snap.py,
    facing: "down",
    crates: snap.crates,
    broken: snap.broken,
    keysCollected: snap.keysCollected,
    history: [],
    moves: 0,
    totalMoves: 0,
    totalParMoves,
    hintsUsed: 0,
    hintDir: null,
    animT: 0,
    animDur: MOVE_ANIM_SEC,
    animIsUndo: false,
    heroFromX: snap.px,
    heroFromY: snap.py,
    crateAnimIndex: -1,
    crateFromX: 0,
    crateFromY: 0,
    particles: createParticlePool(),
    won: false,
    winElapsed: 0,
    elapsed: 0,
    animTime: 0,
    introCardActive: Boolean(options?.showIntroCard && def.introLine),
    introCardElapsed: 0,
    toastText: "",
    toastT: 0,
    queuedDir: null,
    levelTransitionT: 0,
    levelRevealT: 0,
    levelBannerT: 0,
  };
}

function getCurrentSnapshot(state: PuzzleSimState): PuzzleSimSnapshot {
  return {
    px: state.px,
    py: state.py,
    crates: state.crates.map((c) => ({ x: c.x, y: c.y })),
    broken: [...state.broken],
    keysCollected: [...state.keysCollected],
  };
}

function readPressedDir(input: PuzzleInput): PuzzleDir | null {
  if (input.upPressed) return "up";
  if (input.downPressed) return "down";
  if (input.leftPressed) return "left";
  if (input.rightPressed) return "right";
  return null;
}

export function stepPuzzle(
  state: PuzzleSimState,
  def: GameDefinition,
  input: PuzzleInput,
  rawDt: number
): RetroSfxKind[] {
  const sfxOut: RetroSfxKind[] = [];
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const rooms = getPuzzleRooms(def);
  const room = rooms[state.roomIndex];
  if (!room) return sfxOut;

  state.animTime += dt;
  state.particles = stepParticles16Bit(state.particles, dt);
  if (state.toastT > 0) state.toastT = Math.max(0, state.toastT - dt);
  if (state.animT > 0) state.animT = Math.max(0, state.animT - dt);

  if (state.won) {
    state.winElapsed += dt;
    return sfxOut;
  }

  const anyInput =
    input.upPressed ||
    input.downPressed ||
    input.leftPressed ||
    input.rightPressed ||
    input.hintPressed ||
    input.undoPressed ||
    input.resetPressed;

  if (state.introCardActive && stepStoryIntroCard(state, dt, anyInput)) {
    return sfxOut;
  }

  if (state.levelTransitionT > 0) {
    state.levelTransitionT = Math.max(0, state.levelTransitionT - dt);
    if (state.levelTransitionT <= 0 && state.roomIndex + 1 < rooms.length) {
      const nextIdx = state.roomIndex + 1;
      state.levelIndex = nextIdx;
      loadRoomFields(state, rooms[nextIdx], nextIdx);
      state.levelRevealT = PUZZLE_IRIS_OPEN_SEC;
      state.levelBannerT = PUZZLE_BANNER_SEC;
    }
    return sfxOut;
  }

  if ((state.levelRevealT ?? 0) > 0) {
    state.levelRevealT = Math.max(0, (state.levelRevealT ?? 0) - dt);
  }
  if ((state.levelBannerT ?? 0) > 0) {
    state.levelBannerT = Math.max(0, (state.levelBannerT ?? 0) - dt);
  }

  state.elapsed += dt;

  // Reset current room
  if (input.resetPressed) {
    loadRoomFields(state, room, state.roomIndex);
    state.toastText = "СБРОС";
    state.toastT = 0.7;
    sfxOut.push("dash");
    return sfxOut;
  }

  // Undo last move (B): 80ms reverse dash + 2-3 grey sparks
  if (input.undoPressed && state.history.length > 0) {
    state.queuedDir = null;
    const prev = state.history.pop()!;
    const fromPx = tileCenterPx(room, state.px, state.py);
    const dirX = Math.sign(prev.px - state.px);
    const dirY = Math.sign(prev.py - state.py);
    state.heroFromX = state.px;
    state.heroFromY = state.py;
    state.crateAnimIndex = -1;
    state.px = prev.px;
    state.py = prev.py;
    state.crates = prev.crates;
    state.broken = prev.broken;
    state.keysCollected = prev.keysCollected;
    state.moves = Math.max(0, state.moves - 1);
    state.totalMoves = Math.max(0, state.totalMoves - 1);
    state.hintDir = null;
    state.animDur = UNDO_ANIM_SEC;
    state.animT = UNDO_ANIM_SEC;
    state.animIsUndo = true;
    emitUndoTrail16Bit(state.particles, fromPx.x, fromPx.y, dirX || 1, dirY);
    sfxOut.push("dash");
    return sfxOut;
  }

  // Hint (A): live BFS from current state (skip re-solve if already cached)
  if (input.hintPressed) {
    if (state.hintDir !== null) {
      state.toastText = "ПОДСКАЗКА";
      state.toastT = 0.9;
      return sfxOut;
    }
    const snap = getCurrentSnapshot(state);
    const solved = solvePuzzleRoomBfs(room, snap);
    state.hintsUsed += 1;
    if (solved.solvable && solved.moves.length > 0) {
      state.hintDir = solved.moves[0];
      state.toastText = "ПОДСКАЗКА";
      state.toastT = 0.9;
      sfxOut.push("powerup");
    } else {
      state.hintDir = null;
      state.toastText = "НАЖМИ ОТМЕНУ";
      state.toastT = 1.2;
      sfxOut.push("hurt");
    }
    return sfxOut;
  }

  const pressedDir = readPressedDir(input);
  if (state.animT > 0.015) {
    if (pressedDir) {
      state.queuedDir = pressedDir;
    }
    return sfxOut;
  }

  const dir = pressedDir ?? state.queuedDir;
  state.queuedDir = null;
  if (!dir) return sfxOut;

  state.facing = dir;
  const before = getCurrentSnapshot(state);
  const res = applyPuzzleStep(room, before, dir);
  if (!res.moved) {
    return sfxOut;
  }

  if (state.history.length >= 200) {
    state.history.shift();
  }
  state.history.push(before);
  state.heroFromX = before.px;
  state.heroFromY = before.py;
  state.px = res.next.px;
  state.py = res.next.py;
  state.crates = res.next.crates;
  state.broken = res.next.broken;
  state.keysCollected = res.next.keysCollected;
  state.moves += 1;
  state.totalMoves += 1;
  state.hintDir = null;
  state.animDur = MOVE_ANIM_SEC;
  state.animT = MOVE_ANIM_SEC;
  state.animIsUndo = false;

  if (res.pushedCrateIndex >= 0) {
    const prevCrate = before.crates[res.pushedCrateIndex];
    const nextCrate = res.next.crates[res.pushedCrateIndex];
    state.crateAnimIndex = res.pushedCrateIndex;
    state.crateFromX = prevCrate.x;
    state.crateFromY = prevCrate.y;
    const prevC = tileCenterPx(room, prevCrate.x, prevCrate.y);
    emitDustBurst16Bit(
      state.particles,
      prevC.x,
      prevC.y + 6,
      "#E4DCC8",
      4,
      Math.sign(prevCrate.x - nextCrate.x)
    );
    if (res.crateSlidSteps > 0) {
      emitSlideTrail16Bit(state.particles, prevC.x, prevC.y, "#C8ECFF");
    }
    if (res.lockedCrateOnTarget) {
      const nextC = tileCenterPx(room, nextCrate.x, nextCrate.y);
      emitGoalLockBurst16Bit(state.particles, nextC.x, nextC.y, "#FFE066", "#7BF1A8");
      sfxOut.push("coin");
    } else {
      sfxOut.push("stomp");
    }
  } else {
    state.crateAnimIndex = -1;
    if (res.slidSteps > 0) {
      const curC = tileCenterPx(room, before.px, before.py);
      emitSlideTrail16Bit(state.particles, curC.x, curC.y, "#C8ECFF");
    }
  }

  if (res.collectedKey) {
    const kc = tileCenterPx(room, res.collectedKey.x, res.collectedKey.y);
    emitGoalLockBurst16Bit(state.particles, kc.x, kc.y, "#F2C94C", "#FFF9E6");
    state.toastText = "КЛЮЧ!";
    state.toastT = 1.0;
    sfxOut.push("key");
  }

  if (res.collapsedTile) {
    const tc = tileCenterPx(room, res.collapsedTile.x, res.collapsedTile.y);
    emitDustBurst16Bit(state.particles, tc.x, tc.y, "#6D5E52", 5, 0);
  }

  if (isPuzzleRoomSolved(room, res.next)) {
    if (state.roomIndex + 1 < rooms.length) {
      state.levelTransitionT = PUZZLE_TRANSITION_DURATION;
      state.queuedDir = null;
      sfxOut.push("levelClear");
    } else {
      state.won = true;
      state.winElapsed = 0;
      sfxOut.push("win");
    }
  }

  return sfxOut;
}

function renderCrate16Bit(
  ctx: CanvasRenderingContext2D,
  style: PuzzleCrateStyle,
  x: number,
  y: number,
  size: number,
  onTarget: boolean,
  vp: VisualPalette
): void {
  const pad = 2;
  const rx = Math.round(x + pad);
  const ry = Math.round(y + pad);
  const w = Math.max(12, size - pad * 2);
  const h = Math.max(12, size - pad * 2);

  if (onTarget) {
    renderPixelGlow16Bit(ctx, x + size / 2, y + size / 2, size * 0.56, "#7BF1A8", 0.34);
  }

  // Contact shadow
  ctx.fillStyle = "rgba(10, 14, 22, 0.42)";
  ctx.fillRect(rx + 1, ry + h - 1, w - 2, 3);

  // Dark outline
  ctx.fillStyle = "#121820";
  ctx.fillRect(rx, ry, w, h);

  const glowTint = onTarget ? "#7BF1A8" : undefined;

  if (style === "book") {
    const cover = glowTint ?? "#8F3D32";
    const coverLight = onTarget ? "#B8FAD0" : "#B85648";
    ctx.fillStyle = cover;
    ctx.fillRect(rx + 1, ry + 1, w - 2, h - 2);
    ctx.fillStyle = coverLight;
    ctx.fillRect(rx + 1, ry + 1, w - 2, 4);
    // Pages
    ctx.fillStyle = "#F5EBD6";
    ctx.fillRect(rx + 3, ry + h - 5, w - 5, 3);
    // Gold emblem
    ctx.fillStyle = "#F2C94C";
    ctx.fillRect(rx + Math.floor(w / 2) - 2, ry + 6, 4, 4);
  } else if (style === "battery") {
    const body = glowTint ?? "#3C7A96";
    const hi = onTarget ? "#B8FAD0" : "#68B5D8";
    ctx.fillStyle = body;
    ctx.fillRect(rx + 1, ry + 2, w - 2, h - 3);
    ctx.fillStyle = "#CBD5E1";
    ctx.fillRect(rx + Math.floor(w / 2) - 3, ry, 6, 2);
    ctx.fillStyle = hi;
    ctx.fillRect(rx + 3, ry + 4, w - 6, 4);
    ctx.fillStyle = onTarget ? "#FFFFFF" : "#FDE047";
    ctx.fillRect(rx + Math.floor(w / 2) - 1, ry + 9, 2, 5);
    ctx.fillRect(rx + Math.floor(w / 2) - 3, ry + 11, 6, 2);
  } else if (style === "crystal") {
    const main = glowTint ?? "#4ECDC4";
    const hi = onTarget ? "#FFFFFF" : "#A7F3F0";
    const dark = onTarget ? "#2A9D8F" : "#226F74";
    ctx.fillStyle = dark;
    ctx.fillRect(rx + 3, ry + 2, w - 6, h - 4);
    ctx.fillStyle = main;
    ctx.fillRect(rx + 4, ry + 3, w - 8, h - 6);
    ctx.fillStyle = hi;
    ctx.fillRect(rx + 5, ry + 4, 4, h - 10);
    ctx.fillRect(rx + Math.floor(w / 2) - 2, ry + 1, 4, 3);
  } else if (style === "barrel") {
    const wood = glowTint ?? "#9A6234";
    const hi = onTarget ? "#B8FAD0" : "#C4834D";
    ctx.fillStyle = wood;
    ctx.fillRect(rx + 2, ry + 1, w - 4, h - 2);
    ctx.fillStyle = hi;
    ctx.fillRect(rx + 4, ry + 2, 4, h - 4);
    ctx.fillStyle = "#3E4C59";
    ctx.fillRect(rx + 1, ry + 4, w - 2, 2);
    ctx.fillRect(rx + 1, ry + h - 6, w - 2, 2);
  } else {
    // chest
    const body = glowTint ?? "#A66A2C";
    const hi = onTarget ? "#B8FAD0" : "#D4954E";
    ctx.fillStyle = body;
    ctx.fillRect(rx + 1, ry + 1, w - 2, h - 2);
    ctx.fillStyle = hi;
    ctx.fillRect(rx + 2, ry + 2, w - 4, 4);
    ctx.fillStyle = vp.accent;
    ctx.fillRect(rx + 1, ry + Math.floor(h / 2) - 1, w - 2, 2);
    ctx.fillStyle = "#FFF4C2";
    ctx.fillRect(rx + Math.floor(w / 2) - 2, ry + Math.floor(h / 2) - 2, 4, 4);
  }
}

function renderHintArrow16Bit(
  ctx: CanvasRenderingContext2D,
  room: PuzzleRoomDef,
  px: number,
  py: number,
  dir: PuzzleDir,
  nowMs: number
): void {
  const { tileSize, offsetX, offsetY } = getRoomLayout(room);
  const dx = dir === "left" ? -1 : dir === "right" ? 1 : 0;
  const dy = dir === "up" ? -1 : dir === "down" ? 1 : 0;
  const pulse = Math.round(Math.sin(nowMs / 130) * 2);
  const cx = Math.round(offsetX + (px + dx) * tileSize + tileSize / 2 + dx * pulse);
  const cy = Math.round(offsetY + (py + dy) * tileSize + tileSize / 2 + dy * pulse);

  ctx.fillStyle = "#121820";
  ctx.fillRect(cx - 6, cy - 6, 12, 12);
  ctx.fillStyle = "#FFE066";
  if (dir === "up") {
    ctx.fillRect(cx - 1, cy - 4, 2, 8);
    ctx.fillRect(cx - 3, cy - 2, 6, 2);
    ctx.fillRect(cx - 4, cy, 8, 2);
  } else if (dir === "down") {
    ctx.fillRect(cx - 1, cy - 4, 2, 8);
    ctx.fillRect(cx - 3, cy, 6, 2);
    ctx.fillRect(cx - 4, cy - 2, 8, 2);
  } else if (dir === "left") {
    ctx.fillRect(cx - 4, cy - 1, 8, 2);
    ctx.fillRect(cx - 2, cy - 3, 2, 6);
    ctx.fillRect(cx, cy - 4, 2, 8);
  } else {
    ctx.fillRect(cx - 4, cy - 1, 8, 2);
    ctx.fillRect(cx, cy - 3, 2, 6);
    ctx.fillRect(cx - 2, cy - 4, 2, 8);
  }
}

/**
 * Renders the 16-bit GBA puzzle frame on a 640x480 canvas.
 * Keeps exact saveCount === 1 && restoreCount === 1.
 */
export function renderPuzzleFrame(
  ctx: CanvasRenderingContext2D,
  state: PuzzleSimState,
  def: GameDefinition,
  nowMs: number
): void {
  const rooms = getPuzzleRooms(def);
  const room = rooms[state.roomIndex] ?? rooms[0];
  if (!room) return;

  const canvasW = ctx.canvas?.width || PUZZLE_VIEW_W * PUZZLE_RENDER_SCALE;
  const canvasH = ctx.canvas?.height || PUZZLE_VIEW_H * PUZZLE_RENDER_SCALE;
  const scaleX = canvasW / PUZZLE_VIEW_W;
  const scaleY = canvasH / PUZZLE_VIEW_H;
  const s = Math.min(scaleX, scaleY);
  const fontStack = "ui-monospace, 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace";

  const vs = resolveVisualStyle(room.biome, room.visualStyle);
  const vp = deriveVisualPalette(
    room.palette ?? def.palette,
    room.biome,
    def.hero.color,
    vs
  );
  const crateStyle = resolvePuzzleCrateStyle(room.biome, vs, room.crateStyle);
  const { tileSize, boardW, boardH, offsetX, offsetY } = getRoomLayout(room);
  const brokenSet = new Set(state.broken);

  let allKeysCount = 0;
  for (let y = 0; y < room.height; y += 1) {
    for (let x = 0; x < room.width; x += 1) {
      if (getRoomTile(room, x, y) === "K") allKeysCount += 1;
    }
  }
  const doorUnlocked = state.keysCollected.length >= allKeysCount;

  if (s >= 2 && typeof ctx.save === "function") {
    ctx.save();
    ctx.scale(scaleX / 2, scaleY / 2);
  }

  const wallTheme = resolveTopDownWallTheme(room.biome, vs);

  // 1. Dark themed outer room frame (no scroll)
  ctx.fillStyle = resolvePuzzleOuterFrameColor(wallTheme, vp);
  ctx.fillRect(0, 0, RENDER_W, RENDER_H);
  ctx.fillStyle = vp.platOutline;
  ctx.fillRect(offsetX - 4, offsetY - 4, boardW + 8, boardH + 8);

  // 2. Grid tiles: 3/4 GBA walls, textured floor, ice, cracked, key, door, target
  for (let y = 0; y < room.height; y += 1) {
    for (let x = 0; x < room.width; x += 1) {
      const tx = offsetX + x * tileSize;
      const ty = offsetY + y * tileSize;
      const ch = getRoomTile(room, x, y);
      const isBroken = brokenSet.has(coordKey(x, y));

      if (ch === "#") {
        renderTopDownWall16Bit(ctx, {
          sx: tx,
          sy: ty,
          tileSize,
          tx: x,
          ty: y,
          theme: wallTheme,
          style: vs,
          vp,
          mode: "puzzle",
          neighbors: {
            up: getRoomTile(room, x, y - 1) === "#",
            down: getRoomTile(room, x, y + 1) === "#",
            left: getRoomTile(room, x - 1, y) === "#",
            right: getRoomTile(room, x + 1, y) === "#",
          },
          nowMs,
        });
      } else if (ch === "X" || isBroken) {
        // Dark pit
        ctx.fillStyle = "#0B0F16";
        ctx.fillRect(tx, ty, tileSize, tileSize);
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.fillRect(tx + 2, ty + 2, tileSize - 4, 2);
      } else {
        // Base textured chamber floor matching wallTheme
        renderTopDownFloor16Bit(ctx, {
          sx: tx,
          sy: ty,
          tileSize,
          tx: x,
          ty: y,
          theme: wallTheme,
          vp,
          mode: "puzzle",
          wallAbove: getRoomTile(room, x, y - 1) === "#",
        });

        if (ch === "I") {
          // Ice tile with diagonal pixel glints
          ctx.fillStyle = "#79C5E8";
          ctx.fillRect(tx + 1, ty + 1, tileSize - 2, tileSize - 2);
          ctx.fillStyle = "#D8F4FF";
          ctx.fillRect(tx + 4, ty + 4, 6, 2);
          ctx.fillRect(tx + 8, ty + 8, 4, 2);
          ctx.fillRect(tx + tileSize - 10, ty + tileSize - 8, 6, 2);
        } else if (ch === "C") {
          // Cracked floor tile
          ctx.fillStyle = "#7A6A58";
          ctx.fillRect(tx + 1, ty + 1, tileSize - 2, tileSize - 2);
          ctx.fillStyle = "#241E19";
          ctx.fillRect(tx + 6, ty + 5, 2, 6);
          ctx.fillRect(tx + 8, ty + 10, 5, 2);
          ctx.fillRect(tx + 13, ty + 12, 2, 5);
        } else if (ch === "T") {
          // Target plate with soft stepped glow
          renderPixelGlow16Bit(ctx, tx + tileSize / 2, ty + tileSize / 2, tileSize * 0.42, "#FFE066", 0.2);
          ctx.fillStyle = "#3A3122";
          ctx.fillRect(tx + 4, ty + 4, tileSize - 8, tileSize - 8);
          ctx.fillStyle = "#FFE066";
          ctx.fillRect(tx + 6, ty + 6, tileSize - 12, tileSize - 12);
          ctx.fillStyle = "#FFF9E6";
          ctx.fillRect(tx + Math.floor(tileSize / 2) - 2, ty + Math.floor(tileSize / 2) - 2, 4, 4);
        } else if (ch === "D" && !doorUnlocked) {
          // Locked gate/door
          ctx.fillStyle = "#47372E";
          ctx.fillRect(tx + 2, ty + 1, tileSize - 4, tileSize - 2);
          ctx.fillStyle = "#D9A414";
          ctx.fillRect(tx + Math.floor(tileSize / 2) - 3, ty + Math.floor(tileSize / 2) - 3, 6, 6);
          ctx.fillStyle = "#121820";
          ctx.fillRect(tx + Math.floor(tileSize / 2) - 1, ty + Math.floor(tileSize / 2) - 1, 2, 3);
        } else if (ch === "K" && !state.keysCollected.includes(coordKey(x, y))) {
          // Key pickup
          const bob = Math.floor(nowMs / 260) % 2 === 0 ? 0 : -1;
          ctx.fillStyle = "#F2C94C";
          ctx.fillRect(tx + 7, ty + 8 + bob, 6, 6);
          ctx.fillRect(tx + 12, ty + 10 + bob, 6, 2);
          ctx.fillRect(tx + 16, ty + 12 + bob, 2, 3);
          ctx.fillStyle = "#121820";
          ctx.fillRect(tx + 9, ty + 10 + bob, 2, 2);
        }
      }
    }
  }

  // Smooth interpolation progress
  const interp =
    state.animT > 0 && state.animDur > 0 ? 1 - state.animT / state.animDur : 1;

  // 3. Crates
  for (let i = 0; i < state.crates.length; i += 1) {
    const c = state.crates[i];
    const drawTileX =
      i === state.crateAnimIndex
        ? state.crateFromX + (c.x - state.crateFromX) * interp
        : c.x;
    const drawTileY =
      i === state.crateAnimIndex
        ? state.crateFromY + (c.y - state.crateFromY) * interp
        : c.y;
    const onTarget = getRoomTile(room, c.x, c.y) === "T";
    renderCrate16Bit(
      ctx,
      crateStyle,
      offsetX + drawTileX * tileSize,
      offsetY + drawTileY * tileSize,
      tileSize,
      onTarget,
      vp
    );
  }

  // 4. BFS Hint pulsing arrow
  if (state.hintDir && !state.won && state.levelTransitionT <= 0) {
    renderHintArrow16Bit(ctx, room, state.px, state.py, state.hintDir, nowMs);
  }

  // 5. Hero (interpolated, zero extra ctx.save)
  const validHalf = normalizeCustomSpriteHalf(def.hero.customSpriteHalf);
  const hm = validHalf
    ? expandCustomSpriteHalf(validHalf)
    : HERO_MATRICES[def.hero.sprite] ?? HERO_MATRICES.fox;
  const headRowOffset = validHalf
    ? detectMatrixHeadRow(hm)
    : HERO_HEAD_Y_OFFSET[def.hero.sprite] ?? 1;
  const heroDrawTX = state.heroFromX + (state.px - state.heroFromX) * interp;
  const heroDrawTY = state.heroFromY + (state.py - state.heroFromY) * interp;
  const heroScale = 2;
  const hx = Math.round(offsetX + heroDrawTX * tileSize + (tileSize - 12 * heroScale) / 2);
  const hy = Math.round(offsetY + heroDrawTY * tileSize + (tileSize - 12 * heroScale) / 2);
  renderHeroWithGear16Bit(ctx, hm, hx, hy, {
    primary: vp.heroPrimary,
    primaryLight: vp.heroLight,
    primaryDark: vp.heroDark,
    accent: vp.accent,
    hat: def.hero.hat,
    accessory: def.hero.accessory,
    accessoryColor: def.hero.accessoryColor,
    headRowOffset,
    flipX: state.facing === "left",
    scale: heroScale,
    grounded: true,
    nowMs,
    spriteId: def.hero.sprite,
  });

  // 6. Shared 16-bit particles (coordScale = 1 in 320x240 screen space)
  renderParticles16Bit(ctx, state.particles, 0, 0, 1);

  if (s >= 2 && typeof ctx.restore === "function") {
    ctx.restore();
  }

  // 7. Native 640x480 top HUD bar
  ctx.fillStyle = "rgba(10, 16, 20, 0.9)";
  ctx.fillRect(0, 0, canvasW, HUD_H * (scaleY / 2));
  ctx.fillStyle = vp.accentDark;
  ctx.fillRect(0, HUD_H * (scaleY / 2) - 2, canvasW, 2);

  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(5.6 * s)}px ${fontStack}`;
  ctx.fillStyle = "#F7F4E8";
  ctx.textAlign = "left";
  ctx.fillText(`К ${state.roomIndex + 1}/${state.totalRooms}`, 6 * scaleX, 6 * scaleY);
  ctx.textAlign = "center";
  ctx.fillText(`ХОД ${state.moves}/${room.parMoves}`, 80 * scaleX, 6 * scaleY);
  ctx.textAlign = "right";
  ctx.fillStyle = "#FFE066";
  ctx.fillText(`ПОДСК ${state.hintsUsed}`, 154 * scaleX, 6 * scaleY);

  if (state.toastT > 0 && state.toastText && !state.won && !state.introCardActive) {
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(10, 16, 20, 0.85)";
    ctx.fillRect(46 * scaleX, 16 * scaleY, 68 * scaleX, 10 * scaleY);
    ctx.strokeStyle = vp.accent;
    ctx.lineWidth = Math.max(1, s);
    ctx.strokeRect(46 * scaleX, 16 * scaleY, 68 * scaleX, 10 * scaleY);
    ctx.fillStyle = vp.accentLight;
    ctx.fillText(state.toastText, 80 * scaleX, 21 * scaleY);
  }

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  if (!state.won) {
    const worldScaleX = canvasW / RENDER_W;
    const worldScaleY = canvasH / RENDER_H;
    const focusX = (hx + 12) * worldScaleX;
    const focusY = (hy + 12) * worldScaleY;
    const maxR = Math.hypot(canvasW, canvasH);

    if (state.levelTransitionT > 0 && state.levelTransitionT <= PUZZLE_IRIS_CLOSE_SEC) {
      const closeT =
        1 - Math.max(0, Math.min(1, state.levelTransitionT / PUZZLE_IRIS_CLOSE_SEC));
      const eased = closeT * closeT * (3 - 2 * closeT);
      renderPixelIrisWipe16Bit(
        ctx,
        canvasW,
        canvasH,
        focusX,
        focusY,
        maxR * (1 - eased),
        3 * s,
        "#0B1218"
      );
    }

    const revealT = state.levelRevealT ?? 0;
    if (revealT > 0) {
      const openT = 1 - Math.max(0, Math.min(1, revealT / PUZZLE_IRIS_OPEN_SEC));
      const eased = openT * openT * (3 - 2 * openT);
      renderPixelIrisWipe16Bit(
        ctx,
        canvasW,
        canvasH,
        focusX,
        focusY,
        maxR * eased,
        3 * s,
        "#0B1218"
      );
    }

    const bannerT = state.levelBannerT ?? 0;
    if (
      !state.introCardActive &&
      bannerT > 0 &&
      revealT < PUZZLE_IRIS_OPEN_SEC * 0.65
    ) {
      const label = room.name
        ? `КОМНАТА ${state.roomIndex + 1}/${state.totalRooms} · ${room.name.slice(0, 18)}`
        : `КОМНАТА ${state.roomIndex + 1}/${state.totalRooms}`;
      const slideIn = Math.min(1, (PUZZLE_BANNER_SEC - bannerT) / 0.18);
      const slideOut = Math.min(1, bannerT / 0.22);
      const alphaSlide = Math.min(slideIn, slideOut);
      ctx.font = `700 ${Math.round(5.4 * s)}px ${fontStack}`;
      const measuredW =
        typeof ctx.measureText === "function"
          ? ctx.measureText(label).width
          : label.length * 5.4 * s;
      const bannerW = Math.min(
        146 * scaleX,
        Math.max(84 * scaleX, measuredW + 18 * scaleX)
      );
      const bannerX = (canvasW - bannerW) * 0.5;
      const bannerY = (16 - (1 - alphaSlide) * 14) * scaleY;
      const bannerH = 12 * scaleY;

      ctx.fillStyle = "rgba(10, 16, 20, 0.88)";
      ctx.fillRect(bannerX, bannerY, bannerW, bannerH);
      ctx.strokeStyle = vp.accent;
      ctx.lineWidth = Math.max(1, s);
      ctx.strokeRect(
        bannerX + 0.5 * s,
        bannerY + 0.5 * s,
        bannerW - 1 * s,
        bannerH - 1 * s
      );

      ctx.fillStyle = "#F7F4E8";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, canvasW * 0.5, bannerY + bannerH * 0.5);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
  }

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

  if (state.won) {
    renderVictoryScreen16Bit(ctx, {
      vp,
      hero: def.hero,
      victoryLine: def.victoryLine,
      score: Math.max(100, state.totalParMoves * 20 - state.hintsUsed * 15),
      coinsCollected: state.totalRooms,
      totalCoins: state.totalRooms,
      elapsedSec: state.elapsed,
      winTimeSec: state.winElapsed,
      scaleX,
      scaleY,
      nowMs,
      fontStack,
    });
  }
}

export function drawPuzzleHeroPreview(
  ctx: CanvasRenderingContext2D,
  def: GameDefinition,
  nowMs: number
): void {
  const hm = HERO_MATRICES[def.hero.sprite] ?? HERO_MATRICES.fox;
  drawPixelSprite16Bit(ctx, hm, 0, 0, {
    primary: def.hero.color,
    primaryLight: shadeHex(def.hero.color, 0.28),
    primaryDark: shadeHex(def.hero.color, -0.28),
    accent: def.accentColor,
    scale: 2,
    spriteId: def.hero.sprite,
    blink: false,
  });
  void nowMs;
}
