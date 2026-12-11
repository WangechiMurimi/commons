import { normaliseUrl, previewFromUrl } from "./link-preview";

describe("previewFromUrl", () => {
  it("recognises YouTube watch links and titles them from the video id", () => {
    expect(
      previewFromUrl("https://www.youtube.com/watch?v=slow-design"),
    ).toMatchObject({
      source: "YouTube",
      kind: "video",
      kindLabel: "Video",
      title: "Slow design",
    });
  });

  it.each([
    ["https://youtu.be/abc123", "YouTube", "video"],
    ["https://www.instagram.com/p/xyz/", "Instagram", "visual"],
    ["https://www.tiktok.com/@a/video/1", "TikTok", "video"],
    ["https://open.spotify.com/episode/1", "Podcast", "audio"],
    ["https://my.podcast.fm/show", "Podcast", "audio"],
  ])("guesses source and kind for %s", (url, source, kind) => {
    expect(previewFromUrl(url)).toMatchObject({ source, kind });
  });

  it("falls back to the hostname and an article, titled from the path", () => {
    expect(
      previewFromUrl("https://www.example.com/blog/the-quiet-web.html"),
    ).toMatchObject({
      source: "example.com",
      kind: "article",
      title: "The quiet web",
    });
  });

  it("uses the hostname as the title when the path is empty", () => {
    expect(previewFromUrl("https://example.com")?.title).toBe("example.com");
  });

  it("adds https to a pasted address without a scheme", () => {
    expect(previewFromUrl("example.com/a")?.url).toBe("https://example.com/a");
  });

  it.each(["", "   ", "not a link", "ftp://example.com/file", "localhost"])(
    "returns null for %j",
    (input) => {
      expect(previewFromUrl(input)).toBeNull();
    },
  );
});

describe("normaliseUrl", () => {
  it("trims whitespace", () => {
    expect(normaliseUrl("  https://example.com/a  ")).toBe(
      "https://example.com/a",
    );
  });
});
