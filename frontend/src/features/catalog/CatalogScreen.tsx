import { useCallback, useEffect, useState } from "react";
import type {
  CatalogItem,
  CatalogSort,
  GameRecord,
  ThemeConfig,
} from "@kids-game/shared";
import {
  Check,
  Clock,
  Flame,
  Globe,
  MoreHorizontal,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Share2,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { ConfirmDeleteModal } from "../../components/ConfirmDeleteModal.tsx";
import { LiveCover, definitionToCatalogCover } from "../../components/LiveCover.tsx";
import { useAuth } from "../auth/AuthContext.tsx";
import { FeedShowcase } from "./FeedShowcase.tsx";
import { shareGameLink } from "./shareLink.ts";

type CatalogTab = "feed" | "mine";

function isCatalogSort(value: string | null): value is CatalogSort {
  return value === "newest" || value === "popular" || value === "top_rated";
}

export function CatalogScreen() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get("tab") === "mine" ? "mine" : "feed";
  const initialSort = searchParams.get("sort");

  const [tab, setTab] = useState<CatalogTab>(initialTab);
  const [sort, setSort] = useState<CatalogSort>(() =>
    isCatalogSort(initialSort) ? initialSort : "newest"
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedTheme, setSelectedTheme] = useState<string>("");
  const [themes, setThemes] = useState<ThemeConfig[]>([]);

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [myGames, setMyGames] = useState<GameRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [slideOpenId, setSlideOpenId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<GameRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void apiClient
      .getThemes()
      .then((res) => {
        if (active) setThemes(res.themes);
      })
      .catch(() => {
        // Non-blocking fallback
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (tab === "mine") next.set("tab", "mine");
    if (sort !== "newest") next.set("sort", sort);
    setSearchParams(next, { replace: true });
  }, [tab, sort, setSearchParams]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "feed") {
        const res = await apiClient.getCatalog({
          sort,
          theme: selectedTheme || undefined,
          q: debouncedQuery || undefined,
          limit: 36,
        });
        setItems(res.items);
      } else if (user) {
        const res = await apiClient.getMyGames();
        setMyGames(res.games);
      } else {
        setMyGames([]);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось загрузить игры."
      );
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, selectedTheme, sort, tab, user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePublish = async (gameId: string) => {
    setPublishingId(gameId);
    setError(null);
    try {
      const res = await apiClient.publishGame(gameId);
      setMyGames((prev) => prev.map((g) => (g.id === gameId ? res.game : g)));
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось выложить игру в ленту."
      );
    } finally {
      setPublishingId(null);
    }
  };

  const handleShare = async (game: GameRecord) => {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/play/${game.id}`
        : `/play/${game.id}`;
    const outcome = await shareGameLink({
      title: game.title,
      text: game.summary,
      url,
    });
    if (outcome === "shared" || outcome === "copied") {
      setCopiedId(game.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === game.id ? null : prev)), 2200);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiClient.deleteGame(deleteTarget.id);
      setMyGames((prev) => prev.filter((g) => g.id !== deleteTarget.id));
      setItems((prev) => prev.filter((g) => g.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось удалить игру. Попробуй снова."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      {/* Clean segmented Feed / Mine switch + compact Sort & Refresh */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
        <div className="gbc-segmented">
          <button
            type="button"
            className={`gbc-seg-btn ${tab === "feed" ? "is-active" : ""}`}
            onClick={() => setTab("feed")}
          >
            Лента
          </button>
          <button
            type="button"
            className={`gbc-seg-btn ${tab === "mine" ? "is-active" : ""}`}
            onClick={() => setTab("mine")}
          >
            Мои
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          {tab === "feed" && (
            <>
              <button
                type="button"
                className={`clay-icon-btn ${searchOpen || debouncedQuery || selectedTheme ? "is-active-filter" : ""}`}
                aria-label="Поиск и темы"
                title="Поиск и темы"
                onClick={() => setSearchOpen((prev) => !prev)}
              >
                <Search size={14} />
              </button>

              <button
                type="button"
                className="clay-chip"
                onClick={() =>
                  setSort((prev) =>
                    prev === "newest"
                      ? "popular"
                      : prev === "popular"
                        ? "top_rated"
                        : "newest"
                  )
                }
                title={
                  sort === "newest"
                    ? "Сначала новые"
                    : sort === "popular"
                      ? "По запускам"
                      : "Лучшие по лайкам"
                }
              >
                {sort === "newest" ? (
                  <Clock size={13} />
                ) : sort === "popular" ? (
                  <Flame size={13} />
                ) : (
                  <Star size={13} />
                )}
                <span>
                  {sort === "newest"
                    ? "Новые"
                    : sort === "popular"
                      ? "Популярные"
                      : "Топ"}
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            className="clay-icon-btn"
            aria-label="Обновить"
            onClick={() => void loadData()}
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {tab === "feed" && searchOpen && (
        <div className="gbc-filter-drawer">
          <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
            <input
              type="text"
              className="clay-input"
              placeholder="Найти игру по названию..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Поиск игр"
              style={{ minHeight: "38px", padding: "7px 36px 7px 12px", fontSize: "13px" }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Очистить поиск"
                style={{
                  position: "absolute",
                  right: "8px",
                  background: "transparent",
                  border: "none",
                  color: "var(--gbc-muted)",
                  cursor: "pointer",
                  display: "flex",
                  padding: "4px",
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {themes.length > 0 && (
            <div className="gbc-theme-strip">
              <button
                type="button"
                className={`clay-chip gbc-chip-xs ${selectedTheme === "" ? "clay-chip--active" : ""}`}
                onClick={() => setSelectedTheme("")}
              >
                Все
              </button>
              {themes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`clay-chip gbc-chip-xs ${selectedTheme === t.id ? "clay-chip--active" : ""}`}
                  onClick={() =>
                    setSelectedTheme((prev) => (prev === t.id ? "" : t.id))
                  }
                >
                  {t.title}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {loading && (
        <div className="clay-card" style={{ textAlign: "center", fontWeight: 700, color: "var(--gbc-muted)" }}>
          Загрузка...
        </div>
      )}

      {error && <div className="clay-alert clay-alert--error">{error}</div>}

      {/* Community Feed (Лента): Featured showcase + swipeable strip */}
      {!loading && tab === "feed" && (
        items.length === 0 ? (
          <div className="clay-card" style={{ textAlign: "center", padding: "24px" }}>
            <Link to="/create" className="clay-btn clay-btn--butter clay-btn--sm">
              Создать игру
            </Link>
          </div>
        ) : (
          <FeedShowcase items={items} />
        )
      )}

      {/* My Games (Мои): Variant 5 Slide-menu rows with LiveCover + inline tools */}
      {!loading && tab === "mine" && (
        !user ? (
          <div className="clay-card" style={{ textAlign: "center", padding: "22px", display: "flex", flexDirection: "column", gap: "10px", alignItems: "center" }}>
            <div style={{ fontWeight: 800, fontSize: "14px" }}>Войди, чтобы видеть свои игры</div>
            <Link to="/auth" className="clay-btn clay-btn--butter clay-btn--sm">
              Войти по нику
            </Link>
          </div>
        ) : myGames.length === 0 ? (
          <div className="clay-card" style={{ textAlign: "center", padding: "22px", display: "flex", flexDirection: "column", gap: "10px", alignItems: "center" }}>
            <div style={{ fontWeight: 800, fontSize: "14px" }}>У тебя пока нет игр</div>
            <Link to="/create" className="clay-btn clay-btn--butter clay-btn--sm">
              Создать игру
            </Link>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {myGames.map((g) => {
              const toolsOpen = slideOpenId === g.id;
              return (
                <div
                  key={g.id}
                  className="gbc-my-row"
                  style={{
                    borderColor: g.status === "published" ? "var(--gbc-card-border)" : "var(--gbc-accent)",
                  }}
                >
                  <Link
                    to={`/play/${g.id}`}
                    className="gbc-my-thumb"
                    aria-label={`Играть: ${g.title}`}
                  >
                    <LiveCover
                      cover={definitionToCatalogCover(g.definition)}
                      heroSprite={g.definition.hero.sprite}
                      width={68}
                      height={52}
                      title={g.title}
                    />
                    <span
                      className={`gbc-status-dot ${g.status === "published" ? "is-published" : "is-draft"}`}
                      title={g.status === "published" ? "В ленте" : "Черновик"}
                    />
                  </Link>

                  {toolsOpen ? (
                    <div className="gbc-my-actions">
                      <Link
                        to={`/editor/${g.id}`}
                        state={{ game: g, tab: "edit" }}
                        className="gbc-my-tool"
                        aria-label={`Править ${g.title}`}
                        title="Править"
                      >
                        <Pencil size={16} />
                      </Link>

                      {g.status !== "published" ? (
                        <button
                          type="button"
                          className="gbc-my-tool is-accent"
                          disabled={publishingId === g.id}
                          onClick={() => void handlePublish(g.id)}
                          aria-label={`Выложить ${g.title}`}
                          title="Выложить в ленту"
                        >
                          <Globe size={16} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="gbc-my-tool"
                          onClick={() => void handleShare(g)}
                          aria-label={`Поделиться ${g.title}`}
                          title="Скопировать ссылку"
                        >
                          {copiedId === g.id ? <Check size={16} /> : <Share2 size={16} />}
                        </button>
                      )}

                      <button
                        type="button"
                        className="gbc-my-tool is-trash"
                        aria-label={`Удалить ${g.title}`}
                        title="Удалить"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(g);
                        }}
                      >
                        <Trash2 size={16} />
                      </button>

                      <button
                        type="button"
                        className="gbc-my-close"
                        aria-label="Скрыть кнопки"
                        onClick={() => setSlideOpenId(null)}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <>
                      <Link to={`/play/${g.id}`} className="gbc-my-title-link">
                        <div className="gbc-my-title">{g.title}</div>
                      </Link>

                      <div className="gbc-my-right">
                        <button
                          type="button"
                          className="gbc-my-more"
                          aria-label={`Действия для ${g.title}`}
                          onClick={() => setSlideOpenId(g.id)}
                        >
                          <MoreHorizontal size={16} />
                        </button>
                        <Link
                          to={`/play/${g.id}`}
                          className="gbc-my-play"
                          aria-label={`Играть: ${g.title}`}
                        >
                          <Play size={16} fill="currentColor" />
                        </Link>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.title ?? ""}
        deleting={deleting}
        error={deleteError}
        onCancel={() => {
          if (!deleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
