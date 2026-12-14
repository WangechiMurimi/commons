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

  it("gives up quietly when there is no main area", async () => {
    focusMainOnceSettled();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(document.activeElement).toBe(document.body);
  });
});
