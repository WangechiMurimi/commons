import { describe, expect, it } from "vitest";
import {
  SaveItemErrorBodySchema,
  SaveItemRequestSchema,
  SaveItemResultSchema,
} from "./save-item-schema.ts";

const SPACE_ID = "a0000000-0000-0000-0000-000000000001";

function firstMessage(input: unknown) {
  const result = SaveItemRequestSchema.safeParse(input);
  return result.success ? null : result.error.issues[0]?.message;
}

describe("SaveItemRequestSchema", () => {
  it("accepts a space, a link and a note, trimming both", () => {
    expect(
      SaveItemRequestSchema.parse({
        spaceId: SPACE_ID,
        url: "  https://example.com/a  ",
        note: "  Why I saved it  ",
      }),
    ).toEqual({
      spaceId: SPACE_ID,
      url: "https://example.com/a",
      note: "Why I saved it",
    });
  });

  it("treats a missing or blank note as no note", () => {
    const base = { spaceId: SPACE_ID, url: "https://example.com/a" };
    expect(SaveItemRequestSchema.parse(base).note).toBeUndefined();
    expect(
      SaveItemRequestSchema.parse({ ...base, note: "   " }).note,
    ).toBeUndefined();
  });

  it("requires a link", () => {
    expect(firstMessage({ spaceId: SPACE_ID, url: "  " })).toBe("Enter a link");
  });

  it("rejects a link over 2,048 characters", () => {
    expect(
      firstMessage({
        spaceId: SPACE_ID,
        url: `https://example.com/${"a".repeat(2048)}`,
      }),
    ).toBe("Links can be up to 2,048 characters");
  });

  it("rejects a note over 2,000 characters", () => {
    expect(
      firstMessage({
        spaceId: SPACE_ID,
        url: "https://example.com/a",
        note: "a".repeat(2001),
      }),
    ).toBe("Notes can be up to 2,000 characters");
  });

  it("counts note characters as Postgres char_length does", () => {
    const base = { spaceId: SPACE_ID, url: "https://example.com/a" };
    expect(
      SaveItemRequestSchema.safeParse({ ...base, note: "😀".repeat(2000) })
        .success,
    ).toBe(true);
    expect(firstMessage({ ...base, note: "😀".repeat(2001) })).toBe(
      "Notes can be up to 2,000 characters",
    );
  });

  it("requires a space id", () => {
    expect(firstMessage({ spaceId: "kitchen", url: "https://e.com" })).toBe(
      "Choose a space",
    );
  });
});

describe("SaveItemResultSchema", () => {
  it("accepts the timestamp format Postgres returns", () => {
    expect(
      SaveItemResultSchema.parse({
        itemId: "c0000000-0000-0000-0000-000000000001",
        outcome: "revisited",
        expiresAt: "2027-03-11T12:22:16.123456+00:00",
      }).outcome,
    ).toBe("revisited");
  });

  it("rejects an unknown outcome", () => {
    expect(
      SaveItemResultSchema.safeParse({
        itemId: "c0000000-0000-0000-0000-000000000001",
        outcome: "deleted",
        expiresAt: "2027-03-11T12:22:16+00:00",
      }).success,
    ).toBe(false);
  });
});

describe("SaveItemErrorBodySchema", () => {
  it("accepts a known error code", () => {
    expect(
      SaveItemErrorBodySchema.parse({
        error: "space_full",
        message: "This space is full",
      }).error,
    ).toBe("space_full");
  });
});
