import { z } from "zod";

// Router state can be written by any script on the page, so only a same-origin path is trusted.
const ReturnStateSchema = z.object({ from: z.string().startsWith("/") });

/** Where to go after signing in: the path RequireAuth saved, or home. */
export function returnPath(state: unknown): string {
  const parsed = ReturnStateSchema.safeParse(state);
  if (!parsed.success) return "/";
  // Let the URL parser decide the origin: it reads "/\" as "//" and drops tabs and
  // newlines, so a string check alone would let "/\evil.example" through.
  const origin = window.location.origin;
  const url = new URL(parsed.data.from, origin);
  if (url.origin !== origin) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}
