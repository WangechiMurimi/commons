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

  describe("the writer's name", () => {
    const base = { text: "x", title: "T", url: "https://example.com/" };

    it("ends the header with the writer's name when there is one", () => {
      expect(formatNoteEntry({ ...base, author: "Wangechi" })).toBe(
        'From "T" · https://example.com/ · Wangechi\nx',
      );
    });

    it("leaves the header as it was without a name", () => {
      expect(formatNoteEntry(base)).toBe('From "T" · https://example.com/\nx');
    });

    it("keeps a name on one line and swaps straight quotes in it", () => {
      expect(formatNoteEntry({ ...base, author: 'Ann\n"the" \t Great' })).toBe(
        'From "T" · https://example.com/ · Ann \u201Dthe\u201D Great\nx',
      );
    });

    it("can't add another segment that looks like a link", () => {
      const header = formatNoteEntry({
        ...base,
        author: "Ann \u00B7 https://phish.example",
      }).split("\n")[0];
      expect(header?.split(" \u00B7 ")).toHaveLength(3);
    });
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

  it("takes an optional name, and treats a blank one as none", () => {
    expect(NoteEntrySchema.parse({ ...entry, author: " Ann " }).author).toBe(
      "Ann",
    );
    expect(NoteEntrySchema.safeParse({ ...entry, author: "  " }).success).toBe(
      false,
    );
    expect(NoteEntrySchema.parse(entry).author).toBeUndefined();
  });
});
