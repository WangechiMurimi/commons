import { UpdateItemNoteSchema } from "./item-note-schema";
import type { ItemNoteResult, UpdateItemNote } from "./item-note-schema";
import { NewItemSchema, StopSchema } from "./item-schema";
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

export type ItemNoteErrorCode = "item_not_found" | "server_error";

const NOTE_ERROR_MESSAGES: Record<ItemNoteErrorCode, string> = {
  item_not_found: "This item isn't available any more.",
  server_error: "Couldn't save the note. Try again.",
};

/** A note update the server refused; `message` is safe to show the user. */
export class ItemNoteError extends Error {
  readonly code: ItemNoteErrorCode;

  constructor(code: ItemNoteErrorCode) {
    super(NOTE_ERROR_MESSAGES[code]);
    this.name = "ItemNoteError";
    this.code = code;
  }
}

export type ItemActionErrorCode =
  | "invalid_link"
  | "space_not_found"
  | "space_full"
  | "space_deleted"
  | "shelf_full"
  | "server_error";

const ACTION_ERROR_MESSAGES: Record<ItemActionErrorCode, string> = {
  invalid_link: "Enter a link that starts with http:// or https://.",
  space_not_found: "This space isn't available any more.",
  space_full: "This space is full. Let something go to make room.",
  space_deleted: "Its space was deleted, so it can't go back there.",
  shelf_full: "The in-progress shelf is full. Set an item back first.",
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
   * Sets the signed-in member's note on an item; a blank note removes it.
   * Validates with UpdateItemNoteSchema (throws ZodError). Unknown items,
   * other members' items and items the member hasn't seen yet all throw
   * ItemNoteError "item_not_found", so nothing reveals which items exist.
   */
  updateNote(input: UpdateItemNote): Promise<ItemNoteResult>;
}

export function createInMemoryItemsRepository(
  opts: { seed?: Item[]; now?: () => Date } = {},
): ItemsRepository {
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
        note: parsed.note || undefined,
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
    async updateNote(input) {
      const { itemId, note } = UpdateItemNoteSchema.parse(input);
      if (!items.some((i) => i.id === itemId)) {
        throw new ItemNoteError("item_not_found");
      }
      update(itemId, (item) => ({ ...item, note: note ?? undefined }));
      return { itemId, note };
    },
  };
}
