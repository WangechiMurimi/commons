import {
  ItemNoteRowSchema,
  ItemNoteSchema,
  MAX_NOTE_LENGTH,
  UpdateItemNoteSchema,
} from "./item-note-schema";

const ITEM_ID = "5eed0000-0000-0000-0002-000000000001";

function firstMessage(input: unknown) {
  const result = UpdateItemNoteSchema.safeParse(input);
  return result.success ? null : result.error.issues[0]?.message;
}

describe("ItemNoteSchema", () => {
  it("trims the note", () => {
    expect(ItemNoteSchema.parse("  Watch the ending  ")).toBe(
      "Watch the ending",
    );
  });

  it("turns a blank note into no note", () => {
    expect(ItemNoteSchema.parse("")).toBeNull();
    expect(ItemNoteSchema.parse("   \n ")).toBeNull();
  });

  it("keeps line breaks inside the note", () => {
    expect(ItemNoteSchema.parse("Line one\nLine two")).toBe(
      "Line one\nLine two",
    );
  });

  it("accepts a note at the limit", () => {
    expect(ItemNoteSchema.safeParse("a".repeat(MAX_NOTE_LENGTH)).success).toBe(
      true,
    );
  });

  // Postgres char_length counts characters; JavaScript's length counts UTF-16
  // units, which would count each emoji twice.
  it("counts characters as Postgres does", () => {
    expect(ItemNoteSchema.safeParse("😀".repeat(MAX_NOTE_LENGTH)).success).toBe(
      true,
    );
    expect(
      ItemNoteSchema.safeParse("😀".repeat(MAX_NOTE_LENGTH + 1)).success,
    ).toBe(false);
  });

  it("rejects a note over the limit", () => {
    const result = ItemNoteSchema.safeParse("a".repeat(MAX_NOTE_LENGTH + 1));
    expect(result.success ? null : result.error.issues[0]?.message).toBe(
      "Notes can be up to 2,000 characters",
    );
  });
});

describe("UpdateItemNoteSchema", () => {
  it("accepts an item and a note", () => {
    expect(
      UpdateItemNoteSchema.parse({ itemId: ITEM_ID, note: " Hi " }),
    ).toEqual({ itemId: ITEM_ID, note: "Hi" });
  });

  it("rejects an item id that isn't an id", () => {
    expect(firstMessage({ itemId: "chair", note: "Hi" })).toBe(
      "Choose an item",
    );
  });
});

describe("ItemNoteRowSchema", () => {
  it("accepts a row with or without a note", () => {
    expect(
      ItemNoteRowSchema.parse({ item_id: ITEM_ID, note: null }).note,
    ).toBeNull();
    expect(ItemNoteRowSchema.parse({ item_id: ITEM_ID, note: "Hi" }).note).toBe(
      "Hi",
    );
  });

  it("rejects a row without an item id", () => {
    expect(ItemNoteRowSchema.safeParse({ note: "Hi" }).success).toBe(false);
  });
});
