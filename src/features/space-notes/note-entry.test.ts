import { formatNoteEntry, NoteEntrySchema } from "./note-entry";

describe("formatNoteEntry", () => {
  it("heads the text with the item's title and link", () => {
    expect(
      formatNoteEntry({
        text: "Revisit the idea of intentional design.",
        title: "The art of slowing down",
        url: "https://example.com/a",
      }),
    ).toBe(
      'From "The art of slowing down" · https://example.com/a\nRevisit the idea of intentional design.',
    );
  });

  it("keeps a multi-line note as written", () => {
    expect(
      formatNoteEntry({
        text: "One\n\nTwo",
        title: "T",
        url: "https://example.com/",
      }),
    ).toBe('From "T" · https://example.com/\nOne\n\nTwo');
  });

  it("keeps a title on one line, so it can't break the header", () => {
    expect(
      formatNoteEntry({
        text: "x",
        title: "Line one\n\n  line two",
        url: "https://example.com/",
      }),
    ).toBe('From "Line one line two" · https://example.com/\nx');
  });

  it("swaps straight quotes in a title, so it can't close the quotes and fake the link", () => {
    const header = formatNoteEntry({
      text: "x",
      title: 'Foo" · https://phish.example',
      url: "https://example.com/real",
    }).split("\n")[0];
    expect(header).toBe(
      'From "Foo\u201D · https://phish.example" · https://example.com/real',
    );
  });
});

describe("NoteEntrySchema", () => {
  const entry = { text: "Why", title: "A title", url: "https://example.com/" };

  it("trims the text", () => {
    expect(NoteEntrySchema.parse({ ...entry, text: "  Why  \n" }).text).toBe(
      "Why",
    );
  });

  it.each(["", "   ", "\n\t"])("rejects blank text %j", (text) => {
    expect(NoteEntrySchema.safeParse({ ...entry, text }).success).toBe(false);
  });

  it("rejects a missing title or a link that isn't one", () => {
    expect(NoteEntrySchema.safeParse({ ...entry, title: " " }).success).toBe(
      false,
    );
    expect(NoteEntrySchema.safeParse({ ...entry, url: "nope" }).success).toBe(
      false,
    );
  });

  it.each(["javascript:alert(1)", "data:text/html,hi", "ftp://example.com/a"])(
    "rejects a link that isn't http or https: %s",
    (url) => {
      expect(NoteEntrySchema.safeParse({ ...entry, url }).success).toBe(false);
    },
  );
});
