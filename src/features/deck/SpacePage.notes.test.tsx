import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { DEMO_ITEMS, DEMO_SPACE_IDS, DEMO_SPACE_NOTES } from "@/app/demo-data";
import { testItem } from "@/features/items/test-item";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { DAY_MS, LET_GO_RETENTION_DAYS } from "@/features/items/rules";
import { createInMemorySpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import { setupUser } from "@/test/user";

const TITLE = "Paper prototyping in 60 seconds";
const main = () => screen.getByRole("main");

const spaceNote = () => screen.getByRole("textbox", { name: "Space note" });

describe("a note added from a card", () => {
  it("is still in the space note after the card is released and deleted for good", async () => {
    const user = setupUser();
    let clock = new Date();
    const itemsRepository = createInMemoryItemsRepository({
      seed: [
        ...DEMO_ITEMS,
        // Not due for deletion for a long time: once it is listed, the list has loaded.
        testItem("00000000-0000-4000-8000-0000000000e1", {
          spaceId: DEMO_SPACE_IDS.design,
          title: "Still resting",
          status: "let-go",
          letGoReason: "Released",
          deletedAt: "2099-01-01T00:00:00.000Z",
        }),
      ],
      now: () => clock,
    });
    const spaceNotesRepository = createInMemorySpaceNotesRepository({
      seed: DEMO_SPACE_NOTES,
    });
    // One app, restarted at a path: the same stores behind every screen, as a page reload would be.
    function openApp(path: string) {
      return render(
        <AppProviders
          itemsRepository={itemsRepository}
          spaceNotesRepository={spaceNotesRepository}
        >
          <MemoryRouter initialEntries={[path]}>
            <App />
          </MemoryRouter>
        </AppProviders>,
      );
    }
    const design = `/s/${DEMO_SPACE_IDS.design}`;
    const first = openApp(design);

    await screen.findByRole("heading", { level: 2, name: TITLE });
    await user.click(within(main()).getByRole("button", { name: "Open now" }));
    await user.click(
      within(main()).getByRole("button", {
        name: "Add a note to the space note",
      }),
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
    first.unmount();

    // Let go lists the card now; thirty-one days on the same screen no longer does.
    const letGo = openApp("/let-go");
    expect(await screen.findByLabelText(`Restore ${TITLE}`)).toBeVisible();
    letGo.unmount();
    clock = new Date(clock.getTime() + (LET_GO_RETENTION_DAYS + 1) * DAY_MS);
    openApp("/let-go");
    expect(await screen.findByLabelText("Restore Still resting")).toBeVisible();
    expect(screen.queryByLabelText(`Restore ${TITLE}`)).toBeNull();
    cleanup();

    openApp(design);
    await screen.findByRole("heading", { level: 1, name: "Design" });
    await waitFor(() =>
      expect(spaceNote()).toHaveDisplayValue(
        new RegExp(`From "${TITLE}" · \\S+\nSketch first, then pixels`),
      ),
    );
  });

  it("is kept off the card: a note typed at capture shows in the space note, not on the item", async () => {
    const user = setupUser();
    render(
      <AppProviders
        itemsRepository={createInMemoryItemsRepository({ seed: DEMO_ITEMS })}
        spaceNotesRepository={createInMemorySpaceNotesRepository({
          seed: DEMO_SPACE_NOTES,
        })}
      >
        <MemoryRouter initialEntries={["/save"]}>
          <App />
        </MemoryRouter>
      </AppProviders>,
    );
    await user.type(
      await screen.findByLabelText("Link"),
      "https://www.youtube.com/watch?v=slow-design",
    );
    await user.click(screen.getByRole("radio", { name: /Little joys/ }));
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await user.type(screen.getByLabelText(/^Note/), "For the bread weekend");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(
      await screen.findByRole("link", { name: "Go to Little joys" }),
    );

    await user.click(await screen.findByRole("button", { name: "Grid view" }));
    const list = within(main()).getByRole("list", { name: "Items" });
    expect(within(list).getByText("Slow design")).toBeVisible();
    expect(within(list).queryByText(/bread weekend/)).toBeNull();
    await user.click(
      within(list).getByRole("button", { name: "Open Slow design" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Slow design" }),
    ).toBeVisible();
    expect(within(main()).queryByText(/bread weekend/)).toBeNull();
    expect(spaceNote()).toHaveDisplayValue(/For the bread weekend/);
  });

  describe("in a shared space", () => {
    async function openTravels() {
      const user = setupUser();
      render(
        <AppProviders
          itemsRepository={createInMemoryItemsRepository({ seed: DEMO_ITEMS })}
          spaceNotesRepository={createInMemorySpaceNotesRepository({
            seed: DEMO_SPACE_NOTES,
          })}
        >
          <MemoryRouter initialEntries={[`/s/${DEMO_SPACE_IDS.travels}`]}>
            <App />
          </MemoryRouter>
        </AppProviders>,
      );
      await screen.findByRole("heading", { level: 1, name: "Our travels" });
      await user.click(
        await within(main()).findByRole("button", { name: "Open now" }),
      );
      return user;
    }

    it("names the writer in the header of a note added from the open card", async () => {
      const user = await openTravels();
      await user.click(
        within(main()).getByRole("button", {
          name: "Add a note to the space note",
        }),
      );
      await user.type(
        within(main()).getByRole("textbox", { name: /^Note for the/ }),
        "Book the ferry",
      );
      await user.click(
        within(main()).getByRole("button", { name: "Add to note" }),
      );

      await waitFor(() =>
        expect(spaceNote()).toHaveDisplayValue(
          /From "[^"\n]+" · \S+ · A member\nBook the ferry$/,
        ),
      );
      // Other members read this header: nothing of the writer's email is in it.
      expect(spaceNote()).not.toHaveDisplayValue(/reader/);
    });

    it("names the writer in the header of a note added in the finish prompt", async () => {
      const user = await openTravels();
      await user.click(
        within(main()).getByRole("button", { name: "Finished" }),
      );
      await user.type(
        within(main()).getByRole("textbox", { name: /anything to add/i }),
        "Done and dusted",
      );
      await user.click(
        within(main()).getByRole("button", { name: "Add to note" }),
      );

      await waitFor(() =>
        expect(spaceNote()).toHaveDisplayValue(
          /From "[^"\n]+" · \S+ · A member\nDone and dusted$/,
        ),
      );
    });
  });
});
