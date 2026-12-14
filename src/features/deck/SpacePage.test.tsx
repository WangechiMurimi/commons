import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { DEMO_SPACE_IDS, DEMO_SPACE_NOTES } from "@/app/demo-data";
import { AppProviders } from "@/app/providers";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { createInMemorySpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import { renderAt } from "@/test/render-app";

const DESIGN = `/s/${DEMO_SPACE_IDS.design}`;
const main = () => screen.getByRole("main");
// The workspace's <main> is replaced once the space loads, so find through the screen.
async function cardTitle(name: string) {
  const heading = await screen.findByRole("heading", { level: 2, name });
  expect(main()).toContainElement(heading);
  return heading;
}

describe("SpacePage", () => {
  it("deals the most urgent card first and Later moves to the next", async () => {
    const user = userEvent.setup();
    await renderAt(DESIGN);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Design" }),
    ).toBeInTheDocument();
    await cardTitle("Paper prototyping in 60 seconds");
    expect(within(main()).getByText("Expiring soon · 3d")).toBeInTheDocument();

    await user.click(within(main()).getByRole("button", { name: "Later" }));
    await cardTitle("Defaults are decisions");
    await user.click(within(main()).getByRole("button", { name: "Later" }));
    await cardTitle("Designing for finite feeds");
    // A card carries no note of its own; what was written about it lives in the space note.
    expect(
      within(main()).queryByText("Compare with the card deck idea."),
    ).not.toBeInTheDocument();
    expect(within(main()).getByText("11 days left")).toBeInTheDocument();
  });

  it("ends the pass with Saved for later once every card is put off, then goes round again", async () => {
    const user = userEvent.setup();
    await renderAt(DESIGN);
    await cardTitle("Paper prototyping in 60 seconds");
    const later = within(main()).getByRole("button", { name: "Later" });
    for (let i = 0; i < 5; i++) await user.click(later);
    expect(
      within(main()).queryByRole("heading", { name: "Saved for later" }),
    ).not.toBeInTheDocument();
    await user.click(later);

    expect(
      within(main()).getByRole("heading", { name: "Saved for later" }),
    ).toBeInTheDocument();
    expect(
      within(main()).queryByRole("button", { name: "Later" }),
    ).not.toBeInTheDocument();
    const again = within(main()).getByRole("button", {
      name: "Go round again",
    });
    expect(again).toHaveFocus();

    await user.click(again);
    await cardTitle("Paper prototyping in 60 seconds");
    await user.click(within(main()).getByRole("button", { name: "Later" }));
    await cardTitle("Defaults are decisions");
  });

  it("says Saved for later when the cards left were put off and the rest released", async () => {
    const user = userEvent.setup();
    await renderAt(`/s/${DEMO_SPACE_IDS.travels}`);
    await cardTitle("Ferry routes on the Kenyan coast");
    await user.click(within(main()).getByRole("button", { name: "Later" }));
    await user.click(within(main()).getByRole("button", { name: "Release" }));
    expect(
      within(main()).getByRole("heading", { name: "Saved for later" }),
    ).toBeInTheDocument();
  });

  it("says All done once every card is handled, with nothing to go round", async () => {
    const user = userEvent.setup();
    await renderAt(`/s/${DEMO_SPACE_IDS.travels}`);
    await cardTitle("Ferry routes on the Kenyan coast");
    await user.click(within(main()).getByRole("button", { name: "Release" }));
    await user.click(within(main()).getByRole("button", { name: "Release" }));
    expect(
      await within(main()).findByRole("heading", { name: "All done!" }),
    ).toBeInTheDocument();
    expect(
      within(main()).queryByRole("button", { name: "Go round again" }),
    ).not.toBeInTheDocument();
  });

  it("reaches the end card and goes round again from the keyboard", async () => {
    const user = userEvent.setup();
    await renderAt(`/s/${DEMO_SPACE_IDS.travels}`);
    await cardTitle("Ferry routes on the Kenyan coast");
    within(main())
      .getByRole("group", { name: /Card deck/ })
      .focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(
      within(main()).getByRole("heading", { name: "Saved for later" }),
    ).toBeInTheDocument();
    expect(
      within(main()).getByRole("button", { name: "Go round again" }),
    ).toHaveFocus();

    await user.keyboard("{Enter}");
    await cardTitle("Ferry routes on the Kenyan coast");
    expect(
      within(main()).getByRole("group", { name: /Card deck/ }),
    ).toHaveFocus();
  });

  it("releases a card and puts it back on Undo", async () => {
    const user = userEvent.setup();
    await renderAt(DESIGN);
    await cardTitle("Paper prototyping in 60 seconds");
    await user.click(within(main()).getByRole("button", { name: "Release" }));
    await cardTitle("Defaults are decisions");
    const status = within(main()).getByRole("status");
    expect(status).toHaveTextContent(
      "Released “Paper prototyping in 60 seconds”",
    );

    await user.click(within(status).getByRole("button", { name: "Undo" }));
    await cardTitle("Paper prototyping in 60 seconds");
    expect(status).toBeEmptyDOMElement();
  });

  it("drives the deck with the arrow keys and Enter", async () => {
    const user = userEvent.setup();
    await renderAt(DESIGN);
    await cardTitle("Paper prototyping in 60 seconds");
    within(main())
      .getByRole("group", { name: /Card deck/ })
      .focus();

    await user.keyboard("{ArrowRight}");
    await cardTitle("Defaults are decisions");
    await user.keyboard("{ArrowLeft}");
    await cardTitle("Designing for finite feeds");
    expect(within(main()).getByRole("status")).toHaveTextContent(
      "Released “Defaults are decisions”",
    );
    await user.keyboard("{Enter}");
    expect(
      await within(main()).findByRole("button", { name: "Finished" }),
    ).toBeInTheDocument();
  });

  it("keeps a not-finished item in progress with where the person stopped", async () => {
    const user = userEvent.setup();
    await renderAt(DESIGN);
    await cardTitle("Paper prototyping in 60 seconds");
    expect(
      within(main()).getByRole("button", { name: "In progress, 7 of 8" }),
    ).toBeInTheDocument();

    await user.click(within(main()).getByRole("button", { name: "Open now" }));
    expect(
      within(main()).getByRole("link", { name: /open on tiktok/i }),
    ).toBeInTheDocument();
    await user.click(
      within(main()).getByRole("button", { name: "Not finished" }),
    );
    await user.type(
      within(main()).getByLabelText("Where did you stop?"),
      "00:40",
    );
    await user.click(
      within(main()).getByRole("button", { name: "Keep it in progress" }),
    );

    await cardTitle("Defaults are decisions");
    expect(
      await within(main()).findByRole("button", {
        name: "In progress, 8 of 8",
      }),
    ).toBeInTheDocument();
    expect(
      within(main()).getByRole("button", {
        name: "In progress is full. Swap an item out to open this one.",
      }),
    ).toBeInTheDocument();
    expect(
      within(main()).queryByRole("button", { name: "Open now" }),
    ).not.toBeInTheDocument();
  });

  it("returns an opened card to the top of the deck on Back", async () => {
    const user = userEvent.setup();
    await renderAt(DESIGN);
    await cardTitle("Paper prototyping in 60 seconds");
    await user.click(within(main()).getByRole("button", { name: "Open now" }));
    await user.click(
      within(main()).getByRole("button", { name: "Back to the deck" }),
    );
    await cardTitle("Paper prototyping in 60 seconds");
  });

  it("offers to add to the space note after Finished", async () => {
    const user = userEvent.setup();
    const spaceNotesRepository = createInMemorySpaceNotesRepository({
      seed: DEMO_SPACE_NOTES,
    });
    render(
      <AppProviders spaceNotesRepository={spaceNotesRepository}>
        <MemoryRouter initialEntries={[DESIGN]}>
          <App />
        </MemoryRouter>
      </AppProviders>,
    );
    await cardTitle("Paper prototyping in 60 seconds");
    await user.click(within(main()).getByRole("button", { name: "Open now" }));
    await user.click(within(main()).getByRole("button", { name: "Finished" }));
    await user.type(
      within(main()).getByLabelText("Anything to add to the Design note?"),
      "Sketch before pixels.",
    );
    await user.click(
      within(main()).getByRole("button", { name: "Add to note" }),
    );

    await cardTitle("Defaults are decisions");
    const note = await spaceNotesRepository.get(DEMO_SPACE_IDS.design);
    expect(note?.body).toMatch(
      /\n\nFrom "Paper prototyping in 60 seconds" · https:\/\/example\.com\/\S+\nSketch before pixels\.$/,
    );
  });

  it("switches between deck and list, and keeps the choice across spaces", async () => {
    const user = userEvent.setup();
    await renderAt(DESIGN);
    await cardTitle("Paper prototyping in 60 seconds");
    const deckView = within(main()).getByRole("button", { name: "Deck view" });
    expect(deckView).toHaveAttribute("aria-pressed", "true");

    await user.click(within(main()).getByRole("button", { name: "List view" }));
    const list = within(main()).getByRole("list", { name: "Items" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(6);
    expect(
      within(main()).getByRole("button", { name: "List view" }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(
      within(list).getByRole("button", {
        name: "Release Paper prototyping in 60 seconds",
      }),
    );
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);

    const spacesPanel = screen.getByRole("complementary", {
      name: "My spaces",
    });
    await user.click(
      within(spacesPanel).getByRole("link", { name: /Little joys/ }),
    );
    expect(
      await within(main()).findByRole("heading", {
        level: 1,
        name: "Little joys",
      }),
    ).toBeInTheDocument();
    expect(
      within(main()).getByRole("button", { name: "List view" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(main()).getByRole("button", {
        name: "Open Sourdough scoring patterns",
      }),
    ).toBeInTheDocument();
  });

  it("shows no end card while the items are still loading", async () => {
    const itemsRepository = {
      ...createInMemoryItemsRepository(),
      list: () => new Promise<never>(() => {}),
    };
    render(
      <AppProviders itemsRepository={itemsRepository}>
        <MemoryRouter initialEntries={[DESIGN]}>
          <App />
        </MemoryRouter>
      </AppProviders>,
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "Design" }),
    ).toBeInTheDocument();
    expect(
      within(main()).queryByRole("heading", { name: "All done!" }),
    ).not.toBeInTheDocument();
  });
});

describe("SpacePage swipes", () => {
  beforeEach(() => {
    // jsdom has no layout and no pointer capture.
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(300);
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
  });

  function swipe(target: Element, dx: number) {
    fireEvent.pointerDown(target, { pointerId: 1, button: 0, clientX: 100 });
    fireEvent.pointerMove(target, { pointerId: 1, clientX: 100 + dx });
    fireEvent.pointerUp(target, { pointerId: 1, clientX: 100 + dx });
  }

  it("keeps for later on a swipe right and releases with undo on a swipe left", async () => {
    renderAt(DESIGN);
    swipe(await cardTitle("Paper prototyping in 60 seconds"), 200);
    swipe(await cardTitle("Defaults are decisions"), -200);
    await cardTitle("Designing for finite feeds");
    const status = within(main()).getByRole("status");
    expect(status).toHaveTextContent("Released “Defaults are decisions”");

    fireEvent.click(within(status).getByRole("button", { name: "Undo" }));
    await cardTitle("Defaults are decisions");
  });

  it("ignores the deck's buttons while a swiped card flies off", async () => {
    // Otherwise Release would act on the flying card, then the swipe would act on the next one.
    renderAt(DESIGN);
    swipe(await cardTitle("Paper prototyping in 60 seconds"), 200);
    const release = within(main()).getByRole("button", { name: "Release" });
    expect(release).toBeDisabled();
    fireEvent.click(release);
    await cardTitle("Defaults are decisions");
    expect(within(main()).queryByText(/Released/)).not.toBeInTheDocument();
    expect(
      within(main()).getByRole("button", { name: "Release" }),
    ).toBeEnabled();
  });

  it("ignores the deck's keys while a swiped card flies off", async () => {
    renderAt(DESIGN);
    swipe(await cardTitle("Paper prototyping in 60 seconds"), 200);
    fireEvent.keyDown(
      within(main()).getByRole("group", { name: /Card deck/ }),
      { key: "ArrowLeft" },
    );
    await cardTitle("Defaults are decisions");
    expect(within(main()).queryByText(/Released/)).not.toBeInTheDocument();
  });

  it("re-enables the deck's buttons and keys when Undo brings a swiped card back", async () => {
    renderAt(DESIGN);
    swipe(await cardTitle("Paper prototyping in 60 seconds"), -200);
    await cardTitle("Defaults are decisions");
    fireEvent.click(within(main()).getByRole("button", { name: "Undo" }));
    await cardTitle("Paper prototyping in 60 seconds");
    expect(
      within(main()).getByRole("button", { name: "Release" }),
    ).toBeEnabled();

    fireEvent.keyDown(
      within(main()).getByRole("group", { name: /Card deck/ }),
      { key: "ArrowRight" },
    );
    await cardTitle("Defaults are decisions");
  });

  it("locks Undo until a swiped card has flown off and its action has landed", async () => {
    // Otherwise Undo would bring the released card back over the flying one and drop its Later.
    renderAt(DESIGN);
    await cardTitle("Paper prototyping in 60 seconds");
    fireEvent.click(within(main()).getByRole("button", { name: "Release" }));
    const flying = await cardTitle("Defaults are decisions");

    vi.useFakeTimers();
    try {
      swipe(flying, 200);
      const undo = within(main()).getByRole("button", { name: "Undo" });
      expect(undo).toBeDisabled();
      fireEvent.click(undo);
      act(() => {
        vi.advanceTimersByTime(200);
      });
    } finally {
      vi.useRealTimers();
    }

    await cardTitle("Designing for finite feeds");
    expect(within(main()).queryByText(/Released/)).not.toBeInTheDocument();
  });

  it("unlocks Undo once a swipe has landed", async () => {
    renderAt(DESIGN);
    await cardTitle("Paper prototyping in 60 seconds");
    fireEvent.click(within(main()).getByRole("button", { name: "Release" }));
    swipe(await cardTitle("Defaults are decisions"), -200);
    await cardTitle("Designing for finite feeds");
    expect(within(main()).getByRole("button", { name: "Undo" })).toBeEnabled();
  });

  it("opens the top card on a tap", async () => {
    renderAt(DESIGN);
    swipe(await cardTitle("Paper prototyping in 60 seconds"), 0);
    expect(
      await within(main()).findByRole("button", { name: "Finished" }),
    ).toBeInTheDocument();
  });
});
