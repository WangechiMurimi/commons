// Shared by the save-item Edge Function (Deno) and Vitest (Node), so it uses
// only web-standard APIs.

export const MAX_URL_LENGTH = 2048;
/** The check on `items.source`. */
export const MAX_SOURCE_LENGTH = 100;

const TOO_LONG = "Enter a link of up to 2,048 characters";

export type NormalizedUrl = {
  /** The link to open: tracking parameters, credentials and fragment removed. */
  url: string;
  /** The dedupe key for `items.normalized_url`. Never shown or opened. */
  normalizedUrl: string;
  /** The site the link comes from, such as `youtube.com`. */
  source: string;
};

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "dclid",
  "gbraid",
  "wbraid",
  "msclkid",
  "yclid",
  "twclid",
  "igshid",
  "igsh",
  "mc_cid",
  "mc_eid",
  "_hsenc",
  "_hsmi",
  "mkt_tok",
  "ref_src",
  "ref_url",
]);

// Parameters that are tracking on these sites but may mean something elsewhere.
const SITE_TRACKING_PARAMS: Record<string, string[]> = {
  "youtube.com": ["si", "feature", "pp"],
  "youtu.be": ["si", "feature"],
  "open.spotify.com": ["si", "context"],
  "x.com": ["s", "t"],
  "twitter.com": ["s", "t"],
  "tiktok.com": [
    "_r",
    "_t",
    "is_from_webapp",
    "sender_device",
    "sender_web_id",
  ],
};

const HOST_PREFIXES = /^(www|m|mobile)\./;

function siteOf(hostname: string): string {
  return hostname.replace(HOST_PREFIXES, "");
}

function isTracking(param: string, site: string): boolean {
  return (
    param.startsWith("utm_") ||
    TRACKING_PARAMS.has(param) ||
    (SITE_TRACKING_PARAMS[site]?.includes(param) ?? false)
  );
}

function parseHttpUrl(input: string): URL {
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_URL_LENGTH) {
    throw new Error(TOO_LONG);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Enter a valid link");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only web links (http or https) can be saved");
  }
  return parsed;
}

function clean(parsed: URL): URL {
  const cleaned = new URL(parsed.href);
  const site = siteOf(cleaned.hostname);
  cleaned.username = "";
  cleaned.password = "";
  cleaned.hash = "";
  for (const param of [...cleaned.searchParams.keys()]) {
    if (isTracking(param, site)) cleaned.searchParams.delete(param);
  }
  // URLSearchParams leaves a bare "?" behind once every parameter is gone.
  if (cleaned.searchParams.size === 0) cleaned.search = "";
  return cleaned;
}

// Rewrites links that point at the same content through a different address.
// Returns the canonical site and path, plus the parameters worth keeping.
function canonical(
  site: string,
  url: URL,
): { site: string; path: string; params: URLSearchParams } {
  const params = new URLSearchParams(url.searchParams);
  let path = url.pathname;

  if (site === "youtu.be" || site === "youtube.com") {
    const shortId = site === "youtu.be" ? path.split("/")[1] : undefined;
    const shortsId = path.match(/^\/shorts\/([^/]+)/)?.[1];
    const videoId = shortId || shortsId || params.get("v");
    if (videoId) {
      return {
        site: "youtube.com",
        path: "/watch",
        params: new URLSearchParams({ v: videoId }),
      };
    }
    return { site: "youtube.com", path, params };
  }
  if (site === "twitter.com") return { site: "x.com", path, params };
  if (site === "instagram.com") {
    return { site, path, params: new URLSearchParams() };
  }
  if (site === "open.spotify.com") {
    path = path.replace(/^\/intl-[a-z]{2}(-[a-z]{2})?\//i, "/");
  }
  return { site, path, params };
}

/** Throws an Error with a user-facing message when the input isn't a web link. */
export function normalizeUrl(input: string): NormalizedUrl {
  const cleaned = clean(parseHttpUrl(input));
  const { site, path, params } = canonical(siteOf(cleaned.hostname), cleaned);

  params.sort();
  const trimmedPath = path.length > 1 ? path.replace(/\/+$/, "") : path;
  const query = params.size > 0 ? `?${params.toString()}` : "";
  const port = cleaned.port ? `:${cleaned.port}` : "";

  const result = {
    url: cleaned.href,
    normalizedUrl: `https://${site}${port}${trimmedPath}${query}`,
    source: site,
  };
  // Parsing percent-encodes and punycodes, and the dedupe key may add an "s",
  // so the input check alone doesn't keep within the columns' checks.
  if (
    result.url.length > MAX_URL_LENGTH ||
    result.normalizedUrl.length > MAX_URL_LENGTH
  ) {
    throw new Error(TOO_LONG);
  }
  if (result.source.length > MAX_SOURCE_LENGTH) {
    throw new Error("This link's site name is too long to save");
  }
  return result;
}
