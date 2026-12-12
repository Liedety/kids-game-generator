import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { GameMode, HeroSpriteId, VoiceParseIdeaResponse } from "@kids-game/shared";
import { AlertCircle, ArrowRight, Mic, RefreshCw, Square } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";
import { drawPixelSprite, HERO_MATRICES, ITEM_MATRICES } from "../../engine/pixelSprites.ts";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder.ts";
import { useAuth } from "../auth/AuthContext.tsx";

const PENDING_IDEA_KEY = "kg_pending_creator_idea";
const AVATAR_STORAGE_KEY = "kg_player_avatar";

function readSelectedHero(): HeroSpriteId {
  try {
    const val = window.localStorage.getItem(AVATAR_STORAGE_KEY);
    if (val === "cat" || val === "robot" || val === "dino" || val === "knight") {
      return val;
    }
  } catch {
    // Ignore storage errors
  }
  return "cat";
}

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

  const [mode, setMode] = useState<GameMode>("platformer");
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
          mode,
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
    [mode, navigate, user]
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
    onPartial: (text) => {
      if (text.trim()) {
        setIdea(text);
      }
    },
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

  // Variant 1: Wide GBC bezel canvas (160x66) with live jumping hero
  useEffect(() => {
    let rafId = 0;
    let startTs = 0;
    const heroSprite = readSelectedHero();
    const heroMatrix = HERO_MATRICES[heroSprite] ?? HERO_MATRICES.cat;

    const drawMini = (ts: number) => {
      if (!startTs) startTs = ts;
      const t = (ts - startTs) / 1000;
      const canvas = miniCanvasRef.current;
      const ctx = canvas?.getContext("2d");

      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = "#15363D";
        ctx.fillRect(0, 0, 160, 66);

        // Pixel clouds
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        const cx1 = Math.floor(150 - ((t * 15) % 180));
        const cx2 = Math.floor(220 - ((t * 11) % 210));
        ctx.fillRect(cx1, 9, 22, 5);
        ctx.fillRect(cx1 + 5, 6, 12, 3);
        ctx.fillRect(cx2, 16, 18, 4);

        // Ground & step platform
        ctx.fillStyle = "#487857";
        ctx.fillRect(0, 52, 160, 14);
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.fillRect(0, 52, 160, 2);
        ctx.fillStyle = "#B87E40";
        ctx.fillRect(96, 36, 36, 5);

        // Floating collectible star
        const starY = 23 + Math.round(Math.sin(t * 3.2) * 2);
        drawPixelSprite(ctx, ITEM_MATRICES.star, 110, starY, "#D9A414", "#FFF4C2", false, 1);

        // Jumping hero sprite
        const speed = generating ? 5.6 : isListening ? 4.6 : 2.7;
        const hopAmp = isListening ? 14 : 9;
        const hopY = Math.abs(Math.sin(t * speed)) * hopAmp;
        const heroX = generating ? 24 + ((t * 52) % 104) : 34 + Math.sin(t * 1.15) * 18;
        const heroY = 44 - hopY;

        drawPixelSprite(
          ctx,
          heroMatrix,
          heroX,
          heroY,
          "#E5B24C",
          "#D9A414",
          Math.cos(t * 1.15) < 0 && !generating,
          1
        );

        // Minimal loading bar while generating
        if (generating || isVoiceBusy) {
          ctx.fillStyle = "rgba(0,0,0,0.6)";
          ctx.fillRect(30, 58, 100, 5);
          const fillW = Math.floor(((t * 70) % 94) + 4);
          ctx.fillStyle = "#D9A414";
          ctx.fillRect(31, 59, fillW, 3);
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
    <div className="gbc-creator">
      {/* Wide GBC Lens Bezel with Live Jumping Hero & Wordmark */}
      <div className="gbc-lens" aria-hidden="true">
        <div className="gbc-lens-row" style={{ alignItems: "center" }}>
          <span className="gbc-power-led" />
          <div style={{ flex: 1 }}>
            <canvas
              ref={miniCanvasRef}
              width={160}
              height={66}
              className="gbc-wide-mini-canvas"
            />
          </div>
        </div>

        <div className="gbc-wordmark">
          <span className="gbc-wordmark-gb">GAME BOY</span>
          <span className="gbc-wordmark-color">
            <span style={{ color: "#C93256" }}>C</span>
            <span style={{ color: "#634894" }}>O</span>
            <span style={{ color: "#6AA332" }}>L</span>
            <span style={{ color: "#D9A414" }}>O</span>
            <span style={{ color: "#1C7C94" }}>R</span>
          </span>
        </div>
      </div>

      {/* Centered Big Round Microphone Flanked by Molded Grip Ridges */}
      <div className="gbc-mic-deck">
        <div className="gbc-mic-ridge-row">
          {ridges}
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
          {ridges}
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

      {/* Genre Switcher */}
      <div
        role="group"
        aria-label="Выбор жанра"
        style={{ display: "flex", gap: "8px", justifyContent: "center" }}
      >
        <button
          type="button"
          className={`clay-btn ${mode === "platformer" ? "clay-btn--butter" : ""}`}
          disabled={generating}
          onClick={() => setMode("platformer")}
          style={{ minHeight: "34px", padding: "0 14px", fontSize: "12px" }}
        >
          Платформер
        </button>
        <button
          type="button"
          className={`clay-btn ${mode === "shooter" ? "clay-btn--butter" : ""}`}
          disabled={generating}
          onClick={() => setMode("shooter")}
          style={{ minHeight: "34px", padding: "0 14px", fontSize: "12px" }}
        >
          Шутер
        </button>
      </div>

      {/* Clean Input Row */}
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
