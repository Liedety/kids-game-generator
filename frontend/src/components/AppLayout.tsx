import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { readSelectedHero } from "../constants/avatars.ts";
import { BottomNav } from "./BottomNav.tsx";
import { PIXEL_WIPE_OUT_MS, PixelWipe } from "./PixelWipe.tsx";

const ROUTE_ORDER = (path: string): number => {
  if (path.startsWith("/create")) return 0;
  if (path.startsWith("/editor") || path.startsWith("/play") || path.startsWith("/games")) return 1;
  if (path.startsWith("/profile") || path.startsWith("/auth")) return 2;
  return 0;
};

const ROUTE_DEPTH = (path: string): number => path.split("/").filter(Boolean).length;

type TransitionKind = "none" | "left" | "right" | "push" | "pop";

const ANIM_CLASS: Record<TransitionKind, string> = {
  none: "",
  left: "anim-slide-left",
  right: "anim-slide-right",
  push: "anim-push",
  pop: "anim-pop",
};

export function AppLayout({ children }: { children: ReactNode }) {
  const location = useLocation();

  const prevRef = useRef({
    idx: ROUTE_ORDER(location.pathname),
    depth: ROUTE_DEPTH(location.pathname),
  });
  const [transition, setTransition] = useState<TransitionKind>("none");

  // Pixel wipe "out" when a screen was entered through a wipe (e.g. after a game is created)
  const entry = (location.state as { entry?: string } | null)?.entry;
  const [finishedWipeKey, setFinishedWipeKey] = useState<string | null>(null);
  const showWipeOut = entry === "wipe" && finishedWipeKey !== location.key;

  useEffect(() => {
    const nextIdx = ROUTE_ORDER(location.pathname);
    const nextDepth = ROUTE_DEPTH(location.pathname);
    const prev = prevRef.current;

    if (nextIdx !== prev.idx) {
      setTransition(nextIdx > prev.idx ? "right" : "left");
    } else if (nextDepth > prev.depth) {
      setTransition("push");
    } else if (nextDepth < prev.depth) {
      setTransition("pop");
    }
    prevRef.current = { idx: nextIdx, depth: nextDepth };
  }, [location.pathname]);

  useEffect(() => {
    if (entry !== "wipe") return;
    const key = location.key;
    const timer = window.setTimeout(() => setFinishedWipeKey(key), PIXEL_WIPE_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [entry, location.key]);

  return (
    <div className="gbc-shell">
      <main
        key={location.pathname}
        className={`gbc-main ${showWipeOut ? "" : ANIM_CLASS[transition]}`}
      >
        {children}
      </main>

      <BottomNav />

      {showWipeOut && <PixelWipe phase="out" heroId={readSelectedHero()} />}
    </div>
  );
}
