import { z } from "zod";

/** What a card, the save sheet or the finish prompt hands to the space note. */
export const NoteEntrySchema = z.object({
  text: z.string().trim().min(1, "Write something to add"),
  title: z.string().trim().min(1),
  url: z.url(),
});

export type NoteEntry = z.infer<typeof NoteEntrySchema>;

/**
 * One entry as it sits in the space note: a header with the item's title and link as they
 * are now, so the reference survives the card being released and deleted, then the text.
 */
export function formatNoteEntry({ text, title, url }: NoteEntry): string {
  // A title with line breaks would split the header, so it is kept on one line.
  const oneLine = title.replace(/\s+/g, " ").trim();
  return `From "${oneLine}" · ${url}\n${text}`;
}
