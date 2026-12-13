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

export interface StoryIntroState {
  introCardActive: boolean;
  introCardElapsed: number;
}

export interface StoryIntroHeroInfo {
  sprite: HeroSpriteId;
  color: string;
  hat?: HeroHatType;
  accessory?: HeroAccessoryType;
  accessoryColor?: string;
  customSpriteHalf?: string[];
}

export interface StoryIntroCardOptions {
  vp: VisualPalette;
  title: string;
  introLine: string;
  hero: StoryIntroHeroInfo;
  elapsedSec: number;
  scaleX: number;
  scaleY: number;
  nowMs: number;
  fontStack: string;
}

/**
 * Word-wraps a short story line into at most `maxLines` lines of `maxChars` characters.
 */
export function wrapRetroText(
  text: string,
  maxChars: number,
  maxLines: number
): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) break;
      current = word.slice(0, maxChars);
    } else {
      lines.push(word.slice(0, maxChars));
      if (lines.length >= maxLines) break;
      current = "";
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines) {
    const joined = lines.join(" ");
    if (joined.length < cleaned.length) {
      const last = lines[maxLines - 1];
      lines[maxLines - 1] =
        last.length > maxChars - 3
          ? `${last.slice(0, Math.max(1, maxChars - 3)).trimEnd()}...`
          : `${last}...`;
    }
  }

  return lines;
}

/**
 * Advances the pre-level story intro card. Returns `true` while gameplay should remain paused.
 */
export function stepStoryIntroCard(
  state: StoryIntroState,
  dt: number,
  dismissPressed: boolean
): boolean {
  if (!state.introCardActive) {
    return false;
  }
  state.introCardElapsed += dt;
  if (dismissPressed) {
    state.introCardActive = false;
    return false;
  }
  return true;
}

/**
 * Genre-agnostic 16-bit story intro dialogue card rendered before Level 1.
 * Never calls ctx.save() / ctx.restore().
 */
export function renderStoryIntroCard16Bit(
  ctx: CanvasRenderingContext2D,
  opts: StoryIntroCardOptions
): void {
  const { vp, title, introLine, hero, elapsedSec, scaleX, scaleY, nowMs, fontStack } = opts;
  const s = Math.min(scaleX, scaleY);
  const fullW = 160 * scaleX;
  const fullH = 120 * scaleY;

  // 1. Subtle dark scrim over the live starting level
  ctx.fillStyle = "rgba(8, 14, 22, 0.58)";
  ctx.fillRect(0, 0, fullW, fullH);

  // 2. Framed retro dialogue box
  const boxX = 12 * scaleX;
  const boxY = 18 * scaleY;
  const boxW = 136 * scaleX;
  const boxH = 84 * scaleY;
  const pulse = Math.floor(nowMs / 380) % 2 === 0;

  ctx.fillStyle = "rgba(10, 16, 22, 0.94)";
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = pulse ? vp.accentLight : vp.accent;
  ctx.lineWidth = Math.max(2, 2 * s);
  ctx.strokeRect(boxX + 1 * scaleX, boxY + 1 * scaleY, boxW - 2 * scaleX, boxH - 2 * scaleY);
  ctx.strokeStyle = vp.accentDark;
  ctx.lineWidth = Math.max(1, 1 * s);
  ctx.strokeRect(boxX + 3.5 * scaleX, boxY + 3.5 * scaleY, boxW - 7 * scaleX, boxH - 7 * scaleY);

  // 3. Game title header
  const displayTitle = title.length > 24 ? `${title.slice(0, 21).trimEnd()}...` : title;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = vp.accentLight;
  ctx.font = `700 ${Math.round(7.6 * s)}px ${fontStack}`;
  ctx.fillText(displayTitle.toUpperCase(), 80 * scaleX, 31 * scaleY);

  // Divider bar
  ctx.fillStyle = vp.accentDark;
  ctx.fillRect(boxX + 10 * scaleX, 35 * scaleY, boxW - 20 * scaleX, Math.max(1, 1 * scaleY));

  // 4. Left hero portrait frame with live paper-doll gear
  const portX = 20 * scaleX;
  const portY = 43 * scaleY;
  const portW = 30 * scaleX;
  const portH = 30 * scaleY;
  ctx.fillStyle = "rgba(22, 34, 46, 0.95)";
  ctx.fillRect(portX, portY, portW, portH);
  ctx.strokeStyle = vp.accent;
  ctx.lineWidth = Math.max(1, Math.round(1.2 * s));
  ctx.strokeRect(portX, portY, portW, portH);

  const validHalf = normalizeCustomSpriteHalf(hero.customSpriteHalf);
  const heroMatrix = validHalf
    ? expandCustomSpriteHalf(validHalf)
    : HERO_MATRICES[hero.sprite] ?? HERO_MATRICES.cat;
  const headYOffset = validHalf
    ? detectMatrixHeadRow(heroMatrix)
    : HERO_HEAD_Y_OFFSET[hero.sprite] ?? 0;

  const heroScale = Math.max(1, Math.round(1.7 * s));
  const bobY = Math.round(Math.sin(elapsedSec * 4) * 1.2 * scaleY);
  const heroDrawX = portX + (portW - 12 * heroScale) / 2;
  const heroDrawY = portY + (portH - 12 * heroScale) / 2 + 2 * scaleY + bobY;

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
    walkFrame: Math.floor(nowMs / 320) % 2 === 0 ? 0 : 1,
    grounded: true,
    vy: 0,
    nowMs,
  });

  // 5. Right story text lines
  const lines = wrapRetroText(introLine, 21, 4);
  ctx.textAlign = "left";
  ctx.fillStyle = "#F7F4E8";
  ctx.font = `700 ${Math.round(5.4 * s)}px ${fontStack}`;
  const textX = 56 * scaleX;
  const textStartY = lines.length <= 2 ? 54 * scaleY : 48.5 * scaleY;
  const lineStepY = 7.6 * scaleY;
  for (let i = 0; i < lines.length; i += 1) {
    ctx.fillText(lines[i], textX, textStartY + i * lineStepY);
  }

  // 6. Pulsing dismiss prompt
  ctx.textAlign = "center";
  ctx.fillStyle = pulse ? vp.accentLight : "#CBD5E1";
  ctx.font = `700 ${Math.round(5.6 * s)}px ${fontStack}`;
  ctx.fillText("НАЖМИ КНОПКУ — СТАРТ", 80 * scaleX, 92 * scaleY);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}
