import { ItemSchema } from "@/features/items/item-schema";
import { testItem } from "@/features/items/test-item";
import {
  InvitePreviewSchema,
  InviteSchema,
  MemberSchema,
  OpenedSchema,
} from "./sharing-schema";

// Postgres sends timestamptz as "...00.123456+00:00", not "...00.123Z".
const POSTGRES_TIME = "2026-12-14T09:00:00.123456+00:00";

describe("sharing schemas", () => {
  it("accepts a member who has no display name yet", () => {
    expect(
      MemberSchema.parse({
        userId: "9b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8",
        name: "",
        role: "member",
        joinedAt: POSTGRES_TIME,
        lastOpenedAt: POSTGRES_TIME,
      }).name,
    ).toBe("");
  });

  it("accepts an invite whose owner has no display name", () => {
    expect(
      InvitePreviewSchema.parse({ spaceName: "Our travels", ownerName: "" })
        .ownerName,
    ).toBe("");
  });

  it("accepts timestamps as Postgres writes them", () => {
    expect(
      InviteSchema.parse({
        inviteId: "9b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8",
        token: "x".repeat(43),
        expiresAt: POSTGRES_TIME,
      }).expiresAt,
    ).toBe(POSTGRES_TIME);
    expect(OpenedSchema.parse({ previousOpenedAt: POSTGRES_TIME })).toEqual({
      previousOpenedAt: POSTGRES_TIME,
    });
  });

  it("accepts an item added by someone with no display name", () => {
    const item = testItem("3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f", {
      spaceId: "5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f",
      addedBy: { userId: "9b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8", name: "" },
      addedAt: POSTGRES_TIME,
    });
    expect(ItemSchema.safeParse(item).success).toBe(true);
  });
});
