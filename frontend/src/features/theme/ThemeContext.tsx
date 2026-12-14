import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ColorTheme = "dark" | "light";

const STORAGE_KEY = "kg_color_theme";
const LEGACY_COLORBLIND_KEY = "kg_colorblind_mode";

interface ThemeContextValue {
  theme: ColorTheme;
  setTheme: (theme: ColorTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Reads stored color theme safely; defaults to light Palette C studio theme. */
function readStoredTheme(): ColorTheme {
  try {
    if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
      return "light";
    }
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

/** Applies active theme attribute and updates browser theme-color meta. */
function applyDocumentTheme(theme: ColorTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  delete document.documentElement.dataset.colorblind;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", theme === "dark" ? "#111520" : "#FAF9F6");
  }
}

/** Provides persisted dark/light color theme state to the application. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ColorTheme>(readStoredTheme);

  useEffect(() => {
    applyDocumentTheme(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
      window.localStorage.removeItem(LEGACY_COLORBLIND_KEY);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [theme]);

  const setTheme = useCallback((next: ColorTheme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === "light" ? "dark" : "light"));
  }, []);

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Returns current color theme and helpers to update or toggle it. */
export function useColorTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useColorTheme must be used inside ThemeProvider");
  }
  return ctx;
}
