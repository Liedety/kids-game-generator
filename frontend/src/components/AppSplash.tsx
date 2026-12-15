import { useEffect, useState } from "react";
import { prefersReducedMotion } from "./PixelWipe.tsx";

let splashCompleted = false;

/**
 * Smooth one-shot launch splash shown when the user opens the app.
 */
export function AppSplash() {
  const [visible, setVisible] = useState(() => !splashCompleted && !prefersReducedMotion());
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return undefined;

    const leaveTimer = window.setTimeout(() => {
      setLeaving(true);
    }, 760);

    const doneTimer = window.setTimeout(() => {
      splashCompleted = true;
      setVisible(false);
    }, 1180);

    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div className={`app-splash ${leaving ? "is-leaving" : ""}`} aria-hidden="true">
      <div className="app-splash-card">
        <div className="app-splash-badge">
          <img src="/icons/icon.svg" alt="" width={88} height={88} />
        </div>
        <div className="app-splash-title">ИгроДел</div>
        <div className="app-splash-dots">
          <span className="app-splash-dot is-a" />
          <span className="app-splash-dot is-b" />
          <span className="app-splash-dot is-c" />
        </div>
      </div>
    </div>
  );
}
