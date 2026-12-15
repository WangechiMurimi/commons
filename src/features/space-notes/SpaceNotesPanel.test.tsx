import { act, render, screen, waitFor } from "@testing-library/react";
import { notifyManager, useQueryClient } from "@tanstack/react-query";
import { flushSync } from "react-dom";
import type { QueryClient } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { AppProviders } from "@/app/providers";
import type { Item } from "@/features/items/item-schema";
import type { Space } from "@/features/spaces/space-schema";
import { SpaceNotesPanel } from "./SpaceNotesPanel";
import type { SpaceNotesPanelProps } from "./SpaceNotesPanel";
import { SPACE_NOTE_MAX } from "./space-note-schema";
import { createInMemorySpaceNotesRepository } from "./space-notes-repository";

const BASE_NOTE = "First thought.\n\nSecond thought.";
const SPACE_ID = "00000000-0000-4000-8000-000000000001";
const space: Space = {
  id: SPACE_ID,
  name: "Design",
  colour: "sage",
  createdAt: "2026-12-01T09:00:00.000Z",
};

const stopped: Item = {
  id: "00000000-0000-4000-8000-0000000000b1",
  spaceId: SPACE_ID,
  url: "https://example.com/a",
  title: "Designing for attention",
  source: "YouTube",
  kind: "video",
  meta: "32 min",
  expiresAt: "2099-01-01T00:00:00.000Z",
  status: "in-progress",
  stop: "Stopped at 08:21",
  swapBonusUsed: false,
  notFinishedBonusUsed: false,
  restoreDaysUsed: 0,
};

function setup(props: Partial<SpaceNotesPanelProps> = {}) {
  const handlers = {
    onResume: vi.fn(),
    onSetBack: vi.fn(),
    onCancelSwap: vi.fn(),
  };
  const inner = createInMemorySpaceNotesRepository({
    seed: [
      {
        spaceId: SPACE_ID,
        body: "First thought.\n\nSecond thought.",
        updatedAt: "2026-12-01T09:00:00.000Z",
        version: 1,
      },
    ],
  });
  const repository = {
    ...inner,
    save: vi.fn(inner.save),
  };
  const clientRef: { current: QueryClient | null } = { current: null };
  function CaptureClient() {
    clientRef.current = useQueryClient();
    return null;
  }
  render(
    <AppProviders spaceNotesRepository={repository}>
      <CaptureClient />
      <MemoryRouter>
        <SpaceNotesPanel
          space={space}
          shelf={[stopped]}
          swapping={false}
          {...handlers}
          {...props}
        />
      </MemoryRouter>
    </AppProviders>,
  );
  return {
    ...handlers,
    repository,
    get client() {
      if (!clientRef.current) throw new Error("render first");
      return clientRef.current;
    },
  };
}

describe("SpaceNotesPanel", () => {
  it("shows the whole note in one labelled textarea", async () => {
    setup();
    const field = await screen.findByRole("textbox", { name: "Space note" });
    await waitFor(() =>
      expect(field).toHaveValue("First thought.\n\nSecond thought."),
    );
    expect(
      screen.queryByRole("button", { name: /record thought/i }),
    ).toBeNull();
  });

  it("marks an in-progress item the source no longer has", () => {
    setup({
      shelf: [{ ...stopped, goneAt: "2026-12-10T08:00:00.000Z" }],
    });
    expect(screen.getByText(/gone from the source/i)).toBeVisible();
  });

  it("does not mark an item that is still there", () => {
    setup();
    expect(screen.queryByText(/gone from the source/i)).toBeNull();
  });

  describe("leaving the page", () => {
    const leaveAsks = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };

    it("asks the browser to confirm only while text is unsaved", async () => {
      const user = userEvent.setup();
      setup();
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));
      expect(leaveAsks()).toBe(false);

      await user.type(field, " More.");
      expect(leaveAsks()).toBe(true);

      await waitFor(() => expect(screen.getByText("Saved")).toBeVisible());
      expect(leaveAsks()).toBe(false);
    });

    it("keeps asking after a save has failed", async () => {
      const user = userEvent.setup();
      const { repository } = setup();
      repository.save.mockRejectedValue(new Error("offline"));
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, " More.");
      await user.tab();
      await waitFor(() => expect(repository.save).toHaveBeenCalled());
      await screen.findByText("Couldn't save");
      expect(leaveAsks()).toBe(true);
    });
  });

  describe("autosave", () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("saves after a pause in typing and says so", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { repository } = setup();
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, " More.");
      expect(repository.save).not.toHaveBeenCalled();

      await act(() => vi.advanceTimersByTimeAsync(800));
      await waitFor(() =>
        expect(repository.save).toHaveBeenCalledWith(
          SPACE_ID,
          "First thought.\n\nSecond thought. More.",
        ),
      );
      expect(await screen.findByText("Saved")).toBeInTheDocument();
      expect(field).toHaveValue("First thought.\n\nSecond thought. More.");
    });

    it("saves on blur without waiting", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { repository } = setup();
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, "!");
      await user.tab();
      await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(1));
    });

    it("saves only once for a burst of typing", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { repository } = setup();
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, "abc");
      await act(() => vi.advanceTimersByTimeAsync(800));
      await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(1));
    });

    it("reports a failed save", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { repository } = setup();
      repository.save.mockRejectedValueOnce(new Error("offline"));
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, "!");
      await user.tab();
      expect(await screen.findByText("Couldn't save")).toBeInTheDocument();
    });

    it("sends one save at a time, and a late reply to an earlier save doesn't rewind the note", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { repository } = setup();
      const store = repository.save.getMockImplementation();
      if (!store) throw new Error("no repository save");
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => (release = resolve));
      // The first save reaches the store at once, but its reply is held back.
      repository.save.mockImplementationOnce(async (id, body) => {
        const note = await store(id, body);
        await gate;
        return note;
      });
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, " A");
      await act(() => vi.advanceTimersByTimeAsync(800));
      await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(1));
      await user.type(field, " B");
      await act(() => vi.advanceTimersByTimeAsync(800));
      // Still waiting on the first reply: the newer text is held, not sent alongside it.
      expect(repository.save).toHaveBeenCalledTimes(1);

      release();
      const both = `${BASE_NOTE} A B`;
      await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(2));
      expect(repository.save).toHaveBeenLastCalledWith(SPACE_ID, both);
      await waitFor(() => expect(screen.getByText("Saved")).toBeVisible());
      expect(field).toHaveValue(both);
      expect((await repository.get(SPACE_ID))?.body).toBe(both);

      // The next edit builds on both words.
      await user.type(field, "!");
      expect(field).toHaveValue(`${both}!`);
    });

    it("rejects a note over the limit and does not save it", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { repository } = setup();
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.clear(field);
      await user.click(field);
      await user.paste("x".repeat(SPACE_NOTE_MAX + 1));
      await user.tab();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Keep the note to 100,000 characters or fewer",
      );
      expect(field).toBeInvalid();
      expect(repository.save).not.toHaveBeenCalled();
    });
  });

  it("shows a change made elsewhere when the user is not editing", async () => {
    const { client } = setup();
    const field = await screen.findByRole("textbox", { name: "Space note" });
    await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

    act(() =>
      client.setQueryData(["space-note", SPACE_ID], {
        spaceId: SPACE_ID,
        body: "First thought.\n\nSecond thought.\n\nFrom the deck.",
        updatedAt: "2026-12-02T09:00:00.000Z",
        version: 2,
      }),
    );
    await waitFor(() =>
      expect(field).toHaveValue(
        "First thought.\n\nSecond thought.\n\nFrom the deck.",
      ),
    );
  });

  describe("an entry added from a card while the panel is open", () => {
    const BASE = "First thought.\n\nSecond thought.";
    const APPENDED = `${BASE}\n\nFrom "A card" · https://example.com/a\nWhy I kept it`;
    const cacheBecomes = (
      client: { setQueryData: (key: string[], value: unknown) => unknown },
      body: string,
    ) =>
      act(() =>
        client.setQueryData(["space-note", SPACE_ID], {
          spaceId: SPACE_ID,
          body,
          updatedAt: "2026-12-02T09:00:00.000Z",
          version: 2,
        }),
      );

    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("keeps unsaved typing and adds the entry after it, so autosave loses neither", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { repository, client } = setup();
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, " More.");
      cacheBecomes(client, APPENDED);

      const both = `${BASE} More.\n\nFrom "A card" · https://example.com/a\nWhy I kept it`;
      await waitFor(() => expect(field).toHaveValue(both));

      await act(() => vi.advanceTimersByTimeAsync(800));
      await waitFor(() =>
        expect(repository.save).toHaveBeenCalledWith(SPACE_ID, both),
      );
    });

    it("adds only the entry when it arrives on top of text the panel is already saving", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { repository, client } = setup();
      const store = repository.save.getMockImplementation();
      if (!store) throw new Error("no repository save");
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => (release = resolve));
      repository.save.mockImplementationOnce(async (id, body) => {
        const note = await store(id, body);
        await gate;
        return note;
      });
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, " More");
      await act(() => vi.advanceTimersByTimeAsync(800));
      await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(1));
      // The server already has the typing when the entry lands on it; its reply shows first.
      const entry = '\n\nFrom "A card" · https://example.com/a\nWhy I kept it';
      cacheBecomes(client, `${BASE} More${entry}`);
      await act(() => vi.advanceTimersByTimeAsync(10));

      const both = `${BASE} More${entry}`;
      expect(field).toHaveValue(both);
      release();
      await waitFor(() => expect(screen.getByText("Saved")).toBeVisible());
      expect(field).toHaveValue(both);
    });

    describe("when the user has deleted from the end", () => {
      const ENTRY = {
        text: "Why I kept it",
        title: "A card",
        url: "https://example.com/a",
      };
      const FORMATTED =
        '\n\nFrom "A card" · https://example.com/a\nWhy I kept it';
      const SHORTER = "First thought.\n\nSecond";

      async function deleteAndSave(holdBeforeStore: boolean) {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        const view = setup();
        const { repository, client } = view;
        const store = repository.save.getMockImplementation();
        if (!store) throw new Error("no repository save");
        let release: () => void = () => undefined;
        const gate = new Promise<void>((resolve) => (release = resolve));
        repository.save.mockImplementationOnce(async (id, body) => {
          if (holdBeforeStore) await gate;
          const note = await store(id, body);
          if (!holdBeforeStore) await gate;
          return note;
        });
        const field = await screen.findByRole("textbox", {
          name: "Space note",
        });
        await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

        await user.type(field, "{Backspace>9/}");
        await act(() => vi.advanceTimersByTimeAsync(800));
        await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(1));
        expect(field).toHaveValue(SHORTER);

        const note = await repository.append(SPACE_ID, ENTRY);
        act(() => client.setQueryData(["space-note", SPACE_ID], note));
        await act(() => vi.advanceTimersByTimeAsync(20));
        return { field, repository, release };
      }

      it.each([
        ["before", true],
        ["after", false],
      ])(
        "doesn't bring the deleted words back when the entry arrives %s the save reaches the store",
        async (_, holdBeforeStore) => {
          const { field, repository, release } =
            await deleteAndSave(holdBeforeStore);
          const expected = `${SHORTER}${FORMATTED}`;
          expect(field).toHaveValue(expected);

          release();
          await waitFor(() => expect(screen.getByText("Saved")).toBeVisible());
          expect(field).toHaveValue(expected);
          expect((await repository.get(SPACE_ID))?.body).toBe(expected);
        },
      );
    });

    it("doesn't take text from a save that failed as the place an entry begins", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { repository, client } = setup();
      repository.save.mockRejectedValueOnce(new Error("offline"));
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, " More");
      await act(() => vi.advanceTimersByTimeAsync(800));
      expect(await screen.findByText("Couldn't save")).toBeVisible();
      // The failed text never reached the server, so this is a separate change after BASE.
      cacheBecomes(client, `${BASE} Moreover`);

      await waitFor(() => expect(field).toHaveValue(`${BASE} More Moreover`));
    });

    it("does not overwrite typing with a change it can't place", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { client } = setup();
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, " More.");
      cacheBecomes(client, "Rewritten somewhere else");

      expect(field).toHaveValue(`${BASE} More.`);
    });

    it("shows the entry at once when there is nothing unsaved", async () => {
      const { client } = setup();
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      cacheBecomes(client, APPENDED);
      await waitFor(() => expect(field).toHaveValue(APPENDED));
    });

    it("does not add the panel's own saved text a second time", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { repository } = setup();
      const field = await screen.findByRole("textbox", { name: "Space note" });
      await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

      await user.type(field, " More");
      await act(() => vi.advanceTimersByTimeAsync(800));
      await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(1));
      await user.type(field, "!");
      expect(field).toHaveValue(`${BASE} More!`);
    });

    it("does not add the panel's own saved text when a render sees the saved note before the save is recorded", async () => {
      // No batching: every cache write renders at once, so nothing hides the order of the updates.
      notifyManager.setScheduler((callback) => callback());
      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        const { repository, client } = setup();
        const write = client.setQueryData.bind(client);
        vi.spyOn(client, "setQueryData").mockImplementation(((
          ...args: Parameters<typeof write>
        ) => {
          let result: unknown;
          flushSync(() => {
            result = write(...args);
          });
          return result;
        }) as typeof write);
        const field = await screen.findByRole("textbox", {
          name: "Space note",
        });
        await waitFor(() => expect(field).toHaveDisplayValue(/Second thought/));

        await user.type(field, " More");
        await act(() => vi.advanceTimersByTimeAsync(800));
        await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(1));

        expect(field).toHaveValue(`${BASE} More`);
      } finally {
        notifyManager.setScheduler((callback) => setTimeout(callback, 0));
      }
    });
  });

  it("shows the shelf with stop points and resumes an item", async () => {
    const user = userEvent.setup();
    const { onResume } = setup();
    expect(
      screen.getByRole("img", { name: "1 of 8 in progress" }),
    ).toBeVisible();
    expect(screen.getByText("Stopped at 08:21")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Resume Designing for attention" }),
    );
    expect(onResume).toHaveBeenCalledWith(stopped.id);
  });

  it("asks which item to set back while swapping, and can cancel", async () => {
    const user = userEvent.setup();
    const { onSetBack, onCancelSwap } = setup({ swapping: true });
    expect(
      screen.getByText("Pick one to set back in the deck"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Resume/ })).toBeNull();

    await user.click(
      screen.getByRole("button", {
        name: "Set Designing for attention back in the deck",
      }),
    );
    expect(onSetBack).toHaveBeenCalledWith(stopped.id);

    await user.click(screen.getByRole("button", { name: "Cancel swap" }));
    expect(onCancelSwap).toHaveBeenCalled();
  });

  it("says when nothing is in progress", () => {
    setup({ shelf: [] });
    expect(
      screen.getByText("Nothing in progress in this space."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "0 of 8 in progress" }),
    ).toBeVisible();
  });
});
