import { useCallback, useSyncExternalStore } from "react";

export const DESKTOP_QUERY = "(min-width: 48rem)";

/** False where matchMedia is missing (tests, old browsers), so the phone layout is the default. */
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia(query).matches,
  );
}
