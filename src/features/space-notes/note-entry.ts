import { z } from "zod";

/** What a card, the save sheet or the finish prompt hands to the space note. */
export const NoteEntrySchema = z.object({
  text: z.string().trim().min(1, "Write something to add"),
  title: z.string().trim().min(1),
  // Same rule as the save sheet's LinkSchema; z.url() alone lets javascript: and data: through.
  url: z.url({ protocol: /^https?$/ }),
});

export type NoteEntry = z.infer<typeof NoteEntrySchema>;

/**
 * One entry as it sits in the space note: a header with the item's title and link as they
 * are now, so the reference survives the card being released and deleted, then the text.
 */
export function formatNoteEntry({ text, title, url }: NoteEntry): string {
  // A title with line breaks would split the header, so it is kept on one line.
  // A straight quote would close the title early and let it pass off its own text as the link.
  const oneLine = title.replace(/\s+/g, " ").replace(/"/g, "\u201D").trim();
  return `From "${oneLine}" · ${url}\n${text}`;
}
