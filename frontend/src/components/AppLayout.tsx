import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { readSelectedHero } from "../constants/avatars.ts";
import { lockAppPortrait, lockGameLandscape } from "../utils/screenOrientation.ts";
import { BottomNav } from "./BottomNav.tsx";
import { PIXEL_WIPE_OUT_MS, PixelWipe } from "./PixelWipe.tsx";

const WIPE_FLAG = "kg_wipe_in";

function tabOrder(pathname: string): number {
  if (pathname.startsWith("/profile") || pathname.startsWith("/auth")) return 2;
  if (pathname.startsWith("/games") || pathname.startsWith("/play")) return 1;
  return 0;
}

type TransitionKind = "none" | "slide-right" | "slide-left";

const ANIM_CLASS: Record<TransitionKind, string> = {
  none: "",
  "slide-right": "anim-slide-right",
  "slide-left": "anim-slide-left",
};

export function AppLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const prevPathRef = useRef(location.pathname);
  const [transition, setTransition] = useState<TransitionKind>("none");
  const [showWipeOut, setShowWipeOut] = useState(false);

  const isPlayFullscreen = location.pathname.startsWith("/play/");

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.body.classList.toggle("is-landscape-play", isPlayFullscreen);
    }
    if (isPlayFullscreen) {
      void lockGameLandscape();
    } else if (!location.pathname.startsWith("/editor/")) {
      void lockAppPortrait();
    }
    return () => {
      if (typeof document !== "undefined") {
        document.body.classList.remove("is-landscape-play");
      }
    };
  }, [isPlayFullscreen, location.pathname]);

  if (prevPathRef.current !== location.pathname) {
    const prev = prevPathRef.current;
    prevPathRef.current = location.pathname;
    const prevTab = tabOrder(prev);
    const nextTab = tabOrder(location.pathname);
    if (nextTab !== prevTab) {
      setTransition(nextTab > prevTab ? "slide-right" : "slide-left");
    } else {
      setTransition("none");
    }
  }

  useEffect(() => {
    try {
      if (sessionStorage.getItem(WIPE_FLAG) === "1") {
        sessionStorage.removeItem(WIPE_FLAG);
        setShowWipeOut(true);
        const timer = window.setTimeout(() => setShowWipeOut(false), PIXEL_WIPE_OUT_MS);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Ignore storage errors
    }
    return undefined;
  }, [location.pathname]);

  return (
    <div className={`gbc-shell ${isPlayFullscreen ? "is-play-landscape" : ""}`}>
      {!isPlayFullscreen && <div className="studio-phone-notch" aria-hidden="true" />}
      <main
        key={location.pathname}
        className={`gbc-main ${isPlayFullscreen ? "is-play-main" : ""} ${
          showWipeOut ? "" : ANIM_CLASS[transition]
        }`}
      >
        {children}
      </main>

      {!isPlayFullscreen && <BottomNav />}

      {showWipeOut && <PixelWipe phase="out" heroId={readSelectedHero()} />}
    </div>
  );
}
