import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z, ZodError } from "zod";
import { formatNoteEntry, NoteEntrySchema } from "./note-entry";
import { SPACE_NOTE_MAX, SpaceNoteBodySchema } from "./space-note-schema";
import type { SpaceNote } from "./space-note-schema";
import { SpaceNoteConflictError } from "./space-notes-repository";
import type { SpaceNotesRepository } from "./space-notes-repository";

// guid, not uuid: seeded and test ids don't carry an RFC version digit.
const SpaceNoteRowSchema = z.object({
  space_id: z.guid(),
  body: z.string(),
  version: z.int().min(1),
  // Postgres returns timestamptz with an offset, such as +00:00.
  updated_at: z.iso.datetime({ offset: true }),
});

const COLUMNS = "space_id, body, version, updated_at";

function toNote(row: unknown): SpaceNote {
  const parsed = SpaceNoteRowSchema.parse(row);
  return {
    spaceId: parsed.space_id,
    body: parsed.body,
    version: parsed.version,
    updatedAt: new Date(parsed.updated_at).toISOString(),
  };
}

/** The table's 100,000-character check, reported as the in-memory repository reports it. */
function tooLong(): ZodError {
  return new ZodError([
    {
      code: "too_big",
      origin: "string",
      maximum: SPACE_NOTE_MAX,
      inclusive: true,
      path: [],
      message: "Keep the note to 100,000 characters or fewer",
      input: undefined,
    },
  ]);
}

// Codes, not message text, so a reworded exception in a migration can't change the mapping (#133).
function failure(error: PostgrestError): Error {
  if (error.code === "23514") return tooLong();
  // check_space_note_version's refusal. The guarded update shouldn't reach it, but if the
  // query changes, a stale save must still read as a conflict.
  if (error.code === "40001") return new SpaceNoteConflictError();
  return new Error(`Space note request failed (${error.code})`);
}

/**
 * Space notes in Supabase (ADR 0012, ADR 0019). Every space gets its note row when it is
 * created, so `get` returns null only for a space the caller can't read. A note goes when
 * its space is permanently deleted.
 */
export function createSupabaseSpaceNotesRepository(
  client: SupabaseClient,
): SpaceNotesRepository {
  async function get(spaceId: string): Promise<SpaceNote | null> {
    const { data, error } = await client
      .from("space_notes")
      .select(COLUMNS)
      .eq("space_id", spaceId)
      .maybeSingle();
    if (error) throw failure(error);
    return data === null ? null : toNote(data);
  }

  return {
    get,

    async save(spaceId, body, expectedVersion) {
      const parsedBody = SpaceNoteBodySchema.parse(body);
      // Only the version that was read is replaced. A concurrent write waits for the row,
      // then finds the version moved on and updates nothing. check_space_note_version
      // requires exactly this one-step bump.
      const { data, error } = await client
        .from("space_notes")
        .update({ body: parsedBody, version: expectedVersion + 1 })
        .eq("space_id", spaceId)
        .eq("version", expectedVersion)
        .select(COLUMNS)
        .maybeSingle();
      if (error) throw failure(error);
      if (data !== null) return toNote(data);
      // Nothing updated: either the note moved on, or the caller can't see this space.
      if ((await get(spaceId)) !== null) throw new SpaceNoteConflictError();
      throw new Error("Space note not found");
    },

    async append(spaceId, entry) {
      const formatted = formatNoteEntry(NoteEntrySchema.parse(entry));
      const { data, error } = await client
        .rpc("append_space_note", {
          target_space_id: spaceId,
          entry: formatted,
        })
        .single();
      if (error) throw failure(error);
      return toNote(data);
    },
  };
}
