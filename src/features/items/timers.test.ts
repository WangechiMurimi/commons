import type { Item } from "./item-schema";
import { createInMemoryItemsRepository } from "./items-repository";
import type { ItemsRepository } from "./items-repository";
import {
  DAY_MS,
  EXPIRING_SOON_DAYS,
  ITEM_TIMER_DAYS,
  LET_GO_RETENTION_DAYS,
  NOT_FINISHED_BONUS_DAYS,
  SWAP_BONUS_DAYS,
  addDays,
  daysLeft,
  daysUntilDeleted,
  isExpiringSoon,
  restoreOptions,
} from "./rules";

// The rules are in elapsed time (24-hour days), so every boundary below is
// pinned to the millisecond with a mocked clock. Daily jobs run server-side
// (#50), so this covers the client's display and the in-memory sweep only.

const SPACE = "00000000-0000-4000-8000-0000000000a1";
const ID = "00000000-0000-4000-8000-000000000001";
const START = new Date("2026-12-11T12:00:00.000Z");

let clock = START;
const setClock = (ms: number) => {
  clock = new Date(ms);
};
const after = (iso: string, days: number, ms = 0) =>
  Date.parse(iso) + days * DAY_MS + ms;

const seeded = (extra: Partial<Item> = {}): Item => ({
  id: ID,
  spaceId: SPACE,
  url: "https://example.com/timer",
  title: "Timer item",
  source: "RSS",
  kind: "article",
  meta: "5 min read",
  expiresAt: addDays(START.toISOString(), 10),
  status: "waiting",
  swapBonusUsed: false,
  notFinishedBonusUsed: false,
  restoreDaysUsed: 0,
  ...extra,
});

const repoWith = (...seed: Item[]) => {
  clock = START;
  return createInMemoryItemsRepository({ seed, now: () => clock });
};

const only = async (repo: ItemsRepository) => {
  const [first, ...rest] = await repo.list();
  if (!first || rest.length > 0) {
    throw new Error("expected exactly one item");
  }
  return first;
};

describe("expiry boundary", () => {
  it("keeps an unopened item until its timer runs out, then moves it to Let go as Expired", async () => {
    const expiresAt = addDays(START.toISOString(), ITEM_TIMER_DAYS);
    const repo = repoWith();
    const saved = await repo.save({
      spaceId: SPACE,
      url: "https://example.com/new",
      title: "New",
      source: "RSS",
      kind: "article",
      meta: "",
      note: "",
    });
    expect(saved.expiresAt).toBe(expiresAt);

    setClock(Date.parse(expiresAt) - 1);
    expect(await only(repo)).toMatchObject({ status: "waiting" });

    setClock(Date.parse(expiresAt));
    expect(await only(repo)).toMatchObject({
      status: "let-go",
      letGoReason: "Expired",
      deletedAt: expiresAt,
    });
  });

  it("does not expire an in-progress item at its timer", async () => {
    const repo = repoWith(seeded({ status: "in-progress", stop: "Slide 2" }));
    setClock(after(seeded().expiresAt, 0, 1));
    expect(await only(repo)).toMatchObject({ status: "in-progress" });
  });
});

describe("expiring soon", () => {
  const expiring = (ms: number) => ({
    expiresAt: new Date(START.getTime() + ms).toISOString(),
  });

  it("switches on when 7 days or fewer are left, and not a millisecond sooner", () => {
    const edge = EXPIRING_SOON_DAYS * DAY_MS;
    expect(isExpiringSoon(expiring(edge + 1), START)).toBe(false);
    expect(isExpiringSoon(expiring(edge), START)).toBe(true);
    expect(isExpiringSoon(expiring(edge - 1), START)).toBe(true);
  });

  it("changes on the boundary as the clock moves", () => {
    const item = expiring(EXPIRING_SOON_DAYS * DAY_MS + DAY_MS);
    expect(daysLeft(item, START)).toBe(EXPIRING_SOON_DAYS + 1);
    expect(isExpiringSoon(item, START)).toBe(false);

    const justBefore = new Date(START.getTime() + DAY_MS - 1);
    expect(isExpiringSoon(item, justBefore)).toBe(false);
    const boundary = new Date(START.getTime() + DAY_MS);
    expect(daysLeft(item, boundary)).toBe(EXPIRING_SOON_DAYS);
    expect(isExpiringSoon(item, boundary)).toBe(true);
  });

  it("reads 0 days left from the moment of expiry onwards", () => {
    const item = expiring(0);
    expect(daysLeft(item, START)).toBe(0);
    expect(daysLeft(item, new Date(START.getTime() + 1))).toBe(0);
    expect(daysLeft(expiring(1), START)).toBe(1);
  });
});

describe("Let go retention", () => {
  const letGo = (deletedAt: string) =>
    seeded({ status: "let-go", letGoReason: "Released", deletedAt });

  it("keeps a let-go item until 30 days after it was let go, then deletes it", async () => {
    const deletedAt = START.toISOString();
    const repo = repoWith(letGo(deletedAt));

    setClock(after(deletedAt, LET_GO_RETENTION_DAYS, -1));
    expect(await only(repo)).toMatchObject({ status: "let-go" });

    setClock(after(deletedAt, LET_GO_RETENTION_DAYS));
    expect(await repo.list()).toEqual([]);
  });

  it("counts the days left down to 1, then to deletion", () => {
    const deletedAt = START.toISOString();
    const at = (days: number, ms = 0) => new Date(after(deletedAt, days, ms));
    expect(daysUntilDeleted({ deletedAt }, at(0))).toBe(LET_GO_RETENTION_DAYS);
    expect(daysUntilDeleted({ deletedAt }, at(1))).toBe(
      LET_GO_RETENTION_DAYS - 1,
    );
    expect(daysUntilDeleted({ deletedAt }, at(1, 1))).toBe(
      LET_GO_RETENTION_DAYS - 1,
    );
    expect(daysUntilDeleted({ deletedAt }, at(LET_GO_RETENTION_DAYS, -1))).toBe(
      1,
    );
    expect(daysUntilDeleted({ deletedAt }, at(LET_GO_RETENTION_DAYS))).toBe(0);
  });

  it("times an expired item's 30 days from the moment it expired, not from the next read", async () => {
    const expiresAt = seeded().expiresAt;
    const repo = repoWith(seeded());

    setClock(after(expiresAt, 5));
    expect(await only(repo)).toMatchObject({
      letGoReason: "Expired",
      deletedAt: expiresAt,
    });

    setClock(after(expiresAt, LET_GO_RETENTION_DAYS, -1));
    expect(await only(repo)).toMatchObject({ status: "let-go" });
    setClock(after(expiresAt, LET_GO_RETENTION_DAYS));
    expect(await repo.list()).toEqual([]);
  });
});

describe("restore time (ADR 0018)", () => {
  const expiresAt = seeded().expiresAt;

  /** Lets the item expire, then reads it from Let go. */
  async function expire(repo: ItemsRepository) {
    const current = await only(repo);
    setClock(Date.parse(current.expiresAt));
    return only(repo);
  }

  it("shrinks the options as restore days are used, and deletes the item once none are left", async () => {
    const repo = repoWith(seeded());
    const first = await expire(repo);
    expect(restoreOptions(first)).toEqual([7, 14]);

    await repo.restore(ID, 7);
    const second = await expire(repo);
    expect(second.restoreDaysUsed).toBe(7);
    expect(restoreOptions(second)).toEqual([7]);

    await repo.restore(ID, 7);
    setClock(Date.parse((await only(repo)).expiresAt));
    expect(await repo.list()).toEqual([]);
  });

  it("offers the same options however late in the 30 days an item is restored", async () => {
    const repo = repoWith(seeded());
    await expire(repo);

    setClock(after(expiresAt, LET_GO_RETENTION_DAYS, -1));
    const [late] = await repo.list();
    expect(late && restoreOptions(late)).toEqual([7, 14]);
    expect(await repo.restore(ID, 14)).toMatchObject({
      status: "waiting",
      expiresAt: addDays(clock.toISOString(), 14),
    });
  });

  it("starts a restored item's new timer from the restore, not from when it expired", async () => {
    const repo = repoWith(seeded());
    await expire(repo);
    setClock(after(expiresAt, 3));
    expect(await repo.restore(ID, 7)).toMatchObject({
      expiresAt: addDays(clock.toISOString(), 7),
    });
  });

  it("can no longer be restored once its 30 days are up", async () => {
    const repo = repoWith(seeded());
    await expire(repo);
    setClock(after(expiresAt, LET_GO_RETENTION_DAYS));
    await expect(repo.restore(ID, 7)).rejects.toMatchObject({
      name: "ItemNotFoundError",
    });
  });
});

describe("timer bonuses", () => {
  const shelved = () =>
    seeded({
      status: "in-progress",
      stop: "Slide 2",
      notFinishedBonusUsed: true,
    });

  it("adds the extra month once, however many times it is marked not finished", async () => {
    const repo = repoWith(seeded());
    const first = await repo.markUnfinished(ID, "Slide 1");
    expect(first.expiresAt).toBe(addDays(seeded().expiresAt, 30));
    expect(NOT_FINISHED_BONUS_DAYS).toBe(30);

    const again = await repo.markUnfinished(ID, "Slide 2");
    expect(again.expiresAt).toBe(first.expiresAt);
  });

  it("adds nothing when an item is marked not finished again after a set-back", async () => {
    const repo = repoWith(seeded());
    await repo.markUnfinished(ID, "Slide 1");
    const back = await repo.setBack(ID);
    const second = await repo.markUnfinished(ID, "Slide 4");
    expect(second.expiresAt).toBe(back.expiresAt);
    const backAgain = await repo.setBack(ID);
    expect(backAgain.expiresAt).toBe(back.expiresAt);
  });

  it("adds the swap's 15 days once", async () => {
    const repo = repoWith(shelved());
    const back = await repo.setBack(ID);
    expect(back.expiresAt).toBe(addDays(seeded().expiresAt, SWAP_BONUS_DAYS));
    await repo.markUnfinished(ID, "Slide 3");
    expect((await repo.setBack(ID)).expiresAt).toBe(back.expiresAt);
  });

  // The PRD lists this as an open question ("Whether the extra month for
  // marking an item not finished still applies alongside the 15 days a swap
  // gives"). This pins what the code does today; change it with the answer.
  it("stacks the extra month and the swap's 15 days today (open PRD question)", async () => {
    const repo = repoWith(seeded());
    await repo.markUnfinished(ID, "Slide 1");
    const back = await repo.setBack(ID);
    expect(back.expiresAt).toBe(
      addDays(seeded().expiresAt, NOT_FINISHED_BONUS_DAYS + SWAP_BONUS_DAYS),
    );
  });

  it("expires a set-back item at its extended timer, to the millisecond", async () => {
    const repo = repoWith(seeded());
    await repo.markUnfinished(ID, "Slide 1");
    const back = await repo.setBack(ID);

    setClock(Date.parse(back.expiresAt) - 1);
    expect(await only(repo)).toMatchObject({ status: "waiting" });
    setClock(Date.parse(back.expiresAt));
    expect(await only(repo)).toMatchObject({ letGoReason: "Expired" });
  });
});
