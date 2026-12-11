import { Gamepad2, Mic, User } from "lucide-react";
import { NavLink } from "react-router-dom";

export function BottomNav() {
  const tabs = [
    { to: "/create", label: "Создать", icon: <Mic size={15} />, activeClass: "clay-dock-tab--coral" },
    { to: "/games", label: "Игры", icon: <Gamepad2 size={15} />, activeClass: "clay-dock-tab--sky" },
    { to: "/profile", label: "Профиль", icon: <User size={15} />, activeClass: "clay-dock-tab--mint" },
  ];

  return (
    <nav className="clay-dock" aria-label="Основная навигация">
      <div className="clay-dock-inner">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `clay-dock-tab ${isActive ? tab.activeClass : ""}`
            }
          >
            {tab.icon}
            <span>{tab.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
