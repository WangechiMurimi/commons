import { UpdateItemNoteSchema } from "./item-note-schema";
import type { ItemNoteResult, UpdateItemNote } from "./item-note-schema";

export type ItemNoteErrorCode = "item_not_found" | "server_error";

const MESSAGES: Record<ItemNoteErrorCode, string> = {
  item_not_found: "This item isn't available any more.",
  server_error: "Couldn't save the note. Try again.",
};

/** A note update the server refused; `message` is safe to show the user. */
export class ItemNoteError extends Error {
  readonly code: ItemNoteErrorCode;

  constructor(code: ItemNoteErrorCode) {
    super(MESSAGES[code]);
    this.name = "ItemNoteError";
    this.code = code;
  }
}

export interface ItemsRepository {
  /**
   * Sets the signed-in member's note on an item; a blank note removes it.
   * Validates with UpdateItemNoteSchema (throws ZodError). Unknown items,
   * other members' items and items the member hasn't seen yet all throw
   * ItemNoteError "item_not_found", so nothing reveals which items exist.
   */
  updateNote(input: UpdateItemNote): Promise<ItemNoteResult>;
}

/** `notes` lists the items the user has a row for, with their notes. */
export function createInMemoryItemsRepository(
  opts: { notes?: Record<string, string | null> } = {},
): ItemsRepository {
  const notes = new Map(Object.entries(opts.notes ?? {}));

  return {
    async updateNote(input) {
      const { itemId, note } = UpdateItemNoteSchema.parse(input);
      if (!notes.has(itemId)) throw new ItemNoteError("item_not_found");
      notes.set(itemId, note);
      return { itemId, note };
    },
  };
}
