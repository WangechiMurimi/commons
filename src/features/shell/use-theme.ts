import { useCallback, useEffect, useState } from "react";
import {
  applyTheme,
  DARK_QUERY,
  readStoredTheme,
  storeTheme,
  type Theme,
} from "./theme";

export function useTheme() {
  const [theme, setThemeState] = useState(readStoredTheme);

  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    // Follow the OS while on System, so switching the OS theme updates the open app.
    const query = window.matchMedia(DARK_QUERY);
    const onChange = () => applyTheme("system");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    storeTheme(next);
    setThemeState(next);
  }, []);

  return { theme, setTheme };
}
