import { renderHook } from "@testing-library/react";
import { useWarnBeforeUnload } from "./use-warn-before-unload";

/** Whether the browser would be asked to confirm leaving the page. */
function leaveAsks() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("useWarnBeforeUnload", () => {
  it("asks the browser to confirm leaving only while it is active", () => {
    const { rerender, unmount } = renderHook(
      ({ active }) => useWarnBeforeUnload(active),
      { initialProps: { active: false } },
    );
    expect(leaveAsks()).toBe(false);

    rerender({ active: true });
    expect(leaveAsks()).toBe(true);

    rerender({ active: false });
    expect(leaveAsks()).toBe(false);

    rerender({ active: true });
    unmount();
    expect(leaveAsks()).toBe(false);
  });
});
