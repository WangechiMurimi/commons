import { createInMemoryItemsRepository } from "./items-repository";
import { DAY_MS, ITEM_TIMER_DAYS, daysLeft, isExpiringSoon } from "./rules";

// A timer is elapsed time (24-hour days), so a daylight-saving change or local
// midnight must not move days left or the expiry boundary. Daily jobs run
// server-side (#50); this covers the client's display and the in-memory sweep.

const ZONES = [
  // Clocks go back on 2026-11-01 (a 25-hour day).
  { zone: "America/New_York", change: [2026, 10, 1] },
  // Clocks go forward on 2026-09-27 (a 23-hour day).
  { zone: "Pacific/Auckland", change: [2026, 8, 27] },
] as const;

const SPACE = "00000000-0000-4000-8000-0000000000a1";
const originalZone = process.env.TZ;

afterEach(() => {
  if (originalZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalZone;
});

describe.each(ZONES)("in $zone", ({ zone, change }) => {
  const [year, month, day] = change;

  beforeEach(() => {
    process.env.TZ = zone;
    // Fails loudly if this runner ignores TZ, instead of passing on UTC.
    expect(new Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
  });

  it("counts a timer in 24-hour days across the clock change", () => {
    const evening = new Date(year, month, day - 2, 23, 30);
    const expiresAt = new Date(evening.getTime() + 7 * DAY_MS).toISOString();
    expect(daysLeft({ expiresAt }, evening)).toBe(7);
    expect(isExpiringSoon({ expiresAt }, evening)).toBe(true);

    const nextEvening = new Date(evening.getTime() + DAY_MS);
    expect(daysLeft({ expiresAt }, nextEvening)).toBe(6);
  });

  it("expires an item at local midnight exactly, with 1 day left a moment before", async () => {
    const midnight = new Date(year, month, day, 0, 0, 0, 0);
    const expiresAt = midnight.toISOString();
    let clock = new Date(midnight.getTime() - 1);
    const repo = createInMemoryItemsRepository({
      seed: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          spaceId: SPACE,
          url: "https://example.com/midnight",
          title: "Midnight",
          source: "RSS",
          kind: "article",
          meta: "",
          expiresAt,
          status: "waiting",
          swapBonusUsed: false,
          notFinishedBonusUsed: false,
          restoreDaysUsed: 0,
        },
      ],
      now: () => clock,
    });
    expect(daysLeft({ expiresAt }, clock)).toBe(1);
    expect(await repo.list()).toEqual([
      expect.objectContaining({ status: "waiting" }),
    ]);

    clock = midnight;
    expect(daysLeft({ expiresAt }, clock)).toBe(0);
    expect(await repo.list()).toEqual([
      expect.objectContaining({ letGoReason: "Expired" }),
    ]);
  });

  it("keeps the expiry boundary exact when the timer spans the clock change", async () => {
    let clock = new Date(year, month, day - 3, 23, 59, 59, 999);
    const repo = createInMemoryItemsRepository({ now: () => clock });
    const saved = await repo.save({
      spaceId: SPACE,
      url: "https://example.com/zone",
      title: "Zone",
      source: "RSS",
      kind: "article",
      meta: "",
      note: "",
    });
    const expiresMs = Date.parse(saved.expiresAt);
    expect(expiresMs - clock.getTime()).toBe(ITEM_TIMER_DAYS * DAY_MS);
    expect(daysLeft(saved, clock)).toBe(ITEM_TIMER_DAYS);

    clock = new Date(expiresMs - 1);
    expect(await repo.list()).toEqual([
      expect.objectContaining({ status: "waiting" }),
    ]);
    clock = new Date(expiresMs);
    expect(await repo.list()).toEqual([
      expect.objectContaining({ status: "let-go", letGoReason: "Expired" }),
    ]);
  });
});
