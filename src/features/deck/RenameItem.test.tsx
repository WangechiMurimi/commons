import { render, screen } from "@testing-library/react";
import { AppProviders } from "@/app/providers";
import {
  createInMemoryItemsRepository,
  ItemActionError,
  ItemNotFoundError,
} from "@/features/items/items-repository";
import type { ItemsRepository } from "@/features/items/items-repository";
import { useItems } from "@/features/items/use-items";
import { testItem } from "@/features/items/test-item";
import { fillIn, setupUser } from "@/test/user";
import { RenameItem } from "./RenameItem";

const ITEM = testItem("00000000-0000-4000-8000-0000000000e1", {
  title: "Otters at play",
});

/** The item as the app lists it, so a rename shows up the way it does on a page. */
function Page({ id }: { id: string }) {
  const item = useItems().data?.find((i) => i.id === id);
  if (!item) return null;
  return (
    <>
      <h2>{item.title}</h2>
      <RenameItem item={item} />
    </>
  );
}

function renderRename(repository: ItemsRepository) {
  render(
    <AppProviders itemsRepository={repository}>
      <Page id={ITEM.id} />
    </AppProviders>,
  );
}

const repo = () => createInMemoryItemsRepository({ seed: [ITEM] });

async function openForm(user: ReturnType<typeof setupUser>) {
  await user.click(
    await screen.findByRole("button", { name: "Rename Otters at play" }),
  );
  return screen.getByRole("textbox", { name: "Title" });
}

describe("RenameItem", () => {
  it("opens a labelled Title field holding the current title, with focus in it", async () => {
    const user = setupUser();
    renderRename(repo());
    const field = await openForm(user);
    expect(field).toHaveValue("Otters at play");
    expect(field).toHaveFocus();
  });

  it("renames, closes, and puts focus back on the Rename button", async () => {
    const user = setupUser();
    renderRename(repo());
    const field = await openForm(user);
    await user.clear(field);
    await user.paste("Otters, the short cut");
    await user.click(screen.getByRole("button", { name: "Save title" }));

    expect(
      await screen.findByRole("heading", { name: "Otters, the short cut" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "Title" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Rename Otters, the short cut" }),
    ).toHaveFocus();
  });

  it("announces a blank title and keeps the form open", async () => {
    const user = setupUser();
    renderRename(repo());
    const field = await openForm(user);
    await user.clear(field);
    await user.click(screen.getByRole("button", { name: "Save title" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Give it a title",
    );
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription("Give it a title");
    expect(
      screen.getByRole("heading", { name: "Otters at play" }),
    ).toBeInTheDocument();
  });

  it("announces a title over 500 characters", async () => {
    const user = setupUser();
    renderRename(repo());
    const field = await openForm(user);
    await fillIn(user, field, "x".repeat(501));
    await user.click(screen.getByRole("button", { name: "Save title" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Keep the title to 500 characters or fewer",
    );
  });

  it("announces what the repository refuses, in its own words", async () => {
    const user = setupUser();
    const refusing: ItemsRepository = {
      ...repo(),
      rename: () => Promise.reject(new ItemActionError("rename_not_allowed")),
      list: async () => [ITEM],
    };
    renderRename(refusing);
    const field = await openForm(user);
    await fillIn(user, field, " again");
    await user.click(screen.getByRole("button", { name: "Save title" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only the person who added this item or the space owner can rename it.",
    );
  });

  it("says so when the item went to Let go while the form was open, since retrying can't work", async () => {
    const user = setupUser();
    const gone: ItemsRepository = {
      ...repo(),
      rename: () => Promise.reject(new ItemNotFoundError(ITEM.id)),
      list: async () => [ITEM],
    };
    renderRename(gone);
    const field = await openForm(user);
    await fillIn(user, field, " again");
    await user.click(screen.getByRole("button", { name: "Save title" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This item is in Let go now.",
    );
  });

  it("says something plain when the save fails for another reason", async () => {
    const user = setupUser();
    const failing: ItemsRepository = {
      ...repo(),
      rename: () => Promise.reject(new Error("boom: secret internals")),
      list: async () => [ITEM],
    };
    renderRename(failing);
    const field = await openForm(user);
    await fillIn(user, field, " again");
    await user.click(screen.getByRole("button", { name: "Save title" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't rename it. Try again.",
    );
    expect(screen.queryByText(/secret internals/)).not.toBeInTheDocument();
  });

  it("cancels without changing anything", async () => {
    const user = setupUser();
    const rename = vi.fn();
    const watched: ItemsRepository = { ...repo(), rename };
    renderRename(watched);
    const field = await openForm(user);
    await fillIn(user, field, " changed");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(rename).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Rename Otters at play" }),
    ).toHaveFocus();
    // Opening it again starts from the saved title, not the abandoned edit.
    expect(await openForm(user)).toHaveValue("Otters at play");
  });

  it("closes without asking the repository when the title hasn't changed", async () => {
    const user = setupUser();
    const rename = vi.fn();
    renderRename({ ...repo(), rename });
    await openForm(user);
    await user.click(screen.getByRole("button", { name: "Save title" }));

    expect(rename).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("textbox", { name: "Title" }),
    ).not.toBeInTheDocument();
  });
});
