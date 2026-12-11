import { SpaceNoteBodySchema } from "./space-note-schema";
import type { SpaceNote } from "./space-note-schema";

export interface SpaceNotesRepository {
  /** Null until the space's note is first saved. */
  get(spaceId: string): Promise<SpaceNote | null>;
  /** Replaces the whole note. Throws ZodError on an invalid body. */
  save(spaceId: string, body: string): Promise<SpaceNote>;
  /** Drops the note of a deleted space. */
  remove(spaceId: string): Promise<void>;
}

export function createInMemorySpaceNotesRepository(
  opts: { seed?: SpaceNote[]; now?: () => Date } = {},
): SpaceNotesRepository {
  const now = opts.now ?? (() => new Date());
  const notes = new Map(opts.seed?.map((note) => [note.spaceId, note]));

  return {
    async get(spaceId) {
      return notes.get(spaceId) ?? null;
    },
    async save(spaceId, body) {
      const note: SpaceNote = {
        spaceId,
        body: SpaceNoteBodySchema.parse(body),
        updatedAt: now().toISOString(),
      };
      notes.set(spaceId, note);
      return note;
    },
    async remove(spaceId) {
      notes.delete(spaceId);
    },
  };
}
