import { formatNoteEntry, NoteEntrySchema } from "./note-entry";
import type { NoteEntry } from "./note-entry";
import { SpaceNoteBodySchema } from "./space-note-schema";
import type { SpaceNote } from "./space-note-schema";

/**
 * The note changed since the version a save started from, by another member's save or by an
 * entry appended from a card, so the save was refused rather than overwrite it (#141).
 */
export class SpaceNoteConflictError extends Error {
  constructor() {
    super("The space note changed since it was read");
    this.name = "SpaceNoteConflictError";
  }
}

export interface SpaceNotesRepository {
  /** Null until the space has a note. */
  get(spaceId: string): Promise<SpaceNote | null>;
  /**
   * Replaces the whole note, if it is still at `expectedVersion`: the version the text was
   * based on. In memory, a space with no note yet is at version 0; in Supabase every space has
   * a note, so a null `get` means the space can't be read and `save` throws. Otherwise throws
   * SpaceNoteConflictError and changes nothing, so a stale autosave can't drop entries added
   * meanwhile. Throws ZodError on an invalid body.
   */
  save(
    spaceId: string,
    body: string,
    expectedVersion: number,
  ): Promise<SpaceNote>;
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
}

export function createInMemorySpaceNotesRepository(
  opts: { seed?: SpaceNote[]; now?: () => Date } = {},
): SpaceNotesRepository {
  const now = opts.now ?? (() => new Date());
  const notes = new Map(opts.seed?.map((note) => [note.spaceId, note]));

  function write(spaceId: string, body: string) {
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
    async save(spaceId, body, expectedVersion) {
      if ((notes.get(spaceId)?.version ?? 0) !== expectedVersion) {
        throw new SpaceNoteConflictError();
      }
      return write(spaceId, body);
    },
    async append(spaceId, entry) {
      const formatted = formatNoteEntry(NoteEntrySchema.parse(entry));
      const existing = notes.get(spaceId)?.body ?? "";
      return write(
        spaceId,
        existing.trim() ? `${existing}\n\n${formatted}` : formatted,
      );
    },
  };
}
