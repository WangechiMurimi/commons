import { NewItemSchema, StopSchema, TitleSchema } from "./item-schema";
import type { Item, LetGoReason, NewItem } from "./item-schema";
import {
  ITEM_TIMER_DAYS,
  LET_GO_RETENTION_DAYS,
  NOT_FINISHED_BONUS_DAYS,
  SWAP_BONUS_DAYS,
  addDays,
  restoreOptions,
} from "./rules";
import type { RestoreDays } from "./rules";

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

export class RestoreNotAllowedError extends Error {
  constructor(id: string) {
    super(`Item ${id} has no restore of that length left`);
    this.name = "RestoreNotAllowedError";
  }
}

export type ItemActionErrorCode =
  | "invalid_link"
  | "space_not_found"
  | "space_full"
  | "space_deleted"
  | "shelf_full"
  | "rename_not_allowed"
  | "server_error";

const ACTION_ERROR_MESSAGES: Record<ItemActionErrorCode, string> = {
  invalid_link: "Enter a link that starts with http:// or https://.",
  space_not_found: "This space isn't available any more.",
  space_full: "This space is full. Let something go to make room.",
  space_deleted: "Its space was deleted, so it can't go back there.",
  shelf_full: "The in-progress shelf is full. Set an item back first.",
  rename_not_allowed:
    "Only the person who added this item or the space owner can rename it.",
  server_error: "Something went wrong. Try again.",
};

/** A save or lifecycle change the server refused; `message` is safe to show the user. */
export class ItemActionError extends Error {
  readonly code: ItemActionErrorCode;

  constructor(code: ItemActionErrorCode, message?: string) {
    super(message ?? ACTION_ERROR_MESSAGES[code]);
    this.name = "ItemActionError";
    this.code = code;
  }
}

/**
 * Each change throws ItemNotFoundError for an unknown item, and an
 * ItemActionError when the server refuses it (a full space or shelf, say).
 */
export interface ItemsRepository {
  /**
   * Most recently changed first, so the shelf and Let go list newest first.
   * Unopened items past their timer have expired, and let-go items past 30 days are gone.
   */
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
  /**
   * Returns a Let go item to its space's deck. An expired item needs `days` from what
   * it has left (ADR 0018), or this throws RestoreNotAllowedError.
   */
  restore(id: string, days?: RestoreDays): Promise<Item>;
  /**
   * Renames the item for everyone in its space, leaving its timer and place alone.
   * Throws ZodError for a blank or overlong title, ItemNotFoundError for an item
   * in Let go, and ItemActionError rename_not_allowed when the caller neither
   * added it nor owns the space. The in-memory repository has no members: it
   * refuses only through `ownsSpace`, for items that name another member as adder.
   */
  rename(id: string, title: string): Promise<Item>;
}

export function createInMemoryItemsRepository(
  opts: {
    seed?: Item[];
    now?: () => Date;
    /**
     * Whether the viewer owns the space, which decides who may rename. Defaults to
     * every space. The database refuses a non-adder who isn't the owner, so a demo
     * that seeds other members' items in spaces the viewer doesn't own passes this.
     */
    ownsSpace?: (spaceId: string) => boolean;
  } = {},
): ItemsRepository {
  const ownsSpace = opts.ownsSpace ?? (() => true);
  const now = opts.now ?? (() => new Date());
  let items: Item[] = [...(opts.seed ?? [])];

  // Stands in for the daily expiry and deletion jobs (ADR 0015), applied on each read.
  function sweep() {
    const time = now().getTime();
    const expired = (i: Item) =>
      i.status === "waiting" && Date.parse(i.expiresAt) <= time;
    items = items
      .filter(
        (i) =>
          !i.deletedAt ||
          Date.parse(addDays(i.deletedAt, LET_GO_RETENTION_DAYS)) > time,
      )
      // With no restore time left, Let go could only hold it for nothing (ADR 0018).
      .filter((i) => !(expired(i) && restoreOptions(i).length === 0))
      .map((i) =>
        expired(i)
          ? {
              ...i,
              status: "let-go" as const,
              letGoReason: "Expired" as const,
              deletedAt: i.expiresAt,
            }
          : i,
      );
  }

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
    deletedAt: now().toISOString(),
    stop: undefined,
  });

  return {
    async list() {
      sweep();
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
        id: crypto.randomUUID(),
        expiresAt: addDays(now().toISOString(), ITEM_TIMER_DAYS),
        status: "waiting",
        swapBonusUsed: false,
        notFinishedBonusUsed: false,
        restoreDaysUsed: 0,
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
        expiresAt: item.notFinishedBonusUsed
          ? item.expiresAt
          : addDays(item.expiresAt, NOT_FINISHED_BONUS_DAYS),
        notFinishedBonusUsed: true,
      }));
    },
    async setBack(id) {
      return update(id, (item) => ({
        ...item,
        status: "waiting",
        stop: undefined,
        expiresAt: item.swapBonusUsed
          ? item.expiresAt
          : addDays(item.expiresAt, SWAP_BONUS_DAYS),
        swapBonusUsed: true,
      }));
    },
    async restore(id, days) {
      // An item past its 30 days is already gone, even if nothing has listed since.
      sweep();
      return update(id, (item) => {
        const restored = {
          ...item,
          status: "waiting" as const,
          letGoReason: undefined,
          deletedAt: undefined,
        };
        if (item.letGoReason !== "Expired") return restored;
        if (days === undefined || !restoreOptions(item).includes(days)) {
          throw new RestoreNotAllowedError(id);
        }
        return {
          ...restored,
          expiresAt: addDays(now().toISOString(), days),
          restoreDaysUsed: item.restoreDaysUsed + days,
        };
      });
    },
    async rename(id, title) {
      const parsed = TitleSchema.parse(title);
      // An item past its timer is in Let go, even if nothing has listed since.
      sweep();
      const item = items.find((i) => i.id === id);
      if (!item || item.status === "let-go") throw new ItemNotFoundError(id);
      // addedBy names only other members, so an item without it is the viewer's own.
      if (item.addedBy && !ownsSpace(item.spaceId)) {
        throw new ItemActionError("rename_not_allowed");
      }
      const renamed = { ...item, title: parsed };
      // A new title isn't a move, so the item keeps its place in the list.
      items = items.map((i) => (i.id === id ? renamed : i));
      return renamed;
    },
  };
}
