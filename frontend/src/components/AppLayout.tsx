import type { ReactNode } from "react";
import { LogIn, Moon, Sun, User } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext.tsx";
import { useColorTheme } from "../features/theme/ThemeContext.tsx";
import { BottomNav } from "./BottomNav.tsx";

export function AppLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { theme, toggleTheme } = useColorTheme();

  return (
    <div className="clay-shell">
      <header className="clay-header">
        <div className="clay-header-inner">
          <Link to="/create" className="clay-logo">
            <span>ИгроДел</span>
          </Link>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              type="button"
              className="clay-icon-btn"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"}
              title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {user ? (
              <Link to="/profile" className="clay-pill">
                <User size={13} color="var(--clay-mint)" />
                <span>{user.nickname}</span>
              </Link>
            ) : (
              <Link to="/auth" className="clay-btn clay-btn--coral clay-btn--sm">
                <LogIn size={14} />
                <span>Войти</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="clay-main">{children}</main>

      <BottomNav />
    </div>
  );
}
