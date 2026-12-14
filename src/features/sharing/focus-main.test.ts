import { focusMainOnceSettled } from "./focus-main";

function addMain() {
  const main = document.createElement("main");
  main.id = "content";
  main.tabIndex = -1;
  document.body.append(main);
  return main;
}

describe("focusMainOnceSettled", () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  it("focuses the main area", async () => {
    const main = addMain();
    focusMainOnceSettled();
    await vi.waitFor(() => expect(main).toHaveFocus());
  });

  it("focuses the main area that replaces one removed by a redirect", async () => {
    const first = addMain();
    focusMainOnceSettled();
    first.remove();
    const second = addMain();
    await vi.waitFor(() => expect(second).toHaveFocus());
  });

  it("focuses the main area it has when the route never settles in time", async () => {
    const main = addMain();
    // One frame is too few to see it stay put, as with a slow redirect.
    focusMainOnceSettled(1);
    await vi.waitFor(() => expect(main).toHaveFocus());
  });

  describe("leaves focus alone once the user has moved on", () => {
    const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

    it.each(["pointerdown", "keydown"])("after a %s", async (type) => {
      const main = addMain();
      focusMainOnceSettled();
      document.dispatchEvent(new Event(type, { bubbles: true }));
      await settle();
      expect(main).not.toHaveFocus();
    });

    it("after focus moves somewhere else", async () => {
      const main = addMain();
      const link = document.createElement("a");
      link.href = "#";
      link.textContent = "Elsewhere";
      document.body.append(link);
      focusMainOnceSettled();
      link.focus();
      await settle();
      expect(main).not.toHaveFocus();
      expect(link).toHaveFocus();
    });
  });

  it("gives up quietly when there is no main area", async () => {
    focusMainOnceSettled();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(document.activeElement).toBe(document.body);
  });
});
