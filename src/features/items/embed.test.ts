import { EMBED_FRAME_ORIGINS, embedFor } from "./embed";

describe("embedFor", () => {
  it.each([
    [
      "a YouTube watch link",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a mobile YouTube link",
      "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a youtu.be link",
      "https://youtu.be/dQw4w9WgXcQ?si=abc",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a YouTube short",
      "https://www.youtube.com/shorts/dQw4w9WgXcQ",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a TikTok video",
      "https://www.tiktok.com/@scout2015/video/6718335390845095173?lang=en",
      "TikTok",
      "https://www.tiktok.com/player/v1/6718335390845095173",
      "portrait",
    ],
    [
      "a TikTok link without www",
      "https://tiktok.com/@scout2015/video/6718335390845095173",
      "TikTok",
      "https://www.tiktok.com/player/v1/6718335390845095173",
      "portrait",
    ],
    [
      "a TikTok player link",
      "https://www.tiktok.com/player/v1/6718335390845095173?music_info=1",
      "TikTok",
      "https://www.tiktok.com/player/v1/6718335390845095173",
      "portrait",
    ],
    [
      "a Spotify episode",
      "https://open.spotify.com/episode/512ojhOuo1ktJprKbVcKyQ?si=x",
      "Spotify",
      "https://open.spotify.com/embed/episode/512ojhOuo1ktJprKbVcKyQ",
      "audio",
    ],
    [
      "a Spotify show with a locale prefix",
      "https://open.spotify.com/intl-de/show/4rOoJ6Egrf8K2IrywzwOMk",
      "Spotify",
      "https://open.spotify.com/embed/show/4rOoJ6Egrf8K2IrywzwOMk",
      "audio",
    ],
    [
      "a Spotify embed link",
      "https://open.spotify.com/embed/episode/512ojhOuo1ktJprKbVcKyQ",
      "Spotify",
      "https://open.spotify.com/embed/episode/512ojhOuo1ktJprKbVcKyQ",
      "audio",
    ],
  ])("maps %s", (_, url, provider, src, shape) => {
    expect(embedFor(url)).toEqual({ provider, src, shape });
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
    ["a TikTok profile", "https://www.tiktok.com/@scout2015"],
    [
      "a TikTok id that is not a number",
      "https://www.tiktok.com/@scout2015/video/abc123",
    ],
    ["a TikTok short link (vm)", "https://vm.tiktok.com/ZMabc123/"],
    ["a TikTok short link (vt)", "https://vt.tiktok.com/ZSabc123/"],
    [
      "a Spotify track",
      "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
    ],
    [
      "a Spotify album",
      "https://open.spotify.com/album/4uLU6hMCjMI75M1A2tKUQC",
    ],
    [
      "a Spotify playlist",
      "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
    ],
    [
      "a Spotify artist",
      "https://open.spotify.com/artist/4uLU6hMCjMI75M1A2tKUQC",
    ],
    [
      "a Spotify track embed",
      "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC",
    ],
    ["a Spotify user page", "https://open.spotify.com/user/someone"],
    [
      "a Spotify id of the wrong length",
      "https://open.spotify.com/episode/abc",
    ],
    // Instagram and Threads wait for the server oEmbed service (#33): Meta documents no iframe URL.
    ["an Instagram post", "https://www.instagram.com/p/CzAbCdEfGhI/"],
    ["an Instagram reel", "https://www.instagram.com/reel/CzAbCdEfGhI/"],
    ["an Instagram profile", "https://www.instagram.com/someone"],
    ["a Vimeo video", "https://vimeo.com/76979871"],
    ["a SoundCloud track", "https://soundcloud.com/forss/flickermood"],
    ["text that is not a URL", "not a url"],
  ])("gives no embed for %s", (_, url) => {
    expect(embedFor(url)).toBeNull();
  });
});

describe("EMBED_FRAME_ORIGINS", () => {
  it("lists the origin of every embed this maps to, and nothing else", () => {
    expect([...EMBED_FRAME_ORIGINS].sort()).toEqual([
      "https://open.spotify.com",
      "https://www.tiktok.com",
      "https://www.youtube-nocookie.com",
    ]);
  });
});
