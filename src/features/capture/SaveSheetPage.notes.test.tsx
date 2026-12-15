import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { DEMO_SPACE_IDS, DEMO_SPACE_NOTES } from "@/app/demo-data";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { createInMemorySpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import { SPACE_NOTE_MAX } from "@/features/space-notes/space-note-schema";

const YOUTUBE = "https://www.youtube.com/watch?v=slow-design";

function setup() {
  const spaceNotesRepository = createInMemorySpaceNotesRepository({
    seed: DEMO_SPACE_NOTES,
  });
  const append = vi.spyOn(spaceNotesRepository, "append");
  const itemsRepository = createInMemoryItemsRepository();
  render(
    <AppProviders
      spaceNotesRepository={spaceNotesRepository}
      itemsRepository={itemsRepository}
    >
      <MemoryRouter initialEntries={["/save"]}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  );
  return {
    user: userEvent.setup(),
    spaceNotesRepository,
    append,
    itemsRepository,
  };
}

async function fillLink(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Link"), YOUTUBE);
  await user.click(screen.getByRole("radio", { name: /Little joys/ }));
}

describe("SaveSheetPage notes", () => {
  it("keeps the note behind an Add a note button, and opening it moves focus to the text box", async () => {
    const { user } = setup();
    await screen.findByLabelText("Link");
    const toggle = screen.getByRole("button", { name: "Add a note" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText(/^Note/)).not.toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText(/^Note/)).toHaveFocus();
  });

  it("adds the note to the chosen space's note under the saved item's title and link", async () => {
    const { user, spaceNotesRepository, append, itemsRepository } = setup();
    await fillLink(user);
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await user.type(screen.getByLabelText(/^Note/), "For the bread weekend");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByRole("heading", { name: "Saved to Little joys" }),
    ).toBeVisible();
    expect(append).toHaveBeenCalledWith(DEMO_SPACE_IDS.joys, {
      text: "For the bread weekend",
      title: "Slow design",
      url: YOUTUBE,
    });
    const note = await spaceNotesRepository.get(DEMO_SPACE_IDS.joys);
    expect(note?.body).toMatch(
      /Things that made today lighter\.\n\nFrom "Slow design" · https:\/\/www\.youtube\.com\/watch\?v=slow-design\nFor the bread weekend$/,
    );
    // The note belongs to the space, not to the item.
    const [saved] = await itemsRepository.list();
    expect(saved).not.toHaveProperty("note");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    ["no note was opened", false, ""],
    ["the note is blank", true, "   "],
  ])("adds nothing when %s", async (_, open, text) => {
    const { user, append } = setup();
    await fillLink(user);
    if (open) {
      await user.click(screen.getByRole("button", { name: "Add a note" }));
      await user.type(screen.getByLabelText(/^Note/), text);
    }
    await user.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByRole("heading", { name: "Saved to Little joys" });
    expect(append).not.toHaveBeenCalled();
  });

  it("still saves the link when the note can't be added, and keeps the text to copy", async () => {
    const { user, append, itemsRepository } = setup();
    append.mockRejectedValue(new Error("offline"));
    await fillLink(user);
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await user.type(screen.getByLabelText(/^Note/), "Don't lose this");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByRole("heading", { name: "Saved to Little joys" }),
    ).toBeVisible();
    expect(await itemsRepository.list()).toHaveLength(1);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/link was saved/i);
    expect(alert).toHaveTextContent(/note wasn.t added/i);
    expect(
      within(alert).getByRole("textbox", { name: "Your note" }),
    ).toHaveValue("Don't lose this");
  });

  it("starts a new link with the note closed and empty", async () => {
    const { user } = setup();
    await fillLink(user);
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await user.type(screen.getByLabelText(/^Note/), "One");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(
      await screen.findByRole("button", { name: "Save another" }),
    );

    expect(screen.getByRole("button", { name: "Add a note" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    expect(screen.getByLabelText(/^Note/)).toHaveValue("");
  });

  it("adds nothing for a note that was typed and then collapsed, and brings the text back when it is reopened", async () => {
    const { user, append } = setup();
    await fillLink(user);
    const toggle = screen.getByRole("button", { name: "Add a note" });
    await user.click(toggle);
    await user.type(screen.getByLabelText(/^Note/), "Changed my mind");
    await user.click(toggle);
    expect(screen.queryByLabelText(/^Note/)).not.toBeInTheDocument();

    await user.click(toggle);
    expect(screen.getByLabelText(/^Note/)).toHaveValue("Changed my mind");
    await user.click(toggle);
    await user.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByRole("heading", { name: "Saved to Little joys" });
    expect(append).not.toHaveBeenCalled();
  });

  it("says why when the note is too long to add", async () => {
    const { user, spaceNotesRepository } = setup();
    const current = await spaceNotesRepository.get(DEMO_SPACE_IDS.joys);
    await spaceNotesRepository.save(
      DEMO_SPACE_IDS.joys,
      "x".repeat(SPACE_NOTE_MAX),
      current?.version ?? 0,
    );
    await fillLink(user);
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await user.type(screen.getByLabelText(/^Note/), "One more");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByRole("heading", { name: "Saved to Little joys" });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Keep the note to 100,000 characters or fewer",
    );
  });

  it("names the writer when the space is shared, and not when it is personal", async () => {
    const { user, append } = setup();
    await fillLink(user);
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await user.type(screen.getByLabelText(/^Note/), "Personal");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Saved to Little joys" });
    expect(append.mock.calls[0]?.[1]).not.toHaveProperty("author");

    await user.click(screen.getByRole("button", { name: "Save another" }));
    await user.type(
      await screen.findByLabelText("Link"),
      "https://www.youtube.com/watch?v=shared-one",
    );
    await user.click(screen.getByRole("radio", { name: /Our travels/ }));
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await user.type(screen.getByLabelText(/^Note/), "Shared");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Saved to Our travels" });
    expect(append.mock.calls[1]?.[1]).toMatchObject({
      text: "Shared",
      author: "A member",
    });
    // Other members read this header: nothing of the writer's email is in it.
    expect(JSON.stringify(append.mock.calls)).not.toContain("reader");
  });
});
