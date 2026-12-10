import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { GameMode, GameRecord } from "@kids-game/shared";
import {
  Globe,
  LogIn,
  LogOut,
  Play,
  QrCode,
  RefreshCw,
  Server,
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

const MODE_LABELS: Record<GameMode, string> = {
  platformer: "Платформер",
  topdown: "Бродилка",
  arcade: "Аркада",
};

export function ProfileScreen() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [qrOpen, setQrOpen] = useState(false);
  const [myGames, setMyGames] = useState<GameRecord[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);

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
        err instanceof ApiClientError ? err.message : "Не удалось загрузить список игр."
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

  const handlePublish = async (gameId: string) => {
    setPublishingId(gameId);
    setGamesError(null);
    try {
      const res = await apiClient.publishGame(gameId);
      setMyGames((prev) =>
        prev.map((item) => (item.id === gameId ? res.game : item))
      );
    } catch (err) {
      setGamesError(
        err instanceof ApiClientError ? err.message : "Не удалось опубликовать игру."
      );
    } finally {
      setPublishingId(null);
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
        <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "12px", textAlign: "center", padding: "24px" }}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <User size={36} color="#4C97FF" />
          </div>
          <h1 style={{ margin: 0, fontSize: "20px" }}>Профиль игрока</h1>
          <p style={{ margin: 0, fontSize: "14px", color: "#64748B" }}>
            Войди по никнейму или перенеси профиль с другого устройства по QR-коду.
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
          <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "14px",
                    backgroundColor: "#ECFDF3",
                    border: "2px solid #38B764",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <User size={22} color="#268C48" />
                </div>
                <div>
                  <h1 style={{ margin: 0, fontSize: "20px" }}>{user.nickname}</h1>
                  <div style={{ fontSize: "12px", color: "#64748B" }}>
                    Игровой профиль без пароля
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

          <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
              <h2 style={{ margin: 0, fontSize: "18px" }}>Мои игры</h2>
              <TactileButton variant="neutral" size="sm" onClick={() => void loadMyGames()}>
                <RefreshCw size={14} />
                <span>Обновить</span>
              </TactileButton>
            </div>

            {gamesLoading && (
              <div style={{ fontSize: "14px", color: "#64748B" }}>Загружаем игры...</div>
            )}

            {gamesError && <div className="kg-alert kg-alert--error">{gamesError}</div>}

            {!gamesLoading && myGames.length === 0 && (
              <div style={{ fontSize: "14px", color: "#64748B", display: "flex", flexDirection: "column", gap: "10px" }}>
                <span>У тебя пока нет созданных игр.</span>
                <div>
                  <Link to="/create" className="kg-btn kg-btn--emerald kg-btn--sm">
                    Создать первую игру
                  </Link>
                </div>
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {myGames.map((item) => (
                <article
                  key={item.id}
                  style={{
                    border: "2px solid #D8E1EC",
                    borderRadius: "14px",
                    padding: "12px",
                    backgroundColor: "#FAFAF7",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", justifyContent: "space-between", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <SpriteThumb
                        spriteId={item.definition.hero.sprite}
                        color={item.definition.hero.color}
                        size={44}
                      />
                      <div>
                        <div style={{ fontWeight: 800, fontSize: "15px" }}>{item.title}</div>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                          <span className="kg-badge">v{item.version}</span>
                          <span className="kg-badge">{MODE_LABELS[item.mode]}</span>
                          <span className="kg-badge">
                            {item.status === "published" ? "Опубликована" : "Черновик"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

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

                    {item.status !== "published" && (
                      <TactileButton
                        variant="emerald"
                        size="sm"
                        loading={publishingId === item.id}
                        onClick={() => void handlePublish(item.id)}
                      >
                        <Globe size={14} />
                        <span>Опубликовать</span>
                      </TactileButton>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <TransferQrModal open={qrOpen} onClose={() => setQrOpen(false)} />
        </>
      )}

      {/* Server Endpoint Config (for Capacitor / remote backend) */}
      <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", fontWeight: 700, color: "#64748B" }}>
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
