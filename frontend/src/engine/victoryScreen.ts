import {
  expandCustomSpriteHalf,
  normalizeCustomSpriteHalf,
  type HeroAccessoryType,
  type HeroHatType,
  type HeroSpriteId,
} from "@kids-game/shared";
import { shadeHex, type VisualPalette } from "./paletteShade.ts";
import {
  detectMatrixHeadRow,
  HERO_HEAD_Y_OFFSET,
  HERO_MATRICES,
  renderHeroWithGear16Bit,
} from "./pixelSprites.ts";
import { wrapRetroText } from "./storyIntroCard.ts";

export interface VictoryHeroInfo {
  sprite: HeroSpriteId;
  color: string;
  hat?: HeroHatType;
  accessory?: HeroAccessoryType;
  accessoryColor?: string;
  customSpriteHalf?: string[];
}

export interface VictoryScreenOptions {
  vp: VisualPalette;
  score: number;
  coinsCollected: number;
  totalCoins: number;
  elapsedSec: number;
  winTimeSec: number;
  hero: VictoryHeroInfo;
  scaleX: number;
  scaleY: number;
  nowMs: number;
  fontStack: string;
  victoryLine?: string;
}

const PIXEL_STAR_MATRIX = [
  "....##....",
  "....##....",
  "..######..",
  "##########",
  ".########.",
  "..######..",
  ".###..###.",
  "##......##",
];

/**
 * Computes 1 to 3 stars for completing a game based on coin ratio and score.
 */
export function computeVictoryStars(
  score: number,
  coinsCollected: number,
  totalCoins: number
): 1 | 2 | 3 {
  const ratio = totalCoins > 0 ? coinsCollected / totalCoins : 0;
  if (ratio >= 0.8 || score >= 500) return 3;
  if (ratio >= 0.5 || score >= 250) return 2;
  return 1;
}

function formatElapsedTime(elapsedSec: number): string {
  const total = Math.max(0, Math.floor(elapsedSec));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function renderPixelStar16Bit(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pixelSize: number,
  lit: boolean,
  gleam: boolean,
  vp: VisualPalette
): void {
  const rows = PIXEL_STAR_MATRIX.length;
  const cols = PIXEL_STAR_MATRIX[0].length;
  const x0 = Math.round(cx - (cols * pixelSize) / 2);
  const y0 = Math.round(cy - (rows * pixelSize) / 2);

  for (let r = 0; r < rows; r += 1) {
    const line = PIXEL_STAR_MATRIX[r];
    for (let c = 0; c < cols; c += 1) {
      if (line[c] !== "#") continue;
      if (lit) {
        if (r <= 2 && c >= 3 && c <= 5) {
          ctx.fillStyle = gleam ? "#FFFFFF" : "#FFF6B8";
        } else if (r >= 6) {
          ctx.fillStyle = "#C68400";
        } else {
          ctx.fillStyle = "#F4B41B";
        }
      } else {
        ctx.fillStyle = "#2F3A44";
      }
      ctx.fillRect(x0 + c * pixelSize, y0 + r * pixelSize, pixelSize, pixelSize);
    }
  }

  if (!lit) {
    ctx.fillStyle = vp.platOutline;
    ctx.fillRect(x0 + 4 * pixelSize, y0 + 2 * pixelSize, 2 * pixelSize, pixelSize);
  }
}

/**
 * Genre-agnostic 16-bit victory screen with fireworks, confetti, 1-3 animated stars,
 * dancing hero on podium, and run stats. Never calls ctx.save()/ctx.restore().
 */
export function renderVictoryScreen16Bit(
  ctx: CanvasRenderingContext2D,
  opts: VictoryScreenOptions
): void {
  const { vp, score, coinsCollected, totalCoins, elapsedSec, winTimeSec, hero, scaleX, scaleY, nowMs, fontStack, victoryLine } = opts;
  const s = Math.min(scaleX, scaleY);
  const fullW = 160 * scaleX;
  const fullH = 120 * scaleY;
  const storyLines = victoryLine ? wrapRetroText(victoryLine, 34, 2) : [];
  const hasStory = storyLines.length > 0;

  // 1. Subtle backdrop scrim so the world remains visible behind fireworks
  ctx.fillStyle = "rgba(8, 14, 22, 0.56)";
  ctx.fillRect(0, 0, fullW, fullH);

  // 2. Deterministic 16-bit fireworks & confetti outside/around the card
  const confettiColors = [vp.accentLight, "#50B7F9", "#6AA332", "#FFF3B0", "#F472B6"];
  for (let i = 0; i < 18; i += 1) {
    const col = confettiColors[i % confettiColors.length];
    const fallCycle = (winTimeSec * (18 + (i % 4) * 6) + i * 19) % 126;
    const fx = ((i * 29 + Math.round(Math.sin(winTimeSec * 2.5 + i) * 5)) % 156 + 2) * scaleX;
    const fy = (fallCycle - 4) * scaleY;
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(fx), Math.round(fy), Math.max(2, Math.round(1.4 * s)), Math.max(2, Math.round(1.8 * s)));
  }

  const burstAnchors = [
    { x: 24, y: 24, phaseOffset: 0 },
    { x: 136, y: 22, phaseOffset: 0.45 },
    { x: 20, y: 88, phaseOffset: 0.8 },
    { x: 140, y: 86, phaseOffset: 1.15 },
  ];
  for (let b = 0; b < burstAnchors.length; b += 1) {
    const anchor = burstAnchors[b];
    const localT = (winTimeSec + anchor.phaseOffset) % 1.3;
    if (localT > 0.85) continue;
    const radius = localT * 14;
    ctx.fillStyle = confettiColors[b % confettiColors.length];
    for (let ray = 0; ray < 8; ray += 1) {
      const ang = (ray * Math.PI) / 4;
      const px = (anchor.x + Math.cos(ang) * radius) * scaleX;
      const py = (anchor.y + Math.sin(ang) * radius) * scaleY;
      ctx.fillRect(Math.round(px), Math.round(py), Math.max(2, Math.round(1.3 * s)), Math.max(2, Math.round(1.3 * s)));
    }
  }

  // 3. Framed retro victory card
  const boxX = 14 * scaleX;
  const boxY = 12 * scaleY;
  const boxW = 132 * scaleX;
  const boxH = 96 * scaleY;
  const pulse = Math.floor(nowMs / 360) % 2 === 0;

  ctx.fillStyle = "rgba(10, 16, 22, 0.92)";
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = pulse ? vp.accentLight : vp.accent;
  ctx.lineWidth = Math.max(2, 2 * s);
  ctx.strokeRect(boxX + 1 * scaleX, boxY + 1 * scaleY, boxW - 2 * scaleX, boxH - 2 * scaleY);
  ctx.strokeStyle = vp.accentDark;
  ctx.lineWidth = Math.max(1, 1 * s);
  ctx.strokeRect(boxX + 3.5 * scaleX, boxY + 3.5 * scaleY, boxW - 7 * scaleX, boxH - 7 * scaleY);

  // Title
  ctx.textAlign = "center";
  ctx.fillStyle = vp.accentLight;
  ctx.font = `700 ${Math.round((hasStory ? 8.6 : 9.5) * s)}px ${fontStack}`;
  ctx.fillText("ПОБЕДА!", 80 * scaleX, (hasStory ? 25 : 27.5) * scaleY);

  // 4. 3 animated stars
  const earnedStars = computeVictoryStars(score, coinsCollected, totalCoins);
  const starThresholds = [0.2, 0.5, 0.8];
  const starXs = [58, 80, 102];
  for (let i = 0; i < 3; i += 1) {
    const lit = i < earnedStars && winTimeSec >= starThresholds[i];
    const pop = lit && winTimeSec < starThresholds[i] + 0.18;
    const pix = Math.max(1, Math.round((pop ? 1.55 : 1.25) * s));
    renderPixelStar16Bit(
      ctx,
      starXs[i] * scaleX,
      (hasStory ? 34 : 37.5) * scaleY,
      pix,
      lit,
      pulse && i === earnedStars - 1,
      vp
    );
  }

  // Optional story victory subtitle
  if (hasStory) {
    ctx.fillStyle = "#DCE7F2";
    ctx.font = `700 ${Math.round(4.6 * s)}px ${fontStack}`;
    for (let i = 0; i < storyLines.length; i += 1) {
      ctx.fillText(storyLines[i], 80 * scaleX, (44 + i * 5.2) * scaleY);
    }
  }

  // 5. Center victory podium + dancing hero with gear
  const podW = 34 * scaleX;
  const podH = 12 * scaleY;
  const podX = 80 * scaleX - podW / 2;
  const podY = (hasStory ? 76 : 73) * scaleY;

  ctx.fillStyle = "#5B6A78";
  ctx.fillRect(podX, podY, podW, podH);
  ctx.fillStyle = "#9BAAB8";
  ctx.fillRect(podX, podY, podW, Math.max(2, 2 * scaleY));
  ctx.fillStyle = "#37424D";
  ctx.fillRect(podX, podY + podH - Math.max(2, 2 * scaleY), podW, Math.max(2, 2 * scaleY));
  ctx.fillStyle = vp.accentLight;
  ctx.font = `700 ${Math.round(5.5 * s)}px ${fontStack}`;
  ctx.fillText("1", 80 * scaleX, podY + 8.5 * scaleY);

  const validHalf = normalizeCustomSpriteHalf(hero.customSpriteHalf);
  const heroMatrix = validHalf
    ? expandCustomSpriteHalf(validHalf)
    : HERO_MATRICES[hero.sprite] ?? HERO_MATRICES.cat;
  const headYOffset = validHalf
    ? detectMatrixHeadRow(heroMatrix)
    : HERO_HEAD_Y_OFFSET[hero.sprite] ?? 0;

  const heroScale = Math.max(1, Math.round((hasStory ? 1.6 : 1.8) * s));
  const hopPhase = (winTimeSec * 3.2) % (Math.PI * 2);
  const hopLift = Math.max(0, Math.sin(hopPhase)) * 5 * scaleY;
  const heroDrawX = 80 * scaleX - (12 * heroScale) / 2;
  const heroDrawY = podY - 12 * heroScale - hopLift;
  const walkFrame: 0 | 1 = Math.floor(nowMs / 180) % 2 === 0 ? 0 : 1;

  renderHeroWithGear16Bit(ctx, heroMatrix, heroDrawX, heroDrawY, {
    primary: hero.color,
    primaryLight: shadeHex(hero.color, 0.28),
    primaryDark: shadeHex(hero.color, -0.28),
    accent: vp.accent,
    hat: hero.hat,
    accessory: hero.accessory,
    accessoryColor: hero.accessoryColor,
    headRowOffset: headYOffset,
    scale: heroScale,
    walkFrame,
    grounded: hopLift < 0.8,
    vy: Math.cos(hopPhase) > 0 ? -40 : 10,
    nowMs,
  });

  // 6. Stats row: Score, Coins, Time
  const coinsLabel = totalCoins > 0 ? `${coinsCollected}/${totalCoins}` : `${coinsCollected}`;
  ctx.fillStyle = "#F7F4E8";
  ctx.font = `700 ${Math.round(5.6 * s)}px ${fontStack}`;
  ctx.fillText(
    `ОЧКИ: ${score}   МОНЕТЫ: ${coinsLabel}   ${formatElapsedTime(elapsedSec)}`,
    80 * scaleX,
    (hasStory ? 93 : 92) * scaleY
  );

  // 7. Pulsing replay hint
  ctx.fillStyle = pulse ? vp.accentLight : "#CBD5E1";
  ctx.font = `700 ${Math.round(6.2 * s)}px ${fontStack}`;
  ctx.fillText("START — ЕЩЁ РАЗ", 80 * scaleX, 102 * scaleY);
  ctx.textAlign = "left";
}
