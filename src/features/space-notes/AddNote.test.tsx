import { render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { AddNote } from "./AddNote";
import { setupUser } from "@/test/user";

function Harness({ onAdd }: { onAdd: (text: string) => Promise<void> }) {
  const [draft, setDraft] = useState("");
  return (
    <AddNote
      spaceName="Design"
      draft={draft}
      onDraftChange={setDraft}
      onAdd={onAdd}
    />
  );
}

function setup(onAdd = vi.fn().mockResolvedValue(undefined)) {
  render(<Harness onAdd={onAdd} />);
  return { onAdd, user: setupUser() };
}

const toggle = () =>
  screen.getByRole("button", { name: "Add a note to the space note" });

describe("AddNote", () => {
  it("hides the editor behind a button, and opening it moves focus to the text box", async () => {
    const { user } = setup();
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    await user.click(toggle());

    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("textbox", { name: "Note for the Design note" }),
    ).toHaveFocus();
  });

  it("adds the text, closes, announces it and returns focus to the button", async () => {
    const { user, onAdd } = setup();
    await user.click(toggle());
    await user.type(screen.getByRole("textbox"), "Why I kept it");
    await user.click(screen.getByRole("button", { name: "Add to note" }));

    expect(onAdd).toHaveBeenCalledWith("Why I kept it");
    expect(await screen.findByText("Added to the Design note")).toBeVisible();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(toggle()).toHaveFocus();
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
  });

  it("starts empty the next time it opens", async () => {
    const { user } = setup();
    await user.click(toggle());
    await user.type(screen.getByRole("textbox"), "First");
    await user.click(screen.getByRole("button", { name: "Add to note" }));
    await screen.findByText("Added to the Design note");

    await user.click(toggle());
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(screen.queryByText("Added to the Design note")).toBeNull();
  });

  it("asks for some text instead of adding a blank entry", async () => {
    const { user, onAdd } = setup();
    await user.click(toggle());
    await user.type(screen.getByRole("textbox"), "   ");
    await user.click(screen.getByRole("button", { name: "Add to note" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Write something to add",
    );
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toBeInvalid();
  });

  it("keeps the text and says so when adding fails, and lets the user retry", async () => {
    const onAdd = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(undefined);
    const { user } = setup(onAdd);
    await user.click(toggle());
    await user.type(screen.getByRole("textbox"), "Keep me");
    await user.click(screen.getByRole("button", { name: "Add to note" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /couldn.t add to the note/i,
    );
    expect(screen.getByRole("textbox")).toHaveValue("Keep me");
    expect(screen.getByRole("textbox")).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Add to note" }));
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Added to the Design note")).toBeVisible();
  });

  it("shows a validation message the repository gives", async () => {
    const { ZodError } = await import("zod");
    const onAdd = vi.fn().mockRejectedValue(
      new ZodError([
        {
          code: "custom",
          path: [],
          message: "Keep the note to 100,000 characters or fewer",
        },
      ]),
    );
    const { user } = setup(onAdd);
    await user.click(toggle());
    await user.type(screen.getByRole("textbox"), "x");
    await user.click(screen.getByRole("button", { name: "Add to note" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Keep the note to 100,000 characters or fewer",
    );
  });

  it("closes on Cancel and on Escape, with focus back on the button", async () => {
    const { user, onAdd } = setup();
    await user.click(toggle());
    await user.type(screen.getByRole("textbox"), "Never mind");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(toggle()).toHaveFocus();

    await user.click(toggle());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(toggle()).toHaveFocus();
    expect(onAdd).not.toHaveBeenCalled();
  });
});
