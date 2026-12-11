import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { GameRecord, VoiceParseIdeaResponse } from "@kids-game/shared";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Globe,
  Mic,
  RefreshCw,
  Square,
  Trash2,
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { CartridgeCover } from "../../components/CartridgeCover.tsx";
import { ConfirmDeleteModal } from "../../components/ConfirmDeleteModal.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { PlatformerStage } from "../../engine/PlatformerStage.tsx";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder.ts";

type EditorTab = "play" | "edit";

const QUICK_EDITS = [
  { label: "Быстрее", prompt: "Сделай героя и игру немного быстрее" },
  { label: "Больше монет", prompt: "Добавь больше монет и бонусов на уровень" },
  { label: "Батуты", prompt: "Добавь пружинящие платформы батуты" },
  { label: "Сложнее", prompt: "Добавь ещё препятствий и врагов посложнее" },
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

  const [instruction, setInstruction] = useState("");
  const [revising, setRevising] = useState(false);
  const [reviseSuccess, setReviseSuccess] = useState<string | null>(null);
  const [reviseError, setReviseError] = useState<{
    message: string;
    retryable: boolean;
    violations?: string[];
  } | null>(null);

  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<{
    message: string;
    violations?: string[];
  } | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const autoApplyVoiceRef = useRef(false);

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
      setReviseError(null);
      setReviseSuccess(null);

      try {
        const res = await apiClient.reviseGame(game.id, {
          instruction: cleaned,
        });
        setGame(res.game);
        setInstruction("");
        setReviseSuccess(res.game.lastChangeSummary ?? "Игра обновлена");
        setActiveTab("play");
      } catch (err) {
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
      } finally {
        setRevising(false);
      }
    },
    [game]
  );

  const handleVoiceEdit = useCallback(
    (parsed: VoiceParseIdeaResponse) => {
      const text = (parsed.rawIdea || parsed.transcript).trim();
      setInstruction(text);
      setReviseError(null);
      if (autoApplyVoiceRef.current && text.length >= 2) {
        autoApplyVoiceRef.current = false;
        void applyRevision(text);
      }
    },
    [applyRevision]
  );

  const voice = useVoiceRecorder({
    themes: [],
    onParsed: handleVoiceEdit,
    onPartial: (text) => {
      if (text.trim()) {
        setInstruction(text);
      }
    },
  });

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
        setPublishError({
          message: "Не удалось выложить игру. Попробуй снова.",
        });
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!game) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiClient.deleteGame(game.id);
      setDeleteOpen(false);
      navigate("/games?tab=mine", { replace: true });
    } catch (err) {
      setDeleteError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось удалить игру. Попробуй снова."
      );
    } finally {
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
  const isVoiceBusy = voice.status === "processing";

  const ridges = (
    <div className="gbc-grip-ridges" aria-hidden="true">
      <span className="gbc-grip-ridge" />
      <span className="gbc-grip-ridge" />
      <span className="gbc-grip-ridge" />
      <span className="gbc-grip-ridge" />
      <span className="gbc-grip-ridge" />
    </div>
  );

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "12px" }}>
      {/* Clean Uniform Top Strip */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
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
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          <TactileButton
            variant={game.status === "published" ? "neutral" : "butter"}
            size="sm"
            loading={publishing}
            onClick={() => void handlePublish()}
          >
            {game.status === "published" ? <Check size={14} color="var(--gbc-mint)" /> : <Globe size={14} />}
            <span>{game.status === "published" ? "В ленте" : "Выложить"}</span>
          </TactileButton>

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

      {publishError && <div className="clay-alert clay-alert--error">{publishError.message}</div>}

      {activeTab === "play" ? (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "10px", minHeight: 0 }}>
          {reviseSuccess && (
            <div className="clay-alert clay-alert--success" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <CheckCircle2 size={15} color="var(--gbc-mint)" />
              <span>{reviseSuccess}</span>
            </div>
          )}

          <PlatformerStage game={game.definition} bootKey={`${game.id}-v${game.version}`} />
        </div>
      ) : (
        <div className="gbc-creator" style={{ paddingTop: "2px" }}>
          {/* Compact Cartridge Preview Banner */}
          <div className="gbc-wide-card">
            <div className="gbc-wide-thumb" style={{ width: "74px" }}>
              <CartridgeCover
                subgenre={game.definition.subgenre}
                heroSprite={game.definition.hero.sprite}
                palette={game.definition.palette}
                accentColor={game.definition.accentColor}
                title={game.title}
              />
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 900, fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {game.title}
              </div>
              <div style={{ fontSize: "11.5px", fontWeight: 700, color: "var(--gbc-muted)", marginTop: "3px" }}>
                {revising ? "Обновляю игру..." : "Скажи или выбери изменение"}
              </div>
            </div>
          </div>

          {/* Big Round Tactile Voice-Edit Microphone */}
          <div className="gbc-mic-deck">
            <div className="gbc-mic-ridge-row">
              {ridges}
              <div className="gbc-mic-wrap">
                {isListening && <span className="gbc-mic-ring" />}
                <button
                  type="button"
                  disabled={revising || isVoiceBusy}
                  onClick={() => {
                    if (isListening) {
                      autoApplyVoiceRef.current = true;
                      voice.stopRecording();
                    } else {
                      setReviseError(null);
                      void voice.startRecording();
                    }
                  }}
                  aria-label={isListening ? "Остановить запись правки" : "Надиктовать правку"}
                  className={`big-mic-btn ${isListening ? "is-active" : ""}`}
                  style={{ width: "112px", height: "112px" }}
                >
                  {isListening ? (
                    <Square size={34} fill="currentColor" />
                  ) : (
                    <Mic size={42} strokeWidth={2.2} />
                  )}
                </button>
              </div>
              {ridges}
            </div>

            <div className="gbc-wave-row">
              {(isListening || revising || isVoiceBusy) &&
                [0, 120, 240, 120, 0].map((delay, idx) => (
                  <span
                    key={idx}
                    className="gbc-wave-bar"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
            </div>
          </div>

          {/* 4 Quick 1-Tap Improvement Chips */}
          <div style={{ display: "flex", gap: "8px", overflowX: "auto", paddingBottom: "2px", scrollbarWidth: "none" }}>
            {QUICK_EDITS.map((item) => (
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

          {voice.error && <div className="clay-alert clay-alert--error">{voice.error}</div>}

          {reviseError && (
            <div className="clay-alert clay-alert--error" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <AlertCircle size={15} color="var(--gbc-danger)" />
                <span>{reviseError.message}</span>
              </div>
              {reviseError.retryable && (
                <div>
                  <TactileButton
                    variant="coral"
                    size="sm"
                    loading={revising}
                    onClick={() => void applyRevision(instruction)}
                  >
                    <RefreshCw size={13} />
                    <span>Повторить</span>
                  </TactileButton>
                </div>
              )}
            </div>
          )}

          {/* Clean Text Revision Input + Uniform Gold Send */}
          <form onSubmit={handleReviseSubmit} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <input
              type="text"
              className="clay-input"
              maxLength={280}
              disabled={revising}
              placeholder="Напиши, что поменять..."
              value={instruction}
              onChange={(e) => {
                setInstruction(e.target.value);
                if (reviseError) setReviseError(null);
              }}
              aria-label="Что поменять в игре"
              style={{ flex: 1, minHeight: "46px" }}
            />

            <button
              type="submit"
              disabled={revising}
              aria-label="Применить правку"
              className="clay-btn clay-btn--butter"
              style={{ width: "46px", height: "46px", padding: 0, flexShrink: 0 }}
            >
              {revising ? <RefreshCw size={18} /> : <ArrowRight size={20} strokeWidth={2.6} />}
            </button>
          </form>
        </div>
      )}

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
