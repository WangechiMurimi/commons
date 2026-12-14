import { QueryClient } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppProviders } from "@/app/providers";
import { createInMemoryItemsRepository } from "./items-repository";
import type { ItemsRepository } from "./items-repository";
import { ItemNoteEditor } from "./ItemNoteEditor";
import { testItem } from "./test-item";

const ITEM_ID = "c0000000-0000-0000-0000-000000000001";
const UNKNOWN_ID = "c0000000-0000-0000-0000-000000000009";

function renderEditor(
  props: Partial<Parameters<typeof ItemNoteEditor>[0]> = {},
  repository: ItemsRepository = createInMemoryItemsRepository({
    seed: [testItem(ITEM_ID)],
  }),
) {
  const onSaved = vi.fn();
  const onParentKeyDown = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(
    <AppProviders itemsRepository={repository} queryClient={queryClient}>
      {/* Stands in for the deck's keyboard shortcuts (#44). */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div onKeyDown={onParentKeyDown}>
        <ItemNoteEditor
          itemId={ITEM_ID}
          note={null}
          onSaved={onSaved}
          {...props}
        />
      </div>
    </AppProviders>,
  );
  return { user: userEvent.setup(), onSaved, onParentKeyDown };
}

describe("ItemNoteEditor", () => {
  it("starts closed with an Add note button", () => {
    renderEditor();
    const toggle = screen.getByRole("button", { name: "Add note" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    // Points at the form only while the form exists.
    expect(toggle).not.toHaveAttribute("aria-controls");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("opens an empty, focused note box", async () => {
    const { user } = renderEditor();
    await user.click(screen.getByRole("button", { name: "Add note" }));
    expect(screen.getByRole("button", { name: "Add note" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const box = screen.getByRole("textbox", { name: "Note" });
    expect(box).toHaveValue("");
    expect(box).toHaveFocus();
    expect(screen.getByRole("button", { name: "Add note" })).toHaveAttribute(
      "aria-controls",
      box.closest("form")?.id,
    );
  });

  it("saves a new note and returns focus to the button", async () => {
    const { user, onSaved } = renderEditor();
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await user.type(screen.getByRole("textbox"), "  Watch the ending  ");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onSaved).toHaveBeenCalledWith("Watch the ending");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add note" })).toHaveFocus();
  });

  it("edits an existing note", async () => {
    const { user, onSaved } = renderEditor({ note: "Old note" });
    await user.click(screen.getByRole("button", { name: "Edit note" }));
    const box = screen.getByRole("textbox", { name: "Note" });
    expect(box).toHaveValue("Old note");
    expect(box).toHaveAccessibleDescription("Leave empty to remove the note.");

    await user.type(box, ", then new");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSaved).toHaveBeenCalledWith("Old note, then new");
  });

  it("removes the note when saved empty", async () => {
    const { user, onSaved } = renderEditor({ note: "Old note" });
    await user.click(screen.getByRole("button", { name: "Edit note" }));
    await user.clear(screen.getByRole("textbox"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSaved).toHaveBeenCalledWith(null);
  });

  it("uses a custom label for the note box", async () => {
    const { user } = renderEditor({ label: "Where did you stop?" });
    await user.click(screen.getByRole("button", { name: "Add note" }));
    expect(
      screen.getByRole("textbox", { name: "Where did you stop?" }),
    ).toBeInTheDocument();
  });

  it("counts down the characters left near the limit", async () => {
    const { user } = renderEditor();
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await user.click(screen.getByRole("textbox"));
    await user.paste("a".repeat(1850));
    expect(screen.getByText("150 characters left")).toBeInTheDocument();
  });

  it("explains a note that is too long and keeps the box open", async () => {
    const { user, onSaved } = renderEditor();
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await user.click(screen.getByRole("textbox"));
    await user.paste("a".repeat(2001));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Notes can be up to 2,000 characters",
    );
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("clears the error once the note is edited", async () => {
    const { user } = renderEditor();
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await user.click(screen.getByRole("textbox"));
    await user.paste("a".repeat(2001));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await user.type(screen.getByRole("textbox"), "{Backspace}");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).not.toHaveAttribute("aria-invalid");
  });

  it("shows a refused save and keeps the draft", async () => {
    const { user, onSaved } = renderEditor({ itemId: UNKNOWN_ID });
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await user.type(screen.getByRole("textbox"), "Keep me");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This item isn't available any more.",
    );
    expect(screen.getByRole("textbox")).toHaveValue("Keep me");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("disables Save while saving", async () => {
    const pending: ItemsRepository = {
      ...createInMemoryItemsRepository(),
      updateNote: () => new Promise(() => {}),
    };
    const { user } = renderEditor({}, pending);
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await user.type(screen.getByRole("textbox"), "Hi");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  });

  // Closing would look like a discard while the save still lands.
  it("can't be closed while saving", async () => {
    const pending: ItemsRepository = {
      ...createInMemoryItemsRepository(),
      updateNote: () => new Promise(() => {}),
    };
    const { user } = renderEditor({}, pending);
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await user.type(screen.getByRole("textbox"), "Hi");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
    await user.click(screen.getByRole("button", { name: "Add note" }));
    expect(screen.getByRole("textbox")).toHaveValue("Hi");
  });

  it("discards the draft on Cancel", async () => {
    const { user, onSaved } = renderEditor({ note: "Old note" });
    await user.click(screen.getByRole("button", { name: "Edit note" }));
    await user.type(screen.getByRole("textbox"), " changed");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("button", { name: "Edit note" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Edit note" }));
    expect(screen.getByRole("textbox")).toHaveValue("Old note");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("closes on Escape without reaching the deck's shortcuts", async () => {
    const { user, onParentKeyDown } = renderEditor({ note: "Old note" });
    await user.click(screen.getByRole("button", { name: "Edit note" }));
    onParentKeyDown.mockClear();
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit note" })).toHaveFocus();
    expect(onParentKeyDown).not.toHaveBeenCalled();
  });

  it("closes on Escape from the form's buttons too", async () => {
    const { user, onParentKeyDown } = renderEditor({ note: "Old note" });
    await user.click(screen.getByRole("button", { name: "Edit note" }));
    onParentKeyDown.mockClear();
    fireEvent.keyDown(screen.getByRole("button", { name: "Save" }), {
      key: "Escape",
    });

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(onParentKeyDown).not.toHaveBeenCalled();
  });

  // ← would release the card and → put it off (#44).
  it.each(["ArrowLeft", "ArrowRight", "Enter", " "])(
    "keeps %j in the note box from reaching the deck",
    async (key) => {
      const { user, onParentKeyDown } = renderEditor();
      await user.click(screen.getByRole("button", { name: "Add note" }));
      onParentKeyDown.mockClear();
      fireEvent.keyDown(screen.getByRole("textbox"), { key });

      expect(onParentKeyDown).not.toHaveBeenCalled();
      expect(screen.getByRole("textbox")).toBeInTheDocument();
    },
  );
});
