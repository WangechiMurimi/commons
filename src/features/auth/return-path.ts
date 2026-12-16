import { z } from "zod";

const PathSchema = z.string().startsWith("/");

const ReturnStateSchema = z.object({ from: z.unknown() });

/**
 * The path, query and hash of `path` if it stays on `origin`, otherwise "/".
 * Guards every place a return path is followed, so it can't become an open redirect.
 * Router state can be written by any script on the page, so only a same-origin path
 * is trusted.
 */
export function sameOriginPath(path: unknown, origin: string): string {
  const parsed = PathSchema.safeParse(path);
  if (!parsed.success) return "/";
  // Let the URL parser decide the origin: it reads "/\" as "//" and drops tabs and
  // newlines, so a string check alone would let "/\evil.example" through.
  const url = parseOn(parsed.data, origin);
  if (url?.origin !== origin) return "/";
  const out = `${url.pathname}${url.search}${url.hash}`;
  // Removing dot segments can leave "//host" (from "/.//host"), which leaves the
  // origin when it is followed. Check the result the way callers will read it.
  return parseOn(out, origin)?.origin === origin ? out : "/";
}

/**
 * RequireAuth saves the pathname as-is, and some (such as "//[x") aren't valid
 * URLs; null rather than a throw, which would leave the user on the sign-in page.
 */
function parseOn(path: string, origin: string): URL | null {
  try {
    return new URL(path, origin);
  } catch {
    return null;
  }
}

/** Where to go after signing in: the path RequireAuth saved, or home. */
export function returnPath(state: unknown): string {
  const parsed = ReturnStateSchema.safeParse(state);
  if (!parsed.success) return "/";
  return sameOriginPath(parsed.data.from, window.location.origin);
}
