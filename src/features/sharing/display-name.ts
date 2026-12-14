/** A name to show for someone whose profile has none. */
export function nameOrFallback(name: string, fallback: string) {
  return name.trim() || fallback;
}
