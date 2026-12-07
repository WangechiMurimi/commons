import { applyTheme, readStoredTheme, resolveTheme, storeTheme } from "./theme";

function prefersDark(matches: boolean) {
  const original = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    ...original(query),
    matches,
  }));
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});

describe("readStoredTheme", () => {
  it("defaults to system when nothing is stored", () => {
    expect(readStoredTheme()).toBe("system");
  });

  it("returns a stored theme", () => {
    storeTheme("dark");
    expect(readStoredTheme()).toBe("dark");
  });

  it("falls back to system for an unknown stored value", () => {
    localStorage.setItem("commons-theme", "sepia");
    expect(readStoredTheme()).toBe("system");
  });
});

describe("resolveTheme", () => {
  it("follows the system preference for system", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("ignores the system preference for an explicit choice", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("applyTheme", () => {
  it("adds the dark class when the system prefers dark", () => {
    prefersDark(true);
    applyTheme("system");
    expect(document.documentElement).toHaveClass("dark");
  });

  it("removes the dark class for light", () => {
    document.documentElement.classList.add("dark");
    applyTheme("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });
});
