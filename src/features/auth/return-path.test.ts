import { describe, expect, it } from "vitest";
import { returnPath } from "./return-path";

describe("returnPath", () => {
  it("keeps a same-origin path with its query and hash", () => {
    expect(returnPath({ from: "/save?url=https%3A%2F%2Fa.example#top" })).toBe(
      "/save?url=https%3A%2F%2Fa.example#top",
    );
  });

  it.each([
    "//evil.example",
    "/\\evil.example",
    "\\/evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "https://evil.example/",
    "javascript:alert(1)",
    "settings",
    "",
  ])("goes home for %j", (from) => {
    expect(returnPath({ from })).toBe("/");
  });

  it("goes home without a saved path", () => {
    expect(returnPath(null)).toBe("/");
    expect(returnPath({ from: 42 })).toBe("/");
  });
});
