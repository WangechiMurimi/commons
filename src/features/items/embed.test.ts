import { EMBED_FRAME_ORIGINS, embedFor } from "./embed";

describe("embedFor", () => {
  it.each([
    [
      "a YouTube watch link",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a plain-http YouTube link, played over https",
      "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a plain-http youtu.be link, played over https",
      "http://youtu.be/dQw4w9WgXcQ",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a YouTube Music link",
      "https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RDAMVM",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a YouTube live link",
      "https://www.youtube.com/live/dQw4w9WgXcQ?si=abc",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a YouTube link with a time in seconds",
      "https://youtu.be/dQw4w9WgXcQ?t=90",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90",
      "video",
    ],
    [
      "a YouTube link with a time ending in s",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90",
      "video",
    ],
    [
      "a YouTube link with a time in minutes and seconds",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90",
      "video",
    ],
    [
      "a YouTube link with a time in hours",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1h2m3s",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=3723",
      "video",
    ],
    [
      "a YouTube embed link with a start",
      "https://www.youtube.com/embed/dQw4w9WgXcQ?start=42",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=42",
      "video",
    ],
    [
      "a YouTube link with a malformed time, which is ignored",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90x",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a YouTube link with a time that injects a parameter, which is ignored",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90%26autoplay%3D1",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a YouTube link with a negative time, which is ignored",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=-5",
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
    [
      "a YouTube short without www",
      "https://youtube.com/shorts/dQw4w9WgXcQ?feature=share",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a youtu.be link with a time in minutes",
      "https://youtu.be/dQw4w9WgXcQ?t=2m",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=120",
      "video",
    ],
    [
      "a YouTube watch link whose id has a dash and underscore",
      "https://www.youtube.com/watch?v=a-b_c1D2e3F",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/a-b_c1D2e3F",
      "video",
    ],
    [
      "a YouTube link carrying autoplay and an origin, which are never copied",
      "https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&origin=https://evil.example",
      "YouTube",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "video",
    ],
    [
      "a Spotify show link without a locale",
      "https://open.spotify.com/show/4rOoJ6Egrf8K2IrywzwOMk",
      "Spotify",
      "https://open.spotify.com/embed/show/4rOoJ6Egrf8K2IrywzwOMk",
      "audio",
    ],
    [
      "a Spotify episode link in the host's upper case",
      "https://OPEN.SPOTIFY.COM/episode/512ojhOuo1ktJprKbVcKyQ",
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
    [
      "a plain-http TikTok link",
      "http://www.tiktok.com/@scout2015/video/6718335390845095173",
    ],
    [
      "a plain-http Spotify link",
      "http://open.spotify.com/episode/512ojhOuo1ktJprKbVcKyQ",
    ],
    [
      "a lookalike YouTube Music host",
      "https://music.youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    ],
    [
      "a YouTube Music page with no video",
      "https://music.youtube.com/browse/x",
    ],
    ["a YouTube live link with a bad id", "https://www.youtube.com/live/abc"],
    [
      "a YouTube Music link with a bad id",
      "https://music.youtube.com/watch?v=dQw4w9WgXcQ%3F",
    ],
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
    // Hosts that merely look like a provider's.
    [
      "a host with the provider's name as a prefix",
      "https://evilyoutube.com/watch?v=dQw4w9WgXcQ",
    ],
    [
      "youtube.com as a subdomain of another site",
      "https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ",
    ],
    [
      "www.youtube.com as a subdomain of another site",
      "https://www.youtube.com.evil.test/watch?v=dQw4w9WgXcQ",
    ],
    [
      "youtu.be as a subdomain of another site",
      "https://youtu.be.evil.test/dQw4w9WgXcQ",
    ],
    [
      "a subdomain no provider uses",
      "https://evil.www.youtube.com/watch?v=dQw4w9WgXcQ",
    ],
    [
      "the player's own host given as the link",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    ],
    [
      "TikTok as a subdomain of another site",
      "https://www.tiktok.com.evil.test/@a/video/6718335390845095173",
    ],
    [
      "a host with TikTok's name as a prefix",
      "https://eviltiktok.com/@a/video/6718335390845095173",
    ],
    [
      "Spotify as a subdomain of another site",
      "https://open.spotify.com.evil.test/episode/512ojhOuo1ktJprKbVcKyQ",
    ],
    [
      "a subdomain of Spotify's host",
      "https://evil.open.spotify.com/episode/512ojhOuo1ktJprKbVcKyQ",
    ],
    [
      "Spotify's marketing host",
      "https://www.spotify.com/episode/512ojhOuo1ktJprKbVcKyQ",
    ],
    // Schemes that are not the web.
    ["an ftp link", "ftp://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    [
      "a javascript: link",
      "javascript:alert(1)//www.youtube.com/watch?v=dQw4w9WgXcQ",
    ],
    [
      "a data: link",
      "data:text/html,<iframe src=https://www.youtube.com/watch?v=dQw4w9WgXcQ>",
    ],
    ["a file: link", "file:///www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["a mailto: link", "mailto:a@youtube.com"],
    ["a ws: link", "ws://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["a scheme-relative link", "//www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["an empty string", ""],
    // Ids of the wrong shape.
    [
      "a YouTube id one character short",
      "https://www.youtube.com/watch?v=dQw4w9WgXc",
    ],
    [
      "a YouTube id one character long",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQx",
    ],
    [
      "a YouTube watch link with an empty id",
      "https://www.youtube.com/watch?v=",
    ],
    ["a YouTube watch link with no id", "https://www.youtube.com/watch"],
    ["a youtu.be link with no id", "https://youtu.be/"],
    ["a youtu.be id with a space", "https://youtu.be/dQw4w9WgX%20Q"],
    ["a YouTube short with a bad id", "https://www.youtube.com/shorts/short"],
    ["a YouTube embed with no id", "https://www.youtube.com/embed/"],
    [
      "a TikTok id of 21 digits",
      "https://www.tiktok.com/@a/video/123456789012345678901",
    ],
    ["a TikTok video with no id", "https://www.tiktok.com/@a/video/"],
    [
      "a TikTok player link with a bad id",
      "https://www.tiktok.com/player/v1/6718x",
    ],
    [
      "a TikTok video path with no handle",
      "https://www.tiktok.com/video/6718335390845095173",
    ],
    [
      "a Spotify id one character short",
      "https://open.spotify.com/episode/512ojhOuo1ktJprKbVcKy",
    ],
    [
      "a Spotify id one character long",
      "https://open.spotify.com/episode/512ojhOuo1ktJprKbVcKyQz",
    ],
    [
      "a Spotify id with punctuation",
      "https://open.spotify.com/episode/512ojhOuo1ktJprKbVcK-_",
    ],
    ["a Spotify link with no id", "https://open.spotify.com/episode/"],
    ["a Spotify embed link with no kind", "https://open.spotify.com/embed"],
    [
      "a Spotify locale with nothing after it",
      "https://open.spotify.com/intl-de",
    ],
    // Allowlisted hosts, but pages that are not a player.
    [
      "a YouTube channel",
      "https://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw",
    ],
    ["a YouTube user page", "https://www.youtube.com/user/someone"],
    [
      "a YouTube playlist",
      "https://www.youtube.com/playlist?list=PLrEnWoR732-BHrPp_Pm8_VleD68f9s14-",
    ],
    [
      "a YouTube results page",
      "https://www.youtube.com/results?search_query=otters",
    ],
    ["the YouTube home page", "https://www.youtube.com/"],
    ["a YouTube Music search", "https://music.youtube.com/search?q=otters"],
    ["a TikTok tag page", "https://www.tiktok.com/tag/otters"],
    [
      "a TikTok sound page",
      "https://www.tiktok.com/music/original-sound-6718335390845095173",
    ],
    ["a TikTok live page", "https://www.tiktok.com/@scout2015/live"],
    ["a Spotify search", "https://open.spotify.com/search/otters"],
    ["a Spotify genre page", "https://open.spotify.com/genre/podcasts-web"],
    ["a Spotify collection page", "https://open.spotify.com/collection/tracks"],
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
