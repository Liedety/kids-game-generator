import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import type { CoverArtId, VoiceParseIdeaResponse } from "@kids-game/shared";
import { AlertCircle, ArrowRight, Mic, RefreshCw, Square } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder.ts";
import { useAuth } from "../auth/AuthContext.tsx";

const PENDING_IDEA_KEY = "kg_pending_creator_idea";

interface StarterIdea {
  id: CoverArtId;
  title: string;
  artSrc: string;
  bg: string;
  fg: string;
  tiltClass: string;
  prompt: string;
}

const STARTER_IDEAS: StarterIdea[] = [
  {
    id: "catPizza",
    title: "Кот и пицца",
    artSrc: "/art/catPizza.webp",
    bg: "#F2C960",
    fg: "#2B2110",
    tiltClass: "clay-starter-card--tilt-left",
    prompt: "Весёлая игра где рыжий кот бегает и ловит падающие кусочки пиццы и уворачивается от брокколи",
  },
  {
    id: "dino",
    title: "Дино-скейт",
    artSrc: "/art/dino.webp",
    bg: "#43BB8B",
    fg: "#0F261D",
    tiltClass: "clay-starter-card--tilt-right",
    prompt: "Раннер где зелёный динозавр едет на скейте, прыгает через конусы и собирает звёзды",
  },
  {
    id: "tower",
    title: "Башня блоков",
    artSrc: "/art/tower.webp",
    bg: "#50B7F9",
    fg: "#0E2233",
    tiltClass: "clay-starter-card--tilt-right",
    prompt: "Игра где нужно сбрасывать качающиеся цветные блоки и строить высокую башню до облаков",
  },
  {
    id: "castle",
    title: "Снежки в замке",
    artSrc: "/art/castle.webp",
    bg: "#F18D4F",
    fg: "#2D180A",
    tiltClass: "clay-starter-card--tilt-left",
    prompt: "Защита уютного замка: кидай снежки по весёлым снеговикам, которые идут к воротам",
  },
];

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
  const [selectedCover, setSelectedCover] = useState<CoverArtId | undefined>(() => {
    try {
      const saved = sessionStorage.getItem(PENDING_IDEA_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { coverArt?: CoverArtId };
        return parsed.coverArt;
      }
    } catch {
      // Ignore storage errors
    }
    return undefined;
  });

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<{
    message: string;
    retryable: boolean;
    violations?: string[];
  } | null>(null);

  const handleVoiceParsed = useCallback((parsed: VoiceParseIdeaResponse) => {
    const text = parsed.rawIdea || parsed.transcript;
    setIdea(text);
    setSelectedCover(undefined);
    setError(null);
  }, []);

  const voice = useVoiceRecorder({
    themes: [],
    onParsed: handleVoiceParsed,
  });

  const launchGeneration = useCallback(
    async (textValue: string, coverArt?: CoverArtId) => {
      const cleaned = textValue.trim();
      if (cleaned.length < 3) {
        setError({
          message: "Расскажи голосом, напиши идею или нажми на любую карточку ниже!",
          retryable: false,
        });
        return;
      }

      if (!user) {
        try {
          sessionStorage.setItem(
            PENDING_IDEA_KEY,
            JSON.stringify({ idea: cleaned, coverArt })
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
          coverArt,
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
            message: "Не получилось собрать игру сейчас. Нажми «Повторить»!",
            retryable: true,
          });
        }
      } finally {
        setGenerating(false);
      }
    },
    [navigate, user]
  );

  // Clean up restored pending draft only when user edits or submits
  useEffect(() => {
    if (user && idea) {
      try {
        sessionStorage.removeItem(PENDING_IDEA_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, [user, idea]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (generating) return;
    void launchGeneration(idea, selectedCover);
  };

  const handleStarterPick = (starter: StarterIdea) => {
    if (generating) return;
    setIdea(starter.prompt);
    setSelectedCover(starter.id);
    void launchGeneration(starter.prompt, starter.id);
  };

  const handleMicToggle = () => {
    if (generating) return;
    if (voice.status === "recording") {
      voice.stopRecording();
    } else {
      void voice.startRecording();
    }
  };

  const isListening = voice.status === "recording";
  const isVoiceBusy = voice.status === "processing";

  let mascotSpeech = "Скажи голосом любую игру или выбери карточку!";
  if (generating) {
    mascotSpeech = "Леплю уровни, рисую героев и настраиваю звуки...";
  } else if (isListening) {
    mascotSpeech = "Слушаю! Расскажи, какая будет игра...";
  } else if (isVoiceBusy) {
    mascotSpeech = "Распознаю твою идею...";
  } else if (error) {
    mascotSpeech = error.message;
  } else if (voice.error) {
    mascotSpeech = voice.error;
  }

  return (
    <div className="clay-creator">
      {/* Mascot + Speech Bubble Row */}
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <div
          className="clay-pillow"
          style={{
            width: "64px",
            height: "64px",
            borderRadius: "999px",
            overflow: "hidden",
            flexShrink: 0,
            border: "2px solid rgba(255, 255, 255, 0.28)",
            transform: isListening || generating ? "scale(1.06)" : "scale(1)",
            transition: "transform 180ms ease",
          }}
        >
          <img
            src="/art/mascot.webp"
            alt="Помощник ИгроДела"
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        </div>

        <div
          className="clay-pillow"
          style={{
            flex: 1,
            backgroundColor: error || voice.error ? "rgba(255, 94, 126, 0.2)" : "var(--clay-card)",
            border: error || voice.error ? "1px solid rgba(255, 94, 126, 0.5)" : "1px solid var(--clay-border)",
            borderRadius: "20px",
            padding: "11px 14px",
            fontSize: "13.5px",
            fontWeight: 800,
            lineHeight: 1.35,
            color: "var(--clay-text)",
          }}
        >
          {mascotSpeech}
        </div>
      </div>

      {/* Giant Squishy Clay Mic Pill */}
      <div style={{ display: "flex", justifyContent: "center" }}>
        <button
          type="button"
          onClick={handleMicToggle}
          disabled={generating || isVoiceBusy}
          className="clay-btn clay-btn--lg"
          style={{
            backgroundColor: isListening ? "var(--clay-mint)" : "var(--clay-coral)",
            color: isListening ? "var(--clay-mint-fg)" : "var(--clay-coral-fg)",
            padding: "14px 28px",
            borderRadius: "28px",
            minHeight: "54px",
            fontSize: "16px",
          }}
        >
          {isListening ? <Square size={18} fill="currentColor" /> : <Mic size={20} />}
          <span>
            {isListening
              ? "Готово!"
              : isVoiceBusy
                ? "Распознаю..."
                : "Нажми и расскажи"}
          </span>
        </button>
      </div>

      {/* Detailed Violations / Retry Alert if Needed */}
      {error && (error.retryable || (error.violations && error.violations.length > 0)) && (
        <div
          className="clay-alert clay-alert--error"
          style={{ display: "flex", flexDirection: "column", gap: "8px" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertCircle size={16} color="var(--clay-coral)" />
            <span>Попробуем ещё раз?</span>
          </div>
          {error.violations && error.violations.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12.5px" }}>
              {error.violations.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          )}
          {error.retryable && (
            <div>
              <TactileButton
                variant="coral"
                size="sm"
                loading={generating}
                onClick={() => void launchGeneration(idea, selectedCover)}
              >
                <RefreshCw size={14} />
                <span>Повторить</span>
              </TactileButton>
            </div>
          )}
        </div>
      )}

      {/* 2x2 Tilted 3D Clay Starter Cards */}
      <div className="clay-starter-grid">
        {STARTER_IDEAS.map((starter) => (
          <button
            key={starter.id}
            type="button"
            disabled={generating}
            onClick={() => handleStarterPick(starter)}
            className={`clay-starter-card ${starter.tiltClass}`}
            style={{ backgroundColor: starter.bg }}
          >
            <img
              src={starter.artSrc}
              alt={starter.title}
              style={{
                width: "92px",
                height: "92px",
                objectFit: "contain",
                borderRadius: "16px",
                display: "block",
              }}
            />
            <span
              style={{
                marginTop: "6px",
                fontWeight: 900,
                fontSize: "13.5px",
                color: starter.fg,
                lineHeight: 1.2,
              }}
            >
              {starter.title}
            </span>
          </button>
        ))}
      </div>

      {/* Single Recessed Prompt Well + Mint Circle Send Arrow */}
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", alignItems: "center", gap: "10px" }}
      >
        <input
          type="text"
          className="clay-input"
          placeholder="Напиши свою игру..."
          maxLength={320}
          disabled={generating}
          value={idea}
          onChange={(e) => {
            setIdea(e.target.value);
            if (selectedCover) setSelectedCover(undefined);
            if (error) setError(null);
          }}
          aria-label="Опиши свою игру"
          style={{ flex: 1, minHeight: "46px", borderRadius: "22px" }}
        />

        <button
          type="submit"
          disabled={generating}
          aria-label="Создать игру"
          className="clay-pillow"
          style={{
            width: "46px",
            height: "46px",
            borderRadius: "999px",
            border: "none",
            backgroundColor: "var(--clay-mint)",
            color: "var(--clay-mint-fg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            cursor: generating ? "wait" : "pointer",
          }}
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
