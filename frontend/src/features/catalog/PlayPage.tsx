import { useCallback, useEffect, useRef, useState } from "react";
import type { GameRecord } from "@kids-game/shared";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Globe,
  Heart,
  Play,
  Share2,
  Sliders,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";
import {
  StickerPlatformerStage,
  type StickerStageMenuAction,
} from "../../engine/stickerEngine/StickerPlatformerStage.tsx";
import { useAuth } from "../auth/AuthContext.tsx";
import { shareGameLink } from "./shareLink.ts";

export function PlayPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [game, setGame] = useState<GameRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [liking, setLiking] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [remixing, setRemixing] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const playRecordedRef = useRef<string | null>(null);

  const loadGame = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    setActionError(null);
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
    setActionError(null);
    try {
      const res = await apiClient.toggleLike(game.id);
      setGame((prev) =>
        prev
          ? { ...prev, likesCount: res.likesCount, likedByMe: res.likedByMe }
          : prev
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось поставить лайк. Проверь связь и попробуй ещё раз."
      );
    } finally {
      setLiking(false);
    }
  };

  const handlePublish = async () => {
    if (!game) return;
    setPublishing(true);
    setActionError(null);
    try {
      const res = await apiClient.publishGame(game.id);
      setGame(res.game);
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось выложить игру в ленту."
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleRemix = async () => {
    if (!game) return;
    if (!user) {
      navigate("/auth", { state: { from: `/play/${game.id}` } });
      return;
    }
    setRemixing(true);
    setActionError(null);
    try {
      const res = await apiClient.remixGame(game.id);
      navigate(`/editor/${res.game.id}`, {
        state: { game: res.game, tab: "edit" },
      });
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось скопировать игру для ремикса."
      );
    } finally {
      setRemixing(false);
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

  if (game.definition.stickerPlatformer) {
    const playMenuActions: StickerStageMenuAction[] = [
      ...(game.status === "published"
        ? [
            {
              id: "like",
              label: `${game.likedByMe ? "Нравится" : "Лайк"} (${game.likesCount})`,
              icon: <Heart size={16} fill={game.likedByMe ? "#FF5A36" : "none"} />,
              variant: (game.likedByMe ? "coral" : "white") as "coral" | "white",
              disabled: liking,
              onClick: () => void handleToggleLike(),
            },
            ...(!isAuthor
              ? [
                  {
                    id: "remix",
                    label: "Ремикс",
                    icon: <Copy size={16} />,
                    variant: "white" as const,
                    disabled: remixing,
                    onClick: () => void handleRemix(),
                  },
                ]
              : []),
            {
              id: "share",
              label: shareFeedback ?? "Поделиться",
              icon: shareFeedback ? <Check size={16} /> : <Share2 size={16} />,
              variant: "white" as const,
              onClick: () => void handleShare(),
            },
          ]
        : []),
      ...(isAuthor && game.status !== "published"
        ? [
            {
              id: "publish",
              label: "Выложить",
              icon: <Globe size={16} />,
              variant: "coral" as const,
              disabled: publishing,
              onClick: () => void handlePublish(),
            },
          ]
        : []),
    ];

    return (
      <div className="studio-fullscreen-play">
        <StickerPlatformerStage
          game={game.definition}
          title={game.title}
          bootKey={`${game.id}-v${game.version}`}
          fullscreen
          onBack={() => navigate("/games")}
          onEdit={
            isAuthor
              ? () =>
                  navigate(`/editor/${game.id}`, {
                    state: { game, tab: "edit" },
                  })
              : undefined
          }
          menuActions={playMenuActions}
        />
      </div>
    );
  }

  return (
    <div className="gbc-play-page">
      {/* Compact Single-Row Top Bar */}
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
            <div style={{ fontSize: "15px", fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {game.title}
            </div>
            <div style={{ fontSize: "11px", color: "var(--gbc-muted)", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                @{game.authorNickname}
              </span>
              <span className="gbc-mono" style={{ display: "inline-flex", alignItems: "center", gap: "3px", flexShrink: 0 }}>
                <Play size={10} />
                {game.playsCount}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          {game.status === "published" && (
            <>
              <TactileButton
                variant={game.likedByMe ? "coral" : "neutral"}
                size="sm"
                loading={liking}
                onClick={() => void handleToggleLike()}
                style={{ padding: "0 10px" }}
              >
                <Heart size={14} fill={game.likedByMe ? "#FFFFFF" : "none"} />
                <span className="gbc-mono">{game.likesCount}</span>
              </TactileButton>

              {!isAuthor && (
                <TactileButton
                  variant="neutral"
                  size="sm"
                  loading={remixing}
                  onClick={() => void handleRemix()}
                  aria-label="Ремикс"
                  title="Сделать по-своему"
                  style={{ width: "38px", padding: 0 }}
                >
                  <Copy size={14} />
                </TactileButton>
              )}

              <TactileButton
                variant="neutral"
                size="sm"
                onClick={() => void handleShare()}
                aria-label="Поделиться"
                title="Поделиться"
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
                className="clay-icon-btn"
                aria-label="Править"
                title="Править"
              >
                <Sliders size={15} />
              </Link>

              {game.status !== "published" && (
                <TactileButton
                  variant="butter"
                  size="sm"
                  loading={publishing}
                  onClick={() => void handlePublish()}
                  aria-label="Выложить"
                  title="Выложить в ленту"
                  style={{ width: "38px", padding: 0 }}
                >
                  <Globe size={14} />
                </TactileButton>
              )}
            </>
          )}
        </div>
      </div>

      {actionError && (
        <div
          className="clay-alert clay-alert--error"
          style={{ display: "flex", alignItems: "center", gap: "8px", padding: "7px 10px", fontSize: "12px" }}
        >
          <AlertCircle size={14} color="var(--gbc-danger)" style={{ flexShrink: 0 }} />
          <span>{actionError}</span>
        </div>
      )}

      <div className="studio-empty-stage">
        <p>Эта игра в устаревшем формате. Создай новую игру голосом.</p>
        <Link to="/create" className="studio-btn-primary">
          Создать игру
        </Link>
      </div>
    </div>
  );
}
