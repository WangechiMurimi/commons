import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { testItem } from "@/features/items/test-item";
import { OpenItem } from "./OpenItem";
import { setupUser } from "@/test/user";

function renderOpen(props: Partial<ComponentProps<typeof OpenItem>> = {}) {
  const handlers = {
    onBack: vi.fn(),
    onFinish: vi.fn(),
    onSaveStop: vi.fn(),
    onAddToNote: vi.fn().mockResolvedValue(undefined),
    onRelease: vi.fn(),
    onDone: vi.fn(),
  };
  render(
    <OpenItem
      item={testItem("one")}
      spaceName="Design"
      {...handlers}
      {...props}
    />,
  );
  return { ...handlers, user: setupUser() };
}

describe("OpenItem notes", () => {
  it("offers an optional Add a note, and adds to the space note", async () => {
    const { user, onAddToNote } = renderOpen();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Add a note to the space note" }),
    );
    await user.type(
      screen.getByRole("textbox", { name: "Note for the Design note" }),
      "Compare with the card deck idea.",
    );
    await user.click(screen.getByRole("button", { name: "Add to note" }));

    expect(onAddToNote).toHaveBeenCalledWith(
      "Compare with the card deck idea.",
    );
    expect(await screen.findByText("Added to the Design note")).toBeVisible();
  });

  it("can't be finished while an add from the editor is still being sent", async () => {
    let finishAdding: () => void = () => undefined;
    const { user, onFinish } = renderOpen({
      onAddToNote: vi.fn(
        () => new Promise<void>((resolve) => (finishAdding = resolve)),
      ),
    });
    await user.click(
      screen.getByRole("button", { name: "Add a note to the space note" }),
    );
    await user.type(screen.getByRole("textbox"), "Sent once");
    await user.click(screen.getByRole("button", { name: "Add to note" }));

    expect(screen.getByRole("button", { name: "Finished" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Finished" }));
    expect(onFinish).not.toHaveBeenCalled();

    finishAdding();
    await vi.waitFor(() =>
      expect(screen.getByRole("button", { name: "Finished" })).toBeEnabled(),
    );
  });

  describe("the finish prompt", () => {
    async function finish(
      props: Partial<ComponentProps<typeof OpenItem>> = {},
    ) {
      const view = renderOpen(props);
      await view.user.click(screen.getByRole("button", { name: "Finished" }));
      return view;
    }

    it("adds what is written to the space note, then finishes", async () => {
      const { user, onAddToNote, onFinish, onDone } = await finish();
      expect(onFinish).toHaveBeenCalledTimes(1);
      // The prompt replaces the Add a note action, so there is one place to write.
      expect(
        screen.queryByRole("button", { name: "Add a note to the space note" }),
      ).not.toBeInTheDocument();

      await user.type(
        screen.getByRole("textbox", { name: /anything to add/i }),
        "Worth rereading",
      );
      await user.click(screen.getByRole("button", { name: "Add to note" }));

      expect(onAddToNote).toHaveBeenCalledWith("Worth rereading");
      await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    });

    it("carries a note that was typed but not added into the prompt, so Finished doesn't lose it", async () => {
      const view = renderOpen();
      await view.user.click(
        screen.getByRole("button", { name: "Add a note to the space note" }),
      );
      await view.user.type(
        screen.getByRole("textbox", { name: "Note for the Design note" }),
        "Half written",
      );
      await view.user.click(screen.getByRole("button", { name: "Finished" }));

      const prompt = screen.getByRole("textbox", { name: /anything to add/i });
      expect(prompt).toHaveValue("Half written");
      await view.user.click(
        screen.getByRole("button", { name: "Add to note" }),
      );
      expect(view.onAddToNote).toHaveBeenCalledWith("Half written");
    });

    it("adds once when it is submitted twice while the first is still pending", async () => {
      let finishAdding: () => void = () => undefined;
      const onAddToNote = vi.fn(
        () => new Promise<void>((resolve) => (finishAdding = resolve)),
      );
      const { user, onDone } = await finish({ onAddToNote });
      await user.type(
        screen.getByRole("textbox", { name: /anything to add/i }),
        "Once only",
      );
      const form = screen
        .getByRole("textbox", { name: /anything to add/i })
        .closest("form");
      if (!form) throw new Error("no form");
      fireEvent.submit(form);
      fireEvent.submit(form);

      expect(onAddToNote).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: "Adding…" })).toBeDisabled();
      finishAdding();
      await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    });

    it("skips without adding anything", async () => {
      const { user, onAddToNote, onDone } = await finish();
      await user.click(screen.getByRole("button", { name: "Skip" }));
      expect(onAddToNote).not.toHaveBeenCalled();
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("keeps the prompt and the text open when adding fails", async () => {
      const { user, onDone } = await finish({
        onAddToNote: vi.fn().mockRejectedValue(new Error("offline")),
      });
      await user.type(
        screen.getByRole("textbox", { name: /anything to add/i }),
        "Don't lose me",
      );
      await user.click(screen.getByRole("button", { name: "Add to note" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        /couldn.t add to the note/i,
      );
      expect(
        screen.getByRole("textbox", { name: /anything to add/i }),
      ).toHaveValue("Don't lose me");
      expect(onDone).not.toHaveBeenCalled();
    });

    it("keeps focus in the text box after a failed add, and ties the error to it", async () => {
      const { user } = await finish({
        onAddToNote: vi.fn().mockRejectedValue(new Error("offline")),
      });
      const box = screen.getByRole("textbox", { name: /anything to add/i });
      await user.type(box, "Try again");
      await user.click(screen.getByRole("button", { name: "Add to note" }));

      const alert = await screen.findByRole("alert");
      expect(box).toHaveFocus();
      expect(box).toBeInvalid();
      expect(box).toHaveAccessibleDescription(alert.textContent ?? "");
    });
  });
});
