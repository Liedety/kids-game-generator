import { useCallback, useEffect, useState } from "react";
import type { CatalogItem, CatalogSort, GameMode, ThemeConfig } from "@kids-game/shared";
import { Flame, Heart, Play, PlusSquare, Search, Shapes, Star } from "lucide-react";
import { Link } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { SpriteThumb } from "../../components/SpriteThumb.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";

const MODE_LABELS: Record<GameMode, string> = {
  platformer: "Платформер",
  topdown: "Бродилка",
  arcade: "Аркада",
};

const SORT_TABS: Array<{ id: CatalogSort; label: string }> = [
  { id: "newest", label: "Новые" },
  { id: "popular", label: "Популярные" },
  { id: "top_rated", label: "Лучшие" },
];

export function CatalogScreen() {
  const [sort, setSort] = useState<CatalogSort>("newest");
  const [themeFilter, setThemeFilter] = useState<string>("");
  const [query, setQuery] = useState<string>("");
  const [themes, setThemes] = useState<ThemeConfig[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiClient
      .getThemes()
      .then((res) => setThemes(res.themes))
      .catch(() => {
        // Ignore theme filter load failure
      });
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getCatalog({
        sort,
        theme: themeFilter || undefined,
        q: query.trim() || undefined,
      });
      setItems(res.items);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Не удалось загрузить каталог игр."
      );
    } finally {
      setLoading(false);
    }
  }, [sort, themeFilter, query]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
          <h1 style={{ margin: 0, fontSize: "20px" }}>Витрина игр</h1>
          <Link to="/sandbox" className="kg-btn kg-btn--amber kg-btn--sm">
            <Shapes size={16} />
            <span>Демо-игры (3)</span>
          </Link>
        </div>

        {/* Sort Tabs */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {SORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`kg-chip ${sort === tab.id ? "kg-chip--active" : ""}`}
              onClick={() => setSort(tab.id)}
            >
              {tab.id === "popular" ? (
                <Flame size={15} color="#E54B4B" />
              ) : tab.id === "top_rated" ? (
                <Star size={15} color="#FFAB19" />
              ) : null}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Search */}
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <div style={{ position: "relative", flex: 1 }}>
            <Search
              size={17}
              color="#64748B"
              style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }}
            />
            <input
              type="search"
              className="kg-input"
              placeholder="Поиск по названию или идее..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ paddingLeft: "38px" }}
              aria-label="Поиск игр"
            />
          </div>
        </div>

        {/* Theme filter */}
        {themes.length > 0 && (
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            <button
              type="button"
              className={`kg-chip ${themeFilter === "" ? "kg-chip--active" : ""}`}
              onClick={() => setThemeFilter("")}
              style={{ padding: "5px 10px", fontSize: "12px" }}
            >
              Все миры
            </button>
            {themes.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`kg-chip ${themeFilter === t.id ? "kg-chip--active" : ""}`}
                onClick={() => setThemeFilter(t.id)}
                style={{ padding: "5px 10px", fontSize: "12px" }}
              >
                {t.title}
              </button>
            ))}
          </div>
        )}
      </section>

      {loading && (
        <div className="kg-card" style={{ textAlign: "center", color: "#64748B" }}>
          Загружаем игры...
        </div>
      )}

      {error && (
        <div className="kg-alert kg-alert--error" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
          <span>{error}</span>
          <TactileButton variant="neutral" size="sm" onClick={() => void loadCatalog()}>
            Повторить
          </TactileButton>
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="kg-card" style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", padding: "24px" }}>
          <div style={{ fontWeight: 700, fontSize: "16px" }}>
            Пока в каталоге нет опубликованных игр по этому фильтру.
          </div>
          <div style={{ fontSize: "13px", color: "#64748B" }}>
            Создай свою первую игру с ИИ или попробуй готовые демо-игры в песочнице!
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
      )}

      {!loading && items.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
            gap: "12px",
          }}
        >
          {items.map((item) => (
            <article
              key={item.id}
              className="kg-card"
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                <div
                  style={{
                    backgroundColor: item.palette.sky,
                    border: "2px solid #D8E1EC",
                    borderRadius: "14px",
                    padding: "6px",
                  }}
                >
                  <SpriteThumb
                    spriteId={item.heroSprite}
                    color={item.heroColor}
                    size={48}
                  />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "4px" }}>
                    <span className="kg-badge">{MODE_LABELS[item.mode]}</span>
                    <span className="kg-badge">v{item.version}</span>
                  </div>
                  <h2 style={{ margin: 0, fontSize: "16px" }}>{item.title}</h2>
                  <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748B" }}>
                    {item.summary}
                  </p>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13px", color: "#64748B", fontWeight: 700 }}>
                  <span>{item.authorNickname}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Play size={13} />
                    {item.playsCount}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Heart size={13} color="#E54B4B" />
                    {item.likesCount}
                  </span>
                </div>

                <Link to={`/play/${item.id}`} className="kg-btn kg-btn--blue kg-btn--sm">
                  <Play size={14} />
                  <span>Играть</span>
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
