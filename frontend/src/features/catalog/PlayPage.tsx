import { useCallback, useEffect, useRef, useState } from "react";
import type { GameRecord } from "@kids-game/shared";
import { ArrowLeft, Check, Heart, Play, Share2, Sliders } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { getClayInkColor } from "../../components/ClayCover.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { HtmlGameStage } from "../../engine/HtmlGameStage.tsx";
import { useAuth } from "../auth/AuthContext.tsx";
import { shareGameLink } from "./shareLink.ts";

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
    if (outcome === "shared") setShareFeedback("Отправлено");
    else if (outcome === "copied") setShareFeedback("Скопировано");
    else setShareFeedback("Ссылка готова");
    window.setTimeout(() => setShareFeedback(null), 2500);
  };

  if (loading) {
    return (
      <div className="clay-card" style={{ textAlign: "center", color: "var(--clay-muted)", fontWeight: 700 }}>
        Загружаем игру...
      </div>
    );
  }

  if (error || !game) {
    return (
      <div
        className="clay-alert clay-alert--error"
        style={{ display: "flex", flexDirection: "column", gap: "10px" }}
      >
        <div>{error ?? "Игра не найдена."}</div>
        <Link to="/games" className="clay-btn clay-btn--sky clay-btn--sm" style={{ alignSelf: "flex-start" }}>
          <ArrowLeft size={14} />
          <span>Назад к играм</span>
        </Link>
      </div>
    );
  }

  const isAuthor = user?.id === game.authorId;
  const badgeBg = game.definition.accentColor;
  const badgeFg = getClayInkColor(badgeBg);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      {/* Clean Top Clay Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
          <Link to="/games" className="clay-icon-btn" aria-label="Назад к играм">
            <ArrowLeft size={16} />
          </Link>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
              <h1 style={{ margin: 0, fontSize: "18px" }}>{game.title}</h1>
              <span
                className="clay-mono"
                style={{
                  padding: "2px 8px",
                  borderRadius: "999px",
                  fontSize: "11px",
                  fontWeight: 800,
                  backgroundColor: badgeBg,
                  color: badgeFg,
                }}
              >
                v{game.version}
              </span>
            </div>
            <div style={{ fontSize: "12px", color: "var(--clay-muted)", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
              <span>@{game.authorNickname}</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                <Play size={11} />
                {game.playsCount}
              </span>
            </div>
          </div>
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
                <Heart size={14} fill={game.likedByMe ? "#FFFFFF" : "none"} />
                <span className="clay-mono">{game.likesCount}</span>
              </TactileButton>

              <TactileButton
                variant="sky"
                size="sm"
                onClick={() => void handleShare()}
              >
                {shareFeedback ? <Check size={14} /> : <Share2 size={14} />}
                <span>{shareFeedback ?? "Поделиться"}</span>
              </TactileButton>
            </>
          )}

          {isAuthor && (
            <Link
              to={`/editor/${game.id}`}
              state={{ game }}
              className="clay-btn clay-btn--butter clay-btn--sm"
            >
              <Sliders size={14} />
              <span>Изменить</span>
            </Link>
          )}
        </div>
      </div>

      {/* Full-Focus HTML5 Sandboxed Stage */}
      <HtmlGameStage key={`${game.id}-v${game.version}`} game={game.definition} />
    </div>
  );
}
