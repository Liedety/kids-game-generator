import { Gamepad2, Sparkles, User } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";

export function BottomNav() {
  const location = useLocation();
  const path = location.pathname;

  const activeIdx =
    path.startsWith("/profile") || path.startsWith("/auth")
      ? 2
      : path.startsWith("/games") || path.startsWith("/play")
        ? 1
        : 0;

  const tabs = [
    { to: "/create", label: "Создать", icon: <Sparkles size={15} />, active: activeIdx === 0 },
    { to: "/games", label: "Игры", icon: <Gamepad2 size={15} />, active: activeIdx === 1 },
    { to: "/profile", label: "Профиль", icon: <User size={15} />, active: activeIdx === 2 },
  ];

  return (
    <nav className="gbc-dock" aria-label="Основная навигация">
      <div className="gbc-dock-track">
        <div
          className="gbc-dock-indicator"
          style={{ transform: `translateX(${activeIdx * 100}%)` }}
        />
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={`gbc-dock-tab ${tab.active ? "is-active" : ""}`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
