import { screen, within } from "@testing-library/react";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { renderAt } from "@/test/render-app";
import { fillIn, setupUser } from "@/test/user";
import { createInMemorySpacesRepository } from "./spaces-repository";

describe("creating a shared space (#198)", () => {
  it("shows the invite controls as soon as the new space is opened", async () => {
    const user = setupUser();
    await renderAt("/spaces", {
      spacesRepository: createInMemorySpacesRepository(),
      itemsRepository: createInMemoryItemsRepository(),
    });

    await fillIn(user, screen.getByLabelText("Name"), "Furniture");
    await user.click(screen.getByRole("radio", { name: "Shared" }));
    await user.click(screen.getByRole("button", { name: "Create" }));
    await user.click(
      await screen.findByRole("link", { name: "Open Furniture" }),
    );

    await user.click(await screen.findByRole("button", { name: "People" }));
    const people = await screen.findByRole("dialog", {
      name: "People in Furniture",
    });
    expect(
      await within(people).findByRole("list", { name: "Members" }),
    ).toBeInTheDocument();

    await user.click(
      within(people).getByRole("button", { name: "Create invite link" }),
    );
    const link = await within(people).findByLabelText("Invite link");
    expect((link as HTMLInputElement).value).toMatch(/\/invite\/\S+$/);
  });

  it("shows no sharing controls on a space made personal", async () => {
    const user = setupUser();
    await renderAt("/spaces", {
      spacesRepository: createInMemorySpacesRepository(),
      itemsRepository: createInMemoryItemsRepository(),
    });

    await fillIn(user, screen.getByLabelText("Name"), "Notes");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await user.click(await screen.findByRole("link", { name: "Open Notes" }));

    await screen.findByRole("heading", { level: 1, name: "Notes" });
    expect(screen.queryByRole("button", { name: "People" })).toBeNull();
  });
});
