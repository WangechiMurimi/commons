// The save-item contract, shared by the Edge Function and the app's
// capture repository so the two can't drift apart.
import { z } from "zod";
import { MAX_URL_LENGTH } from "./normalize-url.ts";

export const MAX_NOTE_LENGTH = 2000;

/**
 * A trimmed note within the limit. Counts code points, as Postgres
 * char_length does; String.length would count each emoji twice.
 */
export const NoteTextSchema = z
  .string()
  .trim()
  .refine(
    (note) => [...note].length <= MAX_NOTE_LENGTH,
    "Notes can be up to 2,000 characters",
  );

export const SaveItemRequestSchema = z.object({
  // guid, not uuid: seeded and test ids don't carry an RFC version digit.
  spaceId: z.guid("Choose a space"),
  url: z
    .string()
    .trim()
    .min(1, "Enter a link")
    .max(MAX_URL_LENGTH, "Links can be up to 2,048 characters"),
  note: NoteTextSchema.optional().transform((note) => note || undefined),
});

export type SaveItemRequest = z.input<typeof SaveItemRequestSchema>;

export const SaveOutcomeSchema = z.enum([
  "saved",
  "already_saved",
  "revisited",
]);

export type SaveOutcome = z.infer<typeof SaveOutcomeSchema>;

export const SaveItemResultSchema = z.object({
  itemId: z.guid(),
  outcome: SaveOutcomeSchema,
  expiresAt: z.iso.datetime({ offset: true }),
});

export type SaveItemResult = z.infer<typeof SaveItemResultSchema>;

export const SaveItemErrorCodeSchema = z.enum([
  "invalid_request",
  "unauthorized",
  "space_not_found",
  "space_full",
  "server_error",
]);

export type SaveItemErrorCode = z.infer<typeof SaveItemErrorCodeSchema>;

export const SaveItemErrorBodySchema = z.object({
  error: SaveItemErrorCodeSchema,
  message: z.string(),
});

export type SaveItemErrorBody = z.infer<typeof SaveItemErrorBodySchema>;

/** User-facing wording for each failure, shared by the server and the app. */
export const SAVE_ITEM_ERROR_MESSAGES: Record<SaveItemErrorCode, string> = {
  invalid_request: "Check the link and try again.",
  unauthorized: "Sign in to save links.",
  space_not_found: "This space isn't available.",
  space_full: "This space is full. Review it to free a slot.",
  server_error: "Couldn't save the link. Try again.",
};
