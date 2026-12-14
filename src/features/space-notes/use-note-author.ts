import { useSession } from "@/features/auth/use-session";
import type { Session } from "@/features/auth/auth-schema";

const FALLBACK_NAME = "A member";

/** No profile name exists yet, so the writer is the part of their email before the @. */
export function writerName(session: Session | null): string {
  const local = session?.email.split("@")[0]?.trim();
  return local ? local : FALLBACK_NAME;
}

/**
 * Who an entry is credited to: the signed-in writer in a shared space (ADR 0019), nobody in a
 * personal one. Spread into the entry, so a personal space's entry carries no author at all.
 */
export function useNoteAuthor(space: { shared?: boolean } | undefined) {
  const { session } = useSession();
  return space?.shared ? { author: writerName(session) } : {};
}
