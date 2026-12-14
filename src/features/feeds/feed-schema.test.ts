import { FeedSchema, NewFeedSchema } from "./feed-schema";

const SPACE_ID = "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f";

describe("NewFeedSchema", () => {
  it("accepts an http or https URL and trims it", () => {
    expect(
      NewFeedSchema.parse({
        url: "  https://example.com/feed.xml ",
        spaceId: SPACE_ID,
      }),
    ).toEqual({ url: "https://example.com/feed.xml", spaceId: SPACE_ID });
    expect(
      NewFeedSchema.safeParse({
        url: "http://example.com/rss",
        spaceId: SPACE_ID,
      }).success,
    ).toBe(true);
  });

  it.each([
    "ftp://example.com/feed",
    "javascript:alert(1)",
    "example.com/feed",
    "",
    "   ",
  ])("rejects %j", (url) => {
    expect(NewFeedSchema.safeParse({ url, spaceId: SPACE_ID }).success).toBe(
      false,
    );
  });

  it("says what is wrong with a non-web address", () => {
    const result = NewFeedSchema.safeParse({
      url: "ftp://x.com/f",
      spaceId: SPACE_ID,
    });
    expect(result.error?.issues[0]?.message).toBe(
      "Enter a web address that starts with http:// or https://",
    );
  });

  it("allows 2048 characters and no more", () => {
    const base = "https://example.com/";
    expect(
      NewFeedSchema.safeParse({
        url: base + "a".repeat(2048 - base.length),
        spaceId: SPACE_ID,
      }).success,
    ).toBe(true);
    expect(
      NewFeedSchema.safeParse({
        url: base + "a".repeat(2049 - base.length),
        spaceId: SPACE_ID,
      }).success,
    ).toBe(false);
  });

  it("needs a space", () => {
    expect(
      NewFeedSchema.safeParse({ url: "https://e.com/f", spaceId: "" }).success,
    ).toBe(false);
  });
});

describe("FeedSchema", () => {
  const feed = {
    id: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    spaceId: SPACE_ID,
    url: "https://example.com/feed.xml",
    title: null,
    createdAt: "2026-12-14T10:00:00+00:00",
  };

  it("accepts a feed whose title the server hasn't filled yet, and Postgres timestamps", () => {
    expect(FeedSchema.parse(feed)).toEqual(feed);
  });

  it("accepts a titled feed", () => {
    expect(FeedSchema.parse({ ...feed, title: "Example" }).title).toBe(
      "Example",
    );
  });
});
