import { z } from "zod";

export const ThemeSchema = z.enum(["light", "dark", "system"]);
export type Theme = z.infer<typeof ThemeSchema>;

const STORAGE_KEY = "commons-theme";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

// Storage can throw (blocked cookies, some private modes); the theme then lasts for the session only.
export function readStoredTheme(): Theme {
  try {
    const parsed = ThemeSchema.safeParse(localStorage.getItem(STORAGE_KEY));
    return parsed.success ? parsed.data : "system";
  } catch {
    return "system";
  }
}

export function storeTheme(theme: Theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // See readStoredTheme.
  }
}

export function resolveTheme(
  theme: Theme,
  prefersDark: boolean,
): "light" | "dark" {
  if (theme === "system") return prefersDark ? "dark" : "light";
  return theme;
}

export function applyTheme(theme: Theme) {
  const prefersDark = window.matchMedia(DARK_QUERY).matches;
  document.documentElement.classList.toggle(
    "dark",
    resolveTheme(theme, prefersDark) === "dark",
  );
}
