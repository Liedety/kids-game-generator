import type { HeroSpriteId } from "@kids-game/shared";
import { AVATAR_OPTIONS } from "../constants/avatars.ts";
import { HERO_MATRICES } from "../engine/pixelSprites.ts";

export interface PixelHeroProps {
  heroId: HeroSpriteId;
  size?: number;
  className?: string;
}

/** Crisp SVG render of a 12x12 profile hero sprite using its avatar palette. */
export function PixelHero({ heroId, size = 58, className }: PixelHeroProps) {
  const opt = AVATAR_OPTIONS.find((a) => a.id === heroId) ?? AVATAR_OPTIONS[0];
  const matrix = HERO_MATRICES[heroId] ?? HERO_MATRICES.cat;
  const gridSize = matrix.length || 12;
  const rects: Array<{ x: number; y: number; fill: string }> = [];

  for (let r = 0; r < matrix.length; r += 1) {
    const line = matrix[r];
    for (let c = 0; c < line.length; c += 1) {
      const ch = line[c];
      if (ch === ".") continue;
      let fill = opt.color;
      if (ch === "A") fill = opt.accent;
      else if (ch === "E") fill = "#14181C";
      else if (ch === "W") fill = "#F7F4E8";
      rects.push({ x: c, y: r, fill });
    }
  }

  return (
    <svg
      viewBox={`0 0 ${gridSize} ${gridSize}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
      style={{ display: "block" }}
    >
      {rects.map((px) => (
        <rect key={`${px.x}-${px.y}`} x={px.x} y={px.y} width="1" height="1" fill={px.fill} />
      ))}
    </svg>
  );
}
