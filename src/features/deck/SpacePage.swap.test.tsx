import { screen, within } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import { DEMO_SPACE_IDS } from "@/app/demo-data";
import type { SpaceNotesPanelProps } from "@/features/space-notes/SpaceNotesPanel";
import { renderAt } from "@/test/render-app";
import { setupUser } from "@/test/user";

// The real panel is built separately; this stand-in exercises only the props contract.
vi.mock("@/features/space-notes/SpaceNotesPanel", () => ({
  SpaceNotesPanel: ({
    shelf,
    swapping,
    onResume,
    onSetBack,
    onCancelSwap,
  }: SpaceNotesPanelProps) => (
    <aside aria-label="Space notes and in progress">
      {swapping && (
        <button type="button" onClick={onCancelSwap}>
          Cancel swap
        </button>
      )}
      {shelf.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => (swapping ? onSetBack(item.id) : onResume(item.id))}
        >
          {swapping
            ? `Set ${item.title} back in the deck`
            : `Resume ${item.title}`}
        </button>
      ))}
    </aside>
  ),
}));

const main = () => screen.getByRole("main");
const panel = () =>
  screen.getByRole("complementary", { name: "Space notes and in progress" });
// The workspace's <main> is replaced once the space loads, so find through the screen.
async function cardTitle(name: string) {
  const heading = await screen.findByRole("heading", { level: 2, name });
  expect(main()).toContainElement(heading);
  return heading;
}

async function fillTheShelf(user: ReturnType<typeof userEvent.setup>) {
  await cardTitle("Paper prototyping in 60 seconds");
  await user.click(within(main()).getByRole("button", { name: "Open now" }));
  await user.click(
    within(main()).getByRole("button", { name: "Not finished" }),
  );
  await user.click(
    within(main()).getByRole("button", { name: "Keep it in progress" }),
  );
  await within(main()).findByRole("button", { name: "In progress, 8 of 8" });
}

describe("SpacePage with a full shelf", () => {
  it("asks the shelf to swap one out, then opens the waiting card", async () => {
    const user = setupUser();
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`);
    await fillTheShelf(user);
    await cardTitle("Defaults are decisions");

    await user.click(
      within(main()).getByRole("button", {
        name: "In progress is full. Swap an item out to open this one.",
      }),
    );
    await user.click(
      within(panel()).getByRole("button", {
        name: "Set Designing for attention back in the deck",
      }),
    );

    expect(
      await within(main()).findByRole("button", { name: "Finished" }),
    ).toBeInTheDocument();
    expect(
      within(main()).getByRole("heading", {
        level: 2,
        name: "Defaults are decisions",
      }),
    ).toBeInTheDocument();
    await user.click(
      within(main()).getByRole("button", { name: "Back to the deck" }),
    );
    await cardTitle("Defaults are decisions");
    expect(
      await within(main()).findByRole("button", {
        name: "In progress, 7 of 8",
      }),
    ).toBeInTheDocument();
  });

  it("cancels a swap from the shelf", async () => {
    const user = setupUser();
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`);
    await fillTheShelf(user);
    within(main())
      .getByRole("group", { name: /Card deck/ })
      .focus();
    await user.keyboard("{Enter}");
    await user.click(
      within(panel()).getByRole("button", { name: "Cancel swap" }),
    );
    expect(
      within(panel()).queryByRole("button", { name: /back in the deck/ }),
    ).not.toBeInTheDocument();
  });

  it("resumes a shelf item with where the person stopped", async () => {
    const user = setupUser();
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`);
    await cardTitle("Paper prototyping in 60 seconds");
    await user.click(
      within(panel()).getByRole("button", {
        name: "Resume A quieter internet",
      }),
    );
    expect(within(main()).getByText("Where I stopped")).toBeInTheDocument();
    expect(within(main()).getByText("Halfway through")).toBeInTheDocument();
    expect(
      within(main()).getByRole("link", { name: /Read on the source/ }),
    ).toBeInTheDocument();
  });
});
