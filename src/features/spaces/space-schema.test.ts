import { NewSpaceSchema, SpaceNameSchema, SpaceSchema } from "./space-schema";

function nameError(name: string) {
  const result = SpaceNameSchema.safeParse(name);
  return result.success ? null : result.error.issues[0]?.message;
}

describe("SpaceNameSchema", () => {
  it("rejects an empty name", () => {
    expect(nameError("")).toBe("Give the space a name");
  });

  it("rejects a whitespace-only name", () => {
    expect(nameError("   ")).toBe("Give the space a name");
  });

  it("accepts a 60-character name", () => {
    expect(SpaceNameSchema.safeParse("a".repeat(60)).success).toBe(true);
  });

  it("rejects a 61-character name", () => {
    expect(nameError("a".repeat(61))).toBe(
      "Keep the name to 60 characters or fewer",
    );
  });

  it("trims surrounding whitespace", () => {
    expect(SpaceNameSchema.parse("  Little joys  ")).toBe("Little joys");
  });
});

describe("NewSpaceSchema", () => {
  it("accepts each of the six canvas colours", () => {
    for (const colour of ["sage", "sand", "mist", "heather", "clay", "straw"]) {
      expect(NewSpaceSchema.safeParse({ name: "Design", colour }).success).toBe(
        true,
      );
    }
  });

  it("rejects a colour outside the palette", () => {
    expect(
      NewSpaceSchema.safeParse({ name: "Design", colour: "#ff0000" }).success,
    ).toBe(false);
  });
});

describe("NewSpaceSchema kind", () => {
  const base = { name: "Design", colour: "sage" };

  it("is personal unless the space is made shared", () => {
    expect(NewSpaceSchema.parse(base).kind).toBe("personal");
    expect(NewSpaceSchema.parse({ ...base, kind: "shared" }).kind).toBe(
      "shared",
    );
  });

  it("rejects any other kind", () => {
    expect(NewSpaceSchema.safeParse({ ...base, kind: "public" }).success).toBe(
      false,
    );
  });
});

describe("SpaceSchema", () => {
  it("parses a stored space", () => {
    const row = {
      id: "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f",
      name: "Design",
      colour: "sage",
      createdAt: "2026-12-10T12:00:00.000Z",
    };
    expect(SpaceSchema.parse(row)).toEqual(row);
  });

  it("rejects a stored space with no id", () => {
    expect(
      SpaceSchema.safeParse({
        name: "Design",
        colour: "sage",
        createdAt: "2026-12-10T12:00:00.000Z",
      }).success,
    ).toBe(false);
  });
});
