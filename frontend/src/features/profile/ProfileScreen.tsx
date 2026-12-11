import { useCallback, useEffect, useMemo, useState } from "react";
import type { GameRecord, HeroSpriteId } from "@kids-game/shared";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  LogIn,
  LogOut,
  Moon,
  Plus,
  QrCode,
  Sun,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { CartridgeCover } from "../../components/CartridgeCover.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { HERO_MATRICES } from "../../engine/pixelSprites.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { TransferQrModal } from "../auth/TransferQrModal.tsx";
import { useColorTheme } from "../theme/ThemeContext.tsx";

const AVATAR_STORAGE_KEY = "kg_player_avatar";
const AVATAR_OPTIONS: Array<{ id: HeroSpriteId; color: string; accent: string }> = [
  { id: "cat", color: "#E5B24C", accent: "#D9A414" },
  { id: "robot", color: "#7CA8B0", accent: "#E5B24C" },
  { id: "dino", color: "#6AA332", accent: "#C89B42" },
  { id: "knight", color: "#A5B0B5", accent: "#E6B84D" },
];

function PixelHeroAvatar({ avatarId, size = 56 }: { avatarId: HeroSpriteId; size?: number }) {
  const opt = AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];
  const matrix = HERO_MATRICES[avatarId] ?? HERO_MATRICES.cat;
  const rects: Array<{ x: number; y: number; fill: string }> = [];

  for (let r = 0; r < matrix.length; r += 1) {
    const line = matrix[r];
    for (let c = 0; c < line.length; c += 1) {
      const ch = line[c];
      if (ch === ".") continue;
      let fill = opt.color;
      if (ch === "A") fill = opt.accent;
      else if (ch === "E") fill = "#14181C";
      else if (ch === "W") fill = "#F7F4E8";
      rects.push({ x: c, y: r, fill });
    }
  }

  return (
    <svg
      viewBox="0 0 8 8"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {rects.map((px, idx) => (
        <rect key={idx} x={px.x} y={px.y} width="1" height="1" fill={px.fill} />
      ))}
    </svg>
  );
}

/** Clean Avatar + Horizontal Cartridge Strip Profile (Variant 4, unified buttons, zero API config clutter). */
export function ProfileScreen() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useColorTheme();
  const navigate = useNavigate();

  const [avatarIdx, setAvatarIdx] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem(AVATAR_STORAGE_KEY);
      const found = AVATAR_OPTIONS.findIndex((a) => a.id === saved);
      return found >= 0 ? found : 0;
    } catch {
      return 0;
    }
  });

  const [qrOpen, setQrOpen] = useState(false);
  const [myGames, setMyGames] = useState<GameRecord[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);

  const currentAvatar = AVATAR_OPTIONS[avatarIdx % AVATAR_OPTIONS.length];

  const cycleAvatar = (delta: number) => {
    const nextIdx = (avatarIdx + delta + AVATAR_OPTIONS.length) % AVATAR_OPTIONS.length;
    setAvatarIdx(nextIdx);
    try {
      window.localStorage.setItem(AVATAR_STORAGE_KEY, AVATAR_OPTIONS[nextIdx].id);
    } catch {
      // Ignore storage errors
    }
  };

  const loadMyGames = useCallback(async () => {
    if (!user) return;
    setGamesLoading(true);
    setGamesError(null);
    try {
      const res = await apiClient.getMyGames();
      setMyGames(res.games);
    } catch (err) {
      setGamesError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось загрузить игры."
      );
    } finally {
      setGamesLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void loadMyGames();
    } else {
      setMyGames([]);
    }
  }, [user, loadMyGames]);

  const totalLikes = useMemo(
    () => myGames.reduce((sum, g) => sum + g.likesCount, 0),
    [myGames]
  );

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "18px", paddingTop: "6px" }}>
      {!user ? (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: "16px", textAlign: "center" }}>
          <div className="gbc-avatar-box">
            <PixelHeroAvatar avatarId={currentAvatar.id} size={56} />
          </div>
          <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 900 }}>Профиль игрока</h1>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", width: "100%", maxWidth: "240px" }}>
            <TactileButton variant="butter" fullWidth onClick={() => navigate("/auth")}>
              <LogIn size={16} />
              <span>Войти по нику</span>
            </TactileButton>
            <TactileButton variant="neutral" fullWidth onClick={toggleTheme}>
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
              <span>{theme === "dark" ? "Светлая тема" : "Тёмная тема"}</span>
            </TactileButton>
          </div>
        </div>
      ) : (
        <>
          {/* Centered Avatar Switcher + Nickname + Clean Counters */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", paddingTop: "6px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              <button
                type="button"
                className="clay-icon-btn"
                aria-label="Предыдущий герой"
                onClick={() => cycleAvatar(-1)}
              >
                <ChevronLeft size={18} />
              </button>

              <div className="gbc-avatar-box">
                <PixelHeroAvatar avatarId={currentAvatar.id} size={56} />
              </div>

              <button
                type="button"
                className="clay-icon-btn"
                aria-label="Следующий герой"
                onClick={() => cycleAvatar(1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <h1 style={{ margin: "2px 0 0", fontSize: "19px", fontWeight: 900 }}>{user.nickname}</h1>

            <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "12.5px", fontWeight: 800, color: "var(--gbc-muted)" }}>
              <span className="gbc-mono">Игр: {myGames.length}</span>
              <span>·</span>
              <span className="gbc-mono" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Heart size={12} fill="currentColor" color="var(--gbc-ab-bg)" />
                <span>{totalLikes}</span>
              </span>
            </div>
          </div>

          {/* Horizontal Scrollable Cartridge Strip */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {gamesError && <div className="clay-alert clay-alert--error">{gamesError}</div>}

            {gamesLoading ? (
              <div className="clay-card" style={{ textAlign: "center", fontWeight: 700, color: "var(--gbc-muted)" }}>
                Загрузка...
              </div>
            ) : (
              <div className="gbc-h-strip">
                {myGames.map((item) => (
                  <Link key={item.id} to={`/play/${item.id}`} className="gbc-cart-card gbc-h-card">
                    <div className="gbc-cart-ribs" />
                    <div className="gbc-cover-wrap">
                      <div className="gbc-cover-frame">
                        <CartridgeCover
                          subgenre={item.definition.subgenre}
                          heroSprite={item.definition.hero.sprite}
                          palette={item.definition.palette}
                          accentColor={item.definition.accentColor}
                          title={item.title}
                        />
                      </div>
                    </div>
                    <div
                      style={{
                        padding: "7px 8px 8px",
                        fontWeight: 900,
                        fontSize: "12px",
                        textAlign: "center",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.title}
                    </div>
                  </Link>
                ))}

                <Link
                  to="/create"
                  className="gbc-cart-card gbc-h-card"
                  style={{
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "6px",
                    minHeight: "126px",
                    fontSize: "12px",
                    fontWeight: 800,
                    color: "var(--gbc-text)",
                  }}
                >
                  <Plus size={22} />
                  <span>Новая игра</span>
                </Link>
              </div>
            )}
          </div>

          {/* Bottom 3-Button Utility Row: Completely Identical Buttons */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "8px", paddingBottom: "4px" }}>
            <TactileButton variant="neutral" onClick={toggleTheme} style={{ minHeight: "42px" }}>
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              <span>Тема</span>
            </TactileButton>

            <TactileButton variant="neutral" onClick={() => setQrOpen(true)} style={{ minHeight: "42px" }}>
              <QrCode size={15} />
              <span>QR</span>
            </TactileButton>

            <TactileButton
              variant="neutral"
              onClick={() => {
                logout();
                navigate("/auth");
              }}
              style={{ minHeight: "42px" }}
            >
              <LogOut size={15} />
              <span>Выход</span>
            </TactileButton>
          </div>

          <TransferQrModal open={qrOpen} onClose={() => setQrOpen(false)} />
        </>
      )}
    </div>
  );
}
