import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { GameRecord, VoiceParseIdeaResponse } from "@kids-game/shared";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Globe,
  Mic,
  RefreshCw,
  Send,
  Square,
} from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";
import { PlatformerStage } from "../../engine/PlatformerStage.tsx";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder.ts";

export function EditorScreen() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const initialStateGame = (location.state as { game?: GameRecord } | null)?.game ?? null;

  const [game, setGame] = useState<GameRecord | null>(
    initialStateGame && initialStateGame.id === id ? initialStateGame : null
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
        setReviseSuccess(
          res.game.lastChangeSummary ?? `Обновлено до v${res.game.version}`
        );
      } catch (err) {
        if (err instanceof ApiClientError) {
          setReviseError({
            message: err.message,
            retryable: err.retryable,
            violations: err.violations?.map((v) => v.reason),
          });
        } else {
          setReviseError({
            message: `Не удалось обновить. Версия v${game.version} сохранена.`,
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

  if (loading) {
    return (
      <div className="clay-card" style={{ textAlign: "center", fontWeight: 700 }}>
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
          <Link to="/create" className="clay-btn clay-btn--coral clay-btn--sm">
            Создать
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {/* Compact Top Bar: Back · Title vN · Publish */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
          <Link to="/games" className="clay-icon-btn" aria-label="Назад к играм">
            <ArrowLeft size={16} />
          </Link>
          <div style={{ minWidth: 0, display: "flex", alignItems: "center", gap: "6px" }}>
            <h1 style={{ margin: 0, fontSize: "16px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {game.title}
            </h1>
            <span className="clay-pill clay-pill--sm gbc-mono">v{game.version}</span>
          </div>
        </div>

        <TactileButton
          variant={game.status === "published" ? "mint" : "butter"}
          size="sm"
          loading={publishing}
          onClick={() => void handlePublish()}
        >
          {game.status === "published" ? <Check size={14} /> : <Globe size={14} />}
          <span>{game.status === "published" ? "В ленте" : "Выложить"}</span>
        </TactileButton>
      </div>

      {/* Modular 2D Pixel-Art GBC Console */}
      <PlatformerStage game={game.definition} bootKey={`${game.id}-v${game.version}`} />

      {/* Compact AI Revise Bar (Text + Mic + Apply) */}
      <form onSubmit={handleReviseSubmit} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <input
          type="text"
          className="clay-input"
          maxLength={280}
          disabled={revising}
          placeholder="Что поменять в игре?"
          value={instruction}
          onChange={(e) => {
            setInstruction(e.target.value);
            if (reviseError) setReviseError(null);
          }}
          aria-label="Что поменять в игре"
          style={{ flex: 1, minHeight: "42px" }}
        />

        <button
          type="button"
          disabled={revising}
          onClick={() => {
            if (voice.status === "recording") {
              autoApplyVoiceRef.current = true;
              voice.stopRecording();
            } else {
              void voice.startRecording();
            }
          }}
          className="clay-icon-btn"
          aria-label="Надиктовать правку"
          style={{
            width: "42px",
            height: "42px",
            backgroundColor: voice.status === "recording" ? "var(--gbc-ab-bg)" : "var(--gbc-card)",
            color: voice.status === "recording" ? "var(--gbc-ab-fg)" : "var(--gbc-text)",
          }}
        >
          {voice.status === "recording" ? <Square size={14} fill="currentColor" /> : <Mic size={16} />}
        </button>

        <TactileButton
          type="submit"
          variant="butter"
          size="sm"
          loading={revising}
          style={{ minHeight: "42px", padding: "0 14px" }}
        >
          {revising ? <RefreshCw size={15} /> : <Send size={15} />}
          <span>{revising ? "..." : "Изменить"}</span>
        </TactileButton>
      </form>

      {voice.error && <div className="clay-alert clay-alert--error">{voice.error}</div>}

      {reviseSuccess && (
        <div className="clay-alert clay-alert--success" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <CheckCircle2 size={15} color="var(--gbc-mint)" />
          <span>{reviseSuccess}</span>
        </div>
      )}

      {reviseError && (
        <div className="clay-alert clay-alert--error" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertCircle size={15} color="var(--gbc-danger)" />
            <span>{reviseError.message}</span>
          </div>
          {reviseError.retryable && (
            <div>
              <TactileButton variant="coral" size="sm" loading={revising} onClick={() => void applyRevision(instruction)}>
                <RefreshCw size={13} />
                <span>Повторить</span>
              </TactileButton>
            </div>
          )}
        </div>
      )}

      {publishError && (
        <div className="clay-alert clay-alert--error">{publishError.message}</div>
      )}
    </div>
  );
}
