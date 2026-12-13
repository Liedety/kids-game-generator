import type { HeroSpriteId } from "@kids-game/shared";
import { getStickerSvgForAvatar } from "../constants/avatars.ts";
import { svgMarkupToDataUrl } from "../engine/stickerEngine/svgCache.ts";

export interface PixelHeroProps {
  heroId: HeroSpriteId;
  size?: number;
  className?: string;
}

/** Crisp Cartoon Sticker Vector render of the active hero avatar (shared 1:1 across Profile, Auth & Creator). */
export function PixelHero({ heroId, size = 58, className }: PixelHeroProps) {
  const svgMarkup = getStickerSvgForAvatar(heroId);
  const src = svgMarkupToDataUrl(svgMarkup);

  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      aria-hidden="true"
      draggable={false}
      className={className}
      style={{
        display: "block",
        width: `${size}px`,
        height: `${size}px`,
        objectFit: "contain",
      }}
    />
  );
}
