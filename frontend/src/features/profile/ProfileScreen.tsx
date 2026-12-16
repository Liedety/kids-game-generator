import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  formatCoinMultiplier,
  getAvatarCoinMultiplier,
  type GameRecord,
  type HeroSpriteId,
  type TransferCodeResponse,
} from "@kids-game/shared";
import {
  ArrowLeftRight,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Gamepad2,
  Heart,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Smartphone,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ApiClientError, apiClient, getAuthToken } from "../../api/client.ts";
import { LiveCover, definitionToCatalogCover } from "../../components/LiveCover.tsx";
import { PixelHero } from "../../components/PixelHero.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { AVATAR_OPTIONS } from "../../constants/avatars.ts";
import { playRetroSfx } from "../../engine/retroAudio.ts";
import { useAnimatedPresence } from "../../hooks/useAnimatedPresence.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { useProgression } from "../progression/ProgressionContext.tsx";
import { useColorTheme } from "../theme/ThemeContext.tsx";

/** Profile screen (Variant 4Г): Hero + coin counter + avatar shop + mini-shelf + top-right Settings + PIN deletion. */
export function ProfileScreen() {
  const {
    user,
    coins,
    unlockedAvatars,
    savedAccounts,
    activeAvatar,
    allowPinLogin,
    updateAvatar,
    purchaseAvatar,
    updateAllowPinLogin,
    switchAccount,
    deleteCurrentAccount,
  } = useAuth();
  const { theme, setTheme } = useColorTheme();
  const { progression, refreshProgression, claimQuest } = useProgression();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [myGames, setMyGames] = useState<GameRecord[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [claimingQuestId, setClaimingQuestId] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [levelUpBanner, setLevelUpBanner] = useState<{
    rankTitle: string;
    bonusCoins: number;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePin, setDeletePin] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [myPin, setMyPin] = useState<string | null>(null);
  const [pinVisible, setPinVisible] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<"players" | "access">("players");
  const [drawerView, setDrawerView] = useState<"main" | "transfer">("main");
  const [transferData, setTransferData] = useState<TransferCodeResponse | null>(null);
  const [transferSecondsLeft, setTransferSecondsLeft] = useState(0);
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferCopied, setTransferCopied] = useState(false);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [logoutOthersBusy, setLogoutOthersBusy] = useState(false);
  const [accessStatus, setAccessStatus] = useState<string | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);

  const pinInputRef = useRef<HTMLInputElement | null>(null);
  const drawerPresence = useAnimatedPresence(drawerOpen && Boolean(user), 220);
  const questsPresence = useAnimatedPresence(questsOpen && Boolean(user), 220);
  const settingsPresence = useAnimatedPresence(settingsOpen, 220);
  const deletePresence = useAnimatedPresence(deleteOpen && Boolean(user), 220);

  const [browseAvatarId, setBrowseAvatarId] = useState<HeroSpriteId>(activeAvatar);
  const [buyingAvatar, setBuyingAvatar] = useState(false);
  const [shopHint, setShopHint] = useState<string | null>(null);
  const [justUnlockedId, setJustUnlockedId] = useState<HeroSpriteId | null>(null);

  useEffect(() => {
    setBrowseAvatarId(activeAvatar);
    setShopHint(null);
  }, [activeAvatar, user?.id]);

  useEffect(() => {
    if (searchParams.get("quests") === "1" && user) {
      setQuestsOpen(true);
      setClaimError(null);
      setLevelUpBanner(null);
      void refreshProgression();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, user, refreshProgression, setSearchParams]);

  const openQuestsSheet = () => {
    setClaimError(null);
    setLevelUpBanner(null);
    setQuestsOpen(true);
    void refreshProgression();
  };

  const handleClaimQuest = async (questId: string) => {
    if (claimingQuestId) return;
    setClaimingQuestId(questId);
    setClaimError(null);
    try {
      const res = await claimQuest(questId);
      if (res.leveledUp) {
        setLevelUpBanner({
          rankTitle: res.progression.rankTitle,
          bonusCoins: res.levelBonusCoins,
        });
      }
    } catch (err) {
      setClaimError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось забрать награду. Попробуй снова."
      );
    } finally {
      setClaimingQuestId(null);
    }
  };

  const cycleAvatar = (delta: number) => {
    const idx = Math.max(
      0,
      AVATAR_OPTIONS.findIndex((a) => a.id === browseAvatarId)
    );
    const nextOption =
      AVATAR_OPTIONS[(idx + delta + AVATAR_OPTIONS.length) % AVATAR_OPTIONS.length]!;
    setBrowseAvatarId(nextOption.id);
    setShopHint(null);
    if (nextOption.price === 0 || unlockedAvatars.includes(nextOption.id)) {
      updateAvatar(nextOption.id);
    }
  };

  const handleBuyBrowseAvatar = async (option: (typeof AVATAR_OPTIONS)[number]) => {
    if (buyingAvatar || !user) return;
    if (coins < option.price) {
      playRetroSfx("hurt", false);
      setShopHint("Проходи игры из ленты, чтобы заработать монеты");
      return;
    }
    setBuyingAvatar(true);
    setShopHint(null);
    try {
      await purchaseAvatar(option.id);
      playRetroSfx("levelClear", false);
      setJustUnlockedId(option.id);
      window.setTimeout(() => setJustUnlockedId(null), 650);
    } catch (err) {
      playRetroSfx("hurt", false);
      setShopHint(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось открыть персонажа. Попробуй ещё раз."
      );
    } finally {
      setBuyingAvatar(false);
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
    if (!drawerOpen || drawerView !== "transfer" || !transferData) return;
    const syncRemaining = () => {
      const diff = Math.max(
        0,
        Math.ceil((Date.parse(transferData.expiresAt) - Date.now()) / 1000)
      );
      setTransferSecondsLeft(diff);
    };
    syncRemaining();
    const timer = window.setInterval(syncRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [drawerOpen, drawerView, transferData]);

  const openDrawer = () => {
    setDrawerView("main");
    setAccessStatus(null);
    setAccessError(null);
    setTransferCopied(false);
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setDrawerView("main");
    setAccessStatus(null);
    setAccessError(null);
    setTransferCopied(false);
  };

  const handleGenerateTransferCode = async () => {
    if (transferBusy) return;
    setTransferBusy(true);
    setAccessError(null);
    setAccessStatus(null);
    setTransferCopied(false);
    try {
      const res = await apiClient.createTransferCode();
      setTransferData(res);
      setTransferSecondsLeft(Math.max(1, res.ttlSeconds));
      setDrawerView("transfer");
    } catch (err) {
      setAccessError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось создать код переноса."
      );
    } finally {
      setTransferBusy(false);
    }
  };

  const handleCopyTransferCode = async () => {
    if (!transferData) return;
    try {
      await navigator.clipboard?.writeText(transferData.code);
      setTransferCopied(true);
      window.setTimeout(() => setTransferCopied(false), 1500);
    } catch {
      setTransferCopied(false);
    }
  };

  const handleToggleAllowPin = async () => {
    if (securityBusy) return;
    setSecurityBusy(true);
    setAccessError(null);
    setAccessStatus(null);
    try {
      const nextValue = await updateAllowPinLogin(!allowPinLogin);
      setAccessStatus(
        nextValue
          ? "Вход по PIN с других устройств включён."
          : "Защита включена: вход на новое устройство только по коду."
      );
    } catch (err) {
      setAccessError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось обновить защиту."
      );
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleRevokeOthers = async () => {
    if (logoutOthersBusy) return;
    setLogoutOthersBusy(true);
    setAccessError(null);
    setAccessStatus(null);
    try {
      const res = await apiClient.revokeOtherSessions();
      setAccessStatus(
        res.revokedCount > 0
          ? `Вышли со всех других устройств (${res.revokedCount}).`
          : "Других активных устройств не найдено."
      );
    } catch (err) {
      setAccessError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось завершить другие сессии."
      );
    } finally {
      setLogoutOthersBusy(false);
    }
  };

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
      {/* Top corner bar: player switch on left + Coins & Settings on right */}
      <div className="gbc-profile-top">
        {user ? (
          <button
            type="button"
            className="clay-icon-btn"
            aria-label="Сменить игрока"
            onClick={openDrawer}
          >
            <ArrowLeftRight size={17} />
          </button>
        ) : (
          <span />
        )}

        <div className="gbc-profile-top-right">
          {user && (() => {
            const equippedMultiplier = getAvatarCoinMultiplier(activeAvatar);
            return (
              <div
                className="profile-coins-pill"
                aria-label={`Монеты: ${coins}`}
                title="Монеты за прохождение игр из ленты"
              >
                <Coins size={15} strokeWidth={2.5} />
                <span key={coins} className="gbc-mono profile-coins-val">
                  {coins}
                </span>
                {equippedMultiplier > 1 && (
                  <span className="profile-coins-mult gbc-mono">
                    {formatCoinMultiplier(equippedMultiplier)}
                  </span>
                )}
              </div>
            );
          })()}

          <button
            type="button"
            className="clay-icon-btn"
            aria-label="Настройки"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={17} />
          </button>
        </div>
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
      ) : (() => {
        const browseOption =
          AVATAR_OPTIONS.find((a) => a.id === browseAvatarId) ?? AVATAR_OPTIONS[0]!;
        const isBrowseUnlocked =
          browseOption.price === 0 || unlockedAvatars.includes(browseOption.id);
        const canAfford = coins >= browseOption.price;

        return (
        <>
          {/* Center: Hero standing on podium with < > + unlock shop + nickname + icon stats */}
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
                <div
                  key={browseOption.id}
                  className={`profile-avatar-pop ${!isBrowseUnlocked ? "is-locked" : ""} ${justUnlockedId === browseOption.id ? "is-unlocked-burst" : ""}`}
                >
                  <PixelHero heroId={browseOption.id} size={84} />
                  {!isBrowseUnlocked && (
                    <span className="profile-avatar-lock-badge" aria-hidden="true">
                      <Lock size={13} strokeWidth={2.6} />
                    </span>
                  )}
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

            <div className="profile-avatar-name">{browseOption.name}</div>

            {browseOption.coinMultiplier > 1 && (
              <div className={`profile-bonus-pill ${isBrowseUnlocked ? "is-active" : "is-preview"}`}>
                <Coins size={12} strokeWidth={2.5} />
                <span>{formatCoinMultiplier(browseOption.coinMultiplier)} к монетам</span>
              </div>
            )}

            {!isBrowseUnlocked && (
              <>
                <button
                  type="button"
                  className={`profile-unlock-btn ${canAfford ? "is-affordable" : "is-insufficient"}`}
                  disabled={buyingAvatar}
                  onClick={() => void handleBuyBrowseAvatar(browseOption)}
                >
                  <Lock size={14} strokeWidth={2.5} />
                  <span>{buyingAvatar ? "Покупаю..." : "Открыть"}</span>
                  <span className="profile-unlock-price gbc-mono">
                    <Coins size={13} strokeWidth={2.5} />
                    <span>{browseOption.price}</span>
                  </span>
                </button>
                {shopHint && <div className="profile-unlock-hint">{shopHint}</div>}
              </>
            )}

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

          {/* Variant 3: Compact Rank & Quests Diary Strip above Your Games */}
          {(() => {
            const lvl = progression?.level ?? user.level ?? 1;
            const rankTitle = progression?.rankTitle ?? user.rankTitle ?? "Новичок";
            const xpText = progression
              ? progression.isMaxLevel
                ? `Макс. ранг · ${progression.xp} XP`
                : `${progression.currentLevelXp}/${progression.nextLevelXp} XP`
              : `${user.xp ?? 0} XP`;
            const pct = progression?.progressPercent ?? 0;
            const readyCount = progression?.readyToClaimCount ?? 0;
            return (
              <button
                type="button"
                className="prog-strip-card"
                onClick={openQuestsSheet}
              >
                <div className="prog-strip-body">
                  <div className="prog-strip-left">
                    <span className="prog-lvl-badge gbc-mono">Ур. {lvl}</span>
                    <div className="prog-strip-meta">
                      <span className="prog-strip-rank">{rankTitle}</span>
                      <span className="prog-strip-xp gbc-mono">{xpText}</span>
                    </div>
                  </div>
                  {readyCount > 0 ? (
                    <span className="prog-reward-pill gbc-mono">
                      +{readyCount} {readyCount === 1 ? "награда" : "награды"}
                    </span>
                  ) : (
                    <span className="prog-strip-more">
                      <span>Задания</span>
                      <ChevronRight size={14} />
                    </span>
                  )}
                </div>
                <div className="prog-strip-bar" aria-hidden="true">
                  <div className="prog-strip-fill" style={{ width: `${pct}%` }} />
                </div>
              </button>
            );
          })()}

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
        );
      })()}

      {/* Account Switcher & Multi-Device Access Drawer (Variant 1: Игроки | Доступ) */}
      {questsPresence.mounted && user && (
        <div
          className={`gbc-sheet-backdrop ${questsPresence.closing ? "is-closing" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label="Задания и ранг"
          onClick={() => setQuestsOpen(false)}
        >
          <div
            className={`gbc-sheet-card ${questsPresence.closing ? "is-closing" : ""}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="gbc-sheet-head">
              <span className="gbc-sheet-title">Задания и ранг</span>
              <button
                type="button"
                className="clay-icon-btn"
                aria-label="Закрыть задания"
                onClick={() => setQuestsOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            {levelUpBanner && (
              <div className="prog-levelup-banner" role="status">
                <span>Новый ранг: {levelUpBanner.rankTitle}!</span>
                {levelUpBanner.bonusCoins > 0 && (
                  <span className="gbc-mono">+{levelUpBanner.bonusCoins} монет</span>
                )}
              </div>
            )}

            {progression && (
              <>
                <div className="prog-gold-card">
                  <div className="prog-gold-head">
                    <span className="prog-gold-title">
                      <Award size={15} strokeWidth={2.4} />
                      <span>
                        Ур. {progression.level} · {progression.rankTitle}
                      </span>
                    </span>
                    <span className="prog-gold-xp gbc-mono">
                      {progression.isMaxLevel
                        ? `${progression.xp} XP`
                        : `${progression.currentLevelXp}/${progression.nextLevelXp} XP`}
                    </span>
                  </div>
                  <div className="prog-gold-bar">
                    <div
                      className="prog-gold-fill"
                      style={{ width: `${progression.progressPercent}%` }}
                    />
                  </div>
                  <div className="prog-gold-hint">
                    {progression.isMaxLevel
                      ? "Максимальный ранг студии достигнут!"
                      : `До «${progression.nextRankTitle}»: ещё ${Math.max(
                          0,
                          progression.nextLevelXp - progression.currentLevelXp
                        )} XP · +${progression.nextLevelBonusCoins} монет`}
                  </div>
                </div>

                <div className="prog-phase-label">
                  {progression.phase === "starter"
                    ? "Стартовые шаги"
                    : "Задания на сегодня"}
                </div>

                {claimError && (
                  <div className="clay-alert clay-alert--error">{claimError}</div>
                )}

                <div className="prog-grouped-list">
                  {progression.quests.map((q) => {
                    const ready = q.completed && !q.claimed;
                    const busy = claimingQuestId === q.id;
                    return (
                      <div key={q.id} className="prog-grouped-row">
                        <div className="prog-q-info">
                          <div className="prog-q-title">{q.title}</div>
                          <div className="prog-q-rewards gbc-mono">
                            <span className="prog-q-xp">+{q.rewardXp} XP</span>
                            <span className="prog-q-coins">
                              <Coins size={11} strokeWidth={2.5} />
                              <span>+{q.rewardCoins} монет</span>
                            </span>
                          </div>
                        </div>

                        {q.claimed ? (
                          <span className="prog-claimed-pill">
                            <Check size={12} strokeWidth={2.6} />
                            <span>Забрано</span>
                          </span>
                        ) : ready ? (
                          <button
                            type="button"
                            className="prog-claim-btn"
                            disabled={Boolean(claimingQuestId)}
                            onClick={() => void handleClaimQuest(q.id)}
                          >
                            {busy ? "..." : "Забрать"}
                          </button>
                        ) : (
                          <span className="prog-count-pill gbc-mono">
                            {q.progress} / {q.target}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {drawerPresence.mounted && user && (
        <div
          className={`gbc-sheet-backdrop ${drawerPresence.closing ? "is-closing" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label="Профиль и доступ"
          onClick={closeDrawer}
        >
          <div
            className={`gbc-sheet-card ${drawerPresence.closing ? "is-closing" : ""}`}
            onClick={(e) => e.stopPropagation()}
          >
            {drawerView === "transfer" && transferData ? (
              <>
                <div className="gbc-sheet-head">
                  <button
                    type="button"
                    className="clay-icon-btn"
                    aria-label="Назад к доступу"
                    onClick={() => setDrawerView("main")}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="gbc-sheet-title">Код для входа</span>
                  <button
                    type="button"
                    className="clay-icon-btn"
                    aria-label="Закрыть"
                    onClick={closeDrawer}
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="gbc-transfer-box">
                  <div className="gbc-transfer-sub">Введи на новом устройстве</div>
                  <div className="gbc-transfer-code gbc-mono">{transferData.code}</div>
                  <div className="gbc-transfer-timer gbc-mono">
                    <Clock size={12} strokeWidth={2.5} />
                    <span>
                      {transferSecondsLeft > 0
                        ? `${String(Math.floor(transferSecondsLeft / 60)).padStart(2, "0")}:${String(
                            transferSecondsLeft % 60
                          ).padStart(2, "0")}`
                        : "Код истёк"}
                    </span>
                  </div>
                </div>

                {transferSecondsLeft > 0 ? (
                  <TactileButton
                    variant="butter"
                    fullWidth
                    onClick={() => void handleCopyTransferCode()}
                  >
                    {transferCopied ? <Check size={16} /> : <Copy size={16} />}
                    <span>{transferCopied ? "Скопировано" : "Скопировать код"}</span>
                  </TactileButton>
                ) : (
                  <TactileButton
                    variant="butter"
                    fullWidth
                    disabled={transferBusy}
                    onClick={() => void handleGenerateTransferCode()}
                  >
                    <RefreshCw size={16} />
                    <span>{transferBusy ? "Создаю..." : "Создать новый код"}</span>
                  </TactileButton>
                )}

                <p className="gbc-transfer-hint">
                  Код одноразовый — сгорит сразу после входа.
                </p>
              </>
            ) : (
              <>
                <div className="gbc-sheet-head">
                  <span className="gbc-sheet-title">Профиль и доступ</span>
                  <button
                    type="button"
                    className="clay-icon-btn"
                    aria-label="Закрыть"
                    onClick={closeDrawer}
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="gbc-sheet-seg" role="tablist" aria-label="Раздел профиля">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={drawerTab === "players"}
                    className={`gbc-sheet-seg-btn ${drawerTab === "players" ? "is-active" : ""}`}
                    onClick={() => {
                      setDrawerTab("players");
                      setAccessError(null);
                    }}
                  >
                    Игроки
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={drawerTab === "access"}
                    className={`gbc-sheet-seg-btn ${drawerTab === "access" ? "is-active" : ""}`}
                    onClick={() => {
                      setDrawerTab("access");
                      setAccessError(null);
                    }}
                  >
                    Доступ
                  </button>
                </div>

                {drawerTab === "players" ? (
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
                        closeDrawer();
                        navigate("/auth?mode=new");
                      }}
                    >
                      <Plus size={18} />
                      <KeyRound size={17} />
                    </button>
                  </div>
                ) : (
                  <div className="gbc-access-panel">
                    <TactileButton
                      variant="butter"
                      fullWidth
                      disabled={transferBusy}
                      onClick={() => void handleGenerateTransferCode()}
                    >
                      <Smartphone size={16} />
                      <span>{transferBusy ? "Создаю код..." : "Создать код переноса"}</span>
                    </TactileButton>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={allowPinLogin}
                      disabled={securityBusy}
                      className="gbc-toggle-row"
                      onClick={() => void handleToggleAllowPin()}
                    >
                      <div className="gbc-toggle-text">
                        <div className="gbc-toggle-label">Вход по PIN с других устройств</div>
                        <div className="gbc-toggle-sub">
                          {allowPinLogin
                            ? "Вкл: разрешён вход по нику и PIN"
                            : "Выкл: защита от подбора в Ленте"}
                        </div>
                      </div>
                      <span className={`gbc-toggle-switch ${allowPinLogin ? "is-on" : ""}`} />
                    </button>

                    <button
                      type="button"
                      disabled={logoutOthersBusy}
                      className="gbc-danger-soft-btn"
                      onClick={() => void handleRevokeOthers()}
                    >
                      <LogOut size={15} />
                      <span>
                        {logoutOthersBusy
                          ? "Выходим..."
                          : "Выйти со всех других устройств"}
                      </span>
                    </button>

                    {accessStatus && (
                      <div className="gbc-access-status" role="status">
                        {accessStatus}
                      </div>
                    )}
                    {accessError && (
                      <div className="clay-alert clay-alert--error">{accessError}</div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Top-right Settings Modal: Theme + PIN Account Deletion */}
      {settingsPresence.mounted && (
        <div
          className={`gbc-sheet-backdrop ${settingsPresence.closing ? "is-closing" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label="Настройки приложения"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className={`gbc-sheet-card settings-modal-card ${settingsPresence.closing ? "is-closing" : ""}`}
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
      {deletePresence.mounted && user && (
        <div
          className={`gbc-sheet-backdrop ${deletePresence.closing ? "is-closing" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label="Удаление профиля по коду"
          onClick={() => {
            if (!deletingAccount) setDeleteOpen(false);
          }}
        >
          <form
            className={`gbc-sheet-card settings-modal-card ${deletePresence.closing ? "is-closing" : ""}`}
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