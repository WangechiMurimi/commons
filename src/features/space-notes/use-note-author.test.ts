import { writerName } from "./use-note-author";

describe("writerName", () => {
  it("is the part of the email before the @", () => {
    expect(writerName({ userId: "u", email: "reader@commons.example" })).toBe(
      "reader",
    );
  });

  it("falls back to A member without a session", () => {
    expect(writerName(null)).toBe("A member");
  });
});
