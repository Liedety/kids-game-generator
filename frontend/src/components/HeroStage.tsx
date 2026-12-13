import type { CSSProperties } from "react";
import type { HeroSpriteId } from "@kids-game/shared";
import { PixelHero } from "./PixelHero.tsx";

export type HeroStageState = "idle" | "listening" | "ready" | "generating" | "error";

function SoundArcs({ side }: { side: "left" | "right" }) {
  return (
    <svg
      className={`gbc-hero-arcs is-${side}`}
      viewBox="0 0 18 32"
      aria-hidden="true"
    >
      <path d="M5 10 Q1 16 5 22" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M11 5 Q4 16 11 27" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Cartoon sticker hero standing on a Palette C studio podium above the center microphone.
 * Renders the exact same sticker hero selected in Profile (1:1 parity).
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
          <PixelHero heroId={heroId} size={88} className="studio-hero-sticker-img" />
        </div>
        <SoundArcs side="right" />
        <span className="gbc-hero-star is-a" />
        <span className="gbc-hero-star is-b" />
      </div>

      <div className="studio-hero-podium" />
    </div>
  );
}
