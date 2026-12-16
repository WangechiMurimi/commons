import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { DEMO_SPACE_IDS, DEMO_SPACE_NOTES } from "@/app/demo-data";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { createInMemorySpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import { setupUser } from "@/test/user";
import { pasteLink, pasteNote } from "./save-sheet-test-support";

const YOUTUBE = "https://www.youtube.com/watch?v=slow-design";

function setup(path = "/save") {
  const itemsRepository = createInMemoryItemsRepository();
  const spaceNotesRepository = createInMemorySpaceNotesRepository({
    seed: DEMO_SPACE_NOTES,
  });
  render(
    <AppProviders
      itemsRepository={itemsRepository}
      spaceNotesRepository={spaceNotesRepository}
    >
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  );
  return { user: setupUser(), itemsRepository, spaceNotesRepository };
}

async function fillLink(user: ReturnType<typeof setupUser>) {
  await pasteLink(user, YOUTUBE);
  await user.click(screen.getByRole("radio", { name: /Little joys/ }));
}

/** Replaces what the Title field holds, as a person selecting it and pasting would. */
async function setTitle(user: ReturnType<typeof setupUser>, text: string) {
  const field = screen.getByRole("textbox", { name: "Title" });
  await user.clear(field);
  if (text) await user.paste(text);
  return field;
}

describe("SaveSheetPage title", () => {
  it("offers a Title field once there is a link, holding the guessed title", async () => {
    const { user } = setup();
    await screen.findByLabelText("Link");
    expect(screen.queryByRole("textbox", { name: "Title" })).toBeNull();

    await pasteLink(user, YOUTUBE);

    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(
      "Slow design",
    );
  });

  it("starts from the title a share sent, not the guess", async () => {
    setup(
      `/save?url=${encodeURIComponent(YOUTUBE)}&title=${encodeURIComponent("Sent title")}`,
    );
    expect(await screen.findByRole("textbox", { name: "Title" })).toHaveValue(
      "Sent title",
    );
  });

  it("saves the edited title, and the note entry uses it", async () => {
    const { user, itemsRepository, spaceNotesRepository } = setup();
    await fillLink(user);
    await setTitle(user, "  My better title  ");
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await pasteNote(user, "Why I kept it");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByRole("heading", { name: "Saved to Little joys" });
    const [saved] = await itemsRepository.list();
    expect(saved?.title).toBe("My better title");
    const note = await spaceNotesRepository.get(DEMO_SPACE_IDS.joys);
    expect(note?.body).toMatch(/From "My better title" · /);
  });

  it("shows the title being edited in the preview", async () => {
    const { user } = setup();
    await fillLink(user);
    await setTitle(user, "Edited here");
    expect(screen.getByText("Edited here", { selector: "b" })).toBeVisible();
  });

  it("goes back to the guess when the link changes", async () => {
    const { user } = setup();
    await fillLink(user);
    await setTitle(user, "Edited here");
    await user.clear(screen.getByLabelText("Link"));
    await pasteLink(user, "https://example.com/another-page");
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(
      "Another page",
    );
  });

  it("starts a new link with a fresh title after Save another", async () => {
    const { user } = setup();
    await fillLink(user);
    await setTitle(user, "Edited here");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(
      await screen.findByRole("button", { name: "Save another" }),
    );
    await pasteLink(user, YOUTUBE);
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(
      "Slow design",
    );
  });

  it.each([
    ["blank", "", "Give it a title"],
    ["too long", "x".repeat(501), "Keep the title to 500 characters or fewer"],
  ])(
    "refuses a %s title, tied to the field, and saves nothing",
    async (_, text, message) => {
      const { user, itemsRepository } = setup();
      await fillLink(user);
      const field = await setTitle(user, text);
      await user.click(screen.getByRole("button", { name: "Save" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveAccessibleDescription(message);
      expect(await itemsRepository.list()).toHaveLength(0);
    },
  );

  it("clears the title error when the link changes to one with a new guessed title", async () => {
    const { user } = setup();
    await fillLink(user);
    await setTitle(user, "");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("alert");

    await user.clear(screen.getByLabelText("Link"));
    await pasteLink(user, "https://example.com/another-page");

    // The field unmounts while the link is empty, so read it again.
    const fresh = screen.getByRole("textbox", { name: "Title" });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fresh).not.toHaveAttribute("aria-invalid");
    expect(fresh).toHaveValue("Another page");
  });

  it("clears the title error once the title is edited", async () => {
    const { user } = setup();
    await fillLink(user);
    const field = await setTitle(user, "");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("alert");
    await user.click(field);
    await user.paste("Fixed");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field).not.toHaveAttribute("aria-invalid");
  });
});
