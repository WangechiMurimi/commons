import type { Item } from "./item-schema";
import {
  DAY_MS,
  EXPIRING_SOON_DAYS,
  PERSONAL_CAPACITY,
  byUrgency,
  daysLeft,
  daysUntilDeleted,
  hasFreeSlot,
  isExpiringSoon,
  restoreOptions,
} from "./rules";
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

const NOW = new Date("2026-12-11T12:00:00.000Z");
const at = (days: number) =>
  new Date(NOW.getTime() + days * DAY_MS).toISOString();

describe("timers", () => {
  it("counts days left up to the next whole day and never below zero", () => {
    expect(daysLeft({ expiresAt: at(11) }, NOW)).toBe(11);
    expect(daysLeft({ expiresAt: at(10.2) }, NOW)).toBe(11);
    expect(daysLeft({ expiresAt: at(-2) }, NOW)).toBe(0);
  });

  it("flags an item as expiring soon within the window", () => {
    expect(isExpiringSoon({ expiresAt: at(EXPIRING_SOON_DAYS) }, NOW)).toBe(
      true,
    );
    expect(isExpiringSoon({ expiresAt: at(EXPIRING_SOON_DAYS + 1) }, NOW)).toBe(
      false,
    );
  });

  it("counts the days a let-go item has before it is deleted for good", () => {
    expect(daysUntilDeleted({ deletedAt: NOW.toISOString() }, NOW)).toBe(30);
    expect(daysUntilDeleted({ deletedAt: at(-29.5) }, NOW)).toBe(1);
  });

  it("orders items by the soonest expiry first", () => {
    const later = { expiresAt: at(9) } as Item;
    const sooner = { expiresAt: at(2) } as Item;
    expect(byUrgency([later, sooner])).toEqual([sooner, later]);
  });
});

describe("restoreOptions", () => {
  const expiredWith = (restoreDaysUsed: number) =>
    ({ letGoReason: "Expired", restoreDaysUsed }) as Item;

  it("offers 7 days or 2 weeks before any restore", () => {
    expect(restoreOptions(expiredWith(0))).toEqual([7, 14]);
  });

  it("offers only 7 days after one 7-day restore", () => {
    expect(restoreOptions(expiredWith(7))).toEqual([7]);
  });

  it("offers nothing once the 14 days are used", () => {
    expect(restoreOptions(expiredWith(14))).toEqual([]);
  });
});
