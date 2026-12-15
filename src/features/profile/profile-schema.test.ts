import { ProfileNameSchema, ProfileSchema } from "./profile-schema";

describe("ProfileNameSchema", () => {
  it("trims a name", () => {
    expect(ProfileNameSchema.parse("  Amani Wanjiru ")).toBe("Amani Wanjiru");
  });

  it("accepts 80 characters, the profiles.display_name limit", () => {
    expect(ProfileNameSchema.parse("a".repeat(80))).toHaveLength(80);
  });

  it.each([
    ["an empty name", "", "Name is required"],
    ["a blank name", "   ", "Name is required"],
    ["a name over 80 characters", "a".repeat(81), "80 characters"],
  ])("rejects %s", (_, name, message) => {
    const result = ProfileNameSchema.safeParse(name);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain(message);
  });
});

describe("ProfileSchema", () => {
  it("accepts a profile without a name, as a new account has", () => {
    expect(ProfileSchema.parse({ name: "" })).toEqual({ name: "" });
  });

  it("rejects a name longer than the column allows", () => {
    expect(ProfileSchema.safeParse({ name: "a".repeat(81) }).success).toBe(
      false,
    );
  });
});
