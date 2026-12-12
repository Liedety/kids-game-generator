import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import type {
  GenerateGameRequest,
  HeroSpriteId,
  ThemeConfig,
  VoiceParseIdeaResponse,
} from "@kids-game/shared";
import {
  AlertCircle,
  ArrowRight,
  Dices,
  Mic,
  RefreshCw,
  Square,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { HeroStage, type HeroStageState } from "../../components/HeroStage.tsx";
import {
  PIXEL_WIPE_IN_MS,
  PixelWipe,
  prefersReducedMotion,
} from "../../components/PixelWipe.tsx";
import { readSelectedHero } from "../../constants/avatars.ts";
import { playRetroSfx } from "../../engine/retroAudio.ts";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder.ts";
import { useAuth } from "../auth/AuthContext.tsx";

const PENDING_IDEA_KEY = "kg_pending_creator_idea";

const FALLBACK_RANDOM_IDEAS: readonly string[] = [
  "Космический кот прыгает по астероидам и собирает звёздные кристаллы",
  "Капибара в волшебном лесу ищет золотые ягоды и перепрыгивает слизней",
  "Рыцарь на батутах поднимается в высокий замок и побеждает дракона",
  "Динозаврик-бегун мчится через огненное обби и собирает древние монеты",
  "Единорог в конфетном городе открывает секретные блоки с бонусами",
  "Панда-ниндзя скачет по облакам и ищет ключ от портала",
];

type ParsedCreatorMeta = Pick<
  GenerateGameRequest,
  "mode" | "themeId" | "customTheme" | "hero" | "goal"
>;

interface PendingCreatorDraft {
  idea?: string;
  meta?: ParsedCreatorMeta | null;
}

function buildMetaFromVoice(parsed: VoiceParseIdeaResponse): ParsedCreatorMeta | null {
  const meta: ParsedCreatorMeta = {};
  if (parsed.mode) meta.mode = parsed.mode;
  if (parsed.themeId) meta.themeId = parsed.themeId;
  if (parsed.customTheme) meta.customTheme = parsed.customTheme;
  if (parsed.hero) meta.hero = parsed.hero;
  if (parsed.goal) meta.goal = parsed.goal;
  return Object.keys(meta).length > 0 ? meta : null;
}

function readPendingDraft(): PendingCreatorDraft {
  try {
    const saved = sessionStorage.getItem(PENDING_IDEA_KEY);
    if (saved) {
      return JSON.parse(saved) as PendingCreatorDraft;
    }
  } catch {
    // Ignore storage errors
  }
  return {};
}

export function CreatorScreen() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const initialDraft = useMemo(() => readPendingDraft(), []);
  const [heroId] = useState<HeroSpriteId>(() => readSelectedHero());
  const [idea, setIdea] = useState<string>(() => initialDraft.idea ?? "");
  const [parsedMeta, setParsedMeta] = useState<ParsedCreatorMeta | null>(
    () => initialDraft.meta ?? null
  );
  const [themes, setThemes] = useState<ThemeConfig[]>([]);
  const [voiceReady, setVoiceReady] = useState(false);
  const [diceRolling, setDiceRolling] = useState(false);
  const [wipingOut, setWipingOut] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<{
    message: string;
    retryable: boolean;
    violations?: string[];
  } | null>(null);
  const [errorFlash, setErrorFlash] = useState(false);

  useEffect(() => {
    let active = true;
    void apiClient
      .getThemes()
      .then((res) => {
        if (active) {
          setThemes(res.themes);
        }
      })
      .catch(() => {
        // Non-blocking fallback: built-in ideas still work
      });
    return () => {
      active = false;
    };
  }, []);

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
            JSON.stringify({ idea: cleaned, meta: parsedMeta })
          );
        } catch {
          // Ignore storage errors
        }
        navigate("/auth", { state: { from: "/create" } });
        return;
      }

      setGenerating(true);
      setVoiceReady(false);
      setError(null);
      try {
        const res = await apiClient.generateGame({
          ...(parsedMeta ?? {}),
          freeIdea: cleaned,
        });
        try {
          sessionStorage.removeItem(PENDING_IDEA_KEY);
        } catch {
          // Ignore storage errors
        }

        const goToEditor = () =>
          navigate(`/editor/${res.game.id}`, {
            state: { game: res.game, entry: "wipe" },
          });

        if (prefersReducedMotion()) {
          goToEditor();
        } else {
          playRetroSfx("levelClear", false);
          setWipingOut(true);
          window.setTimeout(goToEditor, PIXEL_WIPE_IN_MS);
        }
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
    [navigate, parsedMeta, user]
  );

  const handleVoiceParsed = useCallback((parsed: VoiceParseIdeaResponse) => {
    const text = (parsed.rawIdea || parsed.transcript).trim();
    setIdea(text);
    setParsedMeta(buildMetaFromVoice(parsed));
    setError(null);
    setVoiceReady(text.length >= 3);
  }, []);

  const voice = useVoiceRecorder({
    themes,
    context: "create",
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
  const isVoiceBusy = voice.status === "processing" || voice.refining;
  const hasError = Boolean(error || voice.error);
  const errorMessage = error?.message ?? voice.error ?? "";

  // Silent hardware-style error feedback: hero shakes "no", input jolts red, short buzz
  useEffect(() => {
    if (!hasError) return;
    setErrorFlash(true);
    playRetroSfx("hurt", false);
    const timer = window.setTimeout(() => setErrorFlash(false), 1300);
    return () => window.clearTimeout(timer);
  }, [hasError, errorMessage]);

  const heroState: HeroStageState = errorFlash
    ? "error"
    : isListening
      ? "listening"
      : generating || wipingOut || voice.status === "processing"
        ? "generating"
        : voiceReady
          ? "ready"
          : "idle";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (generating || wipingOut) return;
    void launchGeneration(idea);
  };

  const handleMicToggle = () => {
    if (generating || wipingOut || voice.status === "processing") return;
    if (isListening) {
      voice.stopRecording();
    } else {
      setError(null);
      setVoiceReady(false);
      void voice.startRecording();
    }
  };

  const handleRollDice = () => {
    if (generating || isListening) return;
    const pool: Array<{ text: string; meta: ParsedCreatorMeta | null }> =
      FALLBACK_RANDOM_IDEAS.map((text) => ({ text, meta: null }));
    for (const theme of themes) {
      const heroName = theme.suggestedHeroes[0]?.name ?? "Герой";
      const goal = theme.suggestedGoals[0] ?? "собирает звёзды и проходит уровень";
      pool.push({
        text: `${theme.title}: ${heroName} ${goal.toLowerCase()}`,
        meta: {
          themeId: theme.id,
          hero: heroName,
          goal,
        },
      });
    }
    const candidates = pool.filter((item) => item.text !== idea.trim());
    const chosen =
      candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
    setIdea(chosen.text);
    setParsedMeta(chosen.meta);
    setError(null);
    voice.clearError();
    setVoiceReady(true);
    setDiceRolling(true);
    playRetroSfx("coin", false);
    window.setTimeout(() => setDiceRolling(false), 520);
  };

  const ridges = (
    <div className="gbc-grip-ridges" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((idx) => (
        <span
          key={idx}
          className={`gbc-grip-ridge ${isListening ? "is-active" : ""}`}
        />
      ))}
    </div>
  );

  const barMultipliers = [0.55, 0.85, 1, 0.72, 1, 0.85, 0.55];

  return (
    <div className="gbc-creator">
      {/* Player's profile hero above the microphone */}
      <HeroStage heroId={heroId} state={heroState} />

      {/* Centered Big Round Microphone */}
      <div className="gbc-mic-deck">
        <div className="gbc-mic-ridge-row">
          {ridges}
          <div className="gbc-mic-wrap">
            {isListening && (
              <>
                <span className="gbc-mic-ring" />
                <span className="gbc-mic-ring gbc-mic-ring--outer" />
              </>
            )}
            <button
              type="button"
              onClick={handleMicToggle}
              disabled={generating || wipingOut || voice.status === "processing"}
              aria-label={
                isListening
                  ? "Остановить запись"
                  : "Нажать и рассказать идею"
              }
              className={`big-mic-btn ${isListening ? "is-listening is-active" : ""}`}
            >
              {isListening ? (
                <Square size={50} fill="currentColor" />
              ) : (
                <Mic size={62} strokeWidth={2.2} />
              )}
            </button>
          </div>
          {ridges}
        </div>

        <div className="gbc-wave-row">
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
            (generating || isVoiceBusy) &&
            [0, 120, 240, 120, 0].map((delay, idx) => (
              <span
                key={idx}
                className="gbc-wave-bar"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
        </div>
      </div>

      {/* Input Row: Dice (Random Idea) + Idea Input + Send Arrow */}
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", alignItems: "center", gap: "8px" }}
      >
        <button
          type="button"
          onClick={handleRollDice}
          disabled={generating || isListening}
          aria-label="Случайная идея"
          title="Случайная идея"
          className={`clay-icon-btn gbc-dice-btn ${diceRolling ? "is-rolling" : ""}`}
        >
          <Dices size={20} strokeWidth={2.3} />
        </button>

        <input
          type="text"
          className={`clay-input ${hasError ? "is-error" : ""} ${errorFlash ? "is-shaking" : ""}`}
          placeholder="Напиши идею..."
          maxLength={320}
          disabled={generating}
          value={idea}
          onChange={(e) => {
            const nextVal = e.target.value;
            setIdea(nextVal);
            setParsedMeta(null);
            voice.cancelRefine();
            if (nextVal.trim().length < 3) {
              setVoiceReady(false);
            }
            if (error) setError(null);
            if (voice.error) voice.clearError();
          }}
          aria-label="Идея игры"
          aria-invalid={hasError}
          style={{ flex: 1, minHeight: "46px" }}
        />

        <button
          type="submit"
          disabled={generating || wipingOut}
          aria-label="Создать игру"
          className={`clay-btn clay-btn--butter gbc-send-btn ${voiceReady && !generating ? "is-ready" : ""}`}
          style={{ width: "46px", height: "46px", padding: 0, flexShrink: 0 }}
        >
          {generating ? (
            <RefreshCw size={18} className="gbc-spin" />
          ) : (
            <ArrowRight size={20} strokeWidth={2.6} />
          )}
        </button>
      </form>

      {hasError && errorMessage && (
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
            <span>{errorMessage}</span>
            {error?.violations && error.violations.length > 0 && (
              <span style={{ fontSize: "11px", opacity: 0.9 }}>{error.violations[0]}</span>
            )}
          </div>
        </div>
      )}

      {wipingOut && <PixelWipe phase="in" heroId={heroId} />}
    </div>
  );
}
