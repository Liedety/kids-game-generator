import type { HeroSpriteId } from "@kids-game/shared";
import type { VisualPalette } from "./paletteShade.ts";
import { drawPixelSprite16Bit, HERO_MATRICES } from "./pixelSprites.ts";

export const LEVEL_TRANSITION_DURATION = 1.8;
export const LEVEL_REVEAL_DURATION = 0.45;
export const LEVEL_BANNER_DURATION = 1.6;

export interface LevelTransitionState {
  levelIndex: number;
  totalLevels: number;
  levelTransitionT: number;
  levelRevealT?: number;
  levelBannerT?: number;
}

export interface TransitionNodeInfo {
  name?: string;
  hasBoss?: boolean;
}

export interface LevelTransitionRenderContext {
  state: LevelTransitionState;
  nodes: TransitionNodeInfo[];
  heroSprite: HeroSpriteId;
  vp: VisualPalette;
  score: number;
  levelCoinsGotCount?: number;
  levelCoinsTotal?: number;
  heroScreenX?: number;
  heroScreenY?: number;
  won?: boolean;
  scaleX: number;
  scaleY: number;
  nowMs: number;
  fontStack: string;
}

export function startLevelTransition(state: LevelTransitionState): void {
  state.levelTransitionT = LEVEL_TRANSITION_DURATION;
}

export function startLevelReveal(state: LevelTransitionState): void {
  state.levelRevealT = LEVEL_REVEAL_DURATION;
  state.levelBannerT = LEVEL_BANNER_DURATION;
}

export function stepLevelTransition(
  state: LevelTransitionState,
  dt: number,
  skipPressed: boolean
): { active: boolean; inIrisClose: boolean; shouldLoadNext: boolean } {
  if (state.levelTransitionT > 0) {
    if (skipPressed && state.levelTransitionT < LEVEL_TRANSITION_DURATION - 0.45) {
      state.levelTransitionT = 0;
    } else {
      state.levelTransitionT = Math.max(0, state.levelTransitionT - dt);
    }
    const inIrisClose = state.levelTransitionT > LEVEL_TRANSITION_DURATION - 0.4;
    const shouldLoadNext =
      state.levelTransitionT <= 0 && state.levelIndex + 1 < state.totalLevels;
    return { active: true, inIrisClose, shouldLoadNext };
  }

  if ((state.levelRevealT ?? 0) > 0) {
    state.levelRevealT = Math.max(0, (state.levelRevealT ?? 0) - dt);
  }
  if ((state.levelBannerT ?? 0) > 0) {
    state.levelBannerT = Math.max(0, (state.levelBannerT ?? 0) - dt);
  }
  return { active: false, inIrisClose: false, shouldLoadNext: false };
}

/**
 * Stepped 16-bit pixel iris wipe using pure scanline fillRects (no ctx.save/restore/clip).
 */
export function renderPixelIrisWipe16Bit(
  ctx: CanvasRenderingContext2D,
  screenW: number,
  screenH: number,
  focusX: number,
  focusY: number,
  radius: number,
  bandSize: number,
  color = "#0B1218"
): void {
  const r = Math.max(0, radius);
  const step = Math.max(2, Math.round(bandSize));
  ctx.fillStyle = color;
  for (let y = 0; y < screenH; y += step) {
    const rowH = Math.min(step, screenH - y);
    const dy = y + rowH * 0.5 - focusY;
    if (Math.abs(dy) >= r) {
      ctx.fillRect(0, y, screenW, rowH);
    } else {
      const halfSpan = Math.sqrt(Math.max(0, r * r - dy * dy));
      const leftW = Math.floor((focusX - halfSpan) / step) * step;
      const rightX = Math.ceil((focusX + halfSpan) / step) * step;
      if (leftW > 0) {
        ctx.fillRect(0, y, Math.min(screenW, leftW), rowH);
      }
      if (rightX < screenW) {
        const rx = Math.max(0, rightX);
        ctx.fillRect(rx, y, screenW - rx, rowH);
      }
    }
  }
}

export function renderLevelTransition16Bit(
  ctx: CanvasRenderingContext2D,
  opts: LevelTransitionRenderContext
): void {
  const {
    state,
    nodes,
    heroSprite,
    vp,
    score,
    levelCoinsGotCount = 0,
    levelCoinsTotal = 0,
    heroScreenX = 80,
    heroScreenY = 60,
    won = false,
    scaleX,
    scaleY,
    nowMs,
    fontStack,
  } = opts;

  if (won) return;

  const s = Math.min(scaleX, scaleY);
  const screenW = 160 * scaleX;
  const screenH = 120 * scaleY;
  const focusX = heroScreenX * scaleX;
  const focusY = heroScreenY * scaleY;

  if (state.levelTransitionT > 0) {
    if (state.levelTransitionT > LEVEL_TRANSITION_DURATION - 0.4) {
      const closeT = Math.max(
        0,
        Math.min(1, (LEVEL_TRANSITION_DURATION - state.levelTransitionT) / 0.4)
      );
      const maxR = Math.hypot(screenW, screenH);
      const eased = 1 - closeT * closeT;
      renderPixelIrisWipe16Bit(ctx, screenW, screenH, focusX, focusY, maxR * eased, 3 * s);
      return;
    }

    // Phase 2: GBA Route Map Interlude
    const nextNum = Math.min(state.totalLevels, state.levelIndex + 2);
    const nextNode = nodes[Math.min(Math.max(0, nodes.length - 1), state.levelIndex + 1)];

    ctx.fillStyle = "#0B1218";
    ctx.fillRect(0, 0, screenW, screenH);

    // Subtle retro pixel grid dots
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    for (let gx = 12 * scaleX; gx < screenW - 8 * scaleX; gx += 12 * scaleX) {
      for (let gy = 14 * scaleY; gy < screenH - 12 * scaleY; gy += 12 * scaleY) {
        ctx.fillRect(Math.round(gx), Math.round(gy), Math.max(1, s), Math.max(1, s));
      }
    }

    // Outer & inner pixel frame
    ctx.strokeStyle = vp.accent;
    ctx.lineWidth = 2 * s;
    ctx.strokeRect(5 * scaleX, 5 * scaleY, screenW - 10 * scaleX, screenH - 10 * scaleY);
    ctx.strokeStyle = vp.accentDark;
    ctx.lineWidth = 1 * s;
    ctx.strokeRect(8 * scaleX, 8 * scaleY, screenW - 16 * scaleX, screenH - 16 * scaleY);

    ctx.textAlign = "center";
    ctx.fillStyle = vp.accentLight;
    ctx.font = `700 ${Math.round(8.5 * s)}px ${fontStack}`;
    ctx.fillText(`УРОВЕНЬ ${nextNum}/${state.totalLevels}`, 80 * scaleX, 24 * scaleY);

    if (nextNode?.name) {
      ctx.fillStyle = "#F7F4E8";
      ctx.font = `700 ${Math.round(6.5 * s)}px ${fontStack}`;
      ctx.fillText(nextNode.name.slice(0, 24), 80 * scaleX, 36 * scaleY);
    }

    const total = Math.max(2, state.totalLevels);
    const mapLeft = 28 * scaleX;
    const mapRight = 132 * scaleX;
    const mapY = 66 * scaleY;
    const nodeX = (idx: number): number =>
      total <= 1 ? 80 * scaleX : mapLeft + ((mapRight - mapLeft) * idx) / (total - 1);

    const progress = Math.max(0, Math.min(1, (1.4 - state.levelTransitionT) / 0.95));
    const fromX = nodeX(state.levelIndex);
    const toX = nodeX(Math.min(total - 1, state.levelIndex + 1));
    const heroMapX = fromX + (toX - fromX) * progress;

    // Dashed track between nodes
    for (let i = 0; i < total - 1; i += 1) {
      const x1 = nodeX(i);
      const x2 = nodeX(i + 1);
      const isDone = i < state.levelIndex;
      const isActive = i === state.levelIndex;
      for (let dx = x1; dx < x2; dx += 5 * scaleX) {
        const segW = Math.min(3 * scaleX, x2 - dx);
        const lit = isDone || (isActive && dx <= heroMapX);
        ctx.fillStyle = lit ? vp.accentLight : "rgba(255,255,255,0.22)";
        ctx.fillRect(
          Math.round(dx),
          Math.round(mapY - 1 * scaleY),
          Math.round(segW),
          Math.max(2, Math.round(2 * scaleY))
        );
      }
    }

    // Nodes
    for (let i = 0; i < total; i += 1) {
      const nx = nodeX(i);
      const isCompleted = i <= state.levelIndex;
      const isTarget = i === state.levelIndex + 1;
      const isBossNode = i === total - 1 && Boolean(nodes[i]?.hasBoss);
      const boxSz = 10 * scaleX;

      ctx.fillStyle = isCompleted ? vp.accent : isTarget ? "#1A2C34" : "#121D24";
      ctx.fillRect(
        Math.round(nx - boxSz * 0.5),
        Math.round(mapY - boxSz * 0.5),
        Math.round(boxSz),
        Math.round(boxSz)
      );
      ctx.strokeStyle = isCompleted || isTarget ? vp.accentLight : "rgba(255,255,255,0.35)";
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.strokeRect(
        Math.round(nx - boxSz * 0.5),
        Math.round(mapY - boxSz * 0.5),
        Math.round(boxSz),
        Math.round(boxSz)
      );

      if (isBossNode) {
        ctx.fillStyle = vp.hazardLight;
        ctx.fillRect(
          Math.round(nx - 3 * scaleX),
          Math.round(mapY - 8 * scaleY),
          Math.round(6 * scaleX),
          Math.round(2 * scaleY)
        );
      }

      ctx.fillStyle = isCompleted || isTarget ? "#F7F4E8" : "rgba(255,255,255,0.5)";
      ctx.font = `700 ${Math.round(5.2 * s)}px ${fontStack}`;
      ctx.fillText(String(i + 1), nx, mapY + 13 * scaleY);
    }

    // Animated hero sprite running along the route
    const hopY =
      progress > 0.85
        ? -Math.sin(((progress - 0.85) / 0.15) * Math.PI) * 5 * scaleY
        : -Math.abs(Math.sin(progress * Math.PI * 5)) * 2 * scaleY;
    const matrix = HERO_MATRICES[heroSprite] ?? HERO_MATRICES.cat;
    const spriteScale = Math.max(1, Math.round(s));
    const walkF: 0 | 1 = progress < 0.96 && Math.floor(nowMs / 110) % 2 === 0 ? 0 : 1;
    drawPixelSprite16Bit(
      ctx,
      matrix,
      Math.round(heroMapX - 6 * spriteScale),
      Math.round(mapY - 14 * scaleY + hopY),
      {
        primary: vp.heroPrimary,
        primaryLight: vp.heroLight,
        primaryDark: vp.heroDark,
        accent: vp.accent,
        scale: spriteScale,
        walkFrame: walkF,
      }
    );

    ctx.fillStyle = "#F7F4E8";
    ctx.font = `700 ${Math.round(6 * s)}px ${fontStack}`;
    const coinSummary =
      levelCoinsTotal > 0 ? `  ·  СБОР: ${levelCoinsGotCount}/${levelCoinsTotal}` : "";
    ctx.fillText(`ОЧКИ: ${score}${coinSummary}`, 80 * scaleX, 94 * scaleY);

    ctx.fillStyle = "rgba(247, 244, 232, 0.62)";
    ctx.font = `700 ${Math.round(5 * s)}px ${fontStack}`;
    ctx.fillText("A — ДАЛЕЕ", 80 * scaleX, 106 * scaleY);
    ctx.textAlign = "left";
    return;
  }

  // Phase 3a: Stepped pixel iris wipe opening on new level spawn
  const revealT = state.levelRevealT ?? 0;
  if (revealT > 0) {
    const openT = 1 - Math.max(0, Math.min(1, revealT / LEVEL_REVEAL_DURATION));
    const maxR = Math.hypot(screenW, screenH);
    renderPixelIrisWipe16Bit(ctx, screenW, screenH, focusX, focusY, maxR * openT * openT, 3 * s);
  }

  // Phase 3b: Non-blocking level intro banner
  const bannerT = state.levelBannerT ?? 0;
  if (bannerT > 0 && revealT < 0.25) {
    const currNode = nodes[Math.min(Math.max(0, nodes.length - 1), state.levelIndex)];
    const label = currNode?.name
      ? `УР. ${state.levelIndex + 1} · ${currNode.name.slice(0, 18)}`
      : `УРОВЕНЬ ${state.levelIndex + 1}/${state.totalLevels}`;
    const slideIn = Math.min(1, (LEVEL_BANNER_DURATION - bannerT) / 0.18);
    const slideOut = Math.min(1, bannerT / 0.22);
    const alphaSlide = Math.min(slideIn, slideOut);
    const measuredW =
      typeof ctx.measureText === "function" ? ctx.measureText(label).width : label.length * 5.5 * s;
    const bannerW = Math.min(144 * scaleX, Math.max(82 * scaleX, measuredW + 18 * scaleX));
    const bannerX = (screenW - bannerW) * 0.5;
    const bannerY = (20 - (1 - alphaSlide) * 14) * scaleY;
    const bannerH = 13 * scaleY;

    ctx.fillStyle = "rgba(10, 16, 20, 0.86)";
    ctx.fillRect(bannerX, bannerY, bannerW, bannerH);
    ctx.strokeStyle = vp.accent;
    ctx.lineWidth = Math.max(1, s);
    ctx.strokeRect(bannerX + 0.5 * s, bannerY + 0.5 * s, bannerW - 1 * s, bannerH - 1 * s);

    ctx.fillStyle = "#F7F4E8";
    ctx.font = `700 ${Math.round(5.5 * s)}px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 80 * scaleX, bannerY + 6.5 * scaleY);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }
}
