import {
  expandCustomSpriteHalf,
  normalizeCustomSpriteHalf,
  type FreeLoseType,
} from "@kids-game/shared";
import { shadeHex, type VisualPalette } from "./paletteShade.ts";
import {
  detectMatrixHeadRow,
  HERO_HEAD_Y_OFFSET,
  HERO_MATRICES,
  renderHeroWithGear16Bit,
} from "./pixelSprites.ts";
import { wrapRetroText } from "./storyIntroCard.ts";
import type { VictoryHeroInfo } from "./victoryScreen.ts";

export interface GameOverHeroInfo extends VictoryHeroInfo {
  name?: string;
}

export interface GameOverScreenOptions {
  vp: VisualPalette;
  hero: GameOverHeroInfo;
  headline: string;
  subtitle: string;
  loseReason?: FreeLoseType;
  stageIndex: number;
  totalStages: number;
  stageName?: string;
  attempt: number;
  score: number;
  objectiveText: string;
  elapsedSec: number;
  lostElapsedSec: number;
  scaleX: number;
  scaleY: number;
  nowMs: number;
  fontStack: string;
}

const HP_HEADLINES = [
  "ОЙ! НЕ ПОЛУЧИЛОСЬ",
  "ГЕРОЙ УСТАЛ!",
  "ПОЧТИ ПРОШЁЛ!",
  "ДАВАЙ ЕЩЁ РАЗ!",
] as const;

const CAUGHT_HEADLINES = [
  "ПОПАЛСЯ!",
  "ТЕБЯ ДОГНАЛИ!",
  "ХИТРАЯ ПОГОНЯ!",
] as const;

const TIMER_HEADLINES = [
  "ВРЕМЯ ВЫШЛО!",
  "ВРЕМЯ ПРОЛЕТЕЛО!",
] as const;

const CRACKED_HEART_MATRIX = [
  "........",
  ".##..##.",
  "###.###.",
  "##.###..",
  ".##.###.",
  "..##.#..",
  "...#....",
  "........",
];

const HOURGLASS_MATRIX = [
  ".######.",
  ".#WWWW#.",
  "..####..",
  "...##...",
  "...##...",
  "..#AA#..",
  ".#AAAA#.",
  ".######.",
];

const ALERT_MATRIX = [
  "...##...",
  "..####..",
  "..#WW#..",
  "..#WW#..",
  "..#WW#..",
  "..####..",
  "..#WW#..",
  "...##...",
];

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function drawEmblemMatrix(
  ctx: CanvasRenderingContext2D,
  matrix: string[],
  x: number,
  y: number,
  pix: number,
  primary: string,
  accent: string
): void {
  for (let r = 0; r < matrix.length; r += 1) {
    const line = matrix[r];
    for (let c = 0; c < line.length; c += 1) {
      const ch = line[c];
      if (ch === ".") continue;
      ctx.fillStyle = ch === "W" ? "#FFF9E6" : ch === "A" ? accent : primary;
      ctx.fillRect(Math.round(x + c * pix), Math.round(y + r * pix), pix, pix);
    }
  }
}

/**
 * Picks varied, kid-friendly Russian Game Over headline and encouragement subtitle.
 */
export function pickGameOverCopy(
  reason: FreeLoseType | undefined,
  heroName: string,
  seed: number,
  attempt: number
): { headline: string; subtitle: string } {
  const safeHero = (heroName || "Герой").trim().slice(0, 20) || "Герой";
  const idxSeed = Math.abs(Math.trunc(seed) + Math.trunc(attempt) * 7);

  if (reason === "caught") {
    const subtitles = [
      `${safeHero} попался в лапы! Срезай углы рывком на B!`,
      "Сбивай погоню кнопкой A и не давай себя зажать!",
    ];
    return {
      headline: CAUGHT_HEADLINES[idxSeed % CAUGHT_HEADLINES.length],
      subtitle: subtitles[idxSeed % subtitles.length],
    };
  }

  if (reason === "timer_out") {
    const subtitles = [
      "Чуть-чуть не хватило! Ускоряйся рывком на B!",
      "Таймер обнулился — попробуй более короткий путь!",
    ];
    return {
      headline: TIMER_HEADLINES[idxSeed % TIMER_HEADLINES.length],
      subtitle: subtitles[idxSeed % subtitles.length],
    };
  }

  const subtitles = [
    `${safeHero} сбился с ног — жми B для рывка!`,
    `Хитрые ловушки, но ${safeHero} точно справится!`,
    "Переведи дух — в этот раз всё получится!",
    "Уходи от ударов рывком на B и держи дистанцию!",
  ];
  return {
    headline: HP_HEADLINES[idxSeed % HP_HEADLINES.length],
    subtitle: subtitles[idxSeed % subtitles.length],
  };
}

/**
 * Expressive 16-bit Game Over screen with hero vignette, dizzy stars, attempt info,
 * and encouraging retry prompt. Never calls ctx.save()/ctx.restore().
 */
export function renderGameOverScreen16Bit(
  ctx: CanvasRenderingContext2D,
  opts: GameOverScreenOptions
): void {
  const {
    vp,
    hero,
    headline,
    subtitle,
    loseReason,
    stageIndex,
    totalStages,
    stageName,
    attempt,
    score,
    objectiveText,
    elapsedSec,
    lostElapsedSec,
    scaleX,
    scaleY,
    nowMs,
    fontStack,
  } = opts;
  const s = Math.min(scaleX, scaleY);
  const fullW = 160 * scaleX;
  const fullH = 120 * scaleY;
  const fade = Math.max(0.25, Math.min(1, lostElapsedSec / 0.25));

  // 1. Dark backdrop scrim
  ctx.fillStyle = `rgba(8, 12, 18, ${(0.74 * fade).toFixed(2)})`;
  ctx.fillRect(0, 0, fullW, fullH);

  // 2. Subtle drifting pixel embers outside the card
  const emberColors = ["#EF4444", "#F59E0B", "#94A3B8", vp.accent];
  for (let i = 0; i < 12; i += 1) {
    const col = emberColors[i % emberColors.length];
    const rise = (lostElapsedSec * (10 + (i % 3) * 4) + i * 21) % 120;
    const ex = ((i * 31 + Math.round(Math.sin(lostElapsedSec * 2 + i) * 4)) % 154 + 3) * scaleX;
    const ey = (120 - rise) * scaleY;
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(ex), Math.round(ey), Math.max(2, Math.round(1.3 * s)), Math.max(2, Math.round(1.3 * s)));
  }

  // 3. Framed 16-bit retro card
  const boxX = 14 * scaleX;
  const boxY = 12 * scaleY;
  const boxW = 132 * scaleX;
  const boxH = 96 * scaleY;
  const pulse = Math.floor(nowMs / 340) % 2 === 0;

  ctx.fillStyle = "rgba(10, 16, 22, 0.94)";
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = pulse ? "#EF4444" : "#F59E0B";
  ctx.lineWidth = Math.max(2, 2 * s);
  ctx.strokeRect(boxX + 1 * scaleX, boxY + 1 * scaleY, boxW - 2 * scaleX, boxH - 2 * scaleY);
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = Math.max(1, 1 * s);
  ctx.strokeRect(boxX + 3.5 * scaleX, boxY + 3.5 * scaleY, boxW - 7 * scaleX, boxH - 7 * scaleY);

  // Corner pixel rivets
  const riv = Math.max(2, Math.round(1.5 * s));
  ctx.fillStyle = "#F59E0B";
  ctx.fillRect(Math.round(boxX + 5 * scaleX), Math.round(boxY + 5 * scaleY), riv, riv);
  ctx.fillRect(Math.round(boxX + boxW - 6.5 * scaleX), Math.round(boxY + 5 * scaleY), riv, riv);
  ctx.fillRect(Math.round(boxX + 5 * scaleX), Math.round(boxY + boxH - 6.5 * scaleY), riv, riv);
  ctx.fillRect(Math.round(boxX + boxW - 6.5 * scaleX), Math.round(boxY + boxH - 6.5 * scaleY), riv, riv);

  // 4. Top metadata row
  const shortStage = (stageName || "").trim().slice(0, 14);
  const stageMeta = shortStage
    ? `ЭТАП ${stageIndex + 1}/${totalStages} · ${shortStage}`
    : `ЭТАП ${stageIndex + 1}/${totalStages}`;
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(4.4 * s)}px ${fontStack}`;
  ctx.textAlign = "left";
  ctx.fillStyle = "#94A3B8";
  ctx.fillText(stageMeta, 21 * scaleX, 20.5 * scaleY);
  ctx.textAlign = "right";
  ctx.fillStyle = "#FBBF24";
  ctx.fillText(`ПОПЫТКА #${Math.max(1, attempt)}`, 139 * scaleX, 20.5 * scaleY);

  // 5. Bold headline with 1px shadow
  ctx.textAlign = "center";
  ctx.font = `700 ${Math.round(7.6 * s)}px ${fontStack}`;
  ctx.fillStyle = "#121820";
  ctx.fillText(headline, 80 * scaleX + Math.max(1, s * 0.5), 31 * scaleY + Math.max(1, s * 0.5));
  ctx.fillStyle = "#FF8A80";
  ctx.fillText(headline, 80 * scaleX, 31 * scaleY);

  // 6. Center vignette: cracked stone pedestal + hero + dizzy stars + reason emblem
  const pedW = 34 * scaleX;
  const pedH = 8 * scaleY;
  const pedX = 80 * scaleX - pedW / 2;
  const pedY = 62 * scaleY;
  ctx.fillStyle = "#334155";
  ctx.fillRect(pedX, pedY, pedW, pedH);
  ctx.fillStyle = "#64748B";
  ctx.fillRect(pedX, pedY, pedW, Math.max(2, 1.8 * scaleY));
  ctx.fillStyle = "#1E293B";
  ctx.fillRect(pedX + 12 * scaleX, pedY + 2 * scaleY, 2 * scaleX, 4 * scaleY);
  ctx.fillRect(pedX + 20 * scaleX, pedY + 3 * scaleY, 3 * scaleX, 3 * scaleY);

  const validHalf = normalizeCustomSpriteHalf(hero.customSpriteHalf);
  const heroMatrix = validHalf
    ? expandCustomSpriteHalf(validHalf)
    : HERO_MATRICES[hero.sprite] ?? HERO_MATRICES.fox;
  const headYOffset = validHalf
    ? detectMatrixHeadRow(heroMatrix)
    : HERO_HEAD_Y_OFFSET[hero.sprite] ?? 1;
  const heroScale = Math.max(1, Math.round(1.55 * s));
  const sway = Math.round(Math.sin(nowMs * 0.008) * 1.4 * s);
  const heroDrawX = 80 * scaleX - (12 * heroScale) / 2 + sway;
  const heroDrawY = pedY - 12 * heroScale;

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
    squashX: 1,
    squashY: 1,
    grounded: true,
    nowMs,
    spriteId: hero.sprite,
  });

  // 3 orbiting golden dizzy stars above hero head
  const starPix = Math.max(2, Math.round(1.2 * s));
  for (let i = 0; i < 3; i += 1) {
    const ang = nowMs * 0.007 + (i * Math.PI * 2) / 3;
    const sx = 80 * scaleX + Math.cos(ang) * 11 * scaleX;
    const sy = heroDrawY - 3 * scaleY + Math.sin(ang) * 2.2 * scaleY;
    ctx.fillStyle = i % 2 === 0 ? "#FFE066" : "#FDE047";
    ctx.fillRect(Math.round(sx), Math.round(sy), starPix, starPix);
  }

  // Pixel reason emblem beside hero
  const emblemMatrix =
    loseReason === "timer_out"
      ? HOURGLASS_MATRIX
      : loseReason === "caught"
        ? ALERT_MATRIX
        : CRACKED_HEART_MATRIX;
  const emblemPix = Math.max(1, Math.round(1.15 * s));
  drawEmblemMatrix(
    ctx,
    emblemMatrix,
    105 * scaleX,
    pedY - 13 * scaleY,
    emblemPix,
    loseReason === "timer_out" ? "#38BDF8" : "#EF4444",
    "#FFE066"
  );

  // 7. Encouraging subtitle (wrapped up to 2 lines)
  const subLines = wrapRetroText(subtitle, 34, 2);
  ctx.fillStyle = "#DCE7F2";
  ctx.font = `700 ${Math.round(4.6 * s)}px ${fontStack}`;
  for (let i = 0; i < subLines.length; i += 1) {
    ctx.fillText(subLines[i], 80 * scaleX, (76 + i * 5.6) * scaleY);
  }

  // 8. Compact run stats row
  ctx.fillStyle = "#CBD5E1";
  ctx.font = `700 ${Math.round(4.8 * s)}px ${fontStack}`;
  ctx.fillText(
    `ОЧКИ: ${score}   ${objectiveText}   ${formatClock(elapsedSec)}`,
    80 * scaleX,
    89.5 * scaleY
  );

  // 9. Pulsing retry pill
  const pillW = 92 * scaleX;
  const pillH = 10 * scaleY;
  const pillX = 80 * scaleX - pillW / 2;
  const pillY = 95 * scaleY;
  ctx.fillStyle = pulse ? "#991B1B" : "#7F1D1D";
  ctx.fillRect(pillX, pillY, pillW, pillH);
  ctx.strokeStyle = pulse ? "#FFE066" : "#F87171";
  ctx.lineWidth = Math.max(1, s);
  ctx.strokeRect(pillX, pillY, pillW, pillH);

  ctx.fillStyle = pulse ? "#FFF9E6" : "#F7F4E8";
  ctx.font = `700 ${Math.round(5.4 * s)}px ${fontStack}`;
  ctx.fillText("A / ЗАНОВО — ЕЩЁ РАЗ", 80 * scaleX, pillY + pillH / 2);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}
