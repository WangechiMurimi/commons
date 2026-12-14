export type Embed = { provider: string; src: string };

/**
 * The origins embeds load from. public/_headers must list exactly these in
 * `frame-src`; a test keeps the two in step.
 */
export const EMBED_FRAME_ORIGINS = [
  "https://www.youtube-nocookie.com",
  "https://player.vimeo.com",
  "https://open.spotify.com",
  "https://w.soundcloud.com",
] as const;

const YOUTUBE_ID = /^[\w-]{11}$/;
const NUMERIC_ID = /^\d{1,12}$/;
const VIMEO_HASH = /^[0-9a-f]{8,12}$/;
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const SPOTIFY_KINDS = new Set([
  "track",
  "album",
  "playlist",
  "episode",
  "show",
  "artist",
]);
// First path segments on soundcloud.com that are pages, not a user's profile.
const SOUNDCLOUD_PAGES = new Set([
  "discover",
  "feed",
  "you",
  "search",
  "upload",
  "settings",
  "stream",
  "charts",
  "pages",
]);

function youtube(url: URL, segments: string[]): Embed | null {
  const host = url.hostname;
  let id: string | undefined;
  if (host === "youtu.be") id = segments[0];
  else if (["www.youtube.com", "youtube.com", "m.youtube.com"].includes(host)) {
    if (segments[0] === "watch") id = url.searchParams.get("v") ?? undefined;
    else if (segments[0] === "shorts" || segments[0] === "embed")
      id = segments[1];
  }
  if (!id || !YOUTUBE_ID.test(id)) return null;
  return {
    provider: "YouTube",
    src: `https://www.youtube-nocookie.com/embed/${id}`,
  };
}

function vimeo(url: URL, segments: string[]): Embed | null {
  const onPlayer = url.hostname === "player.vimeo.com";
  if (onPlayer && segments[0] !== "video") return null;
  const id = onPlayer ? segments[1] : segments[0];
  // Unlisted videos carry a hash that the player needs: vimeo.com/<id>/<hash>.
  const hash = onPlayer ? url.searchParams.get("h") : segments[1];
  if (!id || !NUMERIC_ID.test(id)) return null;
  if (hash !== null && hash !== undefined && !VIMEO_HASH.test(hash))
    return null;
  const query = hash ? `?h=${hash}` : "";
  return {
    provider: "Vimeo",
    src: `https://player.vimeo.com/video/${id}${query}`,
  };
}

function spotify(segments: string[]): Embed | null {
  // Share links can carry a locale segment such as "intl-de".
  const rest = segments[0]?.startsWith("intl-") ? segments.slice(1) : segments;
  const [kind, id] = rest;
  if (!kind || !id || !SPOTIFY_KINDS.has(kind) || !SPOTIFY_ID.test(id))
    return null;
  return {
    provider: "Spotify",
    src: `https://open.spotify.com/embed/${kind}/${id}`,
  };
}

function soundcloud(segments: string[]): Embed | null {
  const [first] = segments;
  if (segments.length < 2 || !first || SOUNDCLOUD_PAGES.has(first)) return null;
  // The widget takes the canonical track URL, so tracking parameters are dropped.
  const canonical = `https://soundcloud.com/${segments.join("/")}`;
  return {
    provider: "SoundCloud",
    src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(canonical)}`,
  };
}

/**
 * Maps a saved link to its provider's official embed, or null when no allowlisted
 * provider matches. Only https links on exact provider hosts are accepted, and the
 * embed URL is rebuilt from the parsed id, never copied from the saved link.
 */
export function embedFor(link: string): Embed | null {
  if (!URL.canParse(link)) return null;
  const url = new URL(link);
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  switch (url.hostname) {
    case "youtu.be":
    case "youtube.com":
    case "www.youtube.com":
    case "m.youtube.com":
      return youtube(url, segments);
    case "vimeo.com":
    case "www.vimeo.com":
    case "player.vimeo.com":
      return vimeo(url, segments);
    case "open.spotify.com":
      return spotify(segments);
    case "soundcloud.com":
    case "www.soundcloud.com":
      return soundcloud(segments);
    default:
      return null;
  }
}
