import type { Item } from "./item-schema";
import {
  createInMemoryItemsRepository,
  DuplicateItemError,
  ItemNotFoundError,
  RestoreNotAllowedError,
} from "./items-repository";
import type { ItemsRepository } from "./items-repository";
import { describeItemsRepositoryContract } from "./items-repository.contract";
import { testItem } from "./test-item";
import {
  DAY_MS,
  ITEM_TIMER_DAYS,
  LET_GO_RETENTION_DAYS,
  NOT_FINISHED_BONUS_DAYS,
  SWAP_BONUS_DAYS,
} from "./rules";

const NOW = new Date("2026-12-11T12:00:00.000Z");
/** The ISO time `days` from NOW. */
const at = (days: number) =>
  new Date(NOW.getTime() + days * DAY_MS).toISOString();
const BOOK_CLUB = "00000000-0000-4000-8000-0000000000a2";
let clock = NOW;
const repoWith = (seed: Item[] = []) =>
  createInMemoryItemsRepository({ seed, now: () => clock });

const item = (n: number, extra: Partial<Item> = {}): Item => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  spaceId: "00000000-0000-4000-8000-0000000000a1",
  url: `https://example.com/${n}`,
  title: `Item ${n}`,
  source: "RSS",
  kind: "article",
  meta: "5 min read",
  expiresAt: at(10),
  status: "waiting",
  swapBonusUsed: false,
  notFinishedBonusUsed: false,
  restoreDaysUsed: 0,
  ...extra,
});

const expired = (n: number) =>
  item(n, {
    status: "let-go",
    letGoReason: "Expired",
    expiresAt: at(-3),
    deletedAt: at(-3),
  });

/** Lets the item expire again by moving the clock past its new timer. */
async function expireNow(repo: ItemsRepository, n: number) {
  const id = item(n).id;
  const current = (await repo.list()).find((i) => i.id === id);
  if (!current) throw new Error(`no item ${n}`);
  clock = new Date(Date.parse(current.expiresAt) + 1);
  await repo.list();
  clock = NOW;
}

describe("in-memory items repository", () => {
  it("releases an item to Let go and restores it", async () => {
    const repo = repoWith([item(1)]);
    expect(await repo.release(item(1).id)).toMatchObject({
      status: "let-go",
      letGoReason: "Released",
      deletedAt: NOW.toISOString(),
    });
    expect(await repo.restore(item(1).id)).toMatchObject({
      status: "waiting",
      letGoReason: undefined,
      deletedAt: undefined,
      expiresAt: at(10),
    });
  });

  it("keeps goneAt on a listed item and releases a gone item in one call", async () => {
    const goneAt = at(-1);
    const repo = repoWith([item(1, { goneAt })]);
    expect(await repo.list()).toEqual([expect.objectContaining({ goneAt })]);
    expect(await repo.release(item(1).id)).toMatchObject({
      status: "let-go",
      letGoReason: "Released",
      goneAt,
    });
  });

  it("shelves an unfinished item with its stop point, newest first", async () => {
    const repo = repoWith([item(1), item(2)]);
    await repo.markUnfinished(item(2).id, "  Stopped at 04:10 ");
    const [first] = await repo.list();
    expect(first).toMatchObject({
      id: item(2).id,
      status: "in-progress",
      stop: "Stopped at 04:10",
    });
  });

  it("adds a month to the timer the first time an item is marked not finished", async () => {
    const repo = repoWith([item(1)]);
    expect(await repo.markUnfinished(item(1).id, "Slide 4")).toMatchObject({
      expiresAt: at(10 + NOT_FINISHED_BONUS_DAYS),
      notFinishedBonusUsed: true,
    });
    await repo.setBack(item(1).id);
    expect(await repo.markUnfinished(item(1).id, "Slide 6")).toMatchObject({
      expiresAt: at(10 + NOT_FINISHED_BONUS_DAYS + SWAP_BONUS_DAYS),
    });
  });

  it("falls back to a generic stop point when none is given", async () => {
    const repo = repoWith([item(1)]);
    expect(await repo.markUnfinished(item(1).id, "")).toMatchObject({
      stop: "Partway through",
    });
  });

  it("finishes an item into Let go and clears its stop point", async () => {
    const repo = repoWith([
      item(1, { status: "in-progress", stop: "Slide 4" }),
    ]);
    expect(await repo.finish(item(1).id)).toMatchObject({
      status: "let-go",
      letGoReason: "Finished",
      stop: undefined,
      deletedAt: NOW.toISOString(),
    });
  });

  it("gives the swap bonus only once when setting an item back", async () => {
    const repo = repoWith([
      item(1, {
        status: "in-progress",
        stop: "Slide 4",
        notFinishedBonusUsed: true,
      }),
    ]);
    const back = await repo.setBack(item(1).id);
    expect(back).toMatchObject({
      status: "waiting",
      expiresAt: at(10 + SWAP_BONUS_DAYS),
    });
    await repo.markUnfinished(item(1).id, "Slide 5");
    expect(await repo.setBack(item(1).id)).toMatchObject({
      expiresAt: at(10 + SWAP_BONUS_DAYS),
    });
  });

  it("saves a new waiting item and refuses the same link twice in a space", async () => {
    const repo = repoWith();
    const input = {
      spaceId: item(1).spaceId,
      url: "https://example.com/new",
      title: "New",
      source: "RSS",
      kind: "article" as const,
      meta: "",
    };
    expect(await repo.save(input)).toMatchObject({
      status: "waiting",
      expiresAt: at(ITEM_TIMER_DAYS),
    });
    await expect(repo.save(input)).rejects.toBeInstanceOf(DuplicateItemError);
  });

  it("expires waiting items whose timer has run out, but not opened ones", async () => {
    const repo = repoWith([
      item(1, { expiresAt: at(-1) }),
      item(2, { expiresAt: at(-1), status: "in-progress", stop: "Slide 2" }),
      item(3),
    ]);
    const byId = new Map((await repo.list()).map((i) => [i.id, i]));
    expect(byId.get(item(1).id)).toMatchObject({
      status: "let-go",
      letGoReason: "Expired",
      deletedAt: at(-1),
    });
    expect(byId.get(item(2).id)?.status).toBe("in-progress");
    expect(byId.get(item(3).id)?.status).toBe("waiting");
  });

  it("deletes let-go items for good once their 30 days are up", async () => {
    const repo = repoWith([
      item(1, {
        status: "let-go",
        letGoReason: "Released",
        deletedAt: at(-LET_GO_RETENTION_DAYS),
      }),
      item(2, {
        status: "let-go",
        letGoReason: "Released",
        deletedAt: at(1 - LET_GO_RETENTION_DAYS),
      }),
    ]);
    expect((await repo.list()).map((i) => i.id)).toEqual([item(2).id]);
  });

  it("restores an expired item for 7 days, twice at most", async () => {
    const repo = repoWith([expired(1)]);
    expect(await repo.restore(item(1).id, 7)).toMatchObject({
      status: "waiting",
      expiresAt: at(7),
      restoreDaysUsed: 7,
    });
    await repo.release(item(1).id);
    await repo.restore(item(1).id);
    await expireNow(repo, 1);
    expect(await repo.restore(item(1).id, 7)).toMatchObject({
      restoreDaysUsed: 14,
    });
  });

  it("deletes an item for good when it expires with no restore time left", async () => {
    const repo = repoWith([
      item(1, { expiresAt: at(-1), restoreDaysUsed: 14 }),
      item(2, { expiresAt: at(-1), restoreDaysUsed: 7 }),
    ]);
    expect(await repo.list()).toEqual([
      expect.objectContaining({ id: item(2).id, letGoReason: "Expired" }),
    ]);
  });

  it("restores an expired item for 2 weeks only once, and not after a 7-day restore", async () => {
    const repo = repoWith([expired(1), expired(2)]);
    expect(await repo.restore(item(1).id, 14)).toMatchObject({
      expiresAt: at(14),
      restoreDaysUsed: 14,
    });

    await repo.restore(item(2).id, 7);
    await expireNow(repo, 2);
    await expect(repo.restore(item(2).id, 14)).rejects.toBeInstanceOf(
      RestoreNotAllowedError,
    );
  });

  it("asks for a restore length for an expired item", async () => {
    const repo = repoWith([expired(1)]);
    await expect(repo.restore(item(1).id)).rejects.toBeInstanceOf(
      RestoreNotAllowedError,
    );
  });

  it("throws on an unknown id", async () => {
    const repo = repoWith();
    await expect(repo.release(item(9).id)).rejects.toBeInstanceOf(
      ItemNotFoundError,
    );
  });
});

describe("in-memory items repository, who may rename", () => {
  const bob = { userId: "00000000-0000-4000-8000-0000000000b1", name: "Bob" };

  it("lets the owner of a space rename an item another member added", async () => {
    const repo = createInMemoryItemsRepository({
      seed: [item(1, { spaceId: BOOK_CLUB, addedBy: bob })],
      ownsSpace: () => true,
    });
    expect(await repo.rename(item(1).id, "Our title")).toMatchObject({
      title: "Our title",
    });
  });

  it("refuses a member renaming what someone else added, but not their own", async () => {
    const repo = createInMemoryItemsRepository({
      seed: [
        item(1, { spaceId: BOOK_CLUB, addedBy: bob }),
        item(2, { spaceId: BOOK_CLUB }),
      ],
      ownsSpace: (id) => id !== BOOK_CLUB,
    });
    await expect(repo.rename(item(1).id, "Mine now")).rejects.toMatchObject({
      code: "rename_not_allowed",
    });
    expect(await repo.rename(item(2).id, "Mine")).toMatchObject({
      title: "Mine",
    });
  });

  it("owns every space unless told otherwise", async () => {
    const repo = repoWith([item(1, { addedBy: bob })]);
    expect(await repo.rename(item(1).id, "Fine")).toMatchObject({
      title: "Fine",
    });
  });

  it("says an item in Let go is not found before it says anything about permission", async () => {
    const repo = createInMemoryItemsRepository({
      seed: [expired(1)].map((i) => ({ ...i, addedBy: bob })),
      ownsSpace: () => false,
    });
    await expect(repo.rename(item(1).id, "Late")).rejects.toBeInstanceOf(
      ItemNotFoundError,
    );
  });
});

// On the real clock, like a database, with an item that won't expire during
// the run.
describeItemsRepositoryContract("in-memory", async () => {
  const seeded = testItem(item(1).id);
  const theirs = testItem(item(2).id, {
    spaceId: BOOK_CLUB,
    addedBy: { userId: "00000000-0000-4000-8000-0000000000b1", name: "Bob" },
  });
  return {
    repository: createInMemoryItemsRepository({
      seed: [seeded, theirs],
      ownsSpace: (id) => id !== BOOK_CLUB,
    }),
    spaceId: seeded.spaceId,
    itemId: seeded.id,
    notRenamableItemId: theirs.id,
  };
});
