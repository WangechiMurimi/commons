/** How the player is laid out: a wide video, a tall phone video, or a short audio bar. */
export type EmbedShape = "video" | "portrait" | "audio";

export type Embed = { provider: string; src: string; shape: EmbedShape };

/**
 * The origins embeds load from. public/_headers must list exactly these in
 * `frame-src`; a test keeps the two in step.
 */
export const EMBED_FRAME_ORIGINS = [
  "https://www.youtube-nocookie.com",
  "https://www.tiktok.com",
  "https://open.spotify.com",
] as const;

const YOUTUBE_ID = /^[\w-]{11}$/;
const TIKTOK_ID = /^\d{1,20}$/;
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
// Podcasts only: tracks, albums, playlists and artists get a link card.
const SPOTIFY_KINDS = new Set(["episode", "show"]);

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
    shape: "video",
  };
}

// Short links (vm.tiktok.com, vt.tiktok.com) can't be resolved in the browser, so they are
// not matched here and fall back to a link card.
function tiktok(segments: string[]): Embed | null {
  const id =
    segments[1] === "video" && segments[0]?.startsWith("@")
      ? segments[2]
      : segments[0] === "player" && segments[1] === "v1"
        ? segments[2]
        : undefined;
  if (!id || !TIKTOK_ID.test(id)) return null;
  return {
    provider: "TikTok",
    src: `https://www.tiktok.com/player/v1/${id}`,
    shape: "portrait",
  };
}

function spotify(segments: string[]): Embed | null {
  // Share links can carry a locale segment such as "intl-de"; embed links a leading "embed".
  const rest =
    segments[0] === "embed" || segments[0]?.startsWith("intl-")
      ? segments.slice(1)
      : segments;
  const [kind, id] = rest;
  if (!kind || !id || !SPOTIFY_KINDS.has(kind) || !SPOTIFY_ID.test(id))
    return null;
  return {
    provider: "Spotify",
    src: `https://open.spotify.com/embed/${kind}/${id}`,
    shape: "audio",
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
    case "tiktok.com":
    case "www.tiktok.com":
      return tiktok(segments);
    case "open.spotify.com":
      return spotify(segments);
    default:
      return null;
  }
}
