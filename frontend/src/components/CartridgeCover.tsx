import type {
  HeroSpriteId,
  PlatformerSubgenre,
  WorldPalette,
} from "@kids-game/shared";
import { HERO_MATRICES } from "../engine/pixelSprites.ts";

export interface CartridgeCoverProps {
  mode?: string;
  subgenre?: PlatformerSubgenre;
  heroSprite?: HeroSpriteId;
  palette?: WorldPalette;
  accentColor?: string;
  title: string;
  /** Crop the 4:3 art to a wider 16:10 frame (used by the featured showcase card). */
  wide?: boolean;
}

const DEFAULT_PALETTE: WorldPalette = {
  sky: "#15363D",
  ground: "#487857",
  platform: "#B87E40",
  accent: "#D9A414",
  hazard: "#C9483B",
};

/** Renders a crisp 4:3 pixel-art cartridge label from mode, subgenre, hero sprite, and palette. */
export function CartridgeCover({
  mode = "platformer",
  subgenre = "classic",
  heroSprite = "cat",
  palette,
  accentColor,
  title,
  wide = false,
}: CartridgeCoverProps) {
  const p = palette ?? {
    ...DEFAULT_PALETTE,
    accent: accentColor ?? DEFAULT_PALETTE.accent,
  };
  const matrix = HERO_MATRICES[heroSprite] ?? HERO_MATRICES.cat;
  const heroColor = accentColor ?? p.accent;
  const isShooter = mode === "shooter";
  const isPuzzle = mode === "puzzle";
  const isFree = mode === "free";

  const spriteRects: Array<{ x: number; y: number; fill: string }> = [];
  const startX = isShooter
    ? 26
    : isPuzzle
      ? 14
      : isFree
        ? 14
        : subgenre === "jumper"
          ? 35
          : subgenre === "runner"
            ? 9
            : subgenre === "obby"
              ? 8
              : 11;
  const startY = isShooter
    ? 32
    : isPuzzle
      ? 24
      : isFree
        ? 18
        : subgenre === "jumper"
          ? 12
          : subgenre === "runner"
            ? 26
            : 18;

  for (let row = 0; row < matrix.length; row += 1) {
    const line = matrix[row];
    for (let col = 0; col < line.length; col += 1) {
      const ch = line[col];
      if (ch === ".") continue;
      let fill = heroColor;
      if (ch === "A") fill = p.accent;
      else if (ch === "E") fill = "#14181C";
      else if (ch === "W") fill = "#F7F4E8";
      spriteRects.push({
        x: startX + col,
        y: startY + row,
        fill,
      });
    }
  }

  return (
    <svg
      viewBox="0 0 64 48"
      className={wide ? "gbc-cover-svg gbc-cover-svg--wide" : "gbc-cover-svg"}
      preserveAspectRatio={wide ? "xMidYMid slice" : "xMidYMid meet"}
      role="img"
      aria-label={title}
      shapeRendering="crispEdges"
    >
      <rect width="64" height="48" fill={isShooter ? "#0E1B24" : p.sky} />

      {isShooter ? (
        <>
          {/* Starry space background */}
          <rect x="6" y="5" width="2" height="2" fill="#F2EFE6" opacity="0.85" />
          <rect x="21" y="13" width="1" height="1" fill="#F2EFE6" opacity="0.7" />
          <rect x="44" y="4" width="2" height="2" fill="#F2EFE6" opacity="0.8" />
          <rect x="56" y="18" width="1" height="1" fill="#F2EFE6" opacity="0.75" />
          <rect x="12" y="29" width="1" height="1" fill="#F2EFE6" opacity="0.65" />

          {/* Top formation of pixel enemy ships */}
          <rect x="10" y="8" width="8" height="4" fill={p.hazard} />
          <rect x="12" y="12" width="4" height="2" fill={p.hazard} />
          <rect x="28" y="6" width="8" height="4" fill={p.hazard} />
          <rect x="30" y="10" width="4" height="2" fill={p.hazard} />
          <rect x="46" y="8" width="8" height="4" fill={p.hazard} />
          <rect x="48" y="12" width="4" height="2" fill={p.hazard} />

          {/* Hero laser shot */}
          <rect x="31" y="18" width="2" height="10" fill={p.accent} />
          <rect x="31" y="16" width="2" height="3" fill="#FFF4C2" />
        </>
      ) : isPuzzle ? (
        <>
          {/* Puzzle stone room walls, target tile & pushable crate */}
          <rect x="0" y="0" width="64" height="6" fill={p.ground} />
          <rect x="0" y="42" width="64" height="6" fill={p.ground} />
          <rect x="0" y="0" width="6" height="48" fill={p.ground} />
          <rect x="58" y="0" width="6" height="48" fill={p.ground} />
          <rect x="44" y="25" width="8" height="8" fill={p.accent} opacity="0.35" />
          <rect x="46" y="27" width="4" height="4" fill={p.accent} />
          <rect x="29" y="24" width="10" height="10" fill={p.platform} />
          <rect x="31" y="26" width="6" height="6" fill={p.accent} opacity="0.7" />
        </>
      ) : isFree ? (
        <>
          {/* Top-down dungeon/arena border walls */}
          <rect x="0" y="0" width="64" height="5" fill={p.ground} />
          <rect x="0" y="43" width="64" height="5" fill={p.ground} />
          <rect x="0" y="0" width="5" height="48" fill={p.ground} />
          <rect x="59" y="0" width="5" height="48" fill={p.ground} />
          {/* Top-down inner pillars / destructible crates */}
          <rect x="10" y="8" width="8" height="6" fill={p.platform} />
          <rect x="30" y="12" width="7" height="7" fill={p.platform} />
          <rect x="27" y="32" width="8" height="6" fill={p.platform} />
          {/* Top-down enemy / hazard */}
          <rect x="44" y="11" width="7" height="7" fill={p.hazard} />
          <rect x="46" y="13" width="3" height="2" fill="#FFF4C2" />
          {/* Collectible & exit portal */}
          <rect x="13" y="34" width="4" height="4" fill={p.accent} />
          <rect x="47" y="30" width="8" height="8" fill={p.accent} opacity="0.35" />
          <rect x="49" y="32" width="4" height="4" fill="#FFF4C2" />
        </>
      ) : (
        <>
          {/* Background clouds or stars */}
          {subgenre === "jumper" ? (
            <>
              <rect x="8" y="6" width="2" height="2" fill="#F2EFE6" />
              <rect x="26" y="10" width="2" height="2" fill="#F2EFE6" />
              <rect x="52" y="7" width="2" height="2" fill="#F2EFE6" />
            </>
          ) : (
            <>
              <rect x="7" y="9" width="15" height="5" fill="#DCEAE5" opacity="0.32" />
              <rect x="38" y="7" width="17" height="5" fill="#DCEAE5" opacity="0.28" />
            </>
          )}

          {/* Ground / Hazard band */}
          {subgenre === "obby" ? (
            <rect x="0" y="39" width="64" height="9" fill={p.hazard} />
          ) : (
            <rect x="0" y="38" width="64" height="10" fill={p.ground} />
          )}

          {/* Subgenre platforms */}
          {subgenre === "jumper" ? (
            <>
              <rect x="10" y="34" width="16" height="4" fill={p.platform} />
              <rect x="32" y="24" width="18" height="4" fill={p.platform} />
              <rect x="16" y="13" width="16" height="4" fill={p.accent} />
            </>
          ) : subgenre === "obby" ? (
            <>
              <rect x="6" y="30" width="16" height="4" fill={p.platform} />
              <rect x="26" y="25" width="14" height="4" fill={p.platform} />
              <rect x="44" y="20" width="15" height="4" fill={p.accent} />
            </>
          ) : subgenre === "runner" ? (
            <>
              <rect x="27" y="34" width="8" height="4" fill={p.accent} />
              <rect x="45" y="28" width="6" height="10" fill={p.platform} />
            </>
          ) : (
            <>
              <rect x="8" y="30" width="18" height="4" fill={p.platform} />
              <rect x="35" y="22" width="19" height="4" fill={p.platform} />
            </>
          )}

          {/* Collectible pixel dot */}
          <rect x="50" y="14" width="4" height="4" fill={p.accent} />
          <rect x="51" y="15" width="2" height="2" fill="#FFF4C2" />
        </>
      )}

      {/* Pixel hero sprite */}
      {spriteRects.map((px, idx) => (
        <rect key={idx} x={px.x} y={px.y} width="1" height="1" fill={px.fill} />
      ))}
    </svg>
  );
}
