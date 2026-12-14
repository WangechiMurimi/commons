import { formatNoteEntry, NoteEntrySchema } from "./note-entry";
import type { NoteEntry } from "./note-entry";
import { SpaceNoteBodySchema } from "./space-note-schema";
import type { SpaceNote } from "./space-note-schema";

export interface SpaceNotesRepository {
  /** Null until the space's note is first saved. */
  get(spaceId: string): Promise<SpaceNote | null>;
  /** Replaces the whole note. Throws ZodError on an invalid body. */
  save(spaceId: string, body: string): Promise<SpaceNote>;
  /**
   * Adds one entry after what is written, after a blank line, headed with the item's title
   * and link (formatNoteEntry), and returns the saved note. Trims the text; throws ZodError
   * for a blank entry or when the note would pass SPACE_NOTE_MAX, and keeps the note as it was.
   *
   * For the Supabase version: one atomic RPC, `append_space_note(space_id, text)`, because
   * members of a shared space append at the same time and a read-then-save would drop entries.
   * Members only; the entry is formatted before the call. Mappers normalise `updated_at` with
   * `new Date(x).toISOString()`.
   *
   * `author` is set only for a shared space, and the header then ends with ` · <name>`
   * (ADR 0019). `save_item` builds the same header server-side from `profiles.name` (#121),
   * falling back to "A member" and never to the email, since other members read it. The two
   * stay in step: formatNoteEntry is the reference, including how it collapses line
   * breaks, swaps `"` for `”` and replaces a `·` inside the name.
   *
   * `version` counts saves and appends of that note, starting at 1: the column is bumped by
   * `save` and by `append_space_note` in the same statement as the body. Map it through as is;
   * the app orders replies by it, never by `updated_at` (`now()` is the transaction's start).
   */
  append(spaceId: string, entry: NoteEntry): Promise<SpaceNote>;
  /** Drops the note of a deleted space. */
  remove(spaceId: string): Promise<void>;
}

export function createInMemorySpaceNotesRepository(
  opts: { seed?: SpaceNote[]; now?: () => Date } = {},
): SpaceNotesRepository {
  const now = opts.now ?? (() => new Date());
  const notes = new Map(opts.seed?.map((note) => [note.spaceId, note]));

  async function save(spaceId: string, body: string) {
    const note: SpaceNote = {
      spaceId,
      body: SpaceNoteBodySchema.parse(body),
      updatedAt: now().toISOString(),
      version: (notes.get(spaceId)?.version ?? 0) + 1,
    };
    notes.set(spaceId, note);
    return note;
  }

  return {
    async get(spaceId) {
      return notes.get(spaceId) ?? null;
    },
    save,
    async append(spaceId, entry) {
      const formatted = formatNoteEntry(NoteEntrySchema.parse(entry));
      const existing = notes.get(spaceId)?.body ?? "";
      return save(
        spaceId,
        existing.trim() ? `${existing}\n\n${formatted}` : formatted,
      );
    },
    async remove(spaceId) {
      notes.delete(spaceId);
    },
  };
}
