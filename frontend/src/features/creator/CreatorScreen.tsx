import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { VoiceParseIdeaResponse } from "@kids-game/shared";
import { AlertCircle, ArrowRight, Mic, RefreshCw, Square } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";
import { drawPixelSprite, HERO_MATRICES, ITEM_MATRICES } from "../../engine/pixelSprites.ts";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder.ts";
import { useAuth } from "../auth/AuthContext.tsx";

const PENDING_IDEA_KEY = "kg_pending_creator_idea";

export function CreatorScreen() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [idea, setIdea] = useState<string>(() => {
    try {
      const saved = sessionStorage.getItem(PENDING_IDEA_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { idea?: string };
        return parsed.idea ?? "";
      }
    } catch {
      // Ignore storage errors
    }
    return "";
  });

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<{
    message: string;
    retryable: boolean;
    violations?: string[];
  } | null>(null);

  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const autoSubmitVoiceRef = useRef(false);

  const launchGeneration = useCallback(
    async (textValue: string) => {
      const cleaned = textValue.trim();
      if (cleaned.length < 3) {
        setError({
          message: "Скажи или напиши идею для игры.",
          retryable: false,
        });
        return;
      }

      if (!user) {
        try {
          sessionStorage.setItem(
            PENDING_IDEA_KEY,
            JSON.stringify({ idea: cleaned })
          );
        } catch {
          // Ignore storage errors
        }
        navigate("/auth", { state: { from: "/create" } });
        return;
      }

      setGenerating(true);
      setError(null);
      try {
        const res = await apiClient.generateGame({
          freeIdea: cleaned,
        });
        try {
          sessionStorage.removeItem(PENDING_IDEA_KEY);
        } catch {
          // Ignore storage errors
        }
        navigate(`/editor/${res.game.id}`, { state: { game: res.game } });
      } catch (err) {
        if (err instanceof ApiClientError) {
          setError({
            message: err.message,
            retryable: err.retryable,
            violations: err.violations?.map((v) => v.reason),
          });
        } else {
          setError({
            message: "Не получилось собрать игру сейчас. Попробуй ещё раз.",
            retryable: true,
          });
        }
      } finally {
        setGenerating(false);
      }
    },
    [navigate, user]
  );

  const handleVoiceParsed = useCallback(
    (parsed: VoiceParseIdeaResponse) => {
      const text = (parsed.rawIdea || parsed.transcript).trim();
      setIdea(text);
      setError(null);
      if (autoSubmitVoiceRef.current && text.length >= 3) {
        autoSubmitVoiceRef.current = false;
        void launchGeneration(text);
      }
    },
    [launchGeneration]
  );

  const voice = useVoiceRecorder({
    themes: [],
    onParsed: handleVoiceParsed,
  });

  useEffect(() => {
    if (user && idea) {
      try {
        sessionStorage.removeItem(PENDING_IDEA_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, [user, idea]);

  const isListening = voice.status === "recording";
  const isVoiceBusy = voice.status === "processing";

  // Live animated pixel-art toy screen inside top GBC bezel (zero text clutter)
  useEffect(() => {
    let rafId = 0;
    let startTs = 0;

    const drawMini = (ts: number) => {
      if (!startTs) startTs = ts;
      const t = (ts - startTs) / 1000;
      const canvas = miniCanvasRef.current;
      const ctx = canvas?.getContext("2d");

      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = "#15363D";
        ctx.fillRect(0, 0, 128, 56);

        // Pixel clouds
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        const cx1 = Math.floor(118 - ((t * 14) % 140));
        const cx2 = Math.floor(170 - ((t * 10) % 160));
        ctx.fillRect(cx1, 8, 18, 4);
        ctx.fillRect(cx1 + 4, 6, 10, 2);
        ctx.fillRect(cx2, 15, 16, 4);

        // Ground & step ledge
        ctx.fillStyle = "#487857";
        ctx.fillRect(0, 44, 128, 12);
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.fillRect(0, 44, 128, 1);
        ctx.fillStyle = "#B87E40";
        ctx.fillRect(72, 33, 28, 4);

        // Hopping hero speed & height respond to mic/generation state
        const speed = generating ? 5.5 : isListening ? 4.4 : 2.6;
        const hopAmp = isListening ? 11 : 8;
        const hopY = Math.abs(Math.sin(t * speed)) * hopAmp;
        const heroX = generating ? 24 + ((t * 48) % 72) : 28 + Math.sin(t * 1.1) * 14;
        const heroY = 36 - hopY;

        drawPixelSprite(
          ctx,
          HERO_MATRICES.cat,
          heroX,
          heroY,
          "#E5B24C",
          "#D9A414",
          Math.cos(t * 1.1) < 0 && !generating,
          1
        );

        // Floating star collectible
        const starY = 21 + Math.round(Math.sin(t * 3) * 2);
        drawPixelSprite(ctx, ITEM_MATRICES.star, 82, starY, "#D9A414", "#FFF4C2", false, 1);

        // Minimal progress pixels while generating
        if (generating || isVoiceBusy) {
          ctx.fillStyle = "rgba(0,0,0,0.55)";
          ctx.fillRect(24, 48, 80, 4);
          const fillW = Math.floor(((t * 60) % 76) + 4);
          ctx.fillStyle = "#D9A414";
          ctx.fillRect(25, 49, fillW, 2);
        }
      }

      rafId = window.requestAnimationFrame(drawMini);
    };

    rafId = window.requestAnimationFrame(drawMini);
    return () => window.cancelAnimationFrame(rafId);
  }, [generating, isListening, isVoiceBusy]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (generating) return;
    void launchGeneration(idea);
  };

  const handleMicToggle = () => {
    if (generating || isVoiceBusy) return;
    if (isListening) {
      autoSubmitVoiceRef.current = true;
      voice.stopRecording();
    } else {
      setError(null);
      void voice.startRecording();
    }
  };

  return (
    <div className="gbc-creator">
      {/* Playful Animated Pixel Mini Toy Bezel */}
      <div className="gbc-mini-toy" aria-hidden="true">
        <div className="gbc-mini-toy-row">
          <span className="gbc-power-led" />
          <canvas
            ref={miniCanvasRef}
            width={128}
            height={56}
            className="gbc-mini-canvas"
          />
        </div>
      </div>

      {/* Centered Giant Round Tactile Microphone Button */}
      <div className="gbc-mic-stage">
        <div className="gbc-mic-wrap">
          {isListening && <span className="gbc-mic-ring" />}
          <button
            type="button"
            onClick={handleMicToggle}
            disabled={generating || isVoiceBusy}
            aria-label={isListening ? "Остановить запись" : "Нажать и рассказать идею"}
            className={`big-mic-btn ${isListening ? "is-active" : ""}`}
          >
            {isListening ? (
              <Square size={40} fill="currentColor" />
            ) : (
              <Mic size={48} strokeWidth={2.2} />
            )}
          </button>
        </div>

        <div className="gbc-wave-row">
          {(isListening || generating || isVoiceBusy) &&
            [0, 120, 240, 120, 0].map((delay, idx) => (
              <span
                key={idx}
                className="gbc-wave-bar"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
        </div>
      </div>

      {/* Inline Error / Retry Alert Only When Needed */}
      {(error || voice.error) && (
        <div
          className="clay-alert clay-alert--error"
          style={{ display: "flex", flexDirection: "column", gap: "8px" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertCircle size={15} color="var(--gbc-danger)" />
            <span>{error?.message ?? voice.error}</span>
          </div>
          {error?.violations && error.violations.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px" }}>
              {error.violations.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          )}
          {error?.retryable && (
            <div>
              <TactileButton
                variant="coral"
                size="sm"
                loading={generating}
                onClick={() => void launchGeneration(idea)}
              >
                <RefreshCw size={13} />
                <span>Повторить</span>
              </TactileButton>
            </div>
          )}
        </div>
      )}

      {/* Clean Single-Line Text Input + Send Button */}
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", alignItems: "center", gap: "8px" }}
      >
        <input
          type="text"
          className="clay-input"
          placeholder="Напиши идею..."
          maxLength={320}
          disabled={generating}
          value={idea}
          onChange={(e) => {
            setIdea(e.target.value);
            if (error) setError(null);
          }}
          aria-label="Идея игры"
          style={{ flex: 1, minHeight: "46px" }}
        />

        <button
          type="submit"
          disabled={generating}
          aria-label="Создать игру"
          className="clay-btn clay-btn--butter"
          style={{ width: "46px", height: "46px", padding: 0, flexShrink: 0 }}
        >
          {generating ? (
            <RefreshCw size={18} />
          ) : (
            <ArrowRight size={20} strokeWidth={2.6} />
          )}
        </button>
      </form>
    </div>
  );
}
