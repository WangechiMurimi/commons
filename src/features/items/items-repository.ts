import { NewItemSchema, StopSchema } from "./item-schema";
import type { Item, LetGoReason, NewItem } from "./item-schema";
import {
  ITEM_TIMER_DAYS,
  NOT_FINISHED_BONUS_DAYS,
  SWAP_BONUS_DAYS,
} from "./rules";

export class ItemNotFoundError extends Error {
  constructor(id: string) {
    super(`No item with id ${id}`);
    this.name = "ItemNotFoundError";
  }
}

export class DuplicateItemError extends Error {
  constructor(url: string) {
    super(`${url} is already in this space`);
    this.name = "DuplicateItemError";
  }
}

export interface ItemsRepository {
  /** Most recently changed first, so the shelf and Let go list newest first. */
  list(): Promise<Item[]>;
  /**
   * Adds a waiting item with a fresh timer. Throws ZodError on invalid input and
   * DuplicateItemError when the link is already waiting or in progress in that space.
   */
  save(input: NewItem): Promise<Item>;
  /** Moves the item to Let go. */
  release(id: string): Promise<Item>;
  /** Moves the item to Let go as finished, leaving the shelf. */
  finish(id: string): Promise<Item>;
  /** Shelves the item with where the user stopped, adding a month to its timer once. */
  markUnfinished(id: string, stop: string): Promise<Item>;
  /** Takes the item off the shelf and back into the deck, with the swap bonus once. */
  setBack(id: string): Promise<Item>;
  /** Returns a Let go item to its space's deck. */
  restore(id: string): Promise<Item>;
}

export function createInMemoryItemsRepository(
  opts: { seed?: Item[] } = {},
): ItemsRepository {
  let items: Item[] = [...(opts.seed ?? [])];

  function update(id: string, change: (item: Item) => Item) {
    const item = items.find((i) => i.id === id);
    if (!item) throw new ItemNotFoundError(id);
    const changed = change(item);
    items = [changed, ...items.filter((i) => i.id !== id)];
    return changed;
  }

  const letGo = (reason: LetGoReason) => (item: Item) => ({
    ...item,
    status: "let-go" as const,
    letGoReason: reason,
    stop: undefined,
  });

  return {
    async list() {
      return [...items];
    },
    async save(input) {
      const parsed = NewItemSchema.parse(input);
      const duplicate = items.some(
        (i) =>
          i.spaceId === parsed.spaceId &&
          i.url === parsed.url &&
          i.status !== "let-go",
      );
      if (duplicate) throw new DuplicateItemError(parsed.url);
      const item: Item = {
        ...parsed,
        note: parsed.note || undefined,
        id: crypto.randomUUID(),
        daysLeft: ITEM_TIMER_DAYS,
        status: "waiting",
        swapBonusUsed: false,
        notFinishedBonusUsed: false,
      };
      items = [item, ...items];
      return item;
    },
    async release(id) {
      return update(id, letGo("Released"));
    },
    async finish(id) {
      return update(id, letGo("Finished"));
    },
    async markUnfinished(id, stop) {
      const parsed = StopSchema.parse(stop) || "Partway through";
      return update(id, (item) => ({
        ...item,
        status: "in-progress",
        stop: parsed,
        daysLeft: item.notFinishedBonusUsed
          ? item.daysLeft
          : item.daysLeft + NOT_FINISHED_BONUS_DAYS,
        notFinishedBonusUsed: true,
      }));
    },
    async setBack(id) {
      return update(id, (item) => ({
        ...item,
        status: "waiting",
        stop: undefined,
        daysLeft: item.swapBonusUsed
          ? item.daysLeft
          : item.daysLeft + SWAP_BONUS_DAYS,
        swapBonusUsed: true,
      }));
    },
    async restore(id) {
      return update(id, (item) => ({
        ...item,
        status: "waiting",
        letGoReason: undefined,
      }));
    },
  };
}
