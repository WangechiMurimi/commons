import { SpaceNoteBodySchema, SpaceNoteSchema } from "./space-note-schema";

describe("SpaceNoteBodySchema", () => {
  it("accepts an empty note", () => {
    expect(SpaceNoteBodySchema.parse("")).toBe("");
  });

  it("keeps surrounding whitespace, since it is the user's writing", () => {
    expect(SpaceNoteBodySchema.parse("  line one\n\n")).toBe("  line one\n\n");
  });

  it("accepts a 100,000-character note", () => {
    expect(SpaceNoteBodySchema.safeParse("a".repeat(100_000)).success).toBe(
      true,
    );
  });

  it("rejects a 100,001-character note", () => {
    const result = SpaceNoteBodySchema.safeParse("a".repeat(100_001));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Keep the note to 100,000 characters or fewer",
    );
  });
});

describe("SpaceNoteSchema", () => {
  it("accepts a stored note", () => {
    const note = {
      spaceId: "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f",
      body: "Hello",
      updatedAt: "2026-12-11T09:00:00.000Z",
      version: 1,
    };
    expect(SpaceNoteSchema.parse(note)).toEqual(note);
  });

  it("rejects a note without a valid space id", () => {
    expect(
      SpaceNoteSchema.safeParse({
        spaceId: "nope",
        body: "",
        updatedAt: "2026-12-11T09:00:00.000Z",
        version: 1,
      }).success,
    ).toBe(false);
  });
});
