const FALLBACK_NAME = "A member";

/**
 * The name an entry is credited to. Other members read it in the header, and nothing else in
 * the app shows them a writer's email, so a missing name is "A member", never part of an email.
 */
export function writerName(name?: string | null): string {
  return name?.trim() || FALLBACK_NAME;
}

/**
 * Who an entry is credited to: the writer in a shared space (ADR 0019), nobody in a personal
 * one. Spread into the entry, so a personal space's entry carries no author at all.
 * The session has no display name yet; it comes from the member's profile (#117) later.
 */
export function useNoteAuthor(space: { shared?: boolean } | undefined) {
  return space?.shared ? { author: writerName() } : {};
}
