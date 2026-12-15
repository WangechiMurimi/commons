import { render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AppProviders } from "@/app/providers";
import type { Space } from "@/features/spaces/space-schema";
import { SpaceNotesPanel } from "./SpaceNotesPanel";
import { isNoteUnsaved, useNoteUnsaved } from "./unsaved-note";

// The rule is replaced, not the panel's state: whatever it answers, the leave warning and the
// first-invite flag must both follow, so neither can quietly keep a rule of its own.
vi.mock("./unsaved-note", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./unsaved-note")>()),
  isNoteUnsaved: vi.fn(),
}));

const space: Space = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Design",
  colour: "sage",
  createdAt: "2026-12-01T09:00:00.000Z",
};

// A function, so each rerender gets a new element and the panel really renders again.
const panel = () => (
  <AppProviders>
    <MemoryRouter>
      <SpaceNotesPanel
        space={space}
        shelf={[]}
        swapping={false}
        onResume={vi.fn()}
        onSetBack={vi.fn()}
        onCancelSwap={vi.fn()}
      />
    </MemoryRouter>
  </AppProviders>
);

const leaveAsks = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe("SpaceNotesPanel unsaved rule (#158)", () => {
  it("makes the leave warning and the first-invite flag follow isNoteUnsaved", async () => {
    vi.mocked(isNoteUnsaved).mockReturnValue(true);
    const { rerender } = render(panel());
    await screen.findByRole("textbox", { name: "Space note" });
    const flag = renderHook(() => useNoteUnsaved(space.id));
    expect([leaveAsks(), flag.result.current]).toEqual([true, true]);

    vi.mocked(isNoteUnsaved).mockReturnValue(false);
    rerender(panel());
    expect([leaveAsks(), flag.result.current]).toEqual([false, false]);
  });
});
