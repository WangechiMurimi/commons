import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ItemNoteRowSchema, UpdateItemNoteSchema } from "./item-note-schema";
import { ItemNoteError } from "./items-repository";
import type { ItemNotesRepository } from "./items-repository";

// RLS lets the update reach only the caller's own row, so at most one comes
// back; none means the item is unknown, someone else's or not yet seen.
const UpdatedRowsSchema = z.array(ItemNoteRowSchema).max(1);

export function createSupabaseItemsRepository(
  client: SupabaseClient,
): ItemNotesRepository {
  return {
    async updateNote(input) {
      const { itemId, note } = UpdateItemNoteSchema.parse(input);
      const { data, error } = await client
        .from("member_item_state")
        .update({ note })
        .eq("item_id", itemId)
        .select("item_id, note");
      if (error) throw new ItemNoteError("server_error");

      const rows = UpdatedRowsSchema.safeParse(data);
      if (!rows.success) throw new ItemNoteError("server_error");

      const [row] = rows.data;
      if (!row) throw new ItemNoteError("item_not_found");
      return { itemId: row.item_id, note: row.note };
    },
  };
}
