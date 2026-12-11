import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { GameRecord, VoiceParseIdeaResponse } from "@kids-game/shared";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Globe,
  Mic,
  RefreshCw,
  Square,
} from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { getClayInkColor } from "../../components/ClayCover.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { HtmlGameStage } from "../../engine/HtmlGameStage.tsx";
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
          message: "Напиши или скажи, что поменять (например: «быстрее» или «добавь босса»).",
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
            message: `Не удалось обновить игру. Версия v${game.version} сохранена.`,
            retryable: true,
          });
        }
      } finally {
        setRevising(false);
      }
    },
    [game]
  );

  const handleVoiceEdit = useCallback((parsed: VoiceParseIdeaResponse) => {
    const text = parsed.rawIdea || parsed.transcript;
    setInstruction(text);
    setReviseError(null);
  }, []);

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

  const handleFixRuntimeError = useCallback(
    (errMsg: string) => {
      const fixPrompt = `Почини ошибку выполнения в игре: ${errMsg.slice(0, 180)}`;
      setInstruction(fixPrompt);
      void applyRevision(fixPrompt);
    },
    [applyRevision]
  );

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
      <div className="clay-card" style={{ textAlign: "center", color: "var(--clay-muted)", fontWeight: 700 }}>
        Открываем игру...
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
            Создать новую
          </Link>
        </div>
      </div>
    );
  }

  const badgeBg = game.definition.accentColor;
  const badgeFg = getClayInkColor(badgeBg);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      {/* Clean Top Bar: Back · Title + vN · Publish */}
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
          <Link to="/create" className="clay-icon-btn" aria-label="Назад к созданию">
            <ArrowLeft size={16} />
          </Link>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0, fontSize: "18px" }}>{game.title}</h1>
            <span
              className="clay-mono"
              style={{
                padding: "3px 9px",
                borderRadius: "999px",
                fontSize: "11.5px",
                fontWeight: 800,
                backgroundColor: badgeBg,
                color: badgeFg,
              }}
            >
              v{game.version}
            </span>
          </div>
        </div>

        <TactileButton
          variant={game.status === "published" ? "mint" : "sky"}
          size="sm"
          loading={publishing}
          onClick={() => void handlePublish()}
        >
          {game.status === "published" ? <Check size={14} /> : <Globe size={14} />}
          <span>{game.status === "published" ? "В ленте" : "Выложить"}</span>
        </TactileButton>
      </div>

      {/* Full-Focus HTML5 Stage */}
      <HtmlGameStage
        key={`${game.id}-v${game.version}`}
        game={game.definition}
        onFixWithAi={handleFixRuntimeError}
        fixing={revising}
      />

      {/* Compact 1-Line Quick AI Edit Bar */}
      <form
        onSubmit={handleReviseSubmit}
        style={{ display: "flex", alignItems: "center", gap: "8px" }}
      >
        <input
          type="text"
          className="clay-input"
          maxLength={280}
          disabled={revising}
          placeholder="Что поменять? (быстрее, босс, ещё бонусов...)"
          value={instruction}
          onChange={(e) => {
            setInstruction(e.target.value);
            if (reviseError) setReviseError(null);
          }}
          aria-label="Что изменить в игре"
          style={{ flex: 1, minHeight: "44px", borderRadius: "20px" }}
        />

        <button
          type="button"
          disabled={revising}
          onClick={() =>
            voice.status === "recording" ? voice.stopRecording() : void voice.startRecording()
          }
          className="clay-icon-btn"
          aria-label="Надиктовать правку"
          style={{
            width: "44px",
            height: "44px",
            backgroundColor: voice.status === "recording" ? "var(--clay-mint)" : "var(--clay-card)",
            color: voice.status === "recording" ? "var(--clay-mint-fg)" : "var(--clay-text)",
          }}
        >
          {voice.status === "recording" ? <Square size={15} fill="currentColor" /> : <Mic size={16} />}
        </button>

        <TactileButton
          type="submit"
          variant="coral"
          loading={revising}
          style={{ minHeight: "44px", borderRadius: "20px", padding: "0 18px" }}
        >
          {revising ? "Меняю..." : "ИИ"}
        </TactileButton>
      </form>

      {voice.error && <div className="clay-alert clay-alert--error">{voice.error}</div>}

      {reviseSuccess && (
        <div className="clay-alert clay-alert--success" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <CheckCircle2 size={16} color="var(--clay-mint)" />
          <span>{reviseSuccess}</span>
        </div>
      )}

      {reviseError && (
        <div className="clay-alert clay-alert--error" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertCircle size={16} color="var(--clay-coral)" />
            <span>{reviseError.message}</span>
          </div>
          {reviseError.violations && reviseError.violations.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px" }}>
              {reviseError.violations.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          )}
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

      {publishError && (
        <div className="clay-alert clay-alert--error" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <div>{publishError.message}</div>
          {publishError.violations && publishError.violations.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px" }}>
              {publishError.violations.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
