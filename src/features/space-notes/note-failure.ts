import { ZodError } from "zod";

/** The repository's own words for why an entry was refused, or null when it just failed. */
export function noteFailureReason(failure: unknown): string | null {
  return failure instanceof ZodError
    ? (failure.issues[0]?.message ?? null)
    : null;
}
