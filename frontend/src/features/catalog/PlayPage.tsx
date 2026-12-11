import { useCallback, useEffect, useRef, useState } from "react";
import type { GameRecord } from "@kids-game/shared";
import { ArrowLeft, Check, Globe, Heart, Play, Share2, Sliders } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";
import { PlatformerStage } from "../../engine/PlatformerStage.tsx";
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
  const [publishing, setPublishing] = useState(false);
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

  const handlePublish = async () => {
    if (!game) return;
    setPublishing(true);
    try {
      const res = await apiClient.publishGame(game.id);
      setGame(res.game);
    } catch {
      // Ignore transient error here; Editor shows full validation feedback
    } finally {
      setPublishing(false);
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
    if (outcome === "shared") setShareFeedback("Готово");
    else if (outcome === "copied") setShareFeedback("Скопировано");
    else setShareFeedback("Ссылка");
    window.setTimeout(() => setShareFeedback(null), 2200);
  };

  if (loading) {
    return (
      <div className="clay-card" style={{ textAlign: "center", fontWeight: 700, color: "var(--gbc-muted)" }}>
        Загрузка...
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
          <span>К играм</span>
        </Link>
      </div>
    );
  }

  const isAuthor = user?.id === game.authorId;

  return (
    <div className="gbc-play-page">
      {/* Clean Top Bar: Back · Title + Author · Like / Share / Edit / Publish */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          flexWrap: "nowrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1, minWidth: 0 }}>
          <Link to="/games" className="clay-icon-btn" aria-label="Назад к играм">
            <ArrowLeft size={16} />
          </Link>

          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: "15.5px", fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {game.title}
            </div>
            <div style={{ fontSize: "11px", color: "var(--gbc-muted)", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px" }}>
              <span>@{game.authorNickname}</span>
              <span className="gbc-mono" style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                <Play size={10} />
                {game.playsCount}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
          {game.status === "published" && (
            <>
              <TactileButton
                variant={game.likedByMe ? "coral" : "neutral"}
                size="sm"
                loading={liking}
                onClick={() => void handleToggleLike()}
              >
                <Heart size={14} fill={game.likedByMe ? "#FFFFFF" : "none"} />
                <span className="gbc-mono">{game.likesCount}</span>
              </TactileButton>

              <TactileButton
                variant="neutral"
                size="sm"
                onClick={() => void handleShare()}
                aria-label="Поделиться"
                style={{ width: "38px", padding: 0 }}
              >
                {shareFeedback ? <Check size={14} /> : <Share2 size={14} />}
              </TactileButton>
            </>
          )}

          {isAuthor && (
            <>
              <Link
                to={`/editor/${game.id}`}
                state={{ game, tab: "edit" }}
                className="clay-btn clay-btn--neutral clay-btn--sm"
              >
                <Sliders size={14} />
                <span>Править</span>
              </Link>

              {game.status !== "published" && (
                <TactileButton
                  variant="butter"
                  size="sm"
                  loading={publishing}
                  onClick={() => void handlePublish()}
                >
                  <Globe size={14} />
                  <span>Выложить</span>
                </TactileButton>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modular 2D Pixel-Art GBC Console */}
      <PlatformerStage game={game.definition} bootKey={`${game.id}-v${game.version}`} />
    </div>
  );
}
