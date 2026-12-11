import type { Item } from "./item-schema";
import { PERSONAL_CAPACITY, hasFreeSlot } from "./rules";
import type { Space } from "@/features/spaces/space-schema";

const PERSONAL = "00000000-0000-4000-8000-0000000000a1";
const SHARED = "00000000-0000-4000-8000-0000000000a2";

const spaces = [
  { id: PERSONAL, name: "Design", shared: false },
  { id: SHARED, name: "Travels", shared: true },
] as Space[];

const fill = (spaceId: string, count: number, status: Item["status"]) =>
  Array.from({ length: count }, (_, n) => ({
    spaceId,
    status,
    n,
  })) as unknown as Item[];

describe("hasFreeSlot", () => {
  it("is true while the personal pool has room", () => {
    const items = fill(PERSONAL, PERSONAL_CAPACITY - 1, "waiting");
    expect(hasFreeSlot(items, spaces, PERSONAL)).toBe(true);
  });

  it("is false once waiting and in-progress items fill the personal pool", () => {
    const items = [
      ...fill(PERSONAL, PERSONAL_CAPACITY - 2, "waiting"),
      ...fill(PERSONAL, 2, "in-progress"),
    ];
    expect(hasFreeSlot(items, spaces, PERSONAL)).toBe(false);
  });

  it("ignores let-go items", () => {
    const items = fill(PERSONAL, PERSONAL_CAPACITY + 5, "let-go");
    expect(hasFreeSlot(items, spaces, PERSONAL)).toBe(true);
  });

  it("counts a shared space on its own, apart from the personal pool", () => {
    const items = fill(PERSONAL, PERSONAL_CAPACITY, "waiting");
    expect(hasFreeSlot(items, spaces, SHARED)).toBe(true);
    const full = fill(SHARED, PERSONAL_CAPACITY, "waiting");
    expect(hasFreeSlot(full, spaces, SHARED)).toBe(false);
    expect(hasFreeSlot(full, spaces, PERSONAL)).toBe(true);
  });
});
