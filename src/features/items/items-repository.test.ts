import type { Item } from "./item-schema";
import {
  createInMemoryItemsRepository,
  DuplicateItemError,
  ItemNotFoundError,
} from "./items-repository";
import { NOT_FINISHED_BONUS_DAYS, SWAP_BONUS_DAYS } from "./rules";

const item = (n: number, extra: Partial<Item> = {}): Item => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  spaceId: "00000000-0000-4000-8000-0000000000a1",
  url: `https://example.com/${n}`,
  title: `Item ${n}`,
  source: "RSS",
  kind: "article",
  meta: "5 min read",
  daysLeft: 10,
  status: "waiting",
  swapBonusUsed: false,
  notFinishedBonusUsed: false,
  ...extra,
});

describe("in-memory items repository", () => {
  it("releases an item to Let go and restores it", async () => {
    const repo = createInMemoryItemsRepository({ seed: [item(1)] });
    expect(await repo.release(item(1).id)).toMatchObject({
      status: "let-go",
      letGoReason: "Released",
    });
    expect(await repo.restore(item(1).id)).toMatchObject({
      status: "waiting",
      letGoReason: undefined,
    });
  });

  it("shelves an unfinished item with its stop point, newest first", async () => {
    const repo = createInMemoryItemsRepository({ seed: [item(1), item(2)] });
    await repo.markUnfinished(item(2).id, "  Stopped at 04:10 ");
    const [first] = await repo.list();
    expect(first).toMatchObject({
      id: item(2).id,
      status: "in-progress",
      stop: "Stopped at 04:10",
    });
  });

  it("adds a month to the timer the first time an item is marked not finished", async () => {
    const repo = createInMemoryItemsRepository({ seed: [item(1)] });
    expect(await repo.markUnfinished(item(1).id, "Slide 4")).toMatchObject({
      daysLeft: 10 + NOT_FINISHED_BONUS_DAYS,
      notFinishedBonusUsed: true,
    });
    await repo.setBack(item(1).id);
    expect(await repo.markUnfinished(item(1).id, "Slide 6")).toMatchObject({
      daysLeft: 10 + NOT_FINISHED_BONUS_DAYS + SWAP_BONUS_DAYS,
    });
  });

  it("falls back to a generic stop point when none is given", async () => {
    const repo = createInMemoryItemsRepository({ seed: [item(1)] });
    expect(await repo.markUnfinished(item(1).id, "")).toMatchObject({
      stop: "Partway through",
    });
  });

  it("finishes an item into Let go and clears its stop point", async () => {
    const repo = createInMemoryItemsRepository({
      seed: [item(1, { status: "in-progress", stop: "Slide 4" })],
    });
    expect(await repo.finish(item(1).id)).toMatchObject({
      status: "let-go",
      letGoReason: "Finished",
      stop: undefined,
    });
  });

  it("gives the swap bonus only once when setting an item back", async () => {
    const repo = createInMemoryItemsRepository({
      seed: [
        item(1, {
          status: "in-progress",
          stop: "Slide 4",
          notFinishedBonusUsed: true,
        }),
      ],
    });
    const back = await repo.setBack(item(1).id);
    expect(back).toMatchObject({
      status: "waiting",
      daysLeft: 10 + SWAP_BONUS_DAYS,
    });
    await repo.markUnfinished(item(1).id, "Slide 5");
    expect(await repo.setBack(item(1).id)).toMatchObject({
      daysLeft: 10 + SWAP_BONUS_DAYS,
    });
  });

  it("saves a new waiting item and refuses the same link twice in a space", async () => {
    const repo = createInMemoryItemsRepository();
    const input = {
      spaceId: item(1).spaceId,
      url: "https://example.com/new",
      title: "New",
      source: "RSS",
      kind: "article" as const,
      meta: "",
      note: "",
    };
    expect(await repo.save(input)).toMatchObject({
      status: "waiting",
      daysLeft: 90,
      note: undefined,
    });
    await expect(repo.save(input)).rejects.toBeInstanceOf(DuplicateItemError);
  });

  it("throws on an unknown id", async () => {
    const repo = createInMemoryItemsRepository();
    await expect(repo.release(item(9).id)).rejects.toBeInstanceOf(
      ItemNotFoundError,
    );
  });
});
