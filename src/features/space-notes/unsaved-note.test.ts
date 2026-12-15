import { isNoteUnsaved } from "./unsaved-note";

describe("isNoteUnsaved", () => {
  it("is false when nothing is being edited or saved", () => {
    expect(isNoteUnsaved({ draft: null, isPending: false })).toBe(false);
  });

  it("is true while there is a draft, even an emptied one", () => {
    expect(isNoteUnsaved({ draft: "text", isPending: false })).toBe(true);
    expect(isNoteUnsaved({ draft: "", isPending: false })).toBe(true);
  });

  it("is true while a save is in flight, as the server copy isn't final yet", () => {
    expect(isNoteUnsaved({ draft: null, isPending: true })).toBe(true);
  });
});
