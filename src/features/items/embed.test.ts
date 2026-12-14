import { EMBED_FRAME_ORIGINS, embedFor } from "./embed";

describe("embedFor", () => {
  it.each([
    [
      "a YouTube watch link",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    ],
    [
      "a mobile YouTube link",
      "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    ],
    [
      "a youtu.be link",
      "https://youtu.be/dQw4w9WgXcQ?si=abc",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    ],
    [
      "a YouTube short",
      "https://www.youtube.com/shorts/dQw4w9WgXcQ",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    ],
    [
      "a Vimeo link",
      "https://vimeo.com/76979871",
      "Vimeo",
      "https://player.vimeo.com/video/76979871",
    ],
    [
      "an unlisted Vimeo link, keeping its hash",
      "https://vimeo.com/76979871/abcdef0123",
      "Vimeo",
      "https://player.vimeo.com/video/76979871?h=abcdef0123",
    ],
    [
      "a Vimeo player link with a hash",
      "https://player.vimeo.com/video/76979871?h=abcdef0123",
      "Vimeo",
      "https://player.vimeo.com/video/76979871?h=abcdef0123",
    ],
    [
      "a Spotify track",
      "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=x",
      "Spotify",
      "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC",
    ],
    [
      "a Spotify episode with a locale prefix",
      "https://open.spotify.com/intl-de/episode/512ojhOuo1ktJprKbVcKyQ",
      "Spotify",
      "https://open.spotify.com/embed/episode/512ojhOuo1ktJprKbVcKyQ",
    ],
    [
      "a SoundCloud track",
      "https://soundcloud.com/forss/flickermood?utm_source=x",
      "SoundCloud",
      `https://w.soundcloud.com/player/?url=${encodeURIComponent("https://soundcloud.com/forss/flickermood")}`,
    ],
  ])("maps %s", (_, url, provider, src) => {
    expect(embedFor(url)).toEqual({ provider, src });
  });

  it.each([
    ["an unlisted site", "https://example.com/watch?v=dQw4w9WgXcQ"],
    [
      "a lookalike host",
      "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    ],
    [
      "a host that only ends the same",
      "https://notyoutube.com/watch?v=dQw4w9WgXcQ",
    ],
    ["a plain-http link", "http://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    [
      "a link with credentials",
      "https://user:pw@www.youtube.com/watch?v=dQw4w9WgXcQ",
    ],
    ["a YouTube page with no video", "https://www.youtube.com/@channel"],
    [
      "a YouTube id with odd characters",
      "https://www.youtube.com/watch?v=abc%22%3E%3Cx",
    ],
    [
      "a Vimeo link with a malformed hash",
      "https://vimeo.com/76979871/not-a-hash",
    ],
    ["a Vimeo page with no id", "https://vimeo.com/channels/staffpicks"],
    ["a Spotify user page", "https://open.spotify.com/user/someone"],
    ["a SoundCloud profile", "https://soundcloud.com/forss"],
    ["a SoundCloud discover page", "https://soundcloud.com/discover/sets"],
    ["text that is not a URL", "not a url"],
  ])("gives no embed for %s", (_, url) => {
    expect(embedFor(url)).toBeNull();
  });
});

describe("EMBED_FRAME_ORIGINS", () => {
  it("lists the origin of every embed this maps to, and nothing else", () => {
    expect([...EMBED_FRAME_ORIGINS].sort()).toEqual([
      "https://open.spotify.com",
      "https://player.vimeo.com",
      "https://w.soundcloud.com",
      "https://www.youtube-nocookie.com",
    ]);
  });
});
