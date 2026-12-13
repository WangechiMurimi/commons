import { describe, expect, it } from "vitest";
import { normalizeUrl } from "./normalize-url.ts";

describe("normalizeUrl", () => {
  it("drops tracking parameters and the fragment from the stored URL", () => {
    const result = normalizeUrl(
      "https://example.com/article?id=7&utm_source=x&utm_medium=social&fbclid=abc&gclid=def#comments",
    );
    expect(result.url).toBe("https://example.com/article?id=7");
  });

  it("keeps parameters that identify the content", () => {
    expect(normalizeUrl("https://example.com/search?q=cats&page=2").url).toBe(
      "https://example.com/search?q=cats&page=2",
    );
  });

  it("drops credentials from the stored URL", () => {
    expect(normalizeUrl("https://user:secret@example.com/a").url).toBe(
      "https://example.com/a",
    );
  });

  it("trims surrounding whitespace", () => {
    expect(normalizeUrl("  https://example.com/a  ").url).toBe(
      "https://example.com/a",
    );
  });

  it("names the source by its host without www or mobile prefixes", () => {
    expect(normalizeUrl("https://www.example.com/a").source).toBe(
      "example.com",
    );
    expect(normalizeUrl("https://m.facebook.com/post/1").source).toBe(
      "facebook.com",
    );
  });

  it.each([
    ["ftp://example.com/file"],
    ["javascript:alert(1)"],
    ["not a url"],
    [""],
    [`https://example.com/${"a".repeat(2050)}`],
  ])("rejects %s", (input) => {
    expect(() => normalizeUrl(input)).toThrow();
  });

  describe("dedupe key", () => {
    const key = (input: string) => normalizeUrl(input).normalizedUrl;

    it.each([
      ["http://example.com/a", "https://example.com/a"],
      ["https://www.example.com/a", "https://example.com/a"],
      ["https://EXAMPLE.com/a", "https://example.com/a"],
      ["https://example.com:443/a", "https://example.com/a"],
      ["https://example.com/a/", "https://example.com/a"],
      ["https://example.com/a?b=2&a=1", "https://example.com/a?a=1&b=2"],
      ["https://example.com/a?", "https://example.com/a"],
      ["https://m.example.com/a", "https://example.com/a"],
    ])("treats %s as %s", (input, expected) => {
      expect(key(input)).toBe(expected);
    });

    it("keeps the root path", () => {
      expect(key("https://example.com/")).toBe("https://example.com/");
    });

    it.each([
      ["https://youtu.be/abc123?si=share&t=42"],
      ["https://www.youtube.com/watch?v=abc123&feature=share&pp=xyz"],
      ["https://m.youtube.com/watch?v=abc123&list=PL1"],
      ["https://youtube.com/shorts/abc123?si=share"],
    ])("maps YouTube link %s to one video", (input) => {
      expect(key(input)).toBe("https://youtube.com/watch?v=abc123");
    });

    it("maps twitter.com to x.com and drops share parameters", () => {
      expect(key("https://twitter.com/user/status/1?s=20&t=abc")).toBe(
        "https://x.com/user/status/1",
      );
    });

    it("drops Instagram's share parameters", () => {
      expect(key("https://www.instagram.com/reel/Cx1/?igsh=abc")).toBe(
        "https://instagram.com/reel/Cx1",
      );
    });

    it("drops Spotify's locale segment and share id", () => {
      expect(key("https://open.spotify.com/intl-de/track/9x?si=abc")).toBe(
        "https://open.spotify.com/track/9x",
      );
    });

    it("drops TikTok's share parameters", () => {
      expect(
        key(
          "https://www.tiktok.com/@cat/video/1?_r=1&_t=8x&is_from_webapp=1&sender_device=pc",
        ),
      ).toBe("https://tiktok.com/@cat/video/1");
    });
  });

  describe("database limits", () => {
    it("rejects a link that cleaning makes longer than 2,048 characters", () => {
      // Each "é" is percent-encoded to six characters.
      expect(() => normalizeUrl(`https://e.com/${"é".repeat(400)}`)).toThrow(
        "Enter a link of up to 2,048 characters",
      );
    });

    it("rejects a site name longer than items.source allows", () => {
      const host = `${"a".repeat(60)}.${"b".repeat(60)}.com`;
      expect(() => normalizeUrl(`https://${host}/a`)).toThrow(
        "This link's site name is too long to save",
      );
    });
  });
});
