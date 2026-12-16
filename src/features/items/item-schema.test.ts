import { ItemSchema, TitleSchema } from "./item-schema";
import { testItem } from "./test-item";

const valid = () =>
  testItem("00000000-0000-4000-8000-0000000000b1", {
    spaceId: "00000000-0000-4000-8000-0000000000a1",
  });

describe("ItemSchema goneAt", () => {
  it("accepts an item with no goneAt, as rows read before gone detection do", () => {
    expect(ItemSchema.parse(valid()).goneAt).toBeUndefined();
  });

  it("accepts a null or an ISO time", () => {
    const base = valid();
    expect(ItemSchema.parse({ ...base, goneAt: null }).goneAt).toBeNull();
    expect(
      ItemSchema.parse({ ...base, goneAt: "2026-12-10T08:00:00.000Z" }).goneAt,
    ).toBe("2026-12-10T08:00:00.000Z");
  });

  it("rejects a goneAt that is not a time", () => {
    expect(
      ItemSchema.safeParse({ ...valid(), goneAt: "yesterday" }).success,
    ).toBe(false);
  });
});

describe("ItemSchema url", () => {
  it.each(["https://example.com/a", "http://example.com/a?b=1#c"])(
    "accepts %s",
    (url) => {
      expect(ItemSchema.parse({ ...valid(), url }).url).toBe(url);
    },
  );

  it.each([
    ["javascript:", "javascript:alert(1)"],
    ["data:", "data:text/html,<script>alert(1)</script>"],
    ["ftp:", "ftp://example.com/file"],
    ["not a URL", "example.com/a"],
  ])("rejects %s", (_, url) => {
    expect(ItemSchema.safeParse({ ...valid(), url }).success).toBe(false);
  });
});

describe("TitleSchema", () => {
  it("trims the title", () => {
    expect(TitleSchema.parse("  Otters  ")).toBe("Otters");
  });

  it("accepts 500 characters and refuses 501, in words a person can act on", () => {
    expect(TitleSchema.safeParse("x".repeat(500)).success).toBe(true);
    expect(
      TitleSchema.safeParse("x".repeat(501)).error?.issues[0]?.message,
    ).toBe("Keep the title to 500 characters or fewer");
  });

  it("refuses a blank title and says so", () => {
    expect(TitleSchema.safeParse("   ").error?.issues[0]?.message).toBe(
      "Give it a title",
    );
  });
});
