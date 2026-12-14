import { DEMO_ITEMS, DEMO_SPACE_IDS, DEMO_SPACE_NOTES } from "./demo-data";

const noteOf = (spaceId: string) =>
  DEMO_SPACE_NOTES.find((n) => n.spaceId === spaceId)?.body ?? "";

describe("demo space notes", () => {
  it("holds each demo item's old note as an entry under that item's title and link", () => {
    const item = DEMO_ITEMS.find((i) => i.title === "The art of slowing down");
    expect(item).toBeDefined();
    expect(noteOf(DEMO_SPACE_IDS.design)).toContain(
      `From "The art of slowing down" · ${item?.url}\nRevisit the idea of intentional design.`,
    );
  });

  it.each([
    [
      "Designing for finite feeds",
      DEMO_SPACE_IDS.design,
      "Compare with the card deck idea.",
    ],
    [
      "Why we save things we never read",
      DEMO_SPACE_IDS.read,
      "Read-later guilt — thesis?",
    ],
    [
      "Ferry routes on the Kenyan coast",
      DEMO_SPACE_IDS.travels,
      "For the April trip.",
    ],
  ])("moves the note on %s", (title, spaceId, text) => {
    const item = DEMO_ITEMS.find((i) => i.title === title);
    expect(noteOf(spaceId)).toContain(
      `From "${title}" · ${item?.url}\n${text}`,
    );
  });

  it("keeps the notes the spaces already had, before the entries", () => {
    const body = noteOf(DEMO_SPACE_IDS.design);
    expect(body.startsWith("What makes an interface feel deliberate")).toBe(
      true,
    );
    expect(body.indexOf("Thinking about the relationship")).toBeLessThan(
      body.indexOf("From "),
    );
  });

  it("puts an item's entry in its own space's note only", () => {
    expect(noteOf(DEMO_SPACE_IDS.world)).not.toContain("From ");
  });
});
