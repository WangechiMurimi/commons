import { screen } from "@testing-library/react";
import { DEMO_ITEMS, DEMO_SPACE_IDS } from "@/app/demo-data";
import {
  createInMemoryItemsRepository,
  ItemActionError,
} from "@/features/items/items-repository";
import { testItem } from "@/features/items/test-item";
import { fillIn, setupUser } from "@/test/user";
import { renderAt, stubDesktop } from "@/test/render-app";

const DESIGN = `/s/${DEMO_SPACE_IDS.design}`;
const TRAVELS = `/s/${DEMO_SPACE_IDS.travels}`;
const CLUB = `/s/${DEMO_SPACE_IDS.club}`;
const CLUB_OWNERS_ITEM = "Why we reread the books we love";

async function toGrid(user: ReturnType<typeof setupUser>) {
  await user.click(await screen.findByRole("button", { name: "Grid view" }));
}

/** The demo, plus one item the reader added to Book club, a space they are only a member of. */
function clubWithOwnItem() {
  const own = testItem("00000000-0000-4000-8000-0000000000c1", {
    spaceId: DEMO_SPACE_IDS.club,
    title: "My own club pick",
  });
  return createInMemoryItemsRepository({
    seed: [...DEMO_ITEMS, own],
    ownsSpace: (id) => id !== DEMO_SPACE_IDS.club,
  });
}

describe("renaming an item from a space", () => {
  beforeEach(stubDesktop);

  it("renames from the grid, and the deck shows the new title too", async () => {
    const user = setupUser();
    await renderAt(DESIGN);
    await toGrid(user);
    // The first tile is the card on top of the deck: the same items in the same order.
    const [first] = await screen.findAllByRole("button", { name: /^Rename / });
    const oldTitle = first?.getAttribute("aria-label")?.replace("Rename ", "");
    if (!first || !oldTitle) throw new Error("no Rename button");
    await user.click(first);
    const field = screen.getByRole("textbox", { name: "Title" });
    await user.clear(field);
    await user.paste("A brand new title");
    await user.click(screen.getByRole("button", { name: "Save title" }));

    expect(
      await screen.findByRole("button", { name: "Open A brand new title" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Deck view" }));
    expect(await screen.findByText("A brand new title")).toBeInTheDocument();
    expect(screen.queryByText(oldTitle)).toBeNull();
  });

  it("renames from the open item view", async () => {
    const user = setupUser();
    await renderAt(DESIGN);
    await toGrid(user);
    await user.click(
      await screen.findByRole("button", {
        name: "Open The art of slowing down",
      }),
    );
    await user.click(
      screen.getByRole("button", { name: "Rename The art of slowing down" }),
    );
    await fillIn(
      user,
      screen.getByRole("textbox", { name: "Title" }),
      " (again)",
    );
    await user.click(screen.getByRole("button", { name: "Save title" }));

    expect(
      await screen.findByRole("heading", {
        name: "The art of slowing down (again)",
      }),
    ).toBeInTheDocument();
  });

  it("lets the owner of a shared space rename what another member added", async () => {
    const user = setupUser();
    await renderAt(TRAVELS);
    await toGrid(user);
    expect(
      await screen.findByRole("button", {
        name: "Rename Packing light for two weeks",
      }),
    ).toBeInTheDocument();
  });

  it("hides Rename from a member on what someone else added, in the grid and the open view", async () => {
    const user = setupUser();
    await renderAt(CLUB);
    await toGrid(user);
    await user.click(
      await screen.findByRole("button", { name: `Open ${CLUB_OWNERS_ITEM}` }),
    );
    expect(
      await screen.findByRole("heading", { name: CLUB_OWNERS_ITEM }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Rename/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: /Back to the deck/ }));
    expect(
      await screen.findByRole("button", { name: `Open ${CLUB_OWNERS_ITEM}` }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Rename/ })).toBeNull();
  });

  it("announces the refusal when the adder's account is gone and the item looks like the member's own", async () => {
    const user = setupUser();
    // A deleted adder leaves no addedBy, so Rename shows; the database still refuses.
    const orphan = testItem("00000000-0000-4000-8000-0000000000c2", {
      spaceId: DEMO_SPACE_IDS.club,
      title: "Left behind",
    });
    const inMemory = createInMemoryItemsRepository({
      seed: [...DEMO_ITEMS, orphan],
    });
    await renderAt(CLUB, {
      itemsRepository: {
        ...inMemory,
        rename: () => Promise.reject(new ItemActionError("rename_not_allowed")),
      },
    });
    await toGrid(user);
    await user.click(
      await screen.findByRole("button", { name: "Rename Left behind" }),
    );
    await fillIn(user, screen.getByRole("textbox", { name: "Title" }), " too");
    await user.click(screen.getByRole("button", { name: "Save title" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only the person who added this item or the space owner can rename it.",
    );
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("shows a member Rename on their own item, and only on that one", async () => {
    const user = setupUser();
    await renderAt(CLUB, { itemsRepository: clubWithOwnItem() });
    await toGrid(user);
    expect(
      await screen.findByRole("button", { name: "Rename My own club pick" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: `Rename ${CLUB_OWNERS_ITEM}` }),
    ).toBeNull();
  });
});
