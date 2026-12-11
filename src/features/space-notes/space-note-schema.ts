import { z } from "zod";

// Matches the space_notes.body check in the database migration (ADR 0015).
export const SPACE_NOTE_MAX = 100_000;

// No trim: leading spaces and blank lines are part of what the user wrote.
export const SpaceNoteBodySchema = z
  .string()
  .max(SPACE_NOTE_MAX, "Keep the note to 100,000 characters or fewer");

export const SpaceNoteSchema = z.object({
  spaceId: z.uuid(),
  body: SpaceNoteBodySchema,
  updatedAt: z.iso.datetime(),
});

export type SpaceNote = z.infer<typeof SpaceNoteSchema>;
