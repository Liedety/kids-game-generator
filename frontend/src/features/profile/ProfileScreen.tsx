import { useCallback, useEffect, useMemo, useState } from "react";
import type { GameRecord } from "@kids-game/shared";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Heart,
  KeyRound,
  LogIn,
  Moon,
  Plus,
  Sun,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { ApiClientError, apiClient, getAuthToken } from "../../api/client.ts";
import { LiveCover, definitionToCatalogCover } from "../../components/LiveCover.tsx";
import { PixelHero } from "../../components/PixelHero.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { AVATAR_OPTIONS } from "../../constants/avatars.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { useColorTheme } from "../theme/ThemeContext.tsx";

function formatGamesCount(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} игр`;
  if (mod10 === 1) return `${count} игра`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} игры`;
  return `${count} игр`;
}

/** Profile screen (Variant 5 "Стопка игр"): Hero on grass platform + corner switch/theme + stacked games shortcut + PIN in account sheet. */
export function ProfileScreen() {
  const { user, savedAccounts, activeAvatar, updateAvatar, switchAccount } = useAuth();
  const { theme, toggleTheme } = useColorTheme();
  const navigate = useNavigate();

  const [myGames, setMyGames] = useState<GameRecord[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [myPin, setMyPin] = useState<string | null>(null);
  const [pinVisible, setPinVisible] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  const cycleAvatar = (delta: number) => {
    const idx = Math.max(
      0,
      AVATAR_OPTIONS.findIndex((a) => a.id === activeAvatar)
    );
    const nextIdx = (idx + delta + AVATAR_OPTIONS.length) % AVATAR_OPTIONS.length;
    updateAvatar(AVATAR_OPTIONS[nextIdx].id);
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
      setMyPin(null);
      setPinVisible(false);
    } else {
      setMyGames([]);
      setMyPin(null);
      setPinVisible(false);
    }
  }, [user, loadMyGames]);

  useEffect(() => {
    if (!drawerOpen || !user) return;
    let active = true;
    void apiClient
      .getMyPin()
      .then((res) => {
        if (active) setMyPin(res.pin);
      })
      .catch(() => {
        // Non-blocking fallback
      });
    return () => {
      active = false;
    };
  }, [drawerOpen, user]);

  const totalLikes = useMemo(
    () => myGames.reduce((sum, g) => sum + g.likesCount, 0),
    [myGames]
  );

  const drawerAccounts = useMemo(() => {
    if (!user) return savedAccounts;
    if (savedAccounts.some((acc) => acc.userId === user.id)) {
      return savedAccounts;
    }
    return [
      {
        userId: user.id,
        nickname: user.nickname,
        token: getAuthToken() ?? "",
        avatarId: activeAvatar,
        lastUsedAt: new Date().toISOString(),
      },
      ...savedAccounts,
    ];
  }, [user, savedAccounts, activeAvatar]);

  const handleSelectSavedAccount = async (userId: string) => {
    if (user?.id === userId) {
      setDrawerOpen(false);
      return;
    }
    setSwitchingId(userId);
    const result = await switchAccount(userId);
    setSwitchingId(null);
    setDrawerOpen(false);
    if (!result.ok) {
      navigate(
        result.nickname
          ? `/auth?nick=${encodeURIComponent(result.nickname)}`
          : "/auth"
      );
    }
  };

  return (
    <div className="gbc-profile-page">
      {/* Top corner bar: player switch on left (when signed in) + theme icon on right */}
      <div className="gbc-profile-top">
        {user ? (
          <button
            type="button"
            className="clay-icon-btn"
            aria-label="Сменить игрока"
            onClick={() => setDrawerOpen(true)}
          >
            <ArrowLeftRight size={17} />
          </button>
        ) : (
          <span />
        )}

        <button
          type="button"
          className="clay-icon-btn"
          aria-label={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
          onClick={toggleTheme}
        >
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>

      {!user ? (
        <div className="gbc-profile-center">
          <div className="gbc-hero-pedestal">
            <PixelHero heroId={activeAvatar} size={76} />
            <div className="gbc-profile-platform" />
          </div>
          <h1 style={{ margin: "6px 0 0", fontSize: "20px", fontWeight: 900 }}>
            Профиль игрока
          </h1>
          <div style={{ width: "100%", maxWidth: "240px", marginTop: "8px" }}>
            <TactileButton
              variant="butter"
              fullWidth
              onClick={() => navigate("/auth")}
            >
              <LogIn size={16} />
              <span>Войти</span>
            </TactileButton>
          </div>
        </div>
      ) : (
        <>
          {/* Center: Hero standing on grass platform with < > + nickname + icon stats */}
          <div className="gbc-profile-center">
            <div className="gbc-hero-picker-row">
              <button
                type="button"
                className="clay-icon-btn"
                aria-label="Предыдущий герой"
                onClick={() => cycleAvatar(-1)}
              >
                <ChevronLeft size={18} />
              </button>

              <div className="gbc-hero-pedestal">
                <PixelHero heroId={activeAvatar} size={76} />
                <div className="gbc-profile-platform" />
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

            <h1 className="gbc-profile-nick">{user.nickname}</h1>

            <div className="gbc-profile-stats">
              <span className="gbc-profile-stat gbc-mono">
                <Gamepad2 size={14} />
                <span>{myGames.length}</span>
              </span>
              <span className="gbc-profile-stat gbc-mono">
                <Heart size={13} fill="currentColor" color="var(--gbc-ab-bg)" />
                <span>{totalLikes}</span>
              </span>
            </div>
          </div>

          {/* Bottom stacked-covers shortcut to My Games */}
          <div className="gbc-profile-bottom">
            {gamesError && (
              <div className="clay-alert clay-alert--error">{gamesError}</div>
            )}

            {gamesLoading ? (
              <div className="gbc-stack-card" style={{ justifyContent: "center" }}>
                <span style={{ color: "var(--gbc-muted)", fontWeight: 800, fontSize: "13px" }}>
                  Загрузка...
                </span>
              </div>
            ) : myGames.length > 0 ? (
              <Link to="/games?tab=mine" className="gbc-stack-card">
                <div className="gbc-stack-covers" aria-hidden="true">
                  {myGames.slice(0, 3).map((g, idx) => (
                    <div
                      key={g.id}
                      className="gbc-stack-mini"
                      style={{ zIndex: 3 - idx }}
                    >
                      <LiveCover
                        cover={definitionToCatalogCover(g.definition)}
                        heroSprite={g.definition.hero.sprite}
                        width={52}
                        height={40}
                        title={g.title}
                      />
                    </div>
                  ))}
                </div>
                <span className="gbc-stack-count">
                  {formatGamesCount(myGames.length)}
                </span>
                <span className="gbc-stack-go" aria-hidden="true">
                  <ArrowRight size={17} />
                </span>
              </Link>
            ) : (
              <Link to="/create" className="gbc-stack-card">
                <div className="gbc-stack-empty" aria-hidden="true">
                  <Gamepad2 size={20} />
                </div>
                <span className="gbc-stack-count">Создать игру</span>
                <span className="gbc-stack-go" aria-hidden="true">
                  <Plus size={18} />
                </span>
              </Link>
            )}
          </div>
        </>
      )}

      {/* Account Switcher Drawer (1-tap switch + active user's 4-digit PIN) */}
      {drawerOpen && user && (
        <div
          className="gbc-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Игроки на устройстве"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="gbc-sheet-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="gbc-sheet-head">
              <span className="gbc-sheet-title">Игроки</span>
              <button
                type="button"
                className="clay-icon-btn"
                aria-label="Закрыть"
                onClick={() => setDrawerOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="gbc-sheet-list">
              {drawerAccounts.map((acc) => {
                const isActive = acc.userId === user.id;
                return (
                  <div key={acc.userId} className="gbc-sheet-acc-row">
                    <button
                      type="button"
                      className={`gbc-sheet-acc-btn ${isActive ? "is-active" : ""}`}
                      disabled={switchingId === acc.userId}
                      onClick={() => void handleSelectSavedAccount(acc.userId)}
                    >
                      <span className="gbc-sheet-avatar">
                        <PixelHero heroId={acc.avatarId} size={30} />
                      </span>
                      <span className="gbc-sheet-nick">{acc.nickname}</span>
                      <span className="gbc-sheet-mark">
                        {isActive ? (
                          <Check size={16} color="var(--gbc-accent)" />
                        ) : (
                          <ChevronRight size={16} />
                        )}
                      </span>
                    </button>

                    {isActive && (
                      <button
                        type="button"
                        className={`gbc-pin-tile ${pinVisible ? "is-shown" : ""}`}
                        aria-label={pinVisible ? "Скрыть PIN" : "Показать мой PIN"}
                        onClick={() => setPinVisible((prev) => !prev)}
                      >
                        <KeyRound size={13} />
                        <span className="gbc-mono">
                          {pinVisible ? (myPin ?? "····") : "••••"}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                className="gbc-sheet-add-btn"
                aria-label="Войти или новый игрок"
                onClick={() => {
                  setDrawerOpen(false);
                  navigate("/auth?mode=new");
                }}
              >
                <Plus size={18} />
                <KeyRound size={17} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
