import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { GameRecord, VoiceParseIdeaResponse } from "@kids-game/shared";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Globe,
  Mic,
  RefreshCw,
  Share2,
  Sliders,
  Square,
  Trash2,
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { LiveCover, definitionToCatalogCover } from "../../components/LiveCover.tsx";
import { ConfirmDeleteModal } from "../../components/ConfirmDeleteModal.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import {
  PIXEL_WIPE_IN_MS,
  PIXEL_WIPE_OUT_MS,
  PixelWipe,
  prefersReducedMotion,
  type PixelWipePhase,
} from "../../components/PixelWipe.tsx";
import { readSelectedHero } from "../../constants/avatars.ts";
import {
  StickerPlatformerStage,
  type StickerStageMenuAction,
} from "../../engine/stickerEngine/StickerPlatformerStage.tsx";
import { playRetroSfx } from "../../engine/retroAudio.ts";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder.ts";
import { lockAppPortrait, lockGameLandscape } from "../../utils/screenOrientation.ts";
import { shareGameLink } from "../catalog/shareLink.ts";

type EditorTab = "play" | "edit";

const STICKER_QUICK_EDITS = [
  { label: "Полегче", prompt: "Сделай уровни проще и дружелюбнее для ребёнка" },
  { label: "Быстрее", prompt: "Сделай героя быстрее и добавь рывок" },
  { label: "Двойной прыжок", prompt: "Дай герою способность двойной прыжок" },
  { label: "Стрельба", prompt: "Дай герою способность стрелять по врагам" },
  { label: "Босс в конце", prompt: "Сделай в 3-м акте арену с ярким боссом" },
  { label: "Сложнее", prompt: "Сделай 3 акта сложнее и добавь препятствий" },
];

export function EditorScreen() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const navState = location.state as { game?: GameRecord; tab?: EditorTab } | null;
  const initialStateGame = navState?.game ?? null;

  const [game, setGame] = useState<GameRecord | null>(
    initialStateGame && initialStateGame.id === id ? initialStateGame : null
  );
  const [activeTab, setActiveTab] = useState<EditorTab>(
    navState?.tab === "edit" ? "edit" : "play"
  );
  const [loading, setLoading] = useState(!game);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const expand = activeTab === "play" && Boolean(game?.definition.stickerPlatformer);
    if (typeof document !== "undefined") {
      document.body.classList.toggle("is-landscape-play", expand);
    }
    if (expand) {
      void lockGameLandscape();
    } else {
      void lockAppPortrait();
    }
    return () => {
      if (typeof document !== "undefined") {
        document.body.classList.remove("is-landscape-play");
      }
      void lockAppPortrait();
    };
  }, [activeTab, game]);

  const [instruction, setInstruction] = useState("");
  const [voiceReady, setVoiceReady] = useState(false);
  const [revising, setRevising] = useState(false);
  const [reviseError, setReviseError] = useState<{
    message: string;
    retryable: boolean;
    violations?: string[];
  } | null>(null);
  const [editErrorFlash, setEditErrorFlash] = useState(false);
  const [wipePhase, setWipePhase] = useState<PixelWipePhase | null>(null);
  const [heroId] = useState(() => readSelectedHero());

  const [publishing, setPublishing] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [publishError, setPublishError] = useState<{
    message: string;
    violations?: string[];
  } | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fetchGame = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiClient.getGame(id);
      setGame(res.game);
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError ? err.message : "Не удалось загрузить игру."
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!game && id) {
      void fetchGame();
    }
  }, [game, id, fetchGame]);

  const applyRevision = useCallback(
    async (text: string) => {
      if (!game) return;
      const cleaned = text.trim();
      if (cleaned.length < 2) {
        setReviseError({
          message: "Скажи или напиши, что поменять.",
          retryable: false,
        });
        return;
      }

      setRevising(true);
      setVoiceReady(false);
      setReviseError(null);

      try {
        const res = await apiClient.reviseGame(game.id, {
          instruction: cleaned,
        });

        const showUpdatedGame = () => {
          setGame(res.game);
          setInstruction("");
          setActiveTab("play");
        };

        if (prefersReducedMotion()) {
          setRevising(false);
          showUpdatedGame();
        } else {
          playRetroSfx("levelClear", false);
          setWipePhase("in");
          window.setTimeout(() => {
            setRevising(false);
            showUpdatedGame();
            setWipePhase("out");
            window.setTimeout(() => setWipePhase(null), PIXEL_WIPE_OUT_MS);
          }, PIXEL_WIPE_IN_MS);
        }
      } catch (err) {
        setRevising(false);
        if (err instanceof ApiClientError) {
          setReviseError({
            message: err.message,
            retryable: err.retryable,
            violations: err.violations?.map((v) => v.reason),
          });
        } else {
          setReviseError({
            message: "Не удалось обновить игру. Прошлая версия сохранена.",
            retryable: true,
          });
        }
      }
    },
    [game]
  );

  const handleVoiceEdit = useCallback((parsed: VoiceParseIdeaResponse) => {
    const text = (parsed.rawIdea || parsed.transcript).trim();
    setInstruction(text);
    setReviseError(null);
    setVoiceReady(text.length >= 2);
  }, []);

  const voice = useVoiceRecorder({
    themes: [],
    context: "edit",
    onParsed: handleVoiceEdit,
    onPartial: (text) => {
      if (text.trim()) {
        setInstruction(text);
      }
    },
  });

  const editErrorMessage = reviseError?.message ?? voice.error ?? "";
  const hasEditError = Boolean(editErrorMessage);

  // Silent hardware-style error feedback: input jolts red + short buzz, no text banners
  useEffect(() => {
    if (!hasEditError) return;
    setEditErrorFlash(true);
    playRetroSfx("hurt", false);
    const timer = window.setTimeout(() => setEditErrorFlash(false), 1300);
    return () => window.clearTimeout(timer);
  }, [hasEditError, editErrorMessage]);

  const handleReviseSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!revising) {
      void applyRevision(instruction);
    }
  };

  const handlePublish = async () => {
    if (!game) return;
    setPublishing(true);
    setPublishError(null);
    try {
      const res = await apiClient.publishGame(game.id);
      setGame(res.game);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setPublishError({
          message: err.message,
          violations: err.violations?.map((v) => v.reason),
        });
      } else {
        setPublishError({ message: "Не удалось опубликовать игру." });
      }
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
    if (outcome === "shared" || outcome === "copied") {
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2200);
    }
  };

  const handleConfirmDelete = async () => {
    if (!game) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiClient.deleteGame(game.id);
      navigate("/games?tab=mine", { replace: true });
    } catch (err) {
      setDeleteError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось удалить игру. Попробуй снова."
      );
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="clay-card" style={{ textAlign: "center", fontWeight: 700, color: "var(--gbc-muted)" }}>
        Загрузка...
      </div>
    );
  }

  if (loadError || !game) {
    return (
      <div className="clay-alert clay-alert--error" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <div>{loadError ?? "Игра не найдена."}</div>
        <div style={{ display: "flex", gap: "8px" }}>
          <TactileButton variant="neutral" size="sm" onClick={() => void fetchGame()}>
            <RefreshCw size={14} />
            <span>Повторить</span>
          </TactileButton>
          <Link to="/create" className="clay-btn clay-btn--butter clay-btn--sm">
            Создать
          </Link>
        </div>
      </div>
    );
  }

  const isListening = voice.status === "recording";
  const isVoiceBusy = voice.status === "processing" || voice.refining;
  const quickEdits = STICKER_QUICK_EDITS;

  const barMultipliers = [0.55, 0.85, 1, 0.72, 1, 0.85, 0.55];

  const playMenuActions: StickerStageMenuAction[] = [
    {
      id: "edit",
      label: "Изменить",
      icon: <Sliders size={16} />,
      variant: "white",
      onClick: () => setActiveTab("edit"),
    },
    ...(game.status === "published"
      ? [
          {
            id: "share",
            label: copiedShare ? "Скопировано" : "Поделиться",
            icon: copiedShare ? <Check size={16} /> : <Share2 size={16} />,
            variant: "white" as const,
            onClick: () => void handleShare(),
          },
        ]
      : [
          {
            id: "publish",
            label: "Выложить",
            icon: <Globe size={16} />,
            variant: "coral" as const,
            disabled: publishing,
            onClick: () => void handlePublish(),
          },
        ]),
    {
      id: "delete",
      label: "Удалить",
      icon: <Trash2 size={16} />,
      variant: "danger",
      onClick: () => {
        setDeleteError(null);
        setDeleteOpen(true);
      },
    },
  ];

  if (activeTab === "play" && game.definition.stickerPlatformer) {
    return (
      <div className="gbc-editor-page">
        <div className="studio-fullscreen-play">
          <StickerPlatformerStage
            game={game.definition}
            title={game.title}
            bootKey={`${game.id}-v${game.version}`}
            fullscreen
            onBack={() => navigate("/games?tab=mine")}
            onEdit={() => setActiveTab("edit")}
            menuActions={playMenuActions}
          />
        </div>

        {wipePhase && <PixelWipe phase={wipePhase} heroId={heroId} />}

        <ConfirmDeleteModal
          open={deleteOpen}
          title={game.title}
          deleting={deleting}
          error={deleteError}
          onCancel={() => {
            if (!deleting) {
              setDeleteOpen(false);
              setDeleteError(null);
            }
          }}
          onConfirm={() => void handleConfirmDelete()}
        />
      </div>
    );
  }

  return (
    <div className="gbc-editor-page">
      {/* Clean Uniform Top Strip */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "nowrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1, minWidth: 0 }}>
          <Link to="/games?tab=mine" className="clay-icon-btn" aria-label="Назад к играм">
            <ArrowLeft size={16} />
          </Link>
          <h1
            style={{
              margin: 0,
              fontSize: "16px",
              fontWeight: 900,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {game.title}
          </h1>
          <span
            style={{
              fontSize: "10px",
              fontWeight: 900,
              padding: "2px 6px",
              borderRadius: "6px",
              background: "var(--gbc-well)",
              border: "1px solid var(--gbc-card-border)",
              color: "var(--gbc-accent)",
              flexShrink: 0,
            }}
          >
            v{game.version}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          {game.status === "published" ? (
            <TactileButton
              variant="neutral"
              size="sm"
              onClick={() => void handleShare()}
            >
              {copiedShare ? (
                <Check size={14} color="var(--gbc-mint)" />
              ) : (
                <Share2 size={14} />
              )}
              <span>{copiedShare ? "Скопировано" : "Поделиться"}</span>
            </TactileButton>
          ) : (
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

          <button
            type="button"
            className="clay-icon-btn"
            aria-label="Удалить игру"
            title="Удалить игру"
            onClick={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Mode Switch: Play Game | Edit Studio */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
        <div className="gbc-segmented" style={{ width: "100%" }}>
          <button
            type="button"
            className={`gbc-seg-btn ${activeTab === "play" ? "is-active" : ""}`}
            style={{ flex: 1 }}
            onClick={() => setActiveTab("play")}
          >
            Играть
          </button>
          <button
            type="button"
            className={`gbc-seg-btn ${activeTab === "edit" ? "is-active" : ""}`}
            style={{ flex: 1 }}
            onClick={() => setActiveTab("edit")}
          >
            Изменить
          </button>
        </div>
      </div>

      {publishError && (
        <div className="clay-alert clay-alert--error" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertCircle size={15} color="var(--gbc-danger)" />
            <span>{publishError.message}</span>
          </div>
          {publishError.violations && publishError.violations.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px" }}>
              {publishError.violations.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === "play" ? (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "8px", minHeight: 0 }}>
          {game.definition.stickerPlatformer ? (
            <StickerPlatformerStage
              game={game.definition}
              title={game.title}
              bootKey={`${game.id}-v${game.version}`}
              onEdit={() => setActiveTab("edit")}
            />
          ) : (
            <div className="studio-empty-stage">
              <p>Эта игра в устаревшем формате. Создай новую игру голосом.</p>
              <Link to="/create" className="studio-btn-primary">
                Создать игру
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="gbc-creator gbc-creator--editor">
          {/* Compact Sticker Cover Preview Banner */}
          <div className="gbc-wide-card" style={{ padding: "8px" }}>
            <div className="gbc-wide-thumb" style={{ width: "84px" }}>
              <LiveCover
                cover={definitionToCatalogCover(game.definition)}
                heroSprite={game.definition.hero.sprite}
                width={128}
                height={72}
                title={game.title}
                className="is-wide"
              />
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
                <div style={{ fontWeight: 900, fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 0 }}>
                  {game.title}
                </div>
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 900,
                    padding: "1px 5px",
                    borderRadius: "5px",
                    background: "var(--gbc-well)",
                    border: "1px solid var(--gbc-card-border)",
                    color: "var(--gbc-accent)",
                    flexShrink: 0,
                  }}
                >
                  v{game.version}
                </span>
              </div>
              <div
                title={game.lastChangeSummary ?? undefined}
                style={{
                  fontSize: "11.5px",
                  fontWeight: 700,
                  color: "var(--gbc-muted)",
                  marginTop: "2px",
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {revising
                  ? "Обновляю игру..."
                  : game.lastChangeSummary
                    ? game.lastChangeSummary
                    : "Скажи или выбери изменение"}
              </div>
            </div>
          </div>

          {/* Studio Voice-Edit Microphone (Clean Palette C, zero speaker grilles) */}
          <div className="gbc-mic-deck" style={{ gap: "10px" }}>
            <div className="gbc-mic-wrap">
              {isListening && (
                <>
                  <span className="gbc-mic-ring" />
                  <span className="gbc-mic-ring gbc-mic-ring--outer" />
                </>
              )}
              <button
                type="button"
                disabled={revising || voice.status === "processing"}
                onClick={() => {
                  if (isListening) {
                    voice.stopRecording();
                  } else {
                    setReviseError(null);
                    setVoiceReady(false);
                    void voice.startRecording();
                  }
                }}
                aria-label={isListening ? "Остановить запись правки" : "Надиктовать правку"}
                className={`big-mic-btn studio-mic-sm ${isListening ? "is-listening is-active" : ""}`}
              >
                {isListening ? (
                  <Square size={40} fill="currentColor" />
                ) : (
                  <Mic size={46} strokeWidth={2.2} />
                )}
              </button>
            </div>

            <div className="gbc-wave-row" style={{ height: "16px" }}>
              {isListening &&
                barMultipliers.map((mult, idx) => {
                  const dynamicScale = Math.max(
                    0.28,
                    Math.min(1.15, (0.35 + voice.audioLevel * 0.85) * mult)
                  );
                  return (
                    <span
                      key={idx}
                      className="gbc-wave-bar is-reactive"
                      style={{ transform: `scaleY(${dynamicScale.toFixed(2)})` }}
                    />
                  );
                })}
              {!isListening &&
                (revising || isVoiceBusy) &&
                [0, 120, 240, 120, 0].map((delay, idx) => (
                  <span
                    key={idx}
                    className="gbc-wave-bar"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
            </div>
          </div>

          {/* Mode-Adaptive Quick 1-Tap Improvement Chips */}
          <div style={{ display: "flex", gap: "8px", overflowX: "auto", paddingBottom: "2px", scrollbarWidth: "none" }}>
            {quickEdits.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={revising}
                className="clay-chip"
                style={{ flexShrink: 0 }}
                onClick={() => void applyRevision(item.prompt)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {hasEditError && editErrorMessage && (
            <div
              className="clay-alert clay-alert--error"
              role="alert"
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "8px",
                padding: "8px 10px",
                fontSize: "12px",
              }}
            >
              <AlertCircle
                size={15}
                color="var(--gbc-danger)"
                style={{ flexShrink: 0, marginTop: "1px" }}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                <span>{editErrorMessage}</span>
                {reviseError?.violations && reviseError.violations.length > 0 && (
                  <span style={{ fontSize: "11px", opacity: 0.9 }}>
                    {reviseError.violations[0]}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Clean Text Revision Input + Highlighted Gold Send */}
          <form onSubmit={handleReviseSubmit} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <input
              type="text"
              className={`clay-input ${hasEditError ? "is-error" : ""} ${editErrorFlash ? "is-shaking" : ""}`}
              maxLength={280}
              disabled={revising}
              placeholder="Напиши, что поменять..."
              value={instruction}
              onChange={(e) => {
                const nextVal = e.target.value;
                setInstruction(nextVal);
                voice.cancelRefine();
                if (nextVal.trim().length < 2) {
                  setVoiceReady(false);
                }
                if (reviseError) setReviseError(null);
                if (voice.error) voice.clearError();
              }}
              aria-label="Что поменять в игре"
              aria-invalid={hasEditError}
              style={{ flex: 1, minHeight: "46px" }}
            />

            <button
              type="submit"
              disabled={revising}
              aria-label="Применить правку"
              className={`clay-btn clay-btn--butter gbc-send-btn ${voiceReady && !revising ? "is-ready" : ""}`}
              style={{ width: "46px", height: "46px", padding: 0, flexShrink: 0 }}
            >
              {revising ? <RefreshCw size={18} /> : <ArrowRight size={20} strokeWidth={2.6} />}
            </button>
          </form>
        </div>
      )}

      {wipePhase && <PixelWipe phase={wipePhase} heroId={heroId} />}

      <ConfirmDeleteModal
        open={deleteOpen}
        title={game.title}
        deleting={deleting}
        error={deleteError}
        onCancel={() => {
          if (!deleting) {
            setDeleteOpen(false);
            setDeleteError(null);
          }
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
