import { useCallback, useEffect, useRef, useState } from "react";
import type { GameMode, GameRecord } from "@kids-game/shared";
import {
  ArrowLeft,
  Check,
  Heart,
  Play,
  Share2,
  Sparkles,
  User,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { SpriteThumb } from "../../components/SpriteThumb.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { GameEngine } from "../../engine/GameEngine.tsx";
import { useAuth } from "../auth/AuthContext.tsx";
import { shareGameLink } from "./shareLink.ts";

const MODE_LABELS: Record<GameMode, string> = {
  platformer: "Платформер",
  topdown: "Бродилка",
  arcade: "Аркада",
};

export function PlayPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [game, setGame] = useState<GameRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liking, setLiking] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const playRecordedRef = useRef<string | null>(null);

  const loadGame = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getGame(id);
      setGame(res.game);
      if (
        res.game.status === "published" &&
        playRecordedRef.current !== res.game.id
      ) {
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
      setError(
        err instanceof ApiClientError ? err.message : "Не удалось загрузить игру."
      );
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

  const handleShare = async () => {
    if (!game) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/play/${game.id}`
        : `/play/${game.id}`;
    const outcome = await shareGameLink({
      title: game.title,
      text: game.summary,
      url,
    });
    if (outcome === "shared") {
      setShareFeedback("Отправлено!");
    } else if (outcome === "copied") {
      setShareFeedback("Ссылка скопирована!");
    } else {
      setShareFeedback(`Ссылка: ${url}`);
    }
    window.setTimeout(() => setShareFeedback(null), 3000);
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
      <div
        className="kg-alert kg-alert--error"
        style={{ display: "flex", flexDirection: "column", gap: "10px" }}
      >
        <div>{error ?? "Игра не найдена."}</div>
        <Link
          to="/games"
          className="kg-btn kg-btn--blue kg-btn--sm"
          style={{ alignSelf: "flex-start" }}
        >
          <ArrowLeft size={15} />
          <span>Назад в каталог</span>
        </Link>
      </div>
    );
  }

  const isAuthor = user?.id === game.authorId;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <section
        className="kg-card"
        style={{ display: "flex", flexDirection: "column", gap: "12px" }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                backgroundColor: game.definition.palette.sky,
                border: "2px solid #D8E1EC",
                borderRadius: "14px",
                padding: "6px",
              }}
            >
              <SpriteThumb
                spriteId={game.definition.hero.sprite}
                color={game.definition.hero.color}
                size={48}
              />
            </div>

            <div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "4px" }}>
                <span className="kg-badge">{MODE_LABELS[game.mode]}</span>
                <span className="kg-badge">v{game.version}</span>
                {game.status === "draft" && (
                  <span
                    className="kg-badge"
                    style={{ backgroundColor: "#FFFBEB", borderColor: "#FFAB19" }}
                  >
                    Черновик
                  </span>
                )}
              </div>
              <h1 style={{ margin: 0, fontSize: "20px" }}>{game.title}</h1>
              <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748B" }}>
                {game.summary}
              </p>
            </div>
          </div>

          <Link to="/games" className="kg-btn kg-btn--neutral kg-btn--sm">
            <ArrowLeft size={15} />
            <span>Каталог</span>
          </Link>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            paddingTop: "10px",
            borderTop: "2px solid #F1F5F9",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span className="kg-badge">
              <User size={13} color="#38B764" />
              <span>{game.authorNickname}</span>
            </span>

            <span className="kg-badge">
              <Play size={13} color="#4C97FF" />
              <span>Запусков: {game.playsCount}</span>
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {game.status === "published" && (
              <>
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

                <TactileButton
                  variant="blue"
                  size="sm"
                  onClick={() => void handleShare()}
                >
                  {shareFeedback ? <Check size={15} /> : <Share2 size={15} />}
                  <span>{shareFeedback ?? "Поделиться"}</span>
                </TactileButton>
              </>
            )}

            {isAuthor && (
              <Link
                to={`/editor/${game.id}`}
                state={{ game }}
                className="kg-btn kg-btn--amber kg-btn--sm"
              >
                <Sparkles size={15} />
                <span>Изменить с ИИ</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      <GameEngine game={game.definition} />
    </div>
  );
}
