import { ItemSchema } from "./item-schema";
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
