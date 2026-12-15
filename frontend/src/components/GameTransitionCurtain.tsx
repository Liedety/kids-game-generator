import type { HeroSpriteId } from "@kids-game/shared";
import { PixelHero } from "./PixelHero.tsx";

export interface GameTransitionCurtainProps {
  kind: "enter" | "exit";
  phase: "in" | "out";
  title: string;
  heroId: HeroSpriteId;
  toEdit?: boolean;
}

/**
 * Smooth opaque loading curtain shown when entering landscape gameplay
 * and when exiting back to portrait poster or editor.
 */
export function GameTransitionCurtain({
  kind,
  phase,
  title,
  heroId,
  toEdit = false,
}: GameTransitionCurtainProps) {
  const subtitle =
    kind === "enter"
      ? "Запускаем игру..."
      : toEdit
        ? "Открываем редактор..."
        : "Возвращаемся...";

  return (
    <div
      className={`studio-stage-curtain is-${kind} is-${phase}`}
      role="status"
      aria-live="polite"
    >
      <div className="studio-stage-curtain-band" aria-hidden="true" />
      <div className="studio-stage-curtain-card">
        <div className="studio-stage-curtain-hero">
          <PixelHero heroId={heroId} size={76} />
        </div>
        <div className="studio-stage-curtain-title">{title}</div>
        <div className="studio-stage-curtain-sub">{subtitle}</div>
        <div className="studio-stage-curtain-bar" aria-hidden="true">
          <div className="studio-stage-curtain-fill" />
        </div>
      </div>
    </div>
  );
}
