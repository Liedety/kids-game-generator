import type { HeroSpriteId } from "@kids-game/shared";
import { PixelHero } from "./PixelHero.tsx";

export type PixelWipePhase = "in" | "out";

/**
 * Smooth studio curtain transition with the player's cartoon sticker character
 * (replaces the old pixel-grid dissolve).
 */
export function PixelWipe({ phase, heroId }: { phase: PixelWipePhase; heroId?: HeroSpriteId }) {
  return (
    <div className={`studio-wipe is-${phase}`} aria-hidden="true">
      <div className="studio-wipe-band" />
      <div className="studio-wipe-center">
        {heroId && (
          <div className="studio-wipe-hero">
            <PixelHero heroId={heroId} size={96} />
          </div>
        )}
      </div>
    </div>
  );
}

export const PIXEL_WIPE_IN_MS = 420;
export const PIXEL_WIPE_OUT_MS = 600;

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
