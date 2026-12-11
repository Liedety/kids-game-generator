import type {
  HeroSpriteId,
  PlatformerSubgenre,
  WorldPalette,
} from "@kids-game/shared";
import { HERO_MATRICES } from "../engine/pixelSprites.ts";

export interface CartridgeCoverProps {
  subgenre?: PlatformerSubgenre;
  heroSprite?: HeroSpriteId;
  palette?: WorldPalette;
  accentColor?: string;
  title: string;
}

const DEFAULT_PALETTE: WorldPalette = {
  sky: "#15363D",
  ground: "#487857",
  platform: "#B87E40",
  accent: "#D9A414",
  hazard: "#C9483B",
};

/** Renders a crisp 4:3 pixel-art Game Boy cartridge label from subgenre, hero sprite, and palette. */
export function CartridgeCover({
  subgenre = "classic",
  heroSprite = "cat",
  palette,
  accentColor,
  title,
}: CartridgeCoverProps) {
  const p = palette ?? {
    ...DEFAULT_PALETTE,
    accent: accentColor ?? DEFAULT_PALETTE.accent,
  };
  const matrix = HERO_MATRICES[heroSprite] ?? HERO_MATRICES.cat;
  const heroColor = accentColor ?? p.accent;

  const spriteRects: Array<{ x: number; y: number; fill: string }> = [];
  const startX = subgenre === "jumper" ? 36 : 12;
  const startY = subgenre === "jumper" ? 16 : 22;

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
      className="gbc-cover-svg"
      role="img"
      aria-label={title}
      shapeRendering="crispEdges"
    >
      <rect width="64" height="48" fill={p.sky} />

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
          <rect x="24" y="34" width="8" height="4" fill={p.accent} />
          <rect x="44" y="28" width="6" height="10" fill={p.platform} />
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

      {/* Pixel hero sprite */}
      {spriteRects.map((px, idx) => (
        <rect key={idx} x={px.x} y={px.y} width="1" height="1" fill={px.fill} />
      ))}
    </svg>
  );
}
