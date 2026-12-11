import { useCallback, useEffect, useState } from "react";
import type { CatalogItem, CatalogSort, GameRecord } from "@kids-game/shared";
import { Check, Clock, Globe, Pencil, RefreshCw, Share2, Star, Trash2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { CartridgeCover } from "../../components/CartridgeCover.tsx";
import { ConfirmDeleteModal } from "../../components/ConfirmDeleteModal.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { useAuth } from "../auth/AuthContext.tsx";
import { GameCard } from "./GameCard.tsx";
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

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [myGames, setMyGames] = useState<GameRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<GameRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
        const res = await apiClient.getCatalog({ sort, limit: 36 });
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
  }, [tab, sort, user]);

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
            <button
              type="button"
              className="clay-chip"
              onClick={() => setSort((prev) => (prev === "newest" ? "top_rated" : "newest"))}
              title={sort === "newest" ? "Сначала новые" : "Лучшие по лайкам"}
            >
              {sort === "newest" ? <Clock size={13} /> : <Star size={13} />}
              <span>{sort === "newest" ? "Новые" : "Топ"}</span>
            </button>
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

      {loading && (
        <div className="clay-card" style={{ textAlign: "center", fontWeight: 700, color: "var(--gbc-muted)" }}>
          Загрузка...
        </div>
      )}

      {error && <div className="clay-alert clay-alert--error">{error}</div>}

      {/* Community Feed (Лента): Wide Horizontal Rows */}
      {!loading && tab === "feed" && (
        items.length === 0 ? (
          <div className="clay-card" style={{ textAlign: "center", padding: "24px" }}>
            <Link to="/create" className="clay-btn clay-btn--butter clay-btn--sm">
              Создать игру
            </Link>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {items.map((item) => (
              <GameCard key={item.id} item={item} />
            ))}
          </div>
        )
      )}

      {/* My Games (Мои): Wide Horizontal Rows with Play on Cover + Edit / Publish-Share / Delete */}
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
            {myGames.map((g) => (
              <div
                key={g.id}
                className="gbc-wide-card"
                style={{
                  borderColor: g.status === "published" ? "var(--gbc-card-border)" : "var(--gbc-accent)",
                }}
              >
                <Link
                  to={`/play/${g.id}`}
                  style={{ display: "flex", alignItems: "center", gap: "11px", flex: 1, minWidth: 0 }}
                >
                  <div className="gbc-wide-thumb">
                    <CartridgeCover
                      subgenre={g.definition.subgenre}
                      heroSprite={g.definition.hero.sprite}
                      palette={g.definition.palette}
                      accentColor={g.definition.accentColor}
                      title={g.title}
                    />
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 900,
                        fontSize: "14px",
                        lineHeight: 1.2,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {g.title}
                    </div>
                    <div
                      style={{
                        marginTop: "4px",
                        fontSize: "11px",
                        fontWeight: 800,
                        color: g.status === "published" ? "var(--gbc-mint)" : "var(--gbc-accent)",
                      }}
                    >
                      {g.status === "published" ? "В ленте" : "Черновик"}
                    </div>
                  </div>
                </Link>

                <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                  <Link
                    to={`/editor/${g.id}`}
                    state={{ game: g, tab: "edit" }}
                    className="clay-icon-btn"
                    aria-label={`Править ${g.title}`}
                    title="Править"
                  >
                    <Pencil size={15} />
                  </Link>

                  {g.status !== "published" ? (
                    <TactileButton
                      variant="butter"
                      size="sm"
                      loading={publishingId === g.id}
                      onClick={() => void handlePublish(g.id)}
                      aria-label={`Выложить ${g.title}`}
                      title="Выложить в ленту"
                      style={{ width: "38px", padding: 0 }}
                    >
                      <Globe size={15} />
                    </TactileButton>
                  ) : (
                    <TactileButton
                      variant="neutral"
                      size="sm"
                      onClick={() => void handleShare(g)}
                      aria-label={`Поделиться ${g.title}`}
                      title="Скопировать ссылку"
                      style={{ width: "38px", padding: 0 }}
                    >
                      {copiedId === g.id ? <Check size={15} /> : <Share2 size={15} />}
                    </TactileButton>
                  )}

                  <button
                    type="button"
                    className="clay-icon-btn"
                    aria-label={`Удалить ${g.title}`}
                    title="Удалить"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(g);
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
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
