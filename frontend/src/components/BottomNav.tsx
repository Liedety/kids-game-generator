import { Gamepad2, Sparkles, User } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { useProgression } from "../features/progression/ProgressionContext.tsx";

export function BottomNav() {
  const location = useLocation();
  const path = location.pathname;
  const { progression } = useProgression();
  const hasReadyQuest = (progression?.readyToClaimCount ?? 0) > 0;

  const activeIdx =
    path.startsWith("/profile") || path.startsWith("/auth")
      ? 2
      : path.startsWith("/games") || path.startsWith("/play")
        ? 1
        : 0;

  const tabs = [
    {
      to: "/create",
      label: "Создать",
      icon: <Sparkles size={25} strokeWidth={2.3} />,
      active: activeIdx === 0,
      hasDot: false,
    },
    {
      to: "/games",
      label: "Игры",
      icon: <Gamepad2 size={26} strokeWidth={2.3} />,
      active: activeIdx === 1,
      hasDot: false,
    },
    {
      to: "/profile",
      label: "Профиль",
      icon: <User size={25} strokeWidth={2.3} />,
      active: activeIdx === 2,
      hasDot: hasReadyQuest,
    },
  ];

  return (
    <nav className="gbc-dock" aria-label="Основная навигация">
      <div className="gbc-dock-track">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            aria-label={tab.label}
            title={tab.label}
            className={`gbc-dock-tab ${tab.active ? "is-active" : ""}`}
          >
            {tab.icon}
            {tab.hasDot && <span className="gbc-dock-dot" aria-hidden="true" />}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
