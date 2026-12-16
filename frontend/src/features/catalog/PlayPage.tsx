import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { GameRecord, VoiceParseIdeaResponse } from "@kids-game/shared";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  Crosshair,
  Flame,
  Globe,
  Heart,
  Mic,
  Moon,
  Play,
  RefreshCw,
  Share2,
  Shield,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  User,
  X,
  Zap,
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { ConfirmDeleteModal } from "../../components/ConfirmDeleteModal.tsx";
import { GameLoadingScreen } from "../../components/GameLoadingScreen.tsx";
import { GameTransitionCurtain } from "../../components/GameTransitionCurtain.tsx";
import { LiveCover, definitionToCatalogCover } from "../../components/LiveCover.tsx";
import { prefersReducedMotion } from "../../components/PixelWipe.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { readSelectedHero } from "../../constants/avatars.ts";
import { playRetroSfx } from "../../engine/retroAudio.ts";
import { StickerPlatformerStage } from "../../engine/stickerEngine/StickerPlatformerStage.tsx";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder.ts";
import { lockAppPortrait, lockGameLandscape } from "../../utils/screenOrientation.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { useProgression } from "../progression/ProgressionContext.tsx";
import { shareGameLink } from "./shareLink.ts";

const QUICK_EDIT_IDEAS = [
  { id: "lava", label: "Лава снизу", prompt: "Добавь поднимающуюся лаву снизу", color: "#EF4444" },
  { id: "night", label: "Ночь и фонарь", prompt: "Сделай ночь с фонариком", color: "#6366F1" },
  { id: "giant", label: "Гигантский герой", prompt: "Сделай гигантского героя", color: "#8B5CF6" },
  { id: "fly", label: "Летающие враги", prompt: "Сделай летающих врагов", color: "#F59E0B" },
  { id: "shoot", label: "Стрельба", prompt: "Дай герою способность стрелять", color: "#0284C7" },
  { id: "easy", label: "Полегче", prompt: "Сделай уровни полегче", color: "#10B981" },
];

function QuickEditChipIcon({ id, color }: { id: string; color: string }) {
  switch (id) {
    case "lava":
      return <Flame size={13} color={color} />;
    case "night":
      return <Moon size={13} color={color} />;
    case "giant":
      return <Sparkles size={13} color={color} />;
    case "fly":
      return <Zap size={13} color={color} />;
    case "shoot":
      return <Crosshair size={13} color={color} />;
    case "easy":
    default:
      return <Shield size={13} color={color} />;
  }
}

export function formatApiErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof ApiClientError)) {
    return fallback;
  }
  const firstReason = err.violations?.[0]?.reason?.trim();
  if (firstReason && !err.message.includes(firstReason)) {
    return `${err.message} — ${firstReason}`;
  }
  return err.message;
}

export function resolveRetryInstruction(
  instruction: string,
  lastAttemptedInstruction: string
): string {
  const last = lastAttemptedInstruction.trim();
  if (last.length >= 2) return last;
  const current = instruction.trim();
  return current.length >= 2 ? current : "";
}

export interface PlayPageProps {
  initialTab?: "play" | "edit";
}

export function PlayPage({ initialTab }: PlayPageProps = {}) {
  const { id } = useParams<{ id: string }>();
  const { user, applyCoinsUpdate } = useAuth();
  const { notifyProgressionEvent } = useProgression();
  const location = useLocation();
  const navigate = useNavigate();

  const navState = location.state as {
    game?: GameRecord;
    tab?: "play" | "edit";
    justCreated?: boolean;
  } | null;

  const initialGame = navState?.game && navState.game.id === id ? navState.game : null;
  const openEditOnMount =
    initialTab === "edit" || navState?.tab === "edit";

  const [game, setGame] = useState<GameRecord | null>(initialGame);
  const [loading, setLoading] = useState(!initialGame);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isEditing, setIsEditing] = useState(openEditOnMount);
  const [changeBanner, setChangeBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!changeBanner) return;
    const timer = window.setTimeout(() => setChangeBanner(null), 3200);
    return () => window.clearTimeout(timer);
  }, [changeBanner]);

  const [liking, setLiking] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [remixing, setRemixing] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const [instruction, setInstruction] = useState("");
  const [lastAttemptedInstruction, setLastAttemptedInstruction] = useState("");
  const [voiceReady, setVoiceReady] = useState(false);
  const [revising, setRevising] = useState(false);
  const [reviseError, setReviseError] = useState<{
    message: string;
    retryable?: boolean;
    violations?: string[];
  } | null>(null);
  const [editErrorFlash, setEditErrorFlash] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  type StageTransitionState =
    | { kind: "enter"; phase: "in" | "out" }
    | { kind: "exit"; phase: "in" | "out"; toEdit?: boolean }
    | { kind: "revise"; phase: "in" | "out"; subtitle?: string }
    | null;
  const [stageTransition, setStageTransition] = useState<StageTransitionState>(null);
  const [exitingPage, setExitingPage] = useState(false);
  const [closingEdit, setClosingEdit] = useState(false);
  const [posterAnim, setPosterAnim] = useState<"none" | "pop">("none");
  const [victoryAwardedCoins, setVictoryAwardedCoins] = useState<number | null>(null);
  const [victoryAwardedMultiplier, setVictoryAwardedMultiplier] = useState<number | null>(null);
  const [victoryAwardedXp, setVictoryAwardedXp] = useState<number | null>(null);
  const transitionTimersRef = useRef<number[]>([]);

  const heroId = readSelectedHero();
  const playRecordedRef = useRef<string | null>(null);

  const clearTransitionTimers = useCallback(() => {
    for (const id of transitionTimersRef.current) {
      window.clearTimeout(id);
    }
    transitionTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearTransitionTimers();
  }, [clearTransitionTimers]);

  // Sync landscape orientation strictly when actively playing
  useEffect(() => {
    const activePlay = isPlaying && Boolean(game?.definition.stickerPlatformer);
    if (typeof document !== "undefined") {
      document.body.classList.toggle("is-landscape-play", activePlay);
    }
    if (activePlay) {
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
  }, [isPlaying, game]);

  const loadGame = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    setActionError(null);
    try {
      const res = await apiClient.getGame(id);
      setGame(res.game);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Не удалось загрузить игру."
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!game && id) {
      void loadGame();
    }
  }, [game, id, loadGame]);

  const handleStartPlay = () => {
    if (!game || stageTransition) return;
    setVictoryAwardedCoins(null);
    setVictoryAwardedMultiplier(null);
    setVictoryAwardedXp(null);
    if (game.status === "published" && playRecordedRef.current !== game.id) {
      playRecordedRef.current = game.id;
      void apiClient
        .recordPlay(game.id)
        .then((counter) => {
          setGame((prev) =>
            prev ? { ...prev, playsCount: counter.playsCount } : prev
          );
        })
        .catch(() => {
          // Non-blocking counter update
        });
    }

    if (prefersReducedMotion() || !game.definition.stickerPlatformer) {
      setIsEditing(false);
      setIsPlaying(true);
      return;
    }

    clearTransitionTimers();
    playRetroSfx("switch", false);
    setStageTransition({ kind: "enter", phase: "in" });

    const tMount = window.setTimeout(() => {
      setIsEditing(false);
      setIsPlaying(true);
    }, 260);

    const tReveal = window.setTimeout(() => {
      setStageTransition({ kind: "enter", phase: "out" });
    }, 720);

    const tDone = window.setTimeout(() => {
      setStageTransition(null);
    }, 1060);

    transitionTimersRef.current = [tMount, tReveal, tDone];
  };

  const handleExitPlay = (toEdit = false) => {
    if (stageTransition) return;
    if (prefersReducedMotion()) {
      setIsPlaying(false);
      if (toEdit) {
        clearEditSessionState();
        setClosingEdit(false);
        setIsEditing(true);
      }
      return;
    }

    clearTransitionTimers();
    playRetroSfx("switch", false);
    setStageTransition({ kind: "exit", phase: "in", toEdit });

    const tUnmount = window.setTimeout(() => {
      setIsPlaying(false);
      if (toEdit) {
        clearEditSessionState();
        setClosingEdit(false);
        setIsEditing(true);
      } else {
        setPosterAnim("none");
      }
    }, 230);

    const tReveal = window.setTimeout(() => {
      setStageTransition({ kind: "exit", phase: "out", toEdit });
    }, 540);

    const tDone = window.setTimeout(() => {
      setStageTransition(null);
    }, 860);

    transitionTimersRef.current = [tUnmount, tReveal, tDone];
  };

  const handleBackToGames = (targetIsAuthor: boolean) => {
    if (exitingPage || stageTransition) return;
    const target = targetIsAuthor ? "/games?tab=mine" : "/games";
    if (prefersReducedMotion()) {
      navigate(target);
      return;
    }
    clearTransitionTimers();
    setExitingPage(true);
    const tNav = window.setTimeout(() => {
      navigate(target);
    }, 180);
    transitionTimersRef.current = [tNav];
  };

  const handleCloseEdit = () => {
    if (closingEdit || revising || stageTransition) return;
    if (prefersReducedMotion()) {
      clearEditSessionState();
      setIsEditing(false);
      return;
    }
    clearTransitionTimers();
    setClosingEdit(true);
    const tClose = window.setTimeout(() => {
      clearEditSessionState();
      setIsEditing(false);
      setClosingEdit(false);
      setPosterAnim("pop");
    }, 185);
    transitionTimersRef.current = [tClose];
  };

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
      notifyProgressionEvent(res.progressionEvent);
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось поставить лайк. Попробуй ещё раз."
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
      setChangeBanner("Выложено в ленту!");
      notifyProgressionEvent(res.progressionEvent);
    } catch (err) {
      setActionError(
        formatApiErrorMessage(err, "Не удалось выложить игру в ленту.")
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
      navigate(`/play/${res.game.id}`, {
        state: { game: res.game, tab: "edit" },
      });
    } catch (err) {
      setActionError(
        formatApiErrorMessage(err, "Не удалось сделать копию игры.")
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

  const applyRevision = useCallback(
    async (text: string) => {
      if (!game) return;
      const cleaned = text.trim();
      if (cleaned.length < 2) {
        setReviseError({ message: "Скажи или напиши, что поменять.", retryable: false });
        return;
      }
      setRevising(true);
      setVoiceReady(false);
      setReviseError(null);
      setLastAttemptedInstruction(cleaned);

      try {
        const res = await apiClient.reviseGame(game.id, {
          instruction: cleaned,
        });
        playRetroSfx("levelClear", false);
        notifyProgressionEvent(res.progressionEvent);

        if (prefersReducedMotion()) {
          setGame(res.game);
          setInstruction("");
          setLastAttemptedInstruction("");
          setChangeBanner(`Обновлено · v${res.game.version}`);
          setIsEditing(false);
          setRevising(false);
          return;
        }

        const versionLabel = `Готово · v${res.game.version}`;
        clearTransitionTimers();
        setStageTransition({ kind: "revise", phase: "in", subtitle: versionLabel });

        const tApply = window.setTimeout(() => {
          setGame(res.game);
          setInstruction("");
          setLastAttemptedInstruction("");
          setChangeBanner(`Обновлено · v${res.game.version}`);
          setIsEditing(false);
          setClosingEdit(false);
          setRevising(false);
          setPosterAnim("none");
        }, 260);

        const tReveal = window.setTimeout(() => {
          setStageTransition({ kind: "revise", phase: "out", subtitle: versionLabel });
        }, 640);

        const tDone = window.setTimeout(() => {
          setStageTransition(null);
        }, 980);

        transitionTimersRef.current = [tApply, tReveal, tDone];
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
    [clearTransitionTimers, game]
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

  const clearEditSessionState = useCallback(() => {
    setReviseError(null);
    setLastAttemptedInstruction("");
    setVoiceReady(false);
    voice.clearError();
  }, [voice]);

  useEffect(() => {
    setReviseError(null);
    setLastAttemptedInstruction("");
    setInstruction("");
    setVoiceReady(false);
  }, [id]);

  const editErrorMessage = reviseError?.message ?? voice.error ?? "";
  const hasEditError = Boolean(editErrorMessage);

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

  const handleVictory = useCallback(
    (summary: { collected: number; stars: 1 | 2 | 3 }) => {
      if (!game || game.status !== "published" || !user) {
        return;
      }
      void apiClient
        .completePublicGame(game.id, summary.collected)
        .then((res) => {
          applyCoinsUpdate(res.totalCoins);
          setVictoryAwardedCoins(res.awardedCoins);
          setVictoryAwardedMultiplier(res.multiplier ?? null);
          setVictoryAwardedXp(res.progressionEvent?.awardedXp ?? null);
          notifyProgressionEvent(res.progressionEvent);
        })
        .catch(() => {
          // Non-blocking coin reward update
        });
    },
    [applyCoinsUpdate, game, notifyProgressionEvent, user]
  );

  const isAuthor = game ? user?.id === game.authorId : false;
  let content: ReactNode;

  if (loading) {
    content = <GameLoadingScreen mode="load" heroId={heroId} />;
  } else if (error || !game) {
    content = (
      <div className="roblox-game-page">
        <div
          className="clay-alert clay-alert--error"
          style={{ display: "flex", flexDirection: "column", gap: "10px" }}
        >
          <div>{error ?? "Игра не найдена."}</div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {id && (
              <button
                type="button"
                className="clay-btn clay-btn--butter clay-btn--sm"
                onClick={() => void loadGame()}
              >
                <RefreshCw size={14} />
                <span>Повторить</span>
              </button>
            )}
            <Link to="/games" className="clay-btn clay-btn--sky clay-btn--sm">
              <ArrowLeft size={14} />
              <span>К играм</span>
            </Link>
          </div>
        </div>
      </div>
    );
  } else if (isPlaying && game.definition.stickerPlatformer) {
    // Fullscreen Landscape Gameplay
    content = (
      <div className="studio-fullscreen-play">
        <StickerPlatformerStage
          game={game.definition}
          title={game.title}
          bootKey={`${game.id}-v${game.version}`}
          fullscreen
          awardedCoins={victoryAwardedCoins}
          awardedMultiplier={victoryAwardedMultiplier}
          awardedXp={victoryAwardedXp}
          onRestartRun={() => {
            setVictoryAwardedCoins(null);
            setVictoryAwardedMultiplier(null);
            setVictoryAwardedXp(null);
          }}
          onVictory={handleVictory}
          onBack={() => handleExitPlay(false)}
          onEdit={
            isAuthor
              ? () => handleExitPlay(true)
              : undefined
          }
        />
      </div>
    );
  } else if (isEditing && isAuthor) {
    // Portrait Edit View (Variant 3А "Единый стиль Студии" + Variant 1Б Top Toast)
    const isListening = voice.status === "recording";
    const isVoiceBusy = voice.status === "processing" || voice.refining;
    const barMultipliers = [0.55, 0.85, 1, 0.72, 1, 0.85, 0.55];
    const retryInstruction = resolveRetryInstruction(
      instruction,
      lastAttemptedInstruction
    );
    const editCover = definitionToCatalogCover(game.definition);
    const actsCount = game.definition.stickerPlatformer?.acts.length ?? 3;

    content = (
      <div className={`studio-edit-screen ${closingEdit ? "is-leaving-edit" : "anim-push"}`}>
        {/* Variant 1Б: Floating top mini-toast for voice & revision errors */}
        {hasEditError && editErrorMessage && (
          <div className="studio-top-toast is-error" role="alert">
            <span className="studio-top-toast-icon" aria-hidden="true">
              {voice.error && !reviseError ? <Mic size={13} /> : <AlertCircle size={13} />}
            </span>
            <span className="studio-top-toast-text">
              {editErrorMessage}
              {reviseError?.violations && reviseError.violations.length > 0
                ? ` — ${reviseError.violations[0]}`
                : ""}
            </span>
            {reviseError?.retryable && !revising && retryInstruction.length >= 2 && (
              <button
                type="button"
                className="studio-top-toast-retry"
                onClick={() => void applyRevision(retryInstruction)}
              >
                <RefreshCw size={11} />
                <span>Повтор</span>
              </button>
            )}
            <button
              type="button"
              className="studio-top-toast-close"
              aria-label="Закрыть подсказку"
              onClick={() => {
                setReviseError(null);
                voice.clearError();
              }}
            >
              <X size={13} />
            </button>
          </div>
        )}

        <div className="roblox-top-bar">
          <button
            type="button"
            className="clay-icon-btn"
            aria-label="Назад к странице игры"
            onClick={handleCloseEdit}
          >
            <ArrowLeft size={18} />
          </button>
          <span className="roblox-top-title">Изменить игру</span>
          <span className="roblox-ver-chip">v{game.version}</span>
        </div>

        {/* Game Anchor Card */}
        <div className="studio-edit-anchor">
          {editCover && (
            <div className="studio-edit-thumb">
              <LiveCover
                cover={editCover}
                heroSprite={game.definition.hero.sprite}
                width={84}
                height={52}
                title={game.title}
              />
            </div>
          )}
          <div className="studio-edit-anchor-meta">
            <div className="studio-edit-anchor-title">{game.title}</div>
            <div className="studio-edit-anchor-sub">
              {actsCount} акта · версия v{game.version}
            </div>
          </div>
        </div>

        {/* Centered Voice Deck */}
        <div className="studio-edit-voice">
          <div className="gbc-mic-wrap">
            {isListening && (
              <>
                <span className="gbc-mic-ring" />
                <span className="gbc-mic-ring gbc-mic-ring--outer" />
              </>
            )}
            <button
              type="button"
              disabled={revising || isVoiceBusy}
              onClick={() => {
                if (isListening) {
                  voice.stopRecording();
                } else {
                  setReviseError(null);
                  voice.clearError();
                  void voice.startRecording();
                }
              }}
              aria-label={isListening ? "Остановить запись" : "Нажать и сказать правку"}
              className={`big-mic-btn is-edit-size ${isListening ? "is-listening is-active" : ""}`}
            >
              {isListening ? (
                <Square size={36} fill="currentColor" />
              ) : (
                <Mic size={44} strokeWidth={2.2} />
              )}
            </button>
          </div>

          <div className="gbc-wave-row" style={{ minHeight: "22px" }}>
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
              isVoiceBusy &&
              [0, 120, 240, 120, 0].map((delay, idx) => (
                <span
                  key={idx}
                  className="gbc-wave-bar"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
          </div>

          <div className="studio-status-slot" aria-live="polite">
            {isVoiceBusy ? (
              <span className="studio-status-hint">Слушаю правку...</span>
            ) : voiceReady ? (
              <span className="studio-status-hint" style={{ color: "var(--gbc-accent)" }}>
                Нажми стрелку справа!
              </span>
            ) : (
              <span className="studio-status-hint">Надиктуй правку голосом или выбери фишку</span>
            )}
          </div>
        </div>

        {/* Unified Bottom Composer Tray (Variant 3А) */}
        <div className="studio-composer-tray">
          <div className="studio-tray-strip" role="region" aria-label="Быстрые улучшения">
            {QUICK_EDIT_IDEAS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                className="studio-tray-chip"
                disabled={revising}
                onClick={() => {
                  voice.clearError();
                  void applyRevision(chip.prompt);
                }}
              >
                <QuickEditChipIcon id={chip.id} color={chip.color} />
                <span>{chip.label}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleReviseSubmit} className="studio-input-row">
            <input
              type="text"
              className={`clay-input ${hasEditError ? "is-error" : ""} ${editErrorFlash ? "is-shaking" : ""}`}
              placeholder="Что изменить в игре?"
              maxLength={220}
              disabled={revising}
              value={instruction}
              onChange={(e) => {
                setInstruction(e.target.value);
                if (e.target.value.trim().length < 2) {
                  setVoiceReady(false);
                }
                if (lastAttemptedInstruction) setLastAttemptedInstruction("");
                if (reviseError) setReviseError(null);
                if (voice.error) voice.clearError();
              }}
              aria-label="Что поменять в игре"
              style={{ flex: 1, minHeight: "46px" }}
            />
            <button
              type="submit"
              disabled={revising}
              aria-label="Применить правку"
              className={`clay-btn clay-btn--butter gbc-send-btn ${voiceReady && !revising ? "is-ready" : ""}`}
              style={{ width: "46px", height: "46px", padding: 0, flexShrink: 0 }}
            >
              {revising ? (
                <RefreshCw size={18} className="gbc-spin" />
              ) : (
                <ArrowRight size={20} strokeWidth={2.6} />
              )}
            </button>
          </form>
        </div>

        {revising && <GameLoadingScreen mode="edit" heroId={heroId} />}
      </div>
    );
  } else {
    // Portrait Full-Bleed Poster Game Page (Variant 1)
    const cover = definitionToCatalogCover(game.definition);

    content = (
      <div className={`roblox-game-page roblox-game-page--poster ${exitingPage ? "is-leaving-pop" : posterAnim === "pop" ? "anim-pop" : ""}`}>
      {/* Compact auto-dismissing floating mini-toast */}
      {changeBanner && (
        <button
          type="button"
          className="poster-toast"
          role="status"
          onClick={() => setChangeBanner(null)}
        >
          <span className="poster-toast-dot" />
          <span>{changeBanner}</span>
          <X size={13} strokeWidth={2.6} />
        </button>
      )}

      {/* Full-Bleed Live Cover Poster */}
      <div className="poster-hero" onClick={handleStartPlay}>
        {cover ? (
          <LiveCover
            cover={cover}
            heroSprite={game.definition.hero.sprite}
            width={392}
            height={260}
            title={game.title}
            className="roblox-cover-img"
          />
        ) : null}

        <div className="poster-top-overlay">
          <button
            type="button"
            className="poster-overlay-btn"
            aria-label="Назад к играм"
            onClick={(e) => {
              e.stopPropagation();
              handleBackToGames(isAuthor);
            }}
          >
            <ArrowLeft size={18} />
          </button>
        </div>

        <div className="poster-bottom-grad">
          <h1 className="poster-title">{game.title}</h1>
        </div>
      </div>

      {/* Clean Content Body & Bottom Actions */}
      <div className="poster-body">
        <div className="roblox-meta-row">
          <button
            type="button"
            className="author-link-pill author-link-pill--poster"
            aria-label={`Открыть профиль ${game.authorNickname}`}
            onClick={() => {
              const target =
                user &&
                user.nickname.toLowerCase() === game.authorNickname.toLowerCase()
                  ? "/profile"
                  : `/player/${encodeURIComponent(game.authorNickname)}`;
              navigate(target);
            }}
          >
            <User size={12} strokeWidth={2.5} aria-hidden="true" />
            <span>@{game.authorNickname}</span>
            <ChevronRight
              size={12}
              strokeWidth={2.6}
              className="author-link-chevron"
              aria-hidden="true"
            />
          </button>
          <span className="gbc-mono" style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
            <Play size={11} />
            <span>{game.playsCount}</span>
          </span>
          <span className="gbc-mono" style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
            <Heart size={12} fill={game.likedByMe ? "currentColor" : "none"} />
            <span>{game.likesCount}</span>
          </span>
        </div>

        {actionError && (
          <div className="clay-alert clay-alert--error">{actionError}</div>
        )}

        {game.summary && (
          <p className="roblox-summary">{game.summary}</p>
        )}

        <div className="poster-cta-stack">
          <button
            type="button"
            className="roblox-play-btn"
            onClick={handleStartPlay}
          >
            <Play size={22} fill="currentColor" />
            <span>Играть</span>
          </button>

          <div className="poster-ghost-actions">
            {isAuthor ? (
              <>
                <button
                  type="button"
                  className="poster-ghost-btn"
                  onClick={() => {
                    clearEditSessionState();
                    setClosingEdit(false);
                    setPosterAnim("none");
                    setIsEditing(true);
                  }}
                >
                  <Sliders size={18} />
                  <span>Изменить</span>
                </button>

                {game.status === "published" ? (
                  <button
                    type="button"
                    className="poster-ghost-btn"
                    onClick={() => void handleShare()}
                  >
                    {shareFeedback ? <Check size={18} color="var(--gbc-mint)" /> : <Share2 size={18} />}
                    <span>{shareFeedback ?? "Поделиться"}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="poster-ghost-btn is-accent"
                    disabled={publishing}
                    onClick={() => void handlePublish()}
                  >
                    <Globe size={18} />
                    <span>{publishing ? "Загрузка..." : "Выложить"}</span>
                  </button>
                )}

                <button
                  type="button"
                  className="poster-ghost-btn is-danger"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteOpen(true);
                  }}
                >
                  <Trash2 size={18} />
                  <span>Удалить</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={`poster-ghost-btn ${game.likedByMe ? "is-accent" : ""}`}
                  disabled={liking}
                  onClick={() => void handleToggleLike()}
                >
                  <Heart size={18} fill={game.likedByMe ? "currentColor" : "none"} />
                  <span>Нравится ({game.likesCount})</span>
                </button>

                <button
                  type="button"
                  className="poster-ghost-btn"
                  disabled={remixing}
                  onClick={() => void handleRemix()}
                >
                  <Copy size={18} />
                  <span>Ремикс</span>
                </button>

                <button
                  type="button"
                  className="poster-ghost-btn"
                  onClick={() => void handleShare()}
                >
                  {shareFeedback ? <Check size={18} color="var(--gbc-mint)" /> : <Share2 size={18} />}
                  <span>{shareFeedback ?? "Поделиться"}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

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
    <>
      {content}
      {stageTransition && game && (
        <GameTransitionCurtain
          kind={stageTransition.kind}
          phase={stageTransition.phase}
          title={game.title}
          heroId={game.definition.hero.sprite ?? heroId}
          toEdit={stageTransition.kind === "exit" ? stageTransition.toEdit : false}
          subtitle={stageTransition.kind === "revise" ? stageTransition.subtitle : undefined}
        />
      )}
    </>
  );
}
