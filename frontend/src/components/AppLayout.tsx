import { useEffect, useRef, useState, type ReactNode } from "react";
import { LogIn, Moon, Sun, User } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext.tsx";
import { useColorTheme } from "../features/theme/ThemeContext.tsx";
import { BottomNav } from "./BottomNav.tsx";

const ROUTE_ORDER = (path: string): number => {
  if (path.startsWith("/create")) return 0;
  if (path.startsWith("/editor") || path.startsWith("/play")) return 1;
  if (path.startsWith("/games")) return 2;
  if (path.startsWith("/profile") || path.startsWith("/auth")) return 3;
  return 0;
};

export function AppLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { theme, toggleTheme } = useColorTheme();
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
      <div className="gbc-top-strip">
        {user ? (
          <Link to="/profile" className="clay-pill clay-pill--sm">
            <User size={12} color="var(--gbc-accent)" />
            <span>{user.nickname}</span>
          </Link>
        ) : (
          <Link to="/auth" className="clay-btn clay-btn--coral clay-btn--sm">
            <LogIn size={13} />
            <span>Войти</span>
          </Link>
        )}

        <button
          type="button"
          className="clay-icon-btn"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"}
          title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
        >
          {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>

      <main key={location.pathname} className={`gbc-main ${animClass}`}>
        {children}
      </main>

      <BottomNav />
    </div>
  );
}
