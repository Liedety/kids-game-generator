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
  Castle,
  Compass,
  Crown,
  Dices,
  Flame,
  Gamepad2,
  Ghost,
  Maximize2,
  Mic,
  Moon,
  RefreshCw,
  Rocket,
  Search,
  Shield,
  Sparkles,
  Square,
  Star,
  Trees,
  X,
  Zap,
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
import { useProgression } from "../progression/ProgressionContext.tsx";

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

interface CreatorModifier {
  id: string;
  label: string;
  shortName: string;
  snippet: string;
  icon: "Flame" | "Moon" | "Zap" | "Maximize2" | "Crown";
  color: string;
}

const CREATOR_MODIFIERS: readonly CreatorModifier[] = [
  { id: "lava", label: "+ Лава", shortName: "Лава", snippet: "поднимается лава снизу", icon: "Flame", color: "#EF4444" },
  { id: "night", label: "+ Ночь", shortName: "Ночь", snippet: "ночной режим с фонариком", icon: "Moon", color: "#6366F1" },
  { id: "bounce", label: "+ Батуты", shortName: "Батуты", snippet: "супер-батуты", icon: "Zap", color: "#10B981" },
  { id: "giant", label: "+ Гигант", shortName: "Гигант", snippet: "гигантский герой", icon: "Maximize2", color: "#F59E0B" },
  { id: "boss", label: "+ Босс", shortName: "Босс", snippet: "сильный финальный босс", icon: "Crown", color: "#EC4899" },
];

function ModifierIcon({ icon, color }: { icon: CreatorModifier["icon"]; color: string }) {
  const props = { size: 13, strokeWidth: 2.3, color };
  switch (icon) {
    case "Flame":
      return <Flame {...props} />;
    case "Moon":
      return <Moon {...props} />;
    case "Zap":
      return <Zap {...props} />;
    case "Maximize2":
      return <Maximize2 {...props} />;
    case "Crown":
      return <Crown {...props} />;
  }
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
  const { notifyProgressionEvent } = useProgression();
  const navigate = useNavigate();

  const initialDraft = useMemo(() => readPendingDraft(), []);
  const [heroId] = useState<HeroSpriteId>(() => readSelectedHero());
  const [idea, setIdea] = useState<string>(() => initialDraft.idea ?? "");
  const [parsedMeta, setParsedMeta] = useState<ParsedCreatorMeta | null>(
    () => initialDraft.meta ?? null
  );
  const [themes, setThemes] = useState<ThemeConfig[]>([]);
  const [selectedThemeId, setSelectedThemeId] = useState<string | null>(null);
  const [selectedMods, setSelectedMods] = useState<string[]>([]);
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

  const selectedTheme = useMemo(
    () => themes.find((t) => t.id === selectedThemeId) ?? null,
    [themes, selectedThemeId]
  );

  const launchGeneration = useCallback(
    async (textValue: string) => {
      const typed = textValue.trim();
      const modSnippets = CREATOR_MODIFIERS.filter((m) =>
        selectedMods.includes(m.id)
      ).map((m) => m.snippet);

      let composedIdea = "";
      let effectiveMeta: ParsedCreatorMeta | null = parsedMeta ? { ...parsedMeta } : null;

      if (typed.length >= 3) {
        const missingMods = modSnippets.filter(
          (snippet) => !typed.toLowerCase().includes(snippet.toLowerCase())
        );
        composedIdea =
          missingMods.length > 0 ? `${typed}, ${missingMods.join(", ")}` : typed;
        if (selectedTheme) {
          effectiveMeta = { ...(effectiveMeta ?? {}), themeId: selectedTheme.id };
        }
      } else if (selectedTheme) {
        const heroName = selectedTheme.suggestedHeroes[0]?.name ?? "Герой";
        const goalText =
          selectedTheme.suggestedGoals[0] ?? "пройти уровень и победить";
        const baseIdea = `${selectedTheme.title}: ${heroName} — ${goalText}`;
        composedIdea =
          modSnippets.length > 0
            ? `${baseIdea}, ${modSnippets.join(", ")}`
            : baseIdea;
        effectiveMeta = {
          themeId: selectedTheme.id,
          hero: heroName,
          goal: goalText,
        };
      } else {
        setError({
          message: "Скажи, напиши идею или выбери тему.",
          retryable: false,
        });
        return;
      }

      if (!user) {
        try {
          sessionStorage.setItem(
            PENDING_IDEA_KEY,
            JSON.stringify({ idea: composedIdea, meta: effectiveMeta })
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
          ...(effectiveMeta ?? {}),
          freeIdea: composedIdea,
        });
        notifyProgressionEvent(res.progressionEvent);
        try {
          sessionStorage.removeItem(PENDING_IDEA_KEY);
        } catch {
          // Ignore storage errors
        }

        const goToGamePage = () =>
          navigate(`/play/${res.game.id}`, {
            state: { game: res.game, justCreated: true, fromGeneration: true },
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
    [navigate, notifyProgressionEvent, parsedMeta, selectedMods, selectedTheme, user]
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
    setSelectedMods([]);
    setIdea(chosen.text);
    setParsedMeta(chosen.meta);
    setError(null);
    voice.clearError();
    setVoiceReady(true);
    setDiceRolling(true);
    playRetroSfx("coin", false);
    window.setTimeout(() => setDiceRolling(false), 520);
  };

  const activeModNames = CREATOR_MODIFIERS.filter((m) =>
    selectedMods.includes(m.id)
  ).map((m) => m.shortName);
  const sendReady =
    (voiceReady || Boolean(selectedTheme) || selectedMods.length > 0) &&
    (idea.trim().length >= 3 || Boolean(selectedTheme)) &&
    !generating;

  const barMultipliers = [0.55, 0.85, 1, 0.72, 1, 0.85, 0.55];

  return (
    <div className="gbc-creator">
      {/* Variant 1Б: Floating top mini-toast for voice & generation errors */}
      {hasError && errorMessage && (
        <div className="studio-top-toast is-error" role="alert">
          <span className="studio-top-toast-icon" aria-hidden="true">
            {voice.error && !error ? <Mic size={13} /> : <AlertCircle size={13} />}
          </span>
          <span className="studio-top-toast-text">
            {errorMessage}
            {error?.violations && error.violations.length > 0 ? ` — ${error.violations[0]}` : ""}
          </span>
          {error?.retryable && !generating && (idea.trim().length >= 3 || Boolean(selectedTheme)) && (
            <button
              type="button"
              className="studio-top-toast-retry"
              onClick={() => void launchGeneration(idea)}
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
              setError(null);
              voice.clearError();
            }}
          >
            <X size={13} />
          </button>
        </div>
      )}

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
        {generating ? (
          <span className="studio-status-hint">Собираю 3 уровня и героев...</span>
        ) : isVoiceBusy ? (
          <span className="studio-status-hint">Слушаю идею...</span>
        ) : activeModNames.length > 0 ? (
          <span className="studio-status-hint" style={{ color: "var(--gbc-accent)" }}>
            Фишки: {activeModNames.join(", ")} — жми стрелку!
          </span>
        ) : sendReady ? (
          <span className="studio-status-hint" style={{ color: "var(--gbc-accent)" }}>
            Нажми стрелку справа!
          </span>
        ) : null}
      </div>

      {/* Unified Bottom Composer Tray (Variant E1): Locked Theme Pill + Gameplay Modifiers */}
      <div className="studio-composer-tray">
        {themes.length > 0 && (
          <div
            key={selectedThemeId ?? "themes"}
            className="studio-tray-strip is-anim-strip"
            role="region"
            aria-label="Темы и фишки для игры"
          >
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
                    setVoiceReady(true);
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
                  disabled={generating || isListening}
                  className="studio-tray-chip is-theme-on"
                  aria-label={`Убрать тему ${selectedTheme.title}`}
                  onClick={() => {
                    setSelectedThemeId(null);
                    setSelectedMods([]);
                    if (idea.trim().length < 3) setVoiceReady(false);
                    playRetroSfx("switch", false);
                  }}
                >
                  <ThemeIcon name={selectedTheme.icon} color="currentColor" />
                  <span>{selectedTheme.title}</span>
                  <X size={12} strokeWidth={2.8} />
                </button>
                {CREATOR_MODIFIERS.map((mod) => {
                  const isModOn = selectedMods.includes(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      disabled={generating || isListening}
                      className={`studio-tray-chip ${isModOn ? "is-mod-on" : ""}`}
                      onClick={() => {
                        setSelectedMods((prev) =>
                          prev.includes(mod.id)
                            ? prev.filter((item) => item !== mod.id)
                            : [...prev, mod.id]
                        );
                        setVoiceReady(true);
                        setError(null);
                        voice.clearError();
                        playRetroSfx("switch", false);
                      }}
                    >
                      <ModifierIcon
                        icon={mod.icon}
                        color={isModOn ? "var(--gbc-accent)" : mod.color}
                      />
                      <span>{mod.label}</span>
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
            placeholder={
              selectedTheme
                ? `Своя идея (${selectedTheme.title}) или жми стрелку`
                : "Напиши или надиктуй идею..."
            }
            maxLength={320}
            disabled={generating}
            value={idea}
            onChange={(e) => {
              const nextVal = e.target.value;
              setIdea(nextVal);
              setParsedMeta(null);
              voice.cancelRefine();
              if (nextVal.trim().length < 3 && !selectedTheme) {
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
            className={`clay-btn clay-btn--butter gbc-send-btn ${sendReady ? "is-ready" : ""}`}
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

      {generating && <GameLoadingScreen mode="create" heroId={heroId} />}
      {wipingOut && <PixelWipe phase="in" heroId={heroId} />}
    </div>
  );
}
