import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEMO_ITEMS, DEMO_SPACE_IDS } from "@/app/demo-data";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { renderAt } from "@/test/render-app";

const main = () => screen.getByRole("main");

const GONE_AT = "2026-12-10T08:00:00.000Z";

/** Every waiting Design card is gone, so whichever the deck deals first is the one opened. */
function seeded({ fillShelf = false }: { fillShelf?: boolean } = {}) {
  const designWaiting = DEMO_ITEMS.filter(
    (i) => i.spaceId === DEMO_SPACE_IDS.design && i.status === "waiting",
  );
  // The demo shelf holds 7 of 8; one more in-progress item fills it.
  const [filler, ...gone] = designWaiting;
  const goneItems = fillShelf ? gone : designWaiting;
  const itemsRepository = createInMemoryItemsRepository({
    seed: DEMO_ITEMS.map((i) => {
      if (fillShelf && i.id === filler?.id)
        return { ...i, status: "in-progress" as const, stop: "Partway" };
      return goneItems.includes(i) ? { ...i, goneAt: GONE_AT } : i;
    }),
  });
  return { itemsRepository, designWaiting: goneItems };
}

describe("SpacePage with a gone item", () => {
  it("releases a gone item from its open view in one tap", async () => {
    const user = userEvent.setup();
    const { itemsRepository, designWaiting } = seeded();
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`, { itemsRepository });

    await user.click(await screen.findByRole("button", { name: "Open now" }));
    await user.click(within(main()).getByRole("button", { name: "Release" }));

    expect(
      await within(main()).findByRole("button", { name: "Open now" }),
    ).toBeVisible();
    // DECK-1: a release from the open view offers an immediate undo, and focus lands on it.
    const undo = await screen.findByRole("button", { name: "Undo" });
    expect(undo).toHaveFocus();
    expect(screen.getByText(/^Released “/)).toBeVisible();

    const released = (await itemsRepository.list()).filter(
      (i) => i.letGoReason === "Released",
    );
    expect(released).toHaveLength(1);
    expect(designWaiting.map((i) => i.id)).toContain(released[0]?.id);
  });

  it("brings a released gone item back with Undo", async () => {
    const user = userEvent.setup();
    const { itemsRepository, designWaiting } = seeded();
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`, { itemsRepository });

    await user.click(await screen.findByRole("button", { name: "Open now" }));
    await user.click(within(main()).getByRole("button", { name: "Release" }));
    await user.click(await screen.findByRole("button", { name: "Undo" }));

    await waitFor(async () => {
      const waiting = (await itemsRepository.list()).filter(
        (i) =>
          i.status === "waiting" && designWaiting.some((d) => d.id === i.id),
      );
      expect(waiting).toHaveLength(designWaiting.length);
    });
    expect(
      await within(main()).findByRole("button", { name: "Open now" }),
    ).toBeVisible();
  });

  it("offers Release, not a swap, on a gone card when the shelf is full", async () => {
    const user = userEvent.setup();
    const { itemsRepository, designWaiting } = seeded({ fillShelf: true });
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`, { itemsRepository });

    const release = await screen.findByRole("button", {
      name: "Release gone item",
    });
    expect(
      screen.queryByRole("button", { name: /swap an item out/i }),
    ).not.toBeInTheDocument();
    await user.click(release);

    // No swap prompt: the card was released and Undo is on offer.
    expect(await screen.findByRole("button", { name: "Undo" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Cancel swap" }),
    ).not.toBeInTheDocument();
    const released = (await itemsRepository.list()).filter(
      (i) => i.letGoReason === "Released",
    );
    expect(released).toHaveLength(1);
    expect(designWaiting.map((i) => i.id)).toContain(released[0]?.id);
  });

  it("still releases a gone card with Enter when the shelf is full", async () => {
    const user = userEvent.setup();
    const { itemsRepository } = seeded({ fillShelf: true });
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`, { itemsRepository });

    (await screen.findByRole("group", { name: /card deck/i })).focus();
    await user.keyboard("{Enter}");

    expect(await screen.findByRole("button", { name: "Undo" })).toBeVisible();
    await waitFor(async () => {
      const released = (await itemsRepository.list()).filter(
        (i) => i.letGoReason === "Released",
      );
      expect(released).toHaveLength(1);
    });
  });

  it("hides Open on a gone row in the list when the shelf is full", async () => {
    const user = userEvent.setup();
    const { itemsRepository, designWaiting } = seeded({ fillShelf: true });
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`, { itemsRepository });

    await user.click(await screen.findByRole("button", { name: "List view" }));
    const [first] = designWaiting;
    if (!first) throw new Error("No gone Design items");

    expect(
      await within(main()).findByRole("button", {
        name: `Release ${first.title}`,
      }),
    ).toBeVisible();
    expect(
      within(main()).queryByRole("button", { name: `Open ${first.title}` }),
    ).not.toBeInTheDocument();
  });

  it("releases a gone item opened from the shelf, and Undo puts it back there", async () => {
    const user = userEvent.setup();
    const shelved = DEMO_ITEMS.find(
      (i) => i.spaceId === DEMO_SPACE_IDS.design && i.status === "in-progress",
    );
    if (!shelved) throw new Error("The demo Design shelf is empty");
    const itemsRepository = createInMemoryItemsRepository({
      // Reaching the shelf spends the not-finished month, so shelving it again adds none.
      seed: DEMO_ITEMS.map((i) =>
        i.id === shelved.id
          ? { ...i, goneAt: GONE_AT, notFinishedBonusUsed: true }
          : i,
      ),
    });
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`, { itemsRepository });

    await user.click(
      await screen.findByRole("button", { name: `Resume ${shelved.title}` }),
    );
    await user.click(within(main()).getByRole("button", { name: "Release" }));

    // Focus was on Release, which is gone, so it moves to Undo (WCAG 2.4.3).
    const undo = await screen.findByRole("button", { name: "Undo" });
    expect(undo).toHaveFocus();
    expect(screen.getByText(`Released “${shelved.title}”`)).toBeVisible();
    await waitFor(async () => {
      const item = (await itemsRepository.list()).find(
        (i) => i.id === shelved.id,
      );
      expect(item?.letGoReason).toBe("Released");
    });

    await user.click(undo);

    await waitFor(async () => {
      const item = (await itemsRepository.list()).find(
        (i) => i.id === shelved.id,
      );
      expect(item).toMatchObject({
        status: "in-progress",
        stop: shelved.stop,
        expiresAt: shelved.expiresAt,
      });
    });
    expect(
      await screen.findByRole("button", { name: `Resume ${shelved.title}` }),
    ).toBeVisible();
  });
});
