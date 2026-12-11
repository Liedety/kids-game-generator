import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { BottomNav } from "./BottomNav.tsx";

const ROUTE_ORDER = (path: string): number => {
  if (path.startsWith("/create")) return 0;
  if (path.startsWith("/editor") || path.startsWith("/play") || path.startsWith("/games")) return 1;
  if (path.startsWith("/profile") || path.startsWith("/auth")) return 2;
  return 0;
};

export function AppLayout({ children }: { children: ReactNode }) {
  const location = useLocation();

  const prevIdxRef = useRef<number>(ROUTE_ORDER(location.pathname));
  const [slideDir, setSlideDir] = useState<"left" | "right" | "none">("none");

  useEffect(() => {
    const nextIdx = ROUTE_ORDER(location.pathname);
    const prevIdx = prevIdxRef.current;
    if (nextIdx !== prevIdx) {
      setSlideDir(nextIdx > prevIdx ? "right" : "left");
      prevIdxRef.current = nextIdx;
    }
  }, [location.pathname]);

  const animClass =
    slideDir === "right"
      ? "anim-slide-right"
      : slideDir === "left"
        ? "anim-slide-left"
        : "";

  return (
    <div className="gbc-shell">
      <main key={location.pathname} className={`gbc-main ${animClass}`}>
        {children}
      </main>

      <BottomNav />
    </div>
  );
}
