import { useEffect, useState } from "react";
import type { HeroSpriteId } from "@kids-game/shared";
import { Sparkles } from "lucide-react";
import { PixelHero } from "./PixelHero.tsx";

export type GameLoadingMode = "create" | "edit" | "load";

const STEPS_BY_MODE: Record<GameLoadingMode, readonly string[]> = {
  create: ["Придумываем мир", "Рисуем героев", "Строим уровни"],
  edit: ["Читаем правку", "Меняем мир", "Проверяем уровни"],
  load: ["Открываем игру", "Готовим мир", "Почти готово"],
};

export function GameLoadingScreen({
  mode,
  heroId = "shark",
}: {
  mode: GameLoadingMode;
  heroId?: HeroSpriteId;
}) {
  const steps = STEPS_BY_MODE[mode];
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    setStepIdx(0);
    const id = window.setInterval(() => {
      setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
    }, 1500);
    return () => window.clearInterval(id);
  }, [mode, steps.length]);

  const progressPct = Math.round(((stepIdx + 1) / steps.length) * 88 + 8);

  return (
    <div className="studio-loading-screen" role="status" aria-live="polite">
      <div className="studio-loading-card">
        <div className="studio-loading-scene" aria-hidden="true">
          <div className="studio-loading-sparkle is-a">
            <Sparkles size={16} strokeWidth={2.4} />
          </div>
          <div className="studio-loading-sparkle is-b">
            <Sparkles size={14} strokeWidth={2.4} />
          </div>

          <div className="studio-loading-hero">
            <PixelHero heroId={heroId} size={78} />
          </div>

          <div className="studio-loading-track">
            <span className="studio-loading-plat is-p1" />
            <span className="studio-loading-plat is-p2" />
            <span className="studio-loading-plat is-p3" />
          </div>
        </div>

        <div className="studio-loading-label">{steps[stepIdx]}</div>

        <div className="studio-loading-bar-wrap">
          <div
            className="studio-loading-bar-fill"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="studio-loading-dots" aria-hidden="true">
          {steps.map((_, idx) => (
            <span
              key={idx}
              className={`studio-loading-dot ${idx <= stepIdx ? "is-on" : ""}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
