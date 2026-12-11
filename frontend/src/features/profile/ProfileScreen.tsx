import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { GameRecord, ModerationViolation } from "@kids-game/shared";
import {
  AlertCircle,
  Check,
  Globe,
  Heart,
  LogIn,
  LogOut,
  Mic,
  Play,
  QrCode,
  RefreshCw,
  Server,
  Share2,
  Sliders,
  User,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  ApiClientError,
  apiClient,
  getApiBaseUrl,
  setApiBaseUrl,
} from "../../api/client.ts";
import { ClayCover } from "../../components/ClayCover.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { useAuth } from "../auth/AuthContext.tsx";
import { TransferQrModal } from "../auth/TransferQrModal.tsx";
import { shareGameLink } from "../catalog/shareLink.ts";

type MyGamesFilter = "all" | "draft" | "published";

interface PublishErrorInfo {
  message: string;
  violations?: ModerationViolation[];
}

export function ProfileScreen() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [qrOpen, setQrOpen] = useState(false);
  const [myGames, setMyGames] = useState<GameRecord[]>([]);
  const [filter, setFilter] = useState<MyGamesFilter>("all");
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [publishErrors, setPublishErrors] = useState<Record<string, PublishErrorInfo>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [apiUrlInput, setApiUrlInput] = useState<string>(() => getApiBaseUrl());
  const [apiSavedBanner, setApiSavedBanner] = useState(false);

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
          : "Не удалось загрузить список игр."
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

  const counts = useMemo(() => {
    const published = myGames.filter((g) => g.status === "published").length;
    return {
      all: myGames.length,
      published,
      draft: myGames.length - published,
    };
  }, [myGames]);

  const visibleGames = useMemo(() => {
    if (filter === "all") return myGames;
    return myGames.filter((g) => g.status === filter);
  }, [myGames, filter]);

  const handlePublish = async (gameId: string) => {
    setPublishingId(gameId);
    setPublishErrors((prev) => {
      const next = { ...prev };
      delete next[gameId];
      return next;
    });

    try {
      const res = await apiClient.publishGame(gameId);
      setMyGames((prev) =>
        prev.map((item) => (item.id === gameId ? res.game : item))
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        setPublishErrors((prev) => ({
          ...prev,
          [gameId]: {
            message: err.message,
            violations: err.violations,
          },
        }));
      } else {
        setPublishErrors((prev) => ({
          ...prev,
          [gameId]: {
            message: "Не удалось выложить игру. Попробуй ещё раз.",
          },
        }));
      }
    } finally {
      setPublishingId(null);
    }
  };

  const handleShare = async (item: GameRecord) => {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/play/${item.id}`
        : `/play/${item.id}`;
    const outcome = await shareGameLink({
      title: item.title,
      text: item.summary,
      url,
    });
    if (outcome === "shared" || outcome === "copied") {
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2500);
    }
  };

  const handleSaveApiUrl = (e: FormEvent) => {
    e.preventDefault();
    setApiBaseUrl(apiUrlInput);
    setApiSavedBanner(true);
    window.setTimeout(() => setApiSavedBanner(false), 2000);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {!user ? (
        <section
          className="clay-card"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            textAlign: "center",
            padding: "24px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "center" }}>
            <div
              className="clay-pillow"
              style={{
                width: "60px",
                height: "60px",
                borderRadius: "999px",
                backgroundColor: "var(--clay-coral)",
                color: "var(--clay-coral-fg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <User size={28} />
            </div>
          </div>
          <h1 style={{ margin: 0, fontSize: "20px" }}>Профиль игрока</h1>
          <p style={{ margin: 0, fontSize: "13.5px", color: "var(--clay-muted)", fontWeight: 700 }}>
            Придумай никнейм или перенеси профиль с другого телефона по QR-коду.
          </p>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <TactileButton variant="coral" onClick={() => navigate("/auth")}>
              <LogIn size={15} />
              <span>Войти или создать ник</span>
            </TactileButton>
          </div>
        </section>
      ) : (
        <>
          <section className="clay-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div
                  className="clay-pillow"
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "999px",
                    backgroundColor: "var(--clay-mint)",
                    color: "var(--clay-mint-fg)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <User size={22} />
                </div>
                <div>
                  <h1 style={{ margin: 0, fontSize: "20px" }}>{user.nickname}</h1>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                    <span className="clay-pill clay-pill--sm clay-mono">Игр: {counts.all}</span>
                    <span className="clay-pill clay-pill--sm clay-mono">В ленте: {counts.published}</span>
                    <span className="clay-pill clay-pill--sm clay-mono">Черновики: {counts.draft}</span>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <TactileButton variant="sky" size="sm" onClick={() => setQrOpen(true)}>
                  <QrCode size={14} />
                  <span>QR-вход</span>
                </TactileButton>

                <TactileButton
                  variant="neutral"
                  size="sm"
                  onClick={() => {
                    logout();
                    navigate("/auth");
                  }}
                >
                  <LogOut size={14} />
                  <span>Выйти</span>
                </TactileButton>
              </div>
            </div>
          </section>

          <section className="clay-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <h2 style={{ margin: 0, fontSize: "18px" }}>Мои игры</h2>
              <div style={{ display: "flex", gap: "8px" }}>
                <Link to="/create" className="clay-btn clay-btn--coral clay-btn--sm">
                  <Mic size={14} />
                  <span>Создать</span>
                </Link>
                <TactileButton variant="neutral" size="sm" onClick={() => void loadMyGames()}>
                  <RefreshCw size={13} />
                  <span>Обновить</span>
                </TactileButton>
              </div>
            </div>

            {myGames.length > 0 && (
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {(
                  [
                    { id: "all", label: `Все (${counts.all})` },
                    { id: "draft", label: `Черновики (${counts.draft})` },
                    { id: "published", label: `В ленте (${counts.published})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`clay-chip ${filter === tab.id ? "clay-chip--active" : ""}`}
                    onClick={() => setFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {gamesLoading && (
              <div style={{ fontSize: "13.5px", color: "var(--clay-muted)", fontWeight: 700 }}>
                Загружаем игры...
              </div>
            )}

            {gamesError && (
              <div className="clay-alert clay-alert--error">{gamesError}</div>
            )}

            {!gamesLoading && myGames.length === 0 && (
              <div
                style={{
                  fontSize: "13.5px",
                  color: "var(--clay-muted)",
                  fontWeight: 700,
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <span>У тебя пока нет созданных игр.</span>
                <div>
                  <Link to="/create" className="clay-btn clay-btn--coral clay-btn--sm">
                    <Mic size={14} />
                    <span>Создать первую игру</span>
                  </Link>
                </div>
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {visibleGames.map((item) => {
                const pubErr = publishErrors[item.id];
                return (
                  <article
                    key={item.id}
                    className="clay-well"
                    style={{
                      borderRadius: "20px",
                      padding: "12px",
                      backgroundColor: "var(--clay-bg)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <div
                        className="clay-pillow"
                        style={{
                          backgroundColor: item.definition.accentColor,
                          borderRadius: "16px",
                          padding: "6px",
                          flexShrink: 0,
                        }}
                      >
                        <ClayCover
                          coverArt={item.definition.coverArt}
                          genre={item.definition.genre}
                          accentColor={item.definition.accentColor}
                          title={item.title}
                          size={50}
                        />
                      </div>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 800, fontSize: "15.5px" }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: "12.5px", color: "var(--clay-muted)", marginTop: "2px", fontWeight: 600 }}>
                          {item.summary}
                        </div>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                          <span className="clay-pill clay-pill--sm clay-mono">v{item.version}</span>
                          <span className="clay-pill clay-pill--sm">{item.definition.genre}</span>
                          <span
                            className="clay-pill clay-pill--sm"
                            style={{
                              backgroundColor: item.status === "published" ? "var(--clay-mint)" : "var(--clay-butter)",
                              color: item.status === "published" ? "var(--clay-mint-fg)" : "var(--clay-butter-fg)",
                            }}
                          >
                            {item.status === "published" ? "В ленте" : "Черновик"}
                          </span>
                          {item.status === "published" && (
                            <>
                              <span className="clay-pill clay-pill--sm clay-mono">
                                <Play size={11} />
                                {item.playsCount}
                              </span>
                              <span className="clay-pill clay-pill--sm clay-mono">
                                <Heart size={11} color="var(--clay-coral)" />
                                {item.likesCount}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {item.lastChangeSummary && (
                      <div style={{ fontSize: "12px", color: "var(--clay-muted)", fontWeight: 700 }}>
                        <strong>Правка v{item.version}:</strong> {item.lastChangeSummary}
                      </div>
                    )}

                    {pubErr && (
                      <div className="clay-alert clay-alert--error" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <AlertCircle size={15} color="var(--clay-coral)" />
                          <span>{pubErr.message}</span>
                        </div>
                        {pubErr.violations && pubErr.violations.length > 0 && (
                          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px" }}>
                            {pubErr.violations.map((v, idx) => (
                              <li key={idx}>{v.reason}</li>
                            ))}
                          </ul>
                        )}
                        <div>
                          <Link
                            to={`/editor/${item.id}`}
                            state={{ game: item }}
                            className="clay-btn clay-btn--coral clay-btn--sm"
                          >
                            <Sliders size={13} />
                            <span>Исправить с ИИ</span>
                          </Link>
                        </div>
                      </div>
                    )}

                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <Link
                        to={`/play/${item.id}`}
                        className="clay-btn clay-btn--mint clay-btn--sm"
                      >
                        <Play size={13} />
                        <span>Играть</span>
                      </Link>

                      <Link
                        to={`/editor/${item.id}`}
                        state={{ game: item }}
                        className="clay-btn clay-btn--butter clay-btn--sm"
                      >
                        <Sliders size={13} />
                        <span>Изменить</span>
                      </Link>

                      {item.status !== "published" ? (
                        <TactileButton
                          variant="sky"
                          size="sm"
                          loading={publishingId === item.id}
                          onClick={() => void handlePublish(item.id)}
                        >
                          <Globe size={13} />
                          <span>Выложить</span>
                        </TactileButton>
                      ) : (
                        <TactileButton
                          variant="neutral"
                          size="sm"
                          onClick={() => void handleShare(item)}
                        >
                          {copiedId === item.id ? (
                            <Check size={13} color="var(--clay-mint)" />
                          ) : (
                            <Share2 size={13} />
                          )}
                          <span>{copiedId === item.id ? "Скопировано" : "Поделиться"}</span>
                        </TactileButton>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <TransferQrModal open={qrOpen} onClose={() => setQrOpen(false)} />
        </>
      )}

      <section className="clay-card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13.5px", fontWeight: 700, color: "var(--clay-muted)" }}>
            <Server size={15} />
            <span>Адрес сервера API</span>
          </div>
          <TactileButton
            variant="neutral"
            size="sm"
            onClick={() => setShowServerConfig((prev) => !prev)}
          >
            {showServerConfig ? "Скрыть" : "Настроить"}
          </TactileButton>
        </div>

        {showServerConfig && (
          <form onSubmit={handleSaveApiUrl} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <input
              type="url"
              className="clay-input"
              placeholder="http://localhost:3001 (пусто — текущий домен)"
              value={apiUrlInput}
              onChange={(e) => setApiUrlInput(e.target.value)}
              aria-label="Адрес сервера API"
            />
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <TactileButton type="submit" variant="sky" size="sm">
                Сохранить адрес
              </TactileButton>
              {apiSavedBanner && (
                <span style={{ fontSize: "12.5px", fontWeight: 800, color: "var(--clay-mint)" }}>
                  Сохранено
                </span>
              )}
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
