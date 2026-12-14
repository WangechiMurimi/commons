import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEMO_ITEMS, DEMO_SPACE_IDS } from "@/app/demo-data";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { renderAt } from "@/test/render-app";

const main = () => screen.getByRole("main");

describe("SpacePage with a gone item", () => {
  it("releases a gone item from its open view in one tap", async () => {
    const user = userEvent.setup();
    const designWaiting = DEMO_ITEMS.filter(
      (i) => i.spaceId === DEMO_SPACE_IDS.design && i.status === "waiting",
    );
    // Every waiting card is gone, so whichever the deck deals first is the one opened.
    const itemsRepository = createInMemoryItemsRepository({
      seed: DEMO_ITEMS.map((i) =>
        designWaiting.includes(i)
          ? { ...i, goneAt: "2026-12-10T08:00:00.000Z" }
          : i,
      ),
    });
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`, { itemsRepository });

    await user.click(await screen.findByRole("button", { name: "Open now" }));
    await user.click(within(main()).getByRole("button", { name: "Release" }));

    expect(
      await within(main()).findByRole("button", { name: "Open now" }),
    ).toBeVisible();
    const released = (await itemsRepository.list()).filter(
      (i) => i.letGoReason === "Released",
    );
    expect(released).toHaveLength(1);
    expect(designWaiting.map((i) => i.id)).toContain(released[0]?.id);
  });
});
