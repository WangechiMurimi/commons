import { testItem } from "@/features/items/test-item";
import { countNewSince } from "./new-since";

const SPACE = "5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f";
const ME = "9b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8";
const OTHER = { userId: "5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f", name: "Kamau" };

function added(id: number, addedAt: string, extra = {}) {
  return testItem(`b0000000-0000-0000-0000-00000000000${id}`, {
    spaceId: SPACE,
    addedBy: OTHER,
    addedAt,
    ...extra,
  });
}

describe("countNewSince", () => {
  it("counts items others added after the previous visit", () => {
    const items = [
      added(1, "2026-12-10T09:00:00.000Z"),
      added(2, "2026-12-12T09:00:00.000Z"),
    ];
    expect(countNewSince(items, SPACE, ME, "2026-12-11T00:00:00.000Z")).toBe(1);
  });

  it("counts everything others added when there was no earlier visit", () => {
    const items = [added(1, "2026-12-10T09:00:00.000Z")];
    expect(countNewSince(items, SPACE, ME, null)).toBe(1);
  });

  it("compares instants, not strings, across Z and other offsets", () => {
    // 10:00 at -02:00 is 12:00Z, later than 11:00Z, though "10" sorts before "11".
    const later = [added(1, "2026-12-14T10:00:00.000000-02:00")];
    expect(countNewSince(later, SPACE, ME, "2026-12-14T11:00:00.000Z")).toBe(1);
    // "Z" sorts after ".", but this instant is earlier than the previous visit.
    const earlier = [added(2, "2026-12-14T09:00:30Z")];
    expect(
      countNewSince(earlier, SPACE, ME, "2026-12-14T09:00:30.500000+00:00"),
    ).toBe(0);
  });

  it("leaves out released and finished items", () => {
    const items = [
      added(1, "2026-12-12T09:00:00.000Z", { status: "let-go" }),
      added(2, "2026-12-12T09:00:00.000Z", { status: "in-progress" }),
      added(3, "2026-12-12T09:00:00.000Z"),
    ];
    expect(countNewSince(items, SPACE, ME, null)).toBe(2);
  });

  it("leaves out the viewer's own items and other spaces' items", () => {
    const items = [
      added(1, "2026-12-12T09:00:00.000Z", {
        addedBy: { userId: ME, name: "Me" },
      }),
      added(2, "2026-12-12T09:00:00.000Z", {
        spaceId: "c0000000-0000-0000-0000-000000000009",
      }),
    ];
    expect(countNewSince(items, SPACE, ME, null)).toBe(0);
  });

  it("leaves out items with no author or time", () => {
    const items = [
      testItem("b0000000-0000-0000-0000-000000000001", { spaceId: SPACE }),
    ];
    expect(countNewSince(items, SPACE, ME, null)).toBe(0);
  });
});
