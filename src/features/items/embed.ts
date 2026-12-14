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

const YOUTUBE_HOSTS = new Set([
  "youtu.be",
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);
// "90", "90s", "1m30s" or "1h2m3s"; anything else is dropped rather than guessed at.
const YOUTUBE_TIME = /^(?:(\d{1,5})h)?(?:(\d{1,5})m)?(?:(\d{1,6})s?)?$/;

function startSeconds(url: URL): number | null {
  const value = url.searchParams.get("t") ?? url.searchParams.get("start");
  const match = value ? YOUTUBE_TIME.exec(value) : null;
  if (!match) return null;
  const [, h = "0", m = "0", sec = "0"] = match;
  const total = Number(h) * 3600 + Number(m) * 60 + Number(sec);
  return total > 0 ? total : null;
}

function youtube(url: URL, segments: string[]): Embed | null {
  let id: string | undefined;
  if (url.hostname === "youtu.be") id = segments[0];
  else if (segments[0] === "watch") id = url.searchParams.get("v") ?? undefined;
  else if (["shorts", "embed", "live"].includes(segments[0] ?? ""))
    id = segments[1];
  if (!id || !YOUTUBE_ID.test(id)) return null;
  const start = startSeconds(url);
  return {
    provider: "YouTube",
    src: `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ""}`,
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
 * provider matches. Only links on exact provider hosts are accepted, over https (or
 * http for YouTube), and the embed URL is rebuilt on https from the parsed id and
 * start time, never copied from the saved link.
 */
export function embedFor(link: string): Embed | null {
  if (!URL.canParse(link)) return null;
  const url = new URL(link);
  if (url.username || url.password) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  // Old YouTube shares are often plain http; the embed is rebuilt on https regardless.
  if (YOUTUBE_HOSTS.has(url.hostname))
    return url.protocol === "https:" || url.protocol === "http:"
      ? youtube(url, segments)
      : null;
  if (url.protocol !== "https:") return null;
  switch (url.hostname) {
    case "tiktok.com":
    case "www.tiktok.com":
      return tiktok(segments);
    case "open.spotify.com":
      return spotify(segments);
    default:
      return null;
  }
}
