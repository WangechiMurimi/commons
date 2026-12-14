import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { DEMO_ITEMS, DEMO_SPACE_IDS, DEMO_SPACE_NOTES } from "@/app/demo-data";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { DAY_MS, LET_GO_RETENTION_DAYS } from "@/features/items/rules";
import { createInMemorySpaceNotesRepository } from "@/features/space-notes/space-notes-repository";

const TITLE = "Paper prototyping in 60 seconds";
const main = () => screen.getByRole("main");

describe("a note added from a card", () => {
  it("is still in the space note after the card is released and deleted for good", async () => {
    const user = userEvent.setup();
    let clock = new Date();
    const itemsRepository = createInMemoryItemsRepository({
      seed: DEMO_ITEMS,
      now: () => clock,
    });
    const spaceNotesRepository = createInMemorySpaceNotesRepository({
      seed: DEMO_SPACE_NOTES,
    });
    render(
      <AppProviders
        itemsRepository={itemsRepository}
        spaceNotesRepository={spaceNotesRepository}
      >
        <MemoryRouter initialEntries={[`/s/${DEMO_SPACE_IDS.design}`]}>
          <App />
        </MemoryRouter>
      </AppProviders>,
    );

    await screen.findByRole("heading", { level: 2, name: TITLE });
    const card = (await itemsRepository.list()).find((i) => i.title === TITLE);
    expect(card).toBeDefined();

    await user.click(within(main()).getByRole("button", { name: "Open now" }));
    await user.click(
      within(main()).getByRole("button", { name: "Add a note" }),
    );
    await user.type(
      within(main()).getByRole("textbox", {
        name: /^Note for the Design note/,
      }),
      "Sketch first, then pixels",
    );
    await user.click(
      within(main()).getByRole("button", { name: "Add to note" }),
    );
    expect(
      await within(main()).findByText("Added to the Design note"),
    ).toBeVisible();

    await user.click(
      within(main()).getByRole("button", { name: /Back to the deck/ }),
    );
    await user.click(
      await within(main()).findByRole("button", { name: "Release" }),
    );
    expect(
      (await itemsRepository.list()).find((i) => i.id === card?.id),
    ).toMatchObject({ status: "let-go" });

    // Past Let go's 30 days the card is gone for good.
    clock = new Date(clock.getTime() + (LET_GO_RETENTION_DAYS + 1) * DAY_MS);
    expect(
      (await itemsRepository.list()).find((i) => i.id === card?.id),
    ).toBeUndefined();

    const note = await spaceNotesRepository.get(DEMO_SPACE_IDS.design);
    expect(note?.body).toContain(
      `From "${TITLE}" · ${card?.url}\nSketch first, then pixels`,
    );
  });
});
