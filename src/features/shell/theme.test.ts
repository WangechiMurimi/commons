import {
  applyTheme,
  readStoredTheme,
  storeTheme,
  THEME_STORAGE_KEY,
} from "./theme";

describe("readStoredTheme", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to system when nothing is stored", () => {
    expect(readStoredTheme(localStorage)).toBe("system");
  });

  it("returns a stored theme", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "dark");
    expect(readStoredTheme(localStorage)).toBe("dark");
  });

  it("falls back to system for an unknown stored value", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "sepia");
    expect(readStoredTheme(localStorage)).toBe("system");
  });

  it("round-trips through storeTheme", () => {
    storeTheme(localStorage, "light");
    expect(readStoredTheme(localStorage)).toBe("light");
  });
});

describe("applyTheme", () => {
  const root = document.documentElement;
  afterEach(() => root.classList.remove("dark"));

  it("adds the dark class for the dark theme", () => {
    applyTheme("dark", false);
    expect(root).toHaveClass("dark");
  });

  it("removes the dark class for the light theme", () => {
    root.classList.add("dark");
    applyTheme("light", true);
    expect(root).not.toHaveClass("dark");
  });

  it("follows the system preference for the system theme", () => {
    applyTheme("system", true);
    expect(root).toHaveClass("dark");
    applyTheme("system", false);
    expect(root).not.toHaveClass("dark");
  });
});
