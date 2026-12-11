import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { AppProviders } from "@/app/providers";
import type { Item } from "@/features/items/item-schema";
import type { Space } from "@/features/spaces/space-schema";
import { SpaceNotesPanel } from "./SpaceNotesPanel";
import type { SpaceNotesPanelProps } from "./SpaceNotesPanel";
import { createInMemorySpaceNotesRepository } from "./space-notes-repository";

const SPACE_ID = "00000000-0000-4000-8000-000000000001";
const space: Space = {
  id: SPACE_ID,
  name: "Design",
  colour: "sage",
  createdAt: "2026-12-01T09:00:00.000Z",
};

const stopped: Item = {
  id: "00000000-0000-4000-8000-0000000000b1",
  spaceId: SPACE_ID,
  url: "https://example.com/a",
  title: "Designing for attention",
  source: "YouTube",
  kind: "video",
  meta: "32 min",
  daysLeft: 40,
  status: "in-progress",
  stop: "Stopped at 08:21",
  swapBonusUsed: false,
};

function setup(props: Partial<SpaceNotesPanelProps> = {}) {
  const handlers = {
    onResume: vi.fn(),
    onSetBack: vi.fn(),
    onCancelSwap: vi.fn(),
  };
  render(
    <AppProviders
      spaceNotesRepository={createInMemorySpaceNotesRepository({
        seed: [
          {
            spaceId: SPACE_ID,
            body: "First thought.\n\nSecond thought.",
            updatedAt: "2026-12-01T09:00:00.000Z",
          },
        ],
      })}
    >
      <MemoryRouter>
        <SpaceNotesPanel
          space={space}
          shelf={[stopped]}
          swapping={false}
          {...handlers}
          {...props}
        />
      </MemoryRouter>
    </AppProviders>,
  );
  return handlers;
}

describe("SpaceNotesPanel", () => {
  it("lists thoughts and adds a new one", async () => {
    const user = userEvent.setup();
    setup();
    expect(await screen.findByText("First thought.")).toBeInTheDocument();
    expect(screen.getByText("Second thought.")).toBeInTheDocument();

    await user.type(
      screen.getByRole("textbox", { name: "Add a thought" }),
      "Third thought.",
    );
    await user.click(screen.getByRole("button", { name: "+ Record thought" }));

    expect(await screen.findByText("Third thought.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Add a thought" })).toHaveValue(
      "",
    );
  });

  it("shows the shelf with stop points and resumes an item", async () => {
    const user = userEvent.setup();
    const { onResume } = setup();
    expect(
      screen.getByRole("img", { name: "1 of 8 in progress" }),
    ).toBeVisible();
    expect(screen.getByText("Stopped at 08:21")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Resume Designing for attention" }),
    );
    expect(onResume).toHaveBeenCalledWith(stopped.id);
  });

  it("asks which item to set back while swapping, and can cancel", async () => {
    const user = userEvent.setup();
    const { onSetBack, onCancelSwap } = setup({ swapping: true });
    expect(
      screen.getByText("Pick one to set back in the deck"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Resume/ })).toBeNull();

    await user.click(
      screen.getByRole("button", {
        name: "Set Designing for attention back in the deck",
      }),
    );
    expect(onSetBack).toHaveBeenCalledWith(stopped.id);

    await user.click(screen.getByRole("button", { name: "Cancel swap" }));
    expect(onCancelSwap).toHaveBeenCalled();
  });

  it("says when nothing is in progress", () => {
    setup({ shelf: [] });
    expect(
      screen.getByText("Nothing in progress in this space."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "0 of 8 in progress" }),
    ).toBeVisible();
  });
});
