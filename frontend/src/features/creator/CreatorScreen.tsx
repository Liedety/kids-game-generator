import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { ThemeConfig, VoiceParseIdeaResponse } from "@kids-game/shared";
import {
  AlertCircle,
  Flag,
  LogIn,
  Mic,
  RefreshCw,
  Sparkles,
  Square,
  UserCheck,
  Wand2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { ScratchBlock } from "../../components/ScratchBlock.tsx";
import { SpriteThumb } from "../../components/SpriteThumb.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { ThemeIcon } from "../../components/ThemeIcon.tsx";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder.ts";
import { useAuth } from "../auth/AuthContext.tsx";

export function CreatorScreen() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [themes, setThemes] = useState<ThemeConfig[]>([]);
  const [themesLoading, setThemesLoading] = useState(true);
  const [themesError, setThemesError] = useState<string | null>(null);

  const [selectedThemeId, setSelectedThemeId] = useState<string>("");
  const [customTheme, setCustomTheme] = useState<string>("");
  const [hero, setHero] = useState<string>("");
  const [goal, setGoal] = useState<string>("");
  const [freeIdea, setFreeIdea] = useState<string>("");
  const [voiceTranscript, setVoiceTranscript] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<{
    message: string;
    retryable: boolean;
    violations?: string[];
  } | null>(null);

  const loadThemes = useCallback(async () => {
    setThemesLoading(true);
    setThemesError(null);
    try {
      const res = await apiClient.getThemes();
      setThemes(res.themes);
      if (res.themes.length > 0) {
        setSelectedThemeId((prev) => prev || res.themes[0].id);
      }
    } catch (err) {
      setThemesError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось загрузить темы миров."
      );
    } finally {
      setThemesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadThemes();
  }, [loadThemes]);

  const activeTheme = useMemo(
    () => themes.find((t) => t.id === selectedThemeId) ?? themes[0] ?? null,
    [themes, selectedThemeId]
  );

  const handleVoiceParsed = useCallback((parsed: VoiceParseIdeaResponse) => {
    setVoiceTranscript(parsed.transcript);
    if (parsed.themeId) {
      setSelectedThemeId(parsed.themeId);
      setCustomTheme("");
    } else if (parsed.customTheme) {
      setSelectedThemeId("");
      setCustomTheme(parsed.customTheme);
    }
    if (parsed.hero) {
      setHero(parsed.hero);
    }
    if (parsed.goal) {
      setGoal(parsed.goal);
    }
    if (parsed.rawIdea) {
      setFreeIdea(parsed.rawIdea);
    }
  }, []);

  const voice = useVoiceRecorder({
    themes,
    onParsed: handleVoiceParsed,
  });

  const handleGenerate = async (e?: FormEvent) => {
    if (e) e.preventDefault();

    if (!user) {
      navigate("/auth", { state: { from: "/create" } });
      return;
    }

    const payload = {
      themeId: selectedThemeId || undefined,
      customTheme: customTheme.trim() || undefined,
      hero: hero.trim() || undefined,
      goal: goal.trim() || undefined,
      freeIdea: freeIdea.trim() || undefined,
    };

    if (!payload.themeId && !payload.customTheme && !payload.goal && !payload.freeIdea) {
      setGenerateError({
        message: "Выбери мир, цель или опиши свою идею перед созданием игры.",
        retryable: false,
      });
      return;
    }

    setGenerating(true);
    setGenerateError(null);
    try {
      const res = await apiClient.generateGame(payload);
      navigate(`/editor/${res.game.id}`, { state: { game: res.game } });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setGenerateError({
          message: err.message,
          retryable: err.retryable,
          violations: err.violations?.map((v) => v.reason),
        });
      } else {
        setGenerateError({
          message: "ИИ-мастерская не ответила. Нажми «Повторить» — идея сохранена.",
          retryable: true,
        });
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {!user && (
        <div
          className="kg-alert kg-alert--info"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
          }}
        >
          <span style={{ fontWeight: 700 }}>
            Чтобы сохранить и запустить созданную игру, войди по никнейму.
          </span>
          <TactileButton
            variant="blue"
            size="sm"
            onClick={() => navigate("/auth", { state: { from: "/create" } })}
          >
            <LogIn size={16} />
            <span>Войти в 1 клик</span>
          </TactileButton>
        </div>
      )}

      {/* Voice Idea Bar */}
      <section
        className="kg-card"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          backgroundColor: "#FFFBEB",
          borderColor: "#FFAB19",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: "16px" }}>
              Расскажи идею голосом
            </div>
            <div style={{ fontSize: "13px", color: "#64748B" }}>
              Например: «Робот в космосе собирает кристаллы и летит к ракете»
            </div>
          </div>

          {voice.status === "recording" ? (
            <TactileButton variant="coral" onClick={voice.stopRecording}>
              <Square size={17} />
              <span>Остановить запись</span>
            </TactileButton>
          ) : (
            <TactileButton
              variant="amber"
              loading={voice.status === "processing"}
              onClick={() => void voice.startRecording()}
            >
              <Mic size={18} />
              <span>
                {voice.status === "processing" ? "Распознаём..." : "Надиктовать идею"}
              </span>
            </TactileButton>
          )}
        </div>

        {voice.modeLabel && voice.status !== "idle" && (
          <div style={{ fontSize: "12px", fontWeight: 700, color: "#D68800" }}>
            {voice.modeLabel}
          </div>
        )}

        {voiceTranscript && (
          <div className="kg-alert kg-alert--success">
            <strong>Распознано:</strong> {voiceTranscript}
          </div>
        )}

        {voice.error && <div className="kg-alert kg-alert--error">{voice.error}</div>}
      </section>

      <form
        onSubmit={handleGenerate}
        style={{ display: "flex", flexDirection: "column", gap: "14px" }}
      >
        {/* Step 1: World / Theme */}
        <ScratchBlock
          step={1}
          tone="blue"
          title="Мир и атмосфера"
          subtitle="Выбери готовую тему или придумай свой мир"
          icon={<Sparkles size={19} />}
        >
          {themesLoading && (
            <div style={{ fontSize: "14px", color: "#64748B" }}>Загружаем темы...</div>
          )}

          {themesError && (
            <div className="kg-alert kg-alert--error" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
              <span>{themesError}</span>
              <TactileButton variant="neutral" size="sm" onClick={() => void loadThemes()}>
                <RefreshCw size={14} />
                <span>Обновить</span>
              </TactileButton>
            </div>
          )}

          {themes.length > 0 && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                gap: "8px",
              }}
            >
              {themes.map((theme) => {
                const active = selectedThemeId === theme.id && !customTheme.trim();
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className={`kg-chip ${active ? "kg-chip--active" : ""}`}
                    onClick={() => {
                      setSelectedThemeId(theme.id);
                      setCustomTheme("");
                    }}
                    style={{
                      flexDirection: "column",
                      alignItems: "flex-start",
                      gap: "4px",
                      padding: "10px 12px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <ThemeIcon iconName={theme.icon} size={18} color={theme.accentColor} />
                      <span>{theme.title}</span>
                    </div>
                    <span style={{ fontSize: "12px", fontWeight: 500, color: "#64748B" }}>
                      {theme.description}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <label
              htmlFor="custom-theme-input"
              style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}
            >
              Или свой мир:
            </label>
            <input
              id="custom-theme-input"
              type="text"
              className="kg-input"
              placeholder="Например: Подводный город из лего"
              maxLength={80}
              value={customTheme}
              onChange={(e) => {
                setCustomTheme(e.target.value);
                if (e.target.value.trim()) {
                  setSelectedThemeId("");
                }
              }}
            />
          </div>
        </ScratchBlock>

        {/* Step 2: Hero */}
        <ScratchBlock
          step={2}
          tone="amber"
          title="Главный герой"
          subtitle="Выбери персонажа или напиши своего"
          icon={<UserCheck size={19} />}
        >
          {activeTheme && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {activeTheme.suggestedHeroes.map((item) => {
                const active = hero.trim() === item.name;
                return (
                  <button
                    key={item.name}
                    type="button"
                    className={`kg-chip ${active ? "kg-chip--amber-active" : ""}`}
                    onClick={() => setHero(item.name)}
                  >
                    <SpriteThumb spriteId={item.sprite} color={item.color} size={32} />
                    <span>{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <label
              htmlFor="hero-input"
              style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}
            >
              Имя или вид героя:
            </label>
            <input
              id="hero-input"
              type="text"
              className="kg-input"
              placeholder="Например: Храбрый Робот Бип"
              maxLength={60}
              value={hero}
              onChange={(e) => setHero(e.target.value)}
            />
          </div>
        </ScratchBlock>

        {/* Step 3: Goal & Idea */}
        <ScratchBlock
          step={3}
          tone="emerald"
          title="Цель и своя идея"
          subtitle="ИИ сам выберет лучший 2D-режим и построит уровни"
          icon={<Flag size={19} />}
        >
          {activeTheme && (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {activeTheme.suggestedGoals.map((presetGoal) => {
                const active = goal.trim() === presetGoal;
                return (
                  <button
                    key={presetGoal}
                    type="button"
                    className={`kg-chip ${active ? "kg-chip--emerald-active" : ""}`}
                    onClick={() => setGoal(presetGoal)}
                  >
                    <span>{presetGoal}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <label
              htmlFor="goal-input"
              style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}
            >
              Цель игры:
            </label>
            <input
              id="goal-input"
              type="text"
              className="kg-input"
              placeholder="Что нужно сделать для победы?"
              maxLength={180}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="free-idea-input"
              style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}
            >
              Свои пожелания (необязательно):
            </label>
            <textarea
              id="free-idea-input"
              className="kg-textarea"
              rows={3}
              maxLength={320}
              placeholder="Например: добавь пружины, призраков и быстрый второй уровень"
              value={freeIdea}
              onChange={(e) => setFreeIdea(e.target.value)}
            />
          </div>
        </ScratchBlock>

        {/* Generation error with Retry */}
        {generateError && (
          <div
            className="kg-alert kg-alert--error"
            style={{ display: "flex", flexDirection: "column", gap: "10px" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
              <AlertCircle size={18} color="#BE3030" />
              <span>{generateError.message}</span>
            </div>
            {generateError.violations && generateError.violations.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
                {generateError.violations.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            )}
            {generateError.retryable && (
              <div>
                <TactileButton
                  variant="coral"
                  size="sm"
                  loading={generating}
                  onClick={() => void handleGenerate()}
                >
                  <RefreshCw size={15} />
                  <span>Повторить</span>
                </TactileButton>
              </div>
            )}
          </div>
        )}

        <TactileButton
          type="submit"
          variant="emerald"
          size="lg"
          fullWidth
          loading={generating}
        >
          <Wand2 size={20} />
          <span>{generating ? "Собираем уровни и спрайты..." : "Создать игру"}</span>
        </TactileButton>
      </form>
    </div>
  );
}
