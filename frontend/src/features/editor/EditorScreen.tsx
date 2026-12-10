import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Difficulty, GameMode, GameRecord } from "@kids-game/shared";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Play,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { SpriteThumb } from "../../components/SpriteThumb.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { GameEngine } from "../../engine/GameEngine.tsx";

const MODE_LABELS: Record<GameMode, string> = {
  platformer: "Платформер",
  topdown: "Бродилка",
  arcade: "Аркада",
};

const DIFFICULTY_OPTIONS: Array<{ value: Difficulty; label: string }> = [
  { value: "easy", label: "Легко" },
  { value: "normal", label: "Обычно" },
  { value: "hard", label: "Сложно" },
];

export function EditorScreen() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const initialStateGame = (location.state as { game?: GameRecord } | null)?.game ?? null;

  const [game, setGame] = useState<GameRecord | null>(
    initialStateGame && initialStateGame.id === id ? initialStateGame : null
  );
  const [loading, setLoading] = useState(!game);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [hero, setHero] = useState<string>(game?.definition.hero.name ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>(
    game?.definition.difficulty ?? "normal"
  );
  const [goal, setGoal] = useState<string>(game?.definition.goalText ?? "");
  const [instruction, setInstruction] = useState<string>("");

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
  const [publishSuccess, setPublishSuccess] = useState(false);

  const syncFormFromGame = useCallback((record: GameRecord) => {
    setHero(record.definition.hero.name);
    setDifficulty(record.definition.difficulty);
    setGoal(record.definition.goalText);
  }, []);

  const fetchGame = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiClient.getGame(id);
      setGame(res.game);
      syncFormFromGame(res.game);
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError ? err.message : "Не удалось загрузить игру."
      );
    } finally {
      setLoading(false);
    }
  }, [id, syncFormFromGame]);

  useEffect(() => {
    if (!game && id) {
      void fetchGame();
    } else if (game) {
      syncFormFromGame(game);
    }
  }, [game, id, fetchGame, syncFormFromGame]);

  const handleRevise = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!game) return;

    const trimmedInstruction = instruction.trim();
    if (trimmedInstruction.length < 2) {
      setReviseError({
        message: "Напиши хотя бы пару слов, что именно нужно изменить в игре.",
        retryable: false,
      });
      return;
    }

    setRevising(true);
    setReviseError(null);
    setReviseSuccess(null);

    try {
      const res = await apiClient.reviseGame(game.id, {
        hero: hero.trim() || undefined,
        difficulty,
        goal: goal.trim() || undefined,
        instruction: trimmedInstruction,
      });
      setGame(res.game);
      syncFormFromGame(res.game);
      setInstruction("");
      setReviseSuccess(
        res.game.lastChangeSummary ??
          `Игра обновлена до версии v${res.game.version}.`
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
          message: `Не удалось применить правку. Версия v${game.version} сохранена без изменений.`,
          retryable: true,
        });
      }
    } finally {
      setRevising(false);
    }
  };

  const handlePublish = async () => {
    if (!game) return;
    setPublishing(true);
    setPublishError(null);
    setPublishSuccess(false);

    try {
      const res = await apiClient.publishGame(game.id);
      setGame(res.game);
      setPublishSuccess(true);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setPublishError({
          message: err.message,
          violations: err.violations?.map((v) => v.reason),
        });
      } else {
        setPublishError({
          message: "Не удалось опубликовать игру. Попробуй снова.",
        });
      }
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <div className="kg-card" style={{ textAlign: "center", color: "#64748B" }}>
        Загружаем редактор игры...
      </div>
    );
  }

  if (loadError || !game) {
    return (
      <div className="kg-alert kg-alert--error" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <div>{loadError ?? "Игра не найдена."}</div>
        <div style={{ display: "flex", gap: "8px" }}>
          <TactileButton variant="neutral" size="sm" onClick={() => void fetchGame()}>
            <RefreshCw size={15} />
            <span>Повторить</span>
          </TactileButton>
          <Link to="/create" className="kg-btn kg-btn--blue kg-btn--sm">
            Создать новую
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Game Header & Version Info */}
      <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", justifyContent: "space-between", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <SpriteThumb
              spriteId={game.definition.hero.sprite}
              color={game.definition.hero.color}
              size={52}
            />
            <div>
              <h1 style={{ margin: 0, fontSize: "20px" }}>{game.title}</h1>
              <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748B" }}>
                {game.summary}
              </p>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            <span className="kg-badge" style={{ backgroundColor: "#EFF6FF", borderColor: "#4C97FF", color: "#2F75D8" }}>
              v{game.version}
            </span>
            <span className="kg-badge">{MODE_LABELS[game.mode]}</span>
            <span
              className="kg-badge"
              style={{
                backgroundColor: game.status === "published" ? "#ECFDF3" : "#FFFBEB",
                borderColor: game.status === "published" ? "#38B764" : "#FFAB19",
              }}
            >
              {game.status === "published" ? "Опубликована" : "Черновик"}
            </span>
          </div>
        </div>

        {game.lastChangeSummary && (
          <div className="kg-alert kg-alert--info" style={{ fontSize: "13px" }}>
            <strong>Последняя правка (v{game.version}):</strong> {game.lastChangeSummary}
          </div>
        )}
      </section>

      {/* Live 2D Game Test */}
      <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 800, fontSize: "16px" }}>
            <Play size={18} color="#38B764" />
            <span>Тест игры</span>
          </div>
          <Link to={`/play/${game.id}`} className="kg-btn kg-btn--neutral kg-btn--sm">
            <ExternalLink size={15} />
            <span>Отдельный экран</span>
          </Link>
        </div>

        <GameEngine key={`${game.id}-v${game.version}`} game={game.definition} />
      </section>

      {/* AI Revision Form */}
      <section className="kg-scratch-block">
        <header className="kg-scratch-header kg-scratch-header--amber">
          <Sparkles size={19} />
          <div>
            <div style={{ fontSize: "16px" }}>Изменить с ИИ (v{game.version} -&gt; v{game.version + 1})</div>
            <div style={{ fontSize: "12px", opacity: 0.92 }}>
              Опиши правку — текущая версия сохранится при любой ошибке
            </div>
          </div>
        </header>

        <form onSubmit={handleRevise} className="kg-scratch-body">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px" }}>
            <div>
              <label
                htmlFor="revise-hero"
                style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}
              >
                Герой:
              </label>
              <input
                id="revise-hero"
                type="text"
                className="kg-input"
                maxLength={60}
                value={hero}
                onChange={(e) => setHero(e.target.value)}
              />
            </div>

            <div>
              <div style={{ fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}>
                Сложность:
              </div>
              <div style={{ display: "flex", gap: "6px" }}>
                {DIFFICULTY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`kg-chip ${difficulty === opt.value ? "kg-chip--amber-active" : ""}`}
                    onClick={() => setDifficulty(opt.value)}
                    style={{ flex: 1, justifyContent: "center", padding: "8px 6px", fontSize: "13px" }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="revise-goal"
              style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}
            >
              Цель:
            </label>
            <input
              id="revise-goal"
              type="text"
              className="kg-input"
              maxLength={180}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="revise-instruction"
              style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}
            >
              Что изменить?
            </label>
            <textarea
              id="revise-instruction"
              className="kg-textarea"
              rows={2}
              maxLength={280}
              placeholder="Например: сделай героя котом, добавь ещё одну платформу-батут и ускорь врагов"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
            />
          </div>

          {reviseSuccess && (
            <div className="kg-alert kg-alert--success" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <CheckCircle2 size={18} color="#268C48" />
              <span>{reviseSuccess}</span>
            </div>
          )}

          {reviseError && (
            <div className="kg-alert kg-alert--error" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
                <AlertCircle size={18} color="#BE3030" />
                <span>{reviseError.message}</span>
              </div>
              {reviseError.violations && reviseError.violations.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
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
                    onClick={() => void handleRevise()}
                  >
                    <RefreshCw size={15} />
                    <span>Повторить правку</span>
                  </TactileButton>
                </div>
              )}
            </div>
          )}

          <TactileButton type="submit" variant="amber" size="lg" fullWidth loading={revising}>
            <Wand2 size={18} />
            <span>{revising ? "Обновляем игру..." : "Применить правку ИИ"}</span>
          </TactileButton>
        </form>
      </section>

      {/* Publish Section */}
      <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: "16px" }}>Публикация в каталог</div>
            <div style={{ fontSize: "13px", color: "#64748B" }}>
              После проверки безопасности игру смогут запускать и оценивать другие ребята.
            </div>
          </div>

          <TactileButton
            variant="emerald"
            loading={publishing}
            onClick={() => void handlePublish()}
          >
            <Globe size={18} />
            <span>
              {game.status === "published" ? "Обновить публикацию" : "Опубликовать игру"}
            </span>
          </TactileButton>
        </div>

        {publishError && (
          <div className="kg-alert kg-alert--error" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <div style={{ fontWeight: 700 }}>{publishError.message}</div>
            {publishError.violations && publishError.violations.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
                {publishError.violations.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {(publishSuccess || game.status === "published") && (
          <div className="kg-alert kg-alert--success" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
            <span style={{ fontWeight: 700 }}>
              Игра опубликована в общем каталоге!
            </span>
            <div style={{ display: "flex", gap: "8px" }}>
              <Link to={`/play/${game.id}`} className="kg-btn kg-btn--emerald kg-btn--sm">
                Играть
              </Link>
              <Link to="/games" className="kg-btn kg-btn--neutral kg-btn--sm">
                В каталог
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
