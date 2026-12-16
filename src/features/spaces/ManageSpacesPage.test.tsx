import { QueryClient } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AppProviders } from "@/app/providers";
import { ManageSpacesPage } from "./ManageSpacesPage";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import type { ItemsRepository } from "@/features/items/items-repository";
import type { Item } from "@/features/items/item-schema";
import { renderAt } from "@/test/render-app";
import { createInMemorySpacesRepository } from "./spaces-repository";
import type { SpacesRepository } from "./spaces-repository";
import type { Space } from "./space-schema";
import { fillIn, setupUser } from "@/test/user";

const DESIGN: Space = {
  id: "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f",
  name: "Design",
  colour: "sage",
  createdAt: "2026-12-10T12:00:00.000Z",
};

const SHARED: Space = {
  id: "5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f",
  name: "Our travels",
  colour: "clay",
  createdAt: "2026-12-10T12:00:00.000Z",
  shared: true,
};

const ITEM: Item = {
  id: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  spaceId: DESIGN.id,
  url: "https://example.com/a",
  title: "A saved link",
  source: "example.com",
  kind: "article",
  meta: "5 min",
  expiresAt: "2099-01-01T00:00:00.000Z",
  status: "waiting",
  swapBonusUsed: false,
  notFinishedBonusUsed: false,
  restoreDaysUsed: 0,
};

function renderPage(
  spacesRepository: SpacesRepository,
  itemsRepository?: ItemsRepository,
) {
  render(
    <AppProviders
      spacesRepository={spacesRepository}
      itemsRepository={itemsRepository}
      // No retries, so a failed load shows its error straight away.
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <ManageSpacesPage />
      </MemoryRouter>
    </AppProviders>,
  );
  return setupUser();
}

function spaceList() {
  return screen.findByRole("list", { name: "Personal" });
}

describe("ManageSpacesPage", () => {
  it("sets the page title and heading", async () => {
    renderPage(createInMemorySpacesRepository());
    expect(
      screen.getByRole("heading", { level: 1, name: "Your spaces" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Manage spaces");
  });

  it("lists the seeded spaces with their counts and capacity", async () => {
    await renderAt("/spaces");
    const list = await spaceList();
    expect(within(list).getByText("Design")).toBeInTheDocument();
    expect(within(list).getByText("Little joys")).toBeInTheDocument();
    expect(within(list).queryByText("Our travels")).not.toBeInTheDocument();
    expect(within(list).getAllByText(/\d+ waiting/).length).toBeGreaterThan(3);
    expect(
      await screen.findByRole("progressbar", { name: "Personal capacity" }),
    ).toHaveAttribute("aria-valuemax", "30");
  });

  it("lists shared spaces in their own group with Open", async () => {
    await renderAt("/spaces");
    const list = await screen.findByRole("list", { name: "Shared" });
    expect(within(list).getByText("Our travels")).toBeInTheDocument();
    // One count for each shared demo space: Our travels and Book club.
    expect(within(list).getAllByText(/\d+ waiting/)).toHaveLength(2);
    expect(
      within(list).getByRole("link", { name: "Open Our travels" }),
    ).toHaveAttribute("href", expect.stringMatching(/^\/s\//));
  });

  it("lets the owner rename and delete a shared space", async () => {
    const travels: Space = { ...SHARED, role: "owner" };
    const user = renderPage(
      createInMemorySpacesRepository({ seed: [travels] }),
      createInMemoryItemsRepository({
        seed: [{ ...ITEM, spaceId: travels.id }],
      }),
    );
    const list = await screen.findByRole("list", { name: "Shared" });
    expect(
      within(list).queryByText("Only the owner can change this"),
    ).not.toBeInTheDocument();

    await user.click(
      within(list).getByRole("button", { name: "Rename Our travels" }),
    );
    const name = within(list).getByRole("textbox", { name: /name/i });
    await user.clear(name);
    await user.type(name, "Trips{Enter}");
    expect(await within(list).findByText("Trips")).toBeInTheDocument();

    await user.click(
      within(list).getByRole("button", { name: "Delete Trips" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete space" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Trips deleted. Its items are in Let go.",
    );
  });

  it("keeps a shared space read-only for a member", async () => {
    renderPage(
      createInMemorySpacesRepository({
        seed: [{ ...SHARED, role: "member" }],
      }),
    );
    const list = await screen.findByRole("list", { name: "Shared" });
    expect(
      within(list).getByRole("button", { name: "Rename Our travels" }),
    ).toBeDisabled();
    expect(
      within(list).getByRole("button", { name: "Delete Our travels" }),
    ).toBeDisabled();
    expect(
      within(list).getByText("Only the owner can change this"),
    ).toBeInTheDocument();
  });

  it("omits the Shared group when there are no shared spaces", async () => {
    renderPage(createInMemorySpacesRepository());
    await screen.findByText("No spaces yet.");
    expect(screen.queryByRole("list", { name: "Shared" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Shared" })).toBeNull();
  });

  it("says when there are no spaces yet", async () => {
    renderPage(createInMemorySpacesRepository());
    expect(await screen.findByText("No spaces yet.")).toBeInTheDocument();
  });

  it("creates a space with the chosen colour", async () => {
    const repo = createInMemorySpacesRepository();
    const user = renderPage(repo);
    await user.type(screen.getByLabelText("Name"), "Little joys");
    await user.click(screen.getByRole("radio", { name: "Heather" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      within(await spaceList()).getByText("Little joys"),
    ).toBeInTheDocument();
    expect(await repo.list()).toMatchObject([
      { name: "Little joys", colour: "heather" },
    ]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Little joys created.",
    );
    expect(screen.getByLabelText("Name")).toHaveValue("");
  });

  describe("the new-space kind", () => {
    it("offers Personal or Shared, with Personal chosen", async () => {
      renderPage(createInMemorySpacesRepository());
      await screen.findByText("No spaces yet.");
      const kinds = screen.getByRole("group", { name: "Kind of space" });
      expect(
        within(kinds).getByRole("radio", { name: "Personal" }),
      ).toBeChecked();
      expect(
        within(kinds).getByRole("radio", { name: "Shared" }),
      ).not.toBeChecked();
    });

    it("says what each kind means", async () => {
      renderPage(createInMemorySpacesRepository());
      await screen.findByText("No spaces yet.");
      expect(
        screen.getByRole("radio", { name: "Personal" }),
      ).toHaveAccessibleDescription(/personal limit/i);
      expect(
        screen.getByRole("radio", { name: "Shared" }),
      ).toHaveAccessibleDescription(/its own limit.*invite/i);
    });

    it("is reached before Create when tabbing from the name", async () => {
      const user = renderPage(createInMemorySpacesRepository());
      await screen.findByText("No spaces yet.");
      await user.click(screen.getByLabelText("Name"));

      const create = screen.getByRole("button", { name: "Create" });
      const visited: Element[] = [];
      for (let i = 0; i < 12 && document.activeElement !== create; i++) {
        await user.tab();
        visited.push(document.activeElement ?? document.body);
      }
      expect(document.activeElement).toBe(create);
      expect(visited).toContain(
        screen.getByRole("radio", { name: "Personal" }),
      );
    });

    it("creates a personal space by default", async () => {
      const repo = createInMemorySpacesRepository();
      const user = renderPage(repo);
      await fillIn(user, screen.getByLabelText("Name"), "Little joys");
      await user.click(screen.getByRole("button", { name: "Create" }));
      await screen.findByRole("status");
      expect((await repo.list())[0]?.shared).toBeFalsy();
    });

    it("creates a shared space when Shared is chosen, and lists it under Shared", async () => {
      const repo = createInMemorySpacesRepository();
      const user = renderPage(repo);
      await fillIn(user, screen.getByLabelText("Name"), "Furniture");
      await user.click(screen.getByRole("radio", { name: "Shared" }));
      await user.click(screen.getByRole("button", { name: "Create" }));

      expect(await repo.list()).toMatchObject([
        { name: "Furniture", shared: true, role: "owner" },
      ]);
      const shared = await screen.findByRole("list", { name: "Shared" });
      expect(within(shared).getByText("Furniture")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(
        "Furniture created.",
      );
    });

    it("goes back to Personal after a space is created", async () => {
      const user = renderPage(createInMemorySpacesRepository());
      await fillIn(user, screen.getByLabelText("Name"), "Furniture");
      await user.click(screen.getByRole("radio", { name: "Shared" }));
      await user.click(screen.getByRole("button", { name: "Create" }));
      await screen.findByRole("list", { name: "Shared" });
      expect(screen.getByRole("radio", { name: "Personal" })).toBeChecked();
    });
  });

  it("explains a missing name and creates nothing", async () => {
    const repo = createInMemorySpacesRepository();
    const user = renderPage(repo);
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Give the space a name",
    );
    expect(screen.getByLabelText("Name")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(await repo.list()).toEqual([]);
  });

  it("preselects the first colour no space uses yet", async () => {
    renderPage(createInMemorySpacesRepository({ seed: [DESIGN] }));
    await spaceList();
    expect(screen.getByRole("radio", { name: "Sand" })).toBeChecked();
  });

  it("renames a space", async () => {
    const user = renderPage(createInMemorySpacesRepository({ seed: [DESIGN] }));
    const list = await spaceList();
    await user.click(
      within(list).getByRole("button", { name: "Rename Design" }),
    );
    const field = within(list).getByLabelText("New name");
    expect(field).toHaveValue("Design");
    await user.clear(field);
    await user.type(field, "Visual design");
    await user.click(within(list).getByRole("button", { name: "Save" }));

    expect(await within(list).findByText("Visual design")).toBeInTheDocument();
    expect(within(list).queryByText("Design")).not.toBeInTheDocument();
  });

  it("keeps the name when a rename is cancelled", async () => {
    const user = renderPage(createInMemorySpacesRepository({ seed: [DESIGN] }));
    const list = await spaceList();
    await user.click(
      within(list).getByRole("button", { name: "Rename Design" }),
    );
    await user.clear(within(list).getByLabelText("New name"));
    await user.click(within(list).getByRole("button", { name: "Cancel" }));

    expect(within(list).getByText("Design")).toBeInTheDocument();
  });

  it("deletes a space after confirmation", async () => {
    const repo = createInMemorySpacesRepository({ seed: [DESIGN] });
    const items = createInMemoryItemsRepository({ seed: [ITEM] });
    const user = renderPage(repo, items);
    const list = await spaceList();
    await user.click(
      within(list).getByRole("button", { name: "Delete Design" }),
    );
    expect(
      within(list).getByText(/Its 1 items move to Let go/),
    ).toBeInTheDocument();
    await user.click(
      within(list).getByRole("button", { name: "Delete space" }),
    );

    expect(await screen.findByText("No spaces yet.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Design deleted. Its items are in Let go.",
    );
    expect(screen.getByRole("link", { name: "Open Let go →" })).toHaveAttribute(
      "href",
      "/let-go",
    );
    expect(await repo.list()).toEqual([]);
    expect(await items.list()).toMatchObject([{ status: "let-go" }]);
  });

  it("keeps a space when the delete is cancelled", async () => {
    const repo = createInMemorySpacesRepository({ seed: [DESIGN] });
    const user = renderPage(repo);
    const list = await spaceList();
    await user.click(
      within(list).getByRole("button", { name: "Delete Design" }),
    );
    await user.click(within(list).getByRole("button", { name: "Keep it" }));

    expect(within(list).getByText("Design")).toBeInTheDocument();
    expect(await repo.list()).toEqual([DESIGN]);
  });

  it("explains when spaces can't be loaded", async () => {
    const failing: SpacesRepository = {
      ...createInMemorySpacesRepository(),
      list: () => Promise.reject(new Error("offline")),
    };
    renderPage(failing);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load your spaces. Please refresh the page.",
    );
  });
});
