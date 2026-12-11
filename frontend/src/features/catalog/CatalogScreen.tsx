import { useCallback, useEffect, useState } from "react";
import type { CatalogItem, CatalogSort, GameRecord } from "@kids-game/shared";
import { Check, Clock, Globe, RefreshCw, Share2, Sliders, Star } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { CartridgeCover } from "../../components/CartridgeCover.tsx";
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
          : "Не удалось загрузить картриджи."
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      {/* Clean 2-tab switch: Community Feed (Лента) vs My Cartridges (Мои) */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            className={`clay-chip ${tab === "feed" ? "clay-chip--active" : ""}`}
            onClick={() => setTab("feed")}
          >
            <Globe size={14} />
            <span>Лента</span>
          </button>

          <button
            type="button"
            className={`clay-chip ${tab === "mine" ? "clay-chip--active" : ""}`}
            onClick={() => setTab("mine")}
          >
            <span>Мои</span>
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
            aria-label="Обновить список"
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

      {error && (
        <div className="clay-alert clay-alert--error">{error}</div>
      )}

      {/* Community Feed (Лента): 1-tap launch into Play */}
      {!loading && tab === "feed" && (
        items.length === 0 ? (
          <div className="clay-card" style={{ textAlign: "center", padding: "24px" }}>
            <Link to="/create" className="clay-btn clay-btn--butter clay-btn--sm">
              Создать первую игру
            </Link>
          </div>
        ) : (
          <div className="gbc-cart-grid">
            {items.map((item) => (
              <GameCard key={item.id} item={item} />
            ))}
          </div>
        )
      )}

      {/* My Cartridges (Мои): 1-tap Play, Edit, or Publish to Feed */}
      {!loading && tab === "mine" && (
        !user ? (
          <div className="clay-card" style={{ textAlign: "center", padding: "22px", display: "flex", flexDirection: "column", gap: "10px", alignItems: "center" }}>
            <div style={{ fontWeight: 800, fontSize: "14px" }}>Войди, чтобы видеть свои картриджи</div>
            <Link to="/auth" className="clay-btn clay-btn--coral clay-btn--sm">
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
          <div className="gbc-cart-grid">
            {myGames.map((g) => (
              <div key={g.id} className="gbc-cart-card is-mine">
                <Link to={`/play/${g.id}`}>
                  <div className="gbc-cart-ribs">
                    <span
                      style={{
                        fontSize: "9.5px",
                        fontWeight: 800,
                        color: g.status === "published" ? "var(--gbc-mint)" : "var(--gbc-accent)",
                      }}
                    >
                      {g.status === "published" ? "В ленте" : "Черновик"}
                    </span>
                    <span className="gbc-mono" style={{ fontSize: "9.5px", fontWeight: 800, color: "var(--gbc-muted)" }}>
                      v{g.version}
                    </span>
                  </div>

                  <div className="gbc-cover-wrap">
                    <div className="gbc-cover-frame">
                      <CartridgeCover
                        subgenre={g.definition.subgenre}
                        heroSprite={g.definition.hero.sprite}
                        palette={g.definition.palette}
                        accentColor={g.definition.accentColor}
                        title={g.title}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      padding: "7px 8px 4px",
                      fontWeight: 900,
                      fontSize: "12.5px",
                      lineHeight: 1.2,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      textAlign: "center",
                    }}
                  >
                    {g.title}
                  </div>
                </Link>

                <div style={{ display: "flex", gap: "6px", padding: "4px 8px 8px" }}>
                  <Link
                    to={`/editor/${g.id}`}
                    state={{ game: g }}
                    className="clay-btn clay-btn--neutral clay-btn--sm"
                    style={{ flex: 1, padding: "5px 4px", fontSize: "11px" }}
                  >
                    <Sliders size={12} />
                    <span>Править</span>
                  </Link>

                  {g.status !== "published" ? (
                    <TactileButton
                      variant="butter"
                      size="sm"
                      loading={publishingId === g.id}
                      onClick={() => void handlePublish(g.id)}
                      style={{ flex: 1, padding: "5px 4px", fontSize: "11px" }}
                    >
                      <Globe size={12} />
                      <span>Выложить</span>
                    </TactileButton>
                  ) : (
                    <TactileButton
                      variant="mint"
                      size="sm"
                      onClick={() => void handleShare(g)}
                      style={{ flex: 1, padding: "5px 4px", fontSize: "11px" }}
                    >
                      {copiedId === g.id ? <Check size={12} /> : <Share2 size={12} />}
                      <span>{copiedId === g.id ? "Готово" : "Ссылка"}</span>
                    </TactileButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
