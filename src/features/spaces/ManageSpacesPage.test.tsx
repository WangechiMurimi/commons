import { QueryClient } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { AppProviders } from "@/app/providers";
import { ManageSpacesPage } from "./ManageSpacesPage";
import { createInMemorySpacesRepository } from "./spaces-repository";
import type { SpacesRepository } from "./spaces-repository";
import type { Space } from "./space-schema";

const DESIGN: Space = {
  id: "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f",
  name: "Design",
  colour: "sage",
  createdAt: "2026-12-10T12:00:00.000Z",
};

function renderPage(spacesRepository: SpacesRepository) {
  render(
    <AppProviders
      spacesRepository={spacesRepository}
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
  return userEvent.setup();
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
    const user = renderPage(repo);
    const list = await spaceList();
    await user.click(
      within(list).getByRole("button", { name: "Delete Design" }),
    );
    expect(within(list).getByText("This space is empty.")).toBeInTheDocument();
    await user.click(
      within(list).getByRole("button", { name: "Delete space" }),
    );

    expect(await screen.findByText("No spaces yet.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Design deleted.");
    expect(await repo.list()).toEqual([]);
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
