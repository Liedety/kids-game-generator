import { useCallback, useEffect, useRef, useState } from "react";
import type { GameRecord } from "@kids-game/shared";
import { ArrowLeft, Heart, Play, Sparkles } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";
import { GameEngine } from "../../engine/GameEngine.tsx";
import { useAuth } from "../auth/AuthContext.tsx";

export function PlayScreen() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [game, setGame] = useState<GameRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liking, setLiking] = useState(false);
  const playRecordedRef = useRef<string | null>(null);

  const loadGame = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getGame(id);
      setGame(res.game);
      if (res.game.status === "published" && playRecordedRef.current !== res.game.id) {
        playRecordedRef.current = res.game.id;
        void apiClient
          .recordPlay(res.game.id)
          .then((counter) => {
            setGame((prev) =>
              prev ? { ...prev, playsCount: counter.playsCount } : prev
            );
          })
          .catch(() => {
            // Non-blocking counter failure
          });
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Не удалось загрузить игру.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadGame();
  }, [loadGame]);

  const handleToggleLike = async () => {
    if (!game) return;
    if (!user) {
      navigate("/auth", { state: { from: `/play/${game.id}` } });
      return;
    }
    setLiking(true);
    try {
      const res = await apiClient.toggleLike(game.id);
      setGame((prev) =>
        prev
          ? { ...prev, likesCount: res.likesCount, likedByMe: res.likedByMe }
          : prev
      );
    } catch {
      // Ignore transient like error
    } finally {
      setLiking(false);
    }
  };

  if (loading) {
    return (
      <div className="kg-card" style={{ textAlign: "center", color: "#64748B" }}>
        Загружаем игру...
      </div>
    );
  }

  if (error || !game) {
    return (
      <div className="kg-alert kg-alert--error" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <div>{error ?? "Игра не найдена."}</div>
        <Link to="/games" className="kg-btn kg-btn--blue kg-btn--sm" style={{ alignSelf: "flex-start" }}>
          <ArrowLeft size={15} />
          <span>Назад в каталог</span>
        </Link>
      </div>
    );
  }

  const isAuthor = user?.id === game.authorId;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div className="kg-card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "20px" }}>{game.title}</h1>
          <div style={{ fontSize: "13px", color: "#64748B", marginTop: "4px" }}>
            Автор: <strong>{game.authorNickname}</strong> · Версия v{game.version}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span className="kg-badge">
            <Play size={13} color="#4C97FF" />
            <span>{game.playsCount}</span>
          </span>

          {game.status === "published" && (
            <TactileButton
              variant={game.likedByMe ? "coral" : "neutral"}
              size="sm"
              loading={liking}
              onClick={() => void handleToggleLike()}
            >
              <Heart
                size={15}
                fill={game.likedByMe ? "#FFFFFF" : "none"}
              />
              <span>{game.likesCount}</span>
            </TactileButton>
          )}

          {isAuthor && (
            <Link to={`/editor/${game.id}`} state={{ game }} className="kg-btn kg-btn--amber kg-btn--sm">
              <Sparkles size={15} />
              <span>Изменить с ИИ</span>
            </Link>
          )}
        </div>
      </div>

      <GameEngine game={game.definition} />
    </div>
  );
}
