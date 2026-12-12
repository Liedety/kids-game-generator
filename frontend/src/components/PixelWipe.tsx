import type { CSSProperties } from "react";
import type { HeroSpriteId } from "@kids-game/shared";
import { PixelHero } from "./PixelHero.tsx";

export type PixelWipePhase = "in" | "out";

const COLS = 8;
const ROWS = 15;
const CELL_COLORS = ["var(--gbc-shell)", "var(--gbc-border)", "var(--gbc-shell)", "var(--gbc-accent)"];

/**
 * Full-screen pixel dissolve used between screens.
 * "in" covers the screen diagonally, "out" uncovers it in the same order.
 * An optional profile hero pops in the middle while the screen is covered.
 */
export function PixelWipe({ phase, heroId }: { phase: PixelWipePhase; heroId?: HeroSpriteId }) {
  const cells = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const order = r + c;
      cells.push(
        <span
          key={`${r}-${c}`}
          className="gbc-wipe-cell"
          style={
            {
              "--d": order,
              background: CELL_COLORS[(r * 5 + c * 3) % CELL_COLORS.length],
            } as CSSProperties
          }
        />
      );
    }
  }

  return (
    <div className={`gbc-pixel-wipe is-${phase}`} aria-hidden="true">
      {cells}
      {heroId && (
        <div className="gbc-wipe-hero">
          <PixelHero heroId={heroId} size={96} />
        </div>
      )}
    </div>
  );
}

export const PIXEL_WIPE_IN_MS = 660;
export const PIXEL_WIPE_OUT_MS = 620;

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
