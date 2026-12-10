import type { ReactNode } from "react";
import { Gamepad2, LogIn, Shapes, User } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext.tsx";
import { BottomNav } from "./BottomNav.tsx";

export function AppLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  return (
    <div className="kg-shell">
      <header className="kg-header">
        <div className="kg-header-inner">
          <Link to="/games" className="kg-logo">
            <Gamepad2 size={24} color="#4C97FF" />
            <span>Фабрика 2D-игр</span>
          </Link>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Link
              to="/sandbox"
              className="kg-badge"
              title="Песочница 2D-движка"
            >
              <Shapes size={14} color="#FFAB19" />
              <span>Песочница</span>
            </Link>

            {user ? (
              <Link to="/profile" className="kg-badge">
                <User size={14} color="#38B764" />
                <span>{user.nickname}</span>
              </Link>
            ) : (
              <Link
                to="/auth"
                className="kg-btn kg-btn--blue kg-btn--sm"
              >
                <LogIn size={15} />
                <span>Войти</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="kg-main">{children}</main>

      <BottomNav />
    </div>
  );
}
