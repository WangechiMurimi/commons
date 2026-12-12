import type { Item } from "./item-schema";

/** A waiting item for tests, far from expiring; override any field. */
export function testItem(id: string, extra: Partial<Item> = {}): Item {
  return {
    id,
    spaceId: "a0000000-0000-0000-0000-000000000001",
    url: `https://example.com/${id}`,
    title: "Saved item",
    source: "Example",
    kind: "article",
    meta: "5 min read",
    expiresAt: "2099-01-01T00:00:00.000Z",
    status: "waiting",
    swapBonusUsed: false,
    notFinishedBonusUsed: false,
    restoreDaysUsed: 0,
    ...extra,
  };
}
