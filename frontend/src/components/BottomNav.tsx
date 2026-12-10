import { Gamepad2, PlusSquare, User } from "lucide-react";
import { NavLink } from "react-router-dom";

export function BottomNav() {
  const tabs = [
    { to: "/games", label: "Игры", icon: <Gamepad2 size={20} /> },
    { to: "/create", label: "Создать", icon: <PlusSquare size={20} /> },
    { to: "/profile", label: "Профиль", icon: <User size={20} /> },
  ];

  return (
    <nav className="kg-bottom-nav" aria-label="Основная навигация">
      <div className="kg-bottom-nav-inner">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `kg-nav-tab ${isActive ? "kg-nav-tab--active" : ""}`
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
