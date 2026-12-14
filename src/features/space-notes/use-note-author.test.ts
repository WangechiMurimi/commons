import { writerName } from "./use-note-author";

describe("writerName", () => {
  it("is the display name when there is one", () => {
    expect(writerName("Wangechi")).toBe("Wangechi");
  });

  it.each([undefined, null, "", "   "])(
    "is A member without a name (%j)",
    (name) => {
      expect(writerName(name)).toBe("A member");
    },
  );
});
