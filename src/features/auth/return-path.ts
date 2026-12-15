import { z } from "zod";

const PathSchema = z.string().startsWith("/");

// Router state can be written by any script on the page, so only a same-origin path is trusted.
const ReturnStateSchema = z.object({ from: z.unknown() });

/**
 * The path, query and hash of `path` if it stays on `origin`, otherwise "/".
 * Guards every place a return path is followed, so it can't become an open redirect.
 */
export function sameOriginPath(path: unknown, origin: string): string {
  const parsed = PathSchema.safeParse(path);
  if (!parsed.success) return "/";
  // Let the URL parser decide the origin: it reads "/\" as "//" and drops tabs and
  // newlines, so a string check alone would let "/\evil.example" through.
  let url: URL;
  try {
    url = new URL(parsed.data, origin);
  } catch {
    // RequireAuth saves the pathname as-is, and some (such as "//[x") aren't valid
    // URLs; throwing here would leave the user on the sign-in page.
    return "/";
  }
  if (url.origin !== origin) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Where to go after signing in: the path RequireAuth saved, or home. */
export function returnPath(state: unknown): string {
  const parsed = ReturnStateSchema.safeParse(state);
  if (!parsed.success) return "/";
  return sameOriginPath(parsed.data.from, window.location.origin);
}
