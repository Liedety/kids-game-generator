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
  ArrowLeft,
  ArrowRight,
  Castle,
  Compass,
  Crown,
  Dices,
  Flame,
  Gamepad2,
  Ghost,
  Mic,
  RefreshCw,
  Rocket,
  Search,
  Shield,
  Sparkles,
  Square,
  Star,
  Trees,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { GameLoadingScreen } from "../../components/GameLoadingScreen.tsx";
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
  "Акула в кроссовках прыгает по небу и собирает звёзды",
  "Капибара-ниндзя мчится с мандарином по лесной башне",
  "Добрый мишка Фредди из ФНАФ ищет золотую пиццу",
  "Зелёный крипер проходит обби и побеждает босса",
  "Хагги Вагги прыгает на батутах в конфетном городе",
  "Кот-кибер стреляет искрами и спасает космическую базу",
];

type ParsedCreatorMeta = Pick<
  GenerateGameRequest,
  "mode" | "themeId" | "customTheme" | "hero" | "goal"
>;

interface PendingCreatorDraft {
  idea?: string;
  meta?: ParsedCreatorMeta | null;
}

interface ThemeHintChip {
  id: string;
  label: string;
  fullIdea: string;
  hero: string;
  goal: string;
}

function ThemeIcon({ name, color }: { name: string; color?: string }) {
  const props = { size: 14, strokeWidth: 2.3, color };
  switch (name) {
    case "Rocket":
      return <Rocket {...props} />;
    case "Trees":
      return <Trees {...props} />;
    case "Compass":
      return <Compass {...props} />;
    case "Search":
      return <Search {...props} />;
    case "Castle":
      return <Castle {...props} />;
    case "Crown":
      return <Crown {...props} />;
    case "Flame":
      return <Flame {...props} />;
    case "Ghost":
      return <Ghost {...props} />;
    case "Star":
      return <Star {...props} />;
    case "Shield":
      return <Shield {...props} />;
    case "Gamepad2":
      return <Gamepad2 {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

function shortenGoalForChip(goal: string): string {
  const trimmed = goal.trim();
  if (trimmed.length <= 30) return trimmed;
  const sliced = trimmed.slice(0, 29);
  const lastSpace = sliced.lastIndexOf(" ");
  const cut = lastSpace >= 14 ? sliced.slice(0, lastSpace) : sliced.slice(0, 27);
  return `${cut}...`;
}

function buildThemeHintChips(theme: ThemeConfig): ThemeHintChip[] {
  return theme.suggestedGoals.slice(0, 4).map((goal, idx) => {
    const hero = theme.suggestedHeroes[idx % theme.suggestedHeroes.length]?.name ?? "Герой";
    return {
      id: `${theme.id}-${idx}`,
      label: `${hero} — ${shortenGoalForChip(goal)}`,
      fullIdea: `${hero}: ${goal}`,
      hero,
      goal,
    };
  });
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
  const [selectedThemeId, setSelectedThemeId] = useState<string | null>(null);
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

        const goToGamePage = () =>
          navigate(`/play/${res.game.id}`, {
            state: { game: res.game, justCreated: true },
          });

        if (prefersReducedMotion()) {
          setGenerating(false);
          goToGamePage();
        } else {
          try {
            sessionStorage.setItem("kg_wipe_in", "1");
          } catch {
            // Ignore storage errors
          }
          playRetroSfx("levelClear", false);
          setWipingOut(true);
          window.setTimeout(goToGamePage, PIXEL_WIPE_IN_MS);
        }
      } catch (err) {
        setGenerating(false);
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
    setSelectedThemeId(null);
    setIdea(chosen.text);
    setParsedMeta(chosen.meta);
    setError(null);
    voice.clearError();
    setVoiceReady(true);
    setDiceRolling(true);
    playRetroSfx("coin", false);
    window.setTimeout(() => setDiceRolling(false), 520);
  };

  const selectedTheme = useMemo(
    () => themes.find((t) => t.id === selectedThemeId) ?? null,
    [themes, selectedThemeId]
  );

  const activeHintChips = useMemo(
    () => (selectedTheme ? buildThemeHintChips(selectedTheme) : []),
    [selectedTheme]
  );

  const barMultipliers = [0.55, 0.85, 1, 0.72, 1, 0.85, 0.55];

  return (
    <div className="gbc-creator">
      {/* Player's profile hero above the microphone */}
      <HeroStage heroId={heroId} state={heroState} />

      {/* Centered Big Round Microphone */}
      <div className="gbc-mic-deck">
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
              <Square size={46} fill="currentColor" />
            ) : (
              <Mic size={56} strokeWidth={2.2} />
            )}
          </button>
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

      {/* Fixed-height subtle status slot to avoid layout shift */}
      <div className="studio-status-slot" aria-live="polite">
        {hasError && errorMessage ? (
          <div className="studio-status-error" role="alert">
            <AlertCircle size={14} color="var(--gbc-danger)" style={{ flexShrink: 0 }} />
            <span>
              {errorMessage}
              {error?.violations && error.violations.length > 0 ? ` — ${error.violations[0]}` : ""}
            </span>
            {error?.retryable && !generating && idea.trim().length >= 3 && (
              <button
                type="button"
                className="studio-retry-btn"
                onClick={() => void launchGeneration(idea)}
              >
                <RefreshCw size={12} />
                <span>Повторить</span>
              </button>
            )}
          </div>
        ) : generating ? (
          <span className="studio-status-hint">Собираю 3 уровня и героев...</span>
        ) : isVoiceBusy ? (
          <span className="studio-status-hint">Слушаю идею...</span>
        ) : voiceReady ? (
          <span className="studio-status-hint" style={{ color: "var(--gbc-accent)" }}>
            Нажми стрелку справа!
          </span>
        ) : null}
      </div>

      {/* Unified Bottom Composer Tray (Variant 3): Dynamic Themes/Hints + Input Row */}
      <div className="studio-composer-tray">
        {themes.length > 0 && (
          <div className="studio-tray-strip" role="region" aria-label="Темы и подсказки для игры">
            {!selectedTheme ? (
              themes.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  disabled={generating || isListening}
                  className="studio-tray-chip"
                  onClick={() => {
                    setSelectedThemeId(theme.id);
                    setError(null);
                    voice.clearError();
                    playRetroSfx("switch", false);
                  }}
                >
                  <ThemeIcon name={theme.icon} color={theme.accentColor} />
                  <span>{theme.title}</span>
                </button>
              ))
            ) : (
              <>
                <button
                  type="button"
                  className="studio-tray-back"
                  aria-label="Все темы"
                  onClick={() => {
                    setSelectedThemeId(null);
                    playRetroSfx("switch", false);
                  }}
                >
                  <ArrowLeft size={14} />
                </button>
                {activeHintChips.map((chip) => {
                  const picked = idea.trim() === chip.fullIdea;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      disabled={generating || isListening}
                      className={`studio-tray-chip ${picked ? "is-picked" : ""}`}
                      onClick={() => {
                        setIdea(chip.fullIdea);
                        setParsedMeta({
                          themeId: selectedTheme.id,
                          hero: chip.hero,
                          goal: chip.goal,
                        });
                        setVoiceReady(true);
                        setError(null);
                        voice.clearError();
                        playRetroSfx("switch", false);
                      }}
                    >
                      <span>{chip.label}</span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        )}

        {/* Input Row: Dice (Left) + Idea Input (Center) + Send Arrow (Right) */}
        <form
          onSubmit={handleSubmit}
          className="studio-input-row"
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
            placeholder="Напиши или надиктуй идею..."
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
            style={{ flex: 1, minHeight: "44px" }}
          />

          <button
            type="submit"
            disabled={generating || wipingOut}
            aria-label="Создать игру"
            className={`clay-btn clay-btn--butter gbc-send-btn ${voiceReady && !generating ? "is-ready" : ""}`}
            style={{ width: "44px", height: "44px", padding: 0, flexShrink: 0 }}
          >
            {generating ? (
              <RefreshCw size={18} className="gbc-spin" />
            ) : (
              <ArrowRight size={20} strokeWidth={2.6} />
            )}
          </button>
        </form>
      </div>

      {generating && !wipingOut && <GameLoadingScreen mode="create" heroId={heroId} />}
      {wipingOut && <PixelWipe phase="in" heroId={heroId} />}
    </div>
  );
}
