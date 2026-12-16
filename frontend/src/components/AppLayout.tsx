import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { readSelectedHero } from "../constants/avatars.ts";
import { lockAppPortrait } from "../utils/screenOrientation.ts";
import { ProgressionToast } from "../features/progression/ProgressionToast.tsx";
import { AppSplash } from "./AppSplash.tsx";
import { BottomNav } from "./BottomNav.tsx";
import { PIXEL_WIPE_OUT_MS, PixelWipe } from "./PixelWipe.tsx";

const WIPE_FLAG = "kg_wipe_in";

function tabOrder(pathname: string): number {
  if (pathname.startsWith("/profile") || pathname.startsWith("/auth")) return 2;
  if (
    pathname.startsWith("/games") ||
    pathname.startsWith("/play") ||
    pathname.startsWith("/editor")
  ) {
    return 1;
  }
  return 0;
}

function isDetailRoute(pathname: string): boolean {
  return (
    pathname.startsWith("/play/") ||
    pathname.startsWith("/editor/") ||
    pathname.startsWith("/player/") ||
    pathname.startsWith("/auth")
  );
}

export type TransitionKind = "none" | "slide-right" | "slide-left" | "push" | "pop";

export function computeRouteTransition(prevPath: string, nextPath: string): TransitionKind {
  if (prevPath === nextPath) return "none";
  const prevDetail = isDetailRoute(prevPath);
  const nextDetail = isDetailRoute(nextPath);
  if (!prevDetail && nextDetail) return "push";
  if (prevDetail && !nextDetail) return "pop";
  if (prevDetail && nextDetail) return "push";
  const prevTab = tabOrder(prevPath);
  const nextTab = tabOrder(nextPath);
  if (nextTab > prevTab) return "slide-right";
  if (nextTab < prevTab) return "slide-left";
  return "none";
}

function consumeWipeFlag(): boolean {
  try {
    if (sessionStorage.getItem(WIPE_FLAG) === "1") {
      sessionStorage.removeItem(WIPE_FLAG);
      return true;
    }
  } catch {
    // Ignore storage errors
  }
  return false;
}

const ANIM_CLASS: Record<TransitionKind, string> = {
  none: "",
  "slide-right": "anim-slide-right",
  "slide-left": "anim-slide-left",
  push: "anim-push",
  pop: "anim-pop",
};

export function AppLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const prevPathRef = useRef(location.pathname);
  const [transition, setTransition] = useState<TransitionKind>("none");
  const [showWipeOut, setShowWipeOut] = useState(false);

  const isGamePageRoute =
    location.pathname.startsWith("/play/") ||
    location.pathname.startsWith("/editor/") ||
    location.pathname.startsWith("/player/");

  // Guarantee strict portrait orientation on all non-game routes (menus, create, profile, auth)
  // while PlayPage owns landscape lock exclusively during active gameplay.
  useEffect(() => {
    if (!isGamePageRoute) {
      if (typeof document !== "undefined") {
        document.body.classList.remove("is-landscape-play");
      }
      void lockAppPortrait();
    }
  }, [isGamePageRoute, location.pathname]);

  if (prevPathRef.current !== location.pathname) {
    const prev = prevPathRef.current;
    prevPathRef.current = location.pathname;
    const isWipeHandoff =
      Boolean((location.state as { fromGeneration?: boolean } | null)?.fromGeneration) ||
      consumeWipeFlag();
    if (isWipeHandoff) {
      setTransition("none");
      setShowWipeOut(true);
    } else {
      setShowWipeOut(false);
      setTransition(computeRouteTransition(prev, location.pathname));
    }
  }

  useEffect(() => {
    if (!showWipeOut) return undefined;
    const timer = window.setTimeout(() => setShowWipeOut(false), PIXEL_WIPE_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [showWipeOut]);

  return (
    <div className="gbc-shell">
      <div className="studio-phone-notch" aria-hidden="true" />
      <main
        key={location.pathname}
        className={`gbc-main ${ANIM_CLASS[transition]}`}
      >
        {children}
      </main>

      {!isGamePageRoute && <BottomNav />}

      {showWipeOut && <PixelWipe phase="out" heroId={readSelectedHero()} />}
      <ProgressionToast />
      <AppSplash />
    </div>
  );
}
