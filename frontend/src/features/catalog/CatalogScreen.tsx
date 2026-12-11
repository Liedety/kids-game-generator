import { useCallback, useEffect, useState } from "react";
import type { CatalogItem, CatalogSort } from "@kids-game/shared";
import { Clock, Flame, Mic, RefreshCw, Search, Star, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";
import { GameCard } from "./GameCard.tsx";

const SORT_TABS: Array<{ id: CatalogSort; label: string }> = [
  { id: "newest", label: "Новые" },
  { id: "popular", label: "Популярные" },
  { id: "top_rated", label: "Лучшие" },
];

function isCatalogSort(value: string | null): value is CatalogSort {
  return value === "newest" || value === "popular" || value === "top_rated";
}

export function CatalogScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSort = searchParams.get("sort");
  const initialQuery = searchParams.get("q") ?? "";

  const [sort, setSort] = useState<CatalogSort>(() =>
    isCatalogSort(initialSort) ? initialSort : "newest"
  );
  const [searchInput, setSearchInput] = useState<string>(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState<string>(initialQuery.trim());

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (sort !== "newest") next.set("sort", sort);
    if (debouncedQuery) next.set("q", debouncedQuery);
    setSearchParams(next, { replace: true });
  }, [sort, debouncedQuery, setSearchParams]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getCatalog({
        sort,
        q: debouncedQuery || undefined,
        limit: 36,
      });
      setItems(res.items);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось загрузить каталог игр."
      );
    } finally {
      setLoading(false);
    }
  }, [sort, debouncedQuery]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          flexWrap: "wrap",
        }}
      >
        <h1 style={{ margin: 0, fontSize: "21px" }}>Игры ребят</h1>
        <Link to="/create" className="clay-btn clay-btn--coral clay-btn--sm">
          <Mic size={14} />
          <span>Создать свою</span>
        </Link>
      </div>

      {/* Sort Pills + Search Well */}
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {SORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`clay-chip ${sort === tab.id ? "clay-chip--active" : ""}`}
              onClick={() => setSort(tab.id)}
            >
              {tab.id === "newest" && <Clock size={14} />}
              {tab.id === "popular" && <Flame size={14} />}
              {tab.id === "top_rated" && <Star size={14} />}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div style={{ position: "relative" }}>
          <Search
            size={16}
            color="var(--clay-muted)"
            style={{
              position: "absolute",
              left: "14px",
              top: "50%",
              transform: "translateY(-50%)",
            }}
          />
          <input
            type="search"
            className="clay-input"
            placeholder="Поиск игр..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            style={{
              paddingLeft: "40px",
              paddingRight: searchInput ? "38px" : "15px",
              borderRadius: "20px",
            }}
            aria-label="Поиск игр"
          />
          {searchInput && (
            <button
              type="button"
              aria-label="Очистить поиск"
              onClick={() => {
                setSearchInput("");
                setDebouncedQuery("");
              }}
              style={{
                position: "absolute",
                right: "10px",
                top: "50%",
                transform: "translateY(-50%)",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                color: "var(--clay-muted)",
                padding: "4px",
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {loading && (
        <div className="clay-card" style={{ textAlign: "center", color: "var(--clay-muted)", fontWeight: 700 }}>
          Загружаем игры...
        </div>
      )}

      {error && (
        <div
          className="clay-alert clay-alert--error"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <span>{error}</span>
          <TactileButton variant="neutral" size="sm" onClick={() => void loadCatalog()}>
            <RefreshCw size={13} />
            <span>Повторить</span>
          </TactileButton>
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div
          className="clay-card"
          style={{
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "12px",
            padding: "24px",
          }}
        >
          <div style={{ fontWeight: 800, fontSize: "16px" }}>
            {debouncedQuery ? "По этому запросу ничего не нашлось" : "Здесь пока пусто"}
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {debouncedQuery && (
              <TactileButton
                variant="sky"
                size="sm"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedQuery("");
                }}
              >
                Показать все
              </TactileButton>
            )}
            <Link to="/create" className="clay-btn clay-btn--coral clay-btn--sm">
              Создать игру
            </Link>
          </div>
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: "12px",
          }}
        >
          {items.map((item) => (
            <GameCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
