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

  // The URL parser throws on these; RequireAuth saves location.pathname as-is,
  // so a visit to such a path must still let sign-in finish.
  it.each(["//[x", "//%", "//a:b@[::1"])(
    "goes home for %j, which the URL parser rejects",
    (from) => {
      expect(returnPath({ from })).toBe("/");
    },
  );

  it("goes home without a saved path", () => {
    expect(returnPath(null)).toBe("/");
    expect(returnPath({ from: 42 })).toBe("/");
  });
});
