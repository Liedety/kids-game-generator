import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { GameRecord } from "@kids-game/shared";
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Heart,
  KeyRound,
  LogIn,
  Moon,
  Plus,
  Settings,
  Sun,
  Trash2,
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

/** Profile screen (Variant 4Г): Hero + mini-shelf of user's games + top-right Settings (Theme) + PIN deletion. */
export function ProfileScreen() {
  const { user, savedAccounts, activeAvatar, updateAvatar, switchAccount, deleteCurrentAccount } =
    useAuth();
  const { theme, setTheme } = useColorTheme();
  const navigate = useNavigate();

  const [myGames, setMyGames] = useState<GameRecord[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePin, setDeletePin] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [myPin, setMyPin] = useState<string | null>(null);
  const [pinVisible, setPinVisible] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  const pinInputRef = useRef<HTMLInputElement | null>(null);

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
      setDeleteOpen(false);
      setDeletePin("");
      setDeleteError(null);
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

  useEffect(() => {
    if (!deleteOpen) return;
    const timer = window.setTimeout(() => {
      pinInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [deleteOpen]);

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

  const handleOpenDelete = () => {
    setSettingsOpen(false);
    setDeletePin("");
    setDeleteError(null);
    setDeleteOpen(true);
  };

  const handleDeleteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (deletingAccount || !user) return;
    if (deletePin.length !== 4) {
      setDeleteError("Введи все 4 цифры кода профиля.");
      return;
    }
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      await deleteCurrentAccount(deletePin);
      setDeleteOpen(false);
      setDeletePin("");
    } catch (err) {
      setDeleteError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось удалить профиль. Попробуй ещё раз."
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="gbc-profile-page">
      {/* Top corner bar: player switch on left (when signed in) + Settings icon on right */}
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
          aria-label="Настройки"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings size={17} />
        </button>
      </div>

      {!user ? (
        <div className="gbc-profile-center">
          <div className="gbc-hero-pedestal">
            <PixelHero heroId={activeAvatar} size={84} />
            <div className="studio-hero-podium" />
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
          {/* Center: Hero standing on podium with < > + nickname + icon stats */}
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
                <div key={activeAvatar} className="profile-avatar-pop">
                  <PixelHero heroId={activeAvatar} size={84} />
                </div>
                <div className="studio-hero-podium" />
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

          {/* Bottom Mini-Shelf of User's Games (Variant 4Г) */}
          <div className="profile-games-section">
            <div className="profile-games-head">
              <span className="profile-games-label">Твои игры</span>
              {myGames.length > 0 && (
                <Link to="/games?tab=mine" className="profile-games-all">
                  <span>Все ({myGames.length})</span>
                  <ChevronRight size={14} />
                </Link>
              )}
            </div>

            {gamesError && (
              <div className="clay-alert clay-alert--error">{gamesError}</div>
            )}

            {gamesLoading ? (
              <div className="gbc-stack-card" style={{ justifyContent: "center" }}>
                <span style={{ color: "var(--gbc-muted)", fontWeight: 800, fontSize: "13px" }}>
                  Загрузка...
                </span>
              </div>
            ) : (
              <div className="profile-games-shelf" role="list">
                {myGames.map((g) => (
                  <Link
                    key={g.id}
                    to={`/play/${g.id}`}
                    role="listitem"
                    className="profile-mini-game"
                  >
                    <div className="profile-mini-cover">
                      <LiveCover
                        cover={definitionToCatalogCover(g.definition)}
                        heroSprite={g.definition.hero.sprite}
                        width={140}
                        height={84}
                        title={g.title}
                      />
                    </div>
                    <div className="profile-mini-title">{g.title}</div>
                  </Link>
                ))}

                <Link to="/create" className="profile-mini-new" role="listitem">
                  <span className="profile-mini-new-plus" aria-hidden="true">
                    <Plus size={18} />
                  </span>
                  <span>Новая игра</span>
                </Link>
              </div>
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

      {/* Top-right Settings Modal: Theme + PIN Account Deletion */}
      {settingsOpen && (
        <div
          className="gbc-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Настройки приложения"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="gbc-sheet-card settings-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="gbc-sheet-head">
              <span className="gbc-sheet-title">Настройки</span>
              <button
                type="button"
                className="clay-icon-btn"
                aria-label="Закрыть настройки"
                onClick={() => setSettingsOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="settings-section">
              <div className="settings-section-title">Тема приложения</div>
              <div className="gbc-segmented settings-theme-seg">
                <button
                  type="button"
                  className={`gbc-seg-btn ${theme === "light" ? "is-active" : ""}`}
                  onClick={() => setTheme("light")}
                >
                  <Sun size={14} />
                  <span>Светлая</span>
                </button>
                <button
                  type="button"
                  className={`gbc-seg-btn ${theme === "dark" ? "is-active" : ""}`}
                  onClick={() => setTheme("dark")}
                >
                  <Moon size={14} />
                  <span>Тёмная</span>
                </button>
              </div>
            </div>

            {user && (
              <div className="profile-danger-zone">
                <button
                  type="button"
                  className="profile-danger-open-btn"
                  onClick={handleOpenDelete}
                >
                  <Trash2 size={15} />
                  <span>Удалить профиль по коду</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PIN-Verified Account Deletion Modal */}
      {deleteOpen && user && (
        <div
          className="gbc-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Удаление профиля по коду"
          onClick={() => {
            if (!deletingAccount) setDeleteOpen(false);
          }}
        >
          <form
            className="gbc-sheet-card settings-modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleDeleteSubmit(e)}
          >
            <div className="gbc-sheet-head">
              <span className="gbc-sheet-title" style={{ color: "var(--gbc-danger)" }}>
                Удалить профиль
              </span>
              <button
                type="button"
                className="clay-icon-btn"
                aria-label="Отменить"
                disabled={deletingAccount}
                onClick={() => setDeleteOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <p className="profile-delete-desc">
              Профиль <strong>@{user.nickname}</strong> и все его игры будут удалены навсегда. Для подтверждения введи 4-значный код входа.
            </p>

            <div
              className="profile-pin-entry"
              onClick={() => pinInputRef.current?.focus()}
            >
              <input
                ref={pinInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoComplete="one-time-code"
                aria-label="4-значный код профиля"
                className="profile-pin-hidden-input"
                disabled={deletingAccount}
                value={deletePin}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                  setDeletePin(digits);
                  if (deleteError) setDeleteError(null);
                }}
              />
              <div className="profile-pin-boxes" aria-hidden="true">
                {[0, 1, 2, 3].map((idx) => {
                  const ch = deletePin[idx] ?? "";
                  return (
                    <div
                      key={idx}
                      className={`profile-pin-box ${ch ? "is-filled" : ""} ${deletePin.length === idx ? "is-cursor" : ""}`}
                    >
                      {ch || "·"}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="profile-pin-tip">
              Код профиля можно посмотреть в списке игроков (кнопка слева сверху).
            </div>

            {deleteError && (
              <div className="clay-alert clay-alert--error">{deleteError}</div>
            )}

            <div className="profile-delete-actions">
              <button
                type="button"
                className="clay-btn clay-btn--stone clay-btn--sm"
                style={{ flex: 1 }}
                disabled={deletingAccount}
                onClick={() => setDeleteOpen(false)}
              >
                Отмена
              </button>
              <button
                type="submit"
                className="profile-delete-confirm-btn"
                style={{ flex: 1 }}
                disabled={deletingAccount || deletePin.length !== 4}
              >
                {deletingAccount ? "Удаляю..." : "Удалить"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}