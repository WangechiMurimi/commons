import { useCallback, useEffect, useState } from "react";
import { z } from "zod";

export const ThemeSchema = z.enum(["light", "dark", "system"]);
export type Theme = z.infer<typeof ThemeSchema>;

export const THEME_STORAGE_KEY = "commons-theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

// localStorage is user-editable and can throw (blocked storage), so treat it as untrusted.
export function readStoredTheme(storage: Storage): Theme {
  try {
    const parsed = ThemeSchema.safeParse(storage.getItem(THEME_STORAGE_KEY));
    return parsed.success ? parsed.data : "system";
  } catch {
    return "system";
  }
}

export function storeTheme(storage: Storage, theme: Theme) {
  try {
    storage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // The choice still applies for this visit; it just won't persist.
  }
}

export function applyTheme(theme: Theme, prefersDark: boolean) {
  const dark = theme === "dark" || (theme === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", dark);
}

function darkQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function"
    ? window.matchMedia(DARK_QUERY)
    : null;
}

/** Applies the stored theme before React renders, so dark-mode users don't see a light flash. */
export function applyStoredTheme() {
  applyTheme(readStoredTheme(localStorage), darkQuery()?.matches ?? false);
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() =>
    readStoredTheme(localStorage),
  );

  useEffect(() => {
    const query = darkQuery();
    const apply = () => applyTheme(theme, query?.matches ?? false);
    apply();
    if (theme !== "system" || !query) return;
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    storeTheme(localStorage, next);
    setThemeState(next);
  }, []);

  return [theme, setTheme] as const;
}
