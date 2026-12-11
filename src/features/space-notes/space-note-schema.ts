import { z } from "zod";

export const SPACE_NOTE_MAX = 20_000;

// No trim: leading spaces and blank lines are part of what the user wrote.
export const SpaceNoteBodySchema = z
  .string()
  .max(SPACE_NOTE_MAX, "Keep the note to 20,000 characters or fewer");

export const SpaceNoteSchema = z.object({
  spaceId: z.uuid(),
  body: SpaceNoteBodySchema,
  updatedAt: z.iso.datetime(),
});

export type SpaceNote = z.infer<typeof SpaceNoteSchema>;
