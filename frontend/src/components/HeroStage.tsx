import type { CSSProperties } from "react";
import type { HeroSpriteId } from "@kids-game/shared";
import { PixelHero } from "./PixelHero.tsx";

export type HeroStageState = "idle" | "listening" | "ready" | "generating" | "error";

const ARC_RECTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [1, 6, 1, 5],
  [2, 5, 1, 1],
  [2, 11, 1, 1],
  [5, 4, 1, 9],
  [6, 3, 1, 1],
  [6, 13, 1, 1],
  [9, 2, 1, 13],
];

function SoundArcs({ side }: { side: "left" | "right" }) {
  return (
    <svg
      className={`gbc-hero-arcs is-${side}`}
      viewBox="0 0 11 17"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {ARC_RECTS.map(([x, y, w, h]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} fill="currentColor" />
      ))}
    </svg>
  );
}

/**
 * The player's profile hero standing on a pixel platform above the microphone.
 * idle: breathes, listening: hops with sound arcs, ready: cheers once,
 * generating: the platform rebuilds tile by tile under it with coins popping,
 * error: shakes "no".
 */
export function HeroStage({ heroId, state }: { heroId: HeroSpriteId; state: HeroStageState }) {
  return (
    <div className={`gbc-hero-stage is-${state}`} aria-hidden="true">
      <div className="gbc-hero-coins">
        {[0, 1, 2].map((i) => (
          <span key={i} className="gbc-hero-coin" style={{ "--i": i } as CSSProperties} />
        ))}
      </div>

      <div className="gbc-hero-figure">
        <SoundArcs side="left" />
        <div className="gbc-hero-body">
          <PixelHero heroId={heroId} size={84} />
        </div>
        <SoundArcs side="right" />
        <span className="gbc-hero-star is-a" />
        <span className="gbc-hero-star is-b" />
      </div>

      <div className="gbc-hero-platform">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="gbc-hero-tile" style={{ "--i": i } as CSSProperties} />
        ))}
      </div>
      <div className="gbc-hero-shadow" />
    </div>
  );
}
