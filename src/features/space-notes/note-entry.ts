import { z } from "zod";

/** What a card, the save sheet or the finish prompt hands to the space note. */
export const NoteEntrySchema = z.object({
  text: z.string().trim().min(1, "Write something to add"),
  title: z.string().trim().min(1),
  // Same rule as the save sheet's LinkSchema; z.url() alone lets javascript: and data: through.
  url: z.url({ protocol: /^https?$/ }),
  /** Who wrote it, for a shared space only; a personal space's header leaves it out. */
  author: z.string().trim().min(1).optional(),
});

export type NoteEntry = z.infer<typeof NoteEntrySchema>;

/**
 * One entry as it sits in the space note: a header with the item's title and link as they
 * are now, so the reference survives the card being released and deleted, then the text.
 */
export function formatNoteEntry({
  text,
  title,
  url,
  author,
}: NoteEntry): string {
  // A title with line breaks would split the header, so it is kept on one line.
  // A straight quote would close the title early and let it pass off its own text as the link.
  const oneLine = title.replace(/\s+/g, " ").replace(/"/g, "\u201D").trim();
  const header = `From "${oneLine}" · ${url}`;
  if (author === undefined) return `${header}\n${text}`;
  // The name is free text after the last separator: a "·" in it would start another segment.
  const name = author
    .replace(/\s+/g, " ")
    .replace(/"/g, "\u201D")
    .replace(/\u00B7/g, "-")
    .trim();
  return `${header} · ${name}\n${text}`;
}
