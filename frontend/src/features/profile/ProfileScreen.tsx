import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { GameMode, GameRecord, ModerationViolation } from "@kids-game/shared";
import {
  AlertCircle,
  Check,
  Globe,
  Heart,
  LogIn,
  LogOut,
  Play,
  PlusSquare,
  QrCode,
  RefreshCw,
  Server,
  Share2,
  Sparkles,
  User,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  ApiClientError,
  apiClient,
  getApiBaseUrl,
  setApiBaseUrl,
} from "../../api/client.ts";
import { SpriteThumb } from "../../components/SpriteThumb.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { useAuth } from "../auth/AuthContext.tsx";
import { TransferQrModal } from "../auth/TransferQrModal.tsx";
import { shareGameLink } from "../catalog/shareLink.ts";

const MODE_LABELS: Record<GameMode, string> = {
  platformer: "Платформер",
  topdown: "Бродилка",
  arcade: "Аркада",
};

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
            message: "Не удалось опубликовать игру. Попробуй ещё раз.",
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
          className="kg-card"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            textAlign: "center",
            padding: "24px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "center" }}>
            <User size={36} color="#4C97FF" />
          </div>
          <h1 style={{ margin: 0, fontSize: "20px" }}>Профиль игрока</h1>
          <p style={{ margin: 0, fontSize: "14px", color: "#64748B" }}>
            Войди по никнейму или перенеси профиль с другого телефона по QR-коду.
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap" }}>
            <TactileButton variant="blue" onClick={() => navigate("/auth")}>
              <LogIn size={17} />
              <span>Войти или создать ник</span>
            </TactileButton>
          </div>
        </section>
      ) : (
        <>
          {/* Profile Summary Card */}
          <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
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
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "14px",
                    backgroundColor: "#ECFDF3",
                    border: "2px solid #38B764",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <User size={24} color="#268C48" />
                </div>
                <div>
                  <h1 style={{ margin: 0, fontSize: "20px" }}>{user.nickname}</h1>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                    <span className="kg-badge">Всего игр: {counts.all}</span>
                    <span className="kg-badge">Опубликовано: {counts.published}</span>
                    <span className="kg-badge">Черновики: {counts.draft}</span>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <TactileButton variant="blue" size="sm" onClick={() => setQrOpen(true)}>
                  <QrCode size={16} />
                  <span>Войти с другого устройства</span>
                </TactileButton>

                <TactileButton
                  variant="neutral"
                  size="sm"
                  onClick={() => {
                    logout();
                    navigate("/auth");
                  }}
                >
                  <LogOut size={16} />
                  <span>Сменить игрока</span>
                </TactileButton>
              </div>
            </div>
          </section>

          {/* My Games Section */}
          <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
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
                <Link to="/create" className="kg-btn kg-btn--emerald kg-btn--sm">
                  <PlusSquare size={15} />
                  <span>Создать</span>
                </Link>
                <TactileButton variant="neutral" size="sm" onClick={() => void loadMyGames()}>
                  <RefreshCw size={14} />
                  <span>Обновить</span>
                </TactileButton>
              </div>
            </div>

            {myGames.length > 0 && (
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {(
                  [
                    { id: "all", label: `Все (${counts.all})` },
                    { id: "draft", label: `Черновики (${counts.draft})` },
                    { id: "published", label: `Опубликованные (${counts.published})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`kg-chip ${filter === tab.id ? "kg-chip--active" : ""}`}
                    onClick={() => setFilter(tab.id)}
                    style={{ padding: "6px 12px", fontSize: "13px" }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {gamesLoading && (
              <div style={{ fontSize: "14px", color: "#64748B" }}>Загружаем игры...</div>
            )}

            {gamesError && (
              <div className="kg-alert kg-alert--error">{gamesError}</div>
            )}

            {!gamesLoading && myGames.length === 0 && (
              <div
                style={{
                  fontSize: "14px",
                  color: "#64748B",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <span>У тебя пока нет созданных игр.</span>
                <div>
                  <Link to="/create" className="kg-btn kg-btn--emerald kg-btn--sm">
                    Создать первую игру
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
                    style={{
                      border: "2px solid #D8E1EC",
                      borderRadius: "16px",
                      padding: "14px",
                      backgroundColor: "#FAFAF7",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "12px",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <div
                          style={{
                            backgroundColor: item.definition.palette.sky,
                            border: "2px solid #D8E1EC",
                            borderRadius: "12px",
                            padding: "4px",
                          }}
                        >
                          <SpriteThumb
                            spriteId={item.definition.hero.sprite}
                            color={item.definition.hero.color}
                            size={46}
                          />
                        </div>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: "16px" }}>
                            {item.title}
                          </div>
                          <div style={{ fontSize: "13px", color: "#64748B", marginTop: "2px" }}>
                            {item.summary}
                          </div>
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                            <span className="kg-badge">v{item.version}</span>
                            <span className="kg-badge">{MODE_LABELS[item.mode]}</span>
                            <span
                              className="kg-badge"
                              style={{
                                backgroundColor:
                                  item.status === "published" ? "#ECFDF3" : "#FFFBEB",
                                borderColor:
                                  item.status === "published" ? "#38B764" : "#FFAB19",
                              }}
                            >
                              {item.status === "published" ? "Опубликована" : "Черновик"}
                            </span>
                            {item.status === "published" && (
                              <>
                                <span className="kg-badge">
                                  <Play size={12} color="#4C97FF" />
                                  {item.playsCount}
                                </span>
                                <span className="kg-badge">
                                  <Heart size={12} color="#E54B4B" />
                                  {item.likesCount}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {item.lastChangeSummary && (
                      <div style={{ fontSize: "12px", color: "#64748B" }}>
                        <strong>Изменение v{item.version}:</strong> {item.lastChangeSummary}
                      </div>
                    )}

                    {/* Per-game moderation / publish error panel */}
                    {pubErr && (
                      <div
                        className="kg-alert kg-alert--error"
                        style={{ display: "flex", flexDirection: "column", gap: "6px" }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
                          <AlertCircle size={17} color="#BE3030" />
                          <span>{pubErr.message}</span>
                        </div>
                        {pubErr.violations && pubErr.violations.length > 0 && (
                          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
                            {pubErr.violations.map((v, idx) => (
                              <li key={idx}>
                                <strong>{v.field}:</strong> {v.reason}
                              </li>
                            ))}
                          </ul>
                        )}
                        <div>
                          <Link
                            to={`/editor/${item.id}`}
                            state={{ game: item }}
                            className="kg-btn kg-btn--amber kg-btn--sm"
                          >
                            <Sparkles size={14} />
                            <span>Исправить с ИИ</span>
                          </Link>
                        </div>
                      </div>
                    )}

                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <Link
                        to={`/play/${item.id}`}
                        className="kg-btn kg-btn--blue kg-btn--sm"
                      >
                        <Play size={14} />
                        <span>Играть</span>
                      </Link>

                      <Link
                        to={`/editor/${item.id}`}
                        state={{ game: item }}
                        className="kg-btn kg-btn--amber kg-btn--sm"
                      >
                        <Sparkles size={14} />
                        <span>Изменить с ИИ</span>
                      </Link>

                      {item.status !== "published" ? (
                        <TactileButton
                          variant="emerald"
                          size="sm"
                          loading={publishingId === item.id}
                          onClick={() => void handlePublish(item.id)}
                        >
                          <Globe size={14} />
                          <span>Опубликовать</span>
                        </TactileButton>
                      ) : (
                        <TactileButton
                          variant="neutral"
                          size="sm"
                          onClick={() => void handleShare(item)}
                        >
                          {copiedId === item.id ? (
                            <Check size={14} color="#268C48" />
                          ) : (
                            <Share2 size={14} />
                          )}
                          <span>
                            {copiedId === item.id ? "Ссылка скопирована" : "Поделиться"}
                          </span>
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

      {/* Server Endpoint Config (for Capacitor / remote backend) */}
      <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "14px",
              fontWeight: 700,
              color: "#64748B",
            }}
          >
            <Server size={16} />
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
              className="kg-input"
              placeholder="http://localhost:3001 (пусто — текущий домен)"
              value={apiUrlInput}
              onChange={(e) => setApiUrlInput(e.target.value)}
              aria-label="Адрес сервера API"
            />
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <TactileButton type="submit" variant="blue" size="sm">
                Сохранить адрес
              </TactileButton>
              {apiSavedBanner && (
                <span style={{ fontSize: "13px", fontWeight: 700, color: "#268C48" }}>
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
