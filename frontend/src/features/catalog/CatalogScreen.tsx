import { useCallback, useEffect, useState } from "react";
import type { CatalogItem, CatalogSort, ThemeConfig } from "@kids-game/shared";
import {
  ArrowRight,
  Clock,
  Flame,
  LayoutGrid,
  PlusSquare,
  RefreshCw,
  Search,
  Shapes,
  Star,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";
import { ThemeIcon } from "../../components/ThemeIcon.tsx";
import { GameCard } from "./GameCard.tsx";

type CatalogViewMode = "showcase" | CatalogSort;

interface ShowcaseData {
  popular: CatalogItem[];
  topRated: CatalogItem[];
  newest: CatalogItem[];
}

const VIEW_TABS: Array<{ id: CatalogViewMode; label: string }> = [
  { id: "showcase", label: "Витрина" },
  { id: "popular", label: "Популярные" },
  { id: "top_rated", label: "Лучшие" },
  { id: "newest", label: "Новые" },
];

function isCatalogSort(value: string | null): value is CatalogSort {
  return value === "newest" || value === "popular" || value === "top_rated";
}

export function CatalogScreen() {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSortParam = searchParams.get("sort");
  const initialThemeParam = searchParams.get("theme") ?? "";
  const initialQueryParam = searchParams.get("q") ?? "";

  const [viewMode, setViewMode] = useState<CatalogViewMode>(() =>
    isCatalogSort(initialSortParam) ? initialSortParam : "showcase"
  );
  const [themeFilter, setThemeFilter] = useState<string>(initialThemeParam);
  const [searchInput, setSearchInput] = useState<string>(initialQueryParam);
  const [debouncedQuery, setDebouncedQuery] = useState<string>(initialQueryParam.trim());

  const [themes, setThemes] = useState<ThemeConfig[]>([]);
  const [showcase, setShowcase] = useState<ShowcaseData>({
    popular: [],
    topRated: [],
    newest: [],
  });
  const [listItems, setListItems] = useState<CatalogItem[]>([]);
  const [listTotal, setListTotal] = useState<number>(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Debounce live search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Sync URL query params
  useEffect(() => {
    const next = new URLSearchParams();
    if (viewMode !== "showcase") next.set("sort", viewMode);
    if (themeFilter) next.set("theme", themeFilter);
    if (debouncedQuery) next.set("q", debouncedQuery);
    setSearchParams(next, { replace: true });
  }, [viewMode, themeFilter, debouncedQuery, setSearchParams]);

  // Load themes for filter chips
  useEffect(() => {
    void apiClient
      .getThemes()
      .then((res) => setThemes(res.themes))
      .catch(() => {
        // Non-blocking theme filter load failure
      });
  }, []);

  const hasActiveFilter = Boolean(debouncedQuery || themeFilter);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (viewMode === "showcase" && !hasActiveFilter) {
        const [popRes, topRes, newRes] = await Promise.all([
          apiClient.getCatalog({ sort: "popular", limit: 6 }),
          apiClient.getCatalog({ sort: "top_rated", limit: 6 }),
          apiClient.getCatalog({ sort: "newest", limit: 6 }),
        ]);
        setShowcase({
          popular: popRes.items,
          topRated: topRes.items,
          newest: newRes.items,
        });
      } else {
        const activeSort: CatalogSort = viewMode === "showcase" ? "newest" : viewMode;
        const res = await apiClient.getCatalog({
          sort: activeSort,
          theme: themeFilter || undefined,
          q: debouncedQuery || undefined,
          limit: 30,
        });
        setListItems(res.items);
        setListTotal(res.total);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Не удалось загрузить витрину игр."
      );
    } finally {
      setLoading(false);
    }
  }, [viewMode, hasActiveFilter, themeFilter, debouncedQuery]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setThemeFilter("");
    setViewMode("showcase");
  };

  const renderShelf = (
    title: string,
    sortKey: CatalogSort,
    icon: React.ReactNode,
    items: CatalogItem[]
  ) => {
    if (items.length === 0) return null;
    return (
      <section style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {icon}
            <h2 style={{ margin: 0, fontSize: "18px" }}>{title}</h2>
          </div>

          <button
            type="button"
            className="kg-btn kg-btn--neutral kg-btn--sm"
            onClick={() => setViewMode(sortKey)}
          >
            <span>Все</span>
            <ArrowRight size={14} />
          </button>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
            gap: "12px",
          }}
        >
          {items.map((item) => (
            <GameCard key={`${sortKey}-${item.id}`} item={item} />
          ))}
        </div>
      </section>
    );
  };

  const showcaseIsEmpty =
    showcase.popular.length === 0 &&
    showcase.topRated.length === 0 &&
    showcase.newest.length === 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Search & Filters Header */}
      <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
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
            <h1 style={{ margin: 0, fontSize: "21px" }}>Каталог игр</h1>
            <div style={{ fontSize: "13px", color: "#64748B" }}>
              Выбирай игры ребят, ставь лайки и делись с друзьями
            </div>
          </div>

          <Link to="/sandbox" className="kg-btn kg-btn--amber kg-btn--sm">
            <Shapes size={16} />
            <span>Демо-игры (3)</span>
          </Link>
        </div>

        {/* Live Search */}
        <div style={{ position: "relative" }}>
          <Search
            size={17}
            color="#64748B"
            style={{
              position: "absolute",
              left: "12px",
              top: "50%",
              transform: "translateY(-50%)",
            }}
          />
          <input
            type="search"
            className="kg-input"
            placeholder="Поиск по названию, герою или автору..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            style={{ paddingLeft: "38px", paddingRight: searchInput ? "38px" : "12px" }}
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
                color: "#64748B",
                padding: "4px",
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* View / Sort Tabs */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {VIEW_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`kg-chip ${viewMode === tab.id ? "kg-chip--active" : ""}`}
              onClick={() => setViewMode(tab.id)}
            >
              {tab.id === "showcase" && <LayoutGrid size={15} color="#4C97FF" />}
              {tab.id === "popular" && <Flame size={15} color="#E54B4B" />}
              {tab.id === "top_rated" && <Star size={15} color="#FFAB19" />}
              {tab.id === "newest" && <Clock size={15} color="#38B764" />}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Theme Filter Chips */}
        {themes.length > 0 && (
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            <button
              type="button"
              className={`kg-chip ${themeFilter === "" ? "kg-chip--active" : ""}`}
              onClick={() => setThemeFilter("")}
              style={{ padding: "5px 10px", fontSize: "12px" }}
            >
              Все темы
            </button>
            {themes.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`kg-chip ${themeFilter === t.id ? "kg-chip--active" : ""}`}
                onClick={() => setThemeFilter(t.id)}
                style={{ padding: "5px 10px", fontSize: "12px" }}
              >
                <ThemeIcon iconName={t.icon} size={14} color={t.accentColor} />
                <span>{t.title}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {loading && (
        <div className="kg-card" style={{ textAlign: "center", color: "#64748B" }}>
          Загружаем подборки игр...
        </div>
      )}

      {error && (
        <div
          className="kg-alert kg-alert--error"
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
            <RefreshCw size={14} />
            <span>Повторить</span>
          </TactileButton>
        </div>
      )}

      {/* Multi-section Showcase */}
      {!loading && !error && viewMode === "showcase" && !hasActiveFilter && (
        <>
          {showcaseIsEmpty ? (
            <div
              className="kg-card"
              style={{
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "10px",
                padding: "24px",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: "17px" }}>
                Витрина пока пустая
              </div>
              <div style={{ fontSize: "13px", color: "#64748B" }}>
                Создай и опубликуй первую игру с ИИ или открой демо-игры в песочнице!
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <Link to="/create" className="kg-btn kg-btn--emerald">
                  <PlusSquare size={17} />
                  <span>Создать игру</span>
                </Link>
                <Link to="/sandbox" className="kg-btn kg-btn--neutral">
                  <Shapes size={17} />
                  <span>Открыть песочницу</span>
                </Link>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              {renderShelf(
                "Популярные",
                "popular",
                <Flame size={20} color="#E54B4B" />,
                showcase.popular
              )}
              {renderShelf(
                "Лучшие",
                "top_rated",
                <Star size={20} color="#FFAB19" />,
                showcase.topRated
              )}
              {renderShelf(
                "Новые",
                "newest",
                <Clock size={20} color="#38B764" />,
                showcase.newest
              )}
            </div>
          )}
        </>
      )}

      {/* Filtered / Sorted Grid */}
      {!loading && !error && (viewMode !== "showcase" || hasActiveFilter) && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              fontSize: "13px",
              fontWeight: 700,
              color: "#64748B",
            }}
          >
            <span>Найдено игр: {listTotal}</span>
            {hasActiveFilter && (
              <button
                type="button"
                className="kg-btn kg-btn--neutral kg-btn--sm"
                onClick={clearFilters}
              >
                Сбросить фильтры
              </button>
            )}
          </div>

          {listItems.length === 0 ? (
            <div
              className="kg-card"
              style={{
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "10px",
                padding: "24px",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: "16px" }}>
                По этому запросу игр не найдено
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <TactileButton variant="blue" size="sm" onClick={clearFilters}>
                  Показать все игры
                </TactileButton>
                <Link to="/create" className="kg-btn kg-btn--emerald kg-btn--sm">
                  Создать такую игру
                </Link>
              </div>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
                gap: "12px",
              }}
            >
              {listItems.map((item) => (
                <GameCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
