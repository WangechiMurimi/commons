import { z } from "zod";
import { MAX_NOTE_LENGTH } from "../../../supabase/functions/_shared/save-item-schema.ts";

// Capture and the card share one limit, which matches the check on
// member_item_state.note.
export { MAX_NOTE_LENGTH };

/** An item note as the user typed it. A blank note means no note. */
export const ItemNoteSchema = z
  .string()
  .trim()
  .max(MAX_NOTE_LENGTH, "Notes can be up to 2,000 characters")
  .transform((note) => note || null);

export const UpdateItemNoteSchema = z.object({
  // guid, not uuid: seeded and test ids don't carry an RFC version digit.
  itemId: z.guid("Choose an item"),
  note: ItemNoteSchema,
});

export type UpdateItemNote = z.input<typeof UpdateItemNoteSchema>;

/** A member_item_state row as the database returns it. */
export const ItemNoteRowSchema = z.object({
  item_id: z.guid(),
  note: z.string().nullable(),
});

export const ItemNoteResultSchema = z.object({
  itemId: z.guid(),
  note: z.string().nullable(),
});

export type ItemNoteResult = z.infer<typeof ItemNoteResultSchema>;
