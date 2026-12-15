import { QueryClient } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { AppProviders } from "@/app/providers";
import { SpaceNotesPanel } from "@/features/space-notes/SpaceNotesPanel";
import { createInMemorySpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import type { SpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import type { SpaceNote } from "@/features/space-notes/space-note-schema";
import { createInMemorySpacesRepository } from "@/features/spaces/spaces-repository";
import type { SpacesRepository } from "@/features/spaces/spaces-repository";
import type { Space } from "@/features/spaces/space-schema";
import { SpacePeople } from "./SpacePeople";
import type { SharingRepository } from "./sharing-repository";
import { createSharingScene } from "./sharing-test-support";

const PERSONAL: Space = {
  id: "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f",
  name: "Garden",
  colour: "sage",
  createdAt: "2026-12-10T12:00:00.000Z",
};
const OTHER_PERSONAL: Space = {
  id: "5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f",
  name: "Recipes",
  colour: "sand",
  createdAt: "2026-12-10T12:00:00.000Z",
};
const NOTE = "Plant the beans in May.\n\nAsk Kamau about the trellis.";

async function setup(
  opts: {
    note?: string;
    notes?: (base: SpaceNotesRepository) => SpaceNotesRepository;
    spaces?: (base: SpacesRepository) => SpacesRepository;
    sharing?: (base: SharingRepository) => SharingRepository;
    /** Renders the page's notes panel beside the dialog; runs before People opens. */
    withPanel?: (panel: HTMLElement) => Promise<void>;
  } = {},
) {
  const scene = createSharingScene();
  const id = await scene.readerOwnedSpace();
  const shared: Space = {
    id,
    name: "Reading group",
    colour: "clay",
    createdAt: "2026-12-10T12:00:00.000Z",
    shared: true,
    role: "owner",
  };
  const seedNote: SpaceNote[] =
    opts.note === undefined
      ? []
      : [
          {
            spaceId: id,
            body: opts.note,
            updatedAt: "2026-12-11T09:00:00.000Z",
            version: 1,
          },
        ];
  const baseNotes = createInMemorySpaceNotesRepository({ seed: seedNote });
  const baseSpaces = createInMemorySpacesRepository({
    seed: [PERSONAL, OTHER_PERSONAL, shared],
  });
  const notes = opts.notes ? opts.notes(baseNotes) : baseNotes;
  const spaces = opts.spaces ? opts.spaces(baseSpaces) : baseSpaces;
  render(
    <AppProviders
      authRepository={scene.auth}
      sharingRepository={
        opts.sharing ? opts.sharing(scene.sharing) : scene.sharing
      }
      spaceNotesRepository={notes}
      spacesRepository={spaces}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={["/s/x"]}>
        <Routes>
          <Route
            path="/s/x"
            element={
              <>
                <SpacePeople space={shared} />
                {opts.withPanel && (
                  <SpaceNotesPanel
                    space={shared}
                    shelf={[]}
                    swapping={false}
                    onResume={() => {}}
                    onSetBack={() => {}}
                    onCancelSwap={() => {}}
                  />
                )}
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
  if (opts.withPanel) {
    await opts.withPanel(
      await screen.findByRole("complementary", {
        name: "Space notes and in progress",
      }),
    );
  }
  await userEvent.click(screen.getByRole("button", { name: "People" }));
  const dialog = await screen.findByRole("dialog", { name: /People in/ });
  return { scene, id, dialog, notes: baseNotes, spaces: baseSpaces };
}

// The button waits for the note and the invite history, so it can ask when it should.
async function createLink(dialog: HTMLElement) {
  const button = await within(dialog).findByRole("button", {
    name: "Create invite link",
  });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

describe("the first invite for a space that has a note (ADR 0019)", () => {
  it("makes the link at once when the space has no note", async () => {
    const { dialog } = await setup();
    await userEvent.click(await createLink(dialog));
    expect(await within(dialog).findByLabelText("Invite link")).toBeVisible();
  });

  it.each(["", "  \n\n "])(
    "makes the link at once for a blank note (%j)",
    async (note) => {
      const { dialog } = await setup({ note });
      await userEvent.click(await createLink(dialog));
      expect(await within(dialog).findByLabelText("Invite link")).toBeVisible();
    },
  );

  it("asks before making a link, and makes none yet", async () => {
    const { dialog, scene, id } = await setup({ note: NOTE });
    await userEvent.click(await createLink(dialog));

    const question = await within(dialog).findByRole("group", {
      name: "This space has a note",
    });
    expect(question).toHaveTextContent(
      "Show it to the people you invite, or move it to a personal space first?",
    );
    expect(question).toHaveFocus();
    expect(within(dialog).queryByLabelText("Invite link")).toBeNull();
    expect(await scene.sharing.hasInvited(id)).toBe(false);
  });

  it("shows the note: makes the link and leaves the note as it was", async () => {
    const { dialog, notes, id } = await setup({ note: NOTE });
    await userEvent.click(await createLink(dialog));
    await userEvent.click(
      await within(dialog).findByRole("button", {
        name: "Show the note to invitees",
      }),
    );

    expect(await within(dialog).findByLabelText("Invite link")).toBeVisible();
    expect((await notes.get(id))?.body).toBe(NOTE);
  });

  it("moves the note to a personal space, clears it here, then makes the link", async () => {
    const { dialog, notes, scene, id } = await setup({ note: NOTE });
    await userEvent.click(await createLink(dialog));
    await userEvent.click(
      await within(dialog).findByRole("button", {
        name: "Move the note to a personal space",
      }),
    );

    const picker = within(dialog).getByLabelText("Personal space");
    expect(picker).toHaveFocus();
    expect(
      within(picker)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Garden", "Recipes", "A new space, Notes from Reading group"]);
    await userEvent.selectOptions(picker, "Recipes");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Move note and create link" }),
    );

    expect(await within(dialog).findByLabelText("Invite link")).toBeVisible();
    const moved = await notes.get(OTHER_PERSONAL.id);
    expect(moved?.body).toContain(NOTE);
    expect(moved?.body).toContain('From "Reading group"');
    expect((await notes.get(id))?.body).toBe("");
    expect(await scene.sharing.hasInvited(id)).toBe(true);
  });

  it("moves the note into a new space called Notes from the shared space's name", async () => {
    const { dialog, notes, spaces } = await setup({ note: NOTE });
    await userEvent.click(await createLink(dialog));
    await userEvent.click(
      await within(dialog).findByRole("button", {
        name: "Move the note to a personal space",
      }),
    );
    await userEvent.selectOptions(
      within(dialog).getByLabelText("Personal space"),
      "A new space, Notes from Reading group",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Move note and create link" }),
    );

    expect(await within(dialog).findByLabelText("Invite link")).toBeVisible();
    const created = (await spaces.list()).find(
      (s) => s.name === "Notes from Reading group",
    );
    expect(created).toBeDefined();
    expect(created?.shared).toBeFalsy();
    expect((await notes.get(created?.id ?? ""))?.body).toContain(NOTE);
  });

  it("goes back from the picker to the question", async () => {
    const { dialog } = await setup({ note: NOTE });
    await userEvent.click(await createLink(dialog));
    await userEvent.click(
      await within(dialog).findByRole("button", {
        name: "Move the note to a personal space",
      }),
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Back" }));

    expect(
      await within(dialog).findByRole("group", {
        name: "This space has a note",
      }),
    ).toHaveFocus();
  });

  describe("when a step fails", () => {
    async function moveTo(dialog: HTMLElement, label: string) {
      await userEvent.click(await createLink(dialog));
      await userEvent.click(
        await within(dialog).findByRole("button", {
          name: "Move the note to a personal space",
        }),
      );
      await userEvent.selectOptions(
        within(dialog).getByLabelText("Personal space"),
        label,
      );
      await userEvent.click(
        within(dialog).getByRole("button", {
          name: "Move note and create link",
        }),
      );
    }

    it("makes no link and leaves the note alone when the copy fails", async () => {
      const { dialog, scene, notes, id } = await setup({
        note: NOTE,
        notes: (base) => ({
          ...base,
          append: () => Promise.reject(new Error("boom")),
        }),
      });
      await moveTo(dialog, "Recipes");

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Couldn't move the note. Nothing was changed and no link was made.",
      );
      expect(within(dialog).queryByLabelText("Invite link")).toBeNull();
      expect((await notes.get(id))?.body).toBe(NOTE);
      expect(await scene.sharing.hasInvited(id)).toBe(false);
    });

    it("says the note is now in both places when the clear fails, and makes no link", async () => {
      let saves = 0;
      const { dialog, scene, notes, id } = await setup({
        note: NOTE,
        notes: (base) => ({
          ...base,
          save: () => {
            saves++;
            return Promise.reject(new Error("boom"));
          },
        }),
      });
      await moveTo(dialog, "Recipes");

      const alert = await within(dialog).findByRole("alert");
      expect(alert).toHaveTextContent(
        "The note is now in Recipes and still here",
      );
      expect(alert).toHaveTextContent("No link was made");
      expect(saves).toBe(1);
      expect(within(dialog).queryByLabelText("Invite link")).toBeNull();
      expect((await notes.get(id))?.body).toBe(NOTE);
      expect((await notes.get(OTHER_PERSONAL.id))?.body).toContain(NOTE);
      expect(await scene.sharing.hasInvited(id)).toBe(false);
    });

    it("doesn't clear an entry that reached the note after it was copied", async () => {
      const late = {
        text: "Added meanwhile",
        title: "A card",
        url: "https://example.com/a",
      };
      let sharedId = "";
      const { dialog, scene, notes, id } = await setup({
        note: NOTE,
        notes: (base) => ({
          ...base,
          // Another member adds an entry to the shared note while the copy is on its way.
          append: async (spaceId, entry) => {
            const copied = await base.append(spaceId, entry);
            if (spaceId !== sharedId) await base.append(sharedId, late);
            return copied;
          },
        }),
      });
      sharedId = id;
      await moveTo(dialog, "Recipes");

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "The note is now in Recipes and still here",
      );
      expect(within(dialog).queryByLabelText("Invite link")).toBeNull();
      const left = (await notes.get(id))?.body ?? "";
      expect(left).toContain(NOTE);
      expect(left).toContain("Added meanwhile");
      expect(await scene.sharing.hasInvited(id)).toBe(false);
    });

    it("removes a space it just made when the copy into it fails", async () => {
      const { dialog, spaces } = await setup({
        note: NOTE,
        notes: (base) => ({
          ...base,
          append: () => Promise.reject(new Error("boom")),
        }),
      });
      await moveTo(dialog, "A new space, Notes from Reading group");

      await within(dialog).findByRole("alert");
      expect((await spaces.list()).map((s) => s.name)).not.toContain(
        "Notes from Reading group",
      );
    });

    it("makes no link when the new space can't be made", async () => {
      const { dialog, notes, id } = await setup({
        note: NOTE,
        spaces: (base) => ({
          ...base,
          create: () => Promise.reject(new Error("boom")),
        }),
      });
      await moveTo(dialog, "A new space, Notes from Reading group");

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Couldn't move the note. Nothing was changed and no link was made.",
      );
      expect((await notes.get(id))?.body).toBe(NOTE);
    });

    it("says only the link failed once the note has moved, and a retry makes just the link", async () => {
      let fail = true;
      const { dialog, notes, spaces, id } = await setup({
        note: NOTE,
        sharing: (base) => ({
          ...base,
          createInvite: (spaceId) =>
            fail
              ? Promise.reject(new Error("boom"))
              : base.createInvite(spaceId),
        }),
      });
      await moveTo(dialog, "A new space, Notes from Reading group");

      const alert = await within(dialog).findByRole("alert");
      expect(alert).toHaveTextContent(
        "The note is now in Notes from Reading group and cleared here. Only the link failed",
      );
      expect(alert).not.toHaveTextContent("Nothing was changed");
      expect((await notes.get(id))?.body).toBe("");

      fail = false;
      await userEvent.click(await createLink(dialog));
      expect(await within(dialog).findByLabelText("Invite link")).toBeVisible();
      const made = (await spaces.list()).filter(
        (s) => s.name === "Notes from Reading group",
      );
      expect(made).toHaveLength(1);
      const body = (await notes.get(made[0]?.id ?? ""))?.body ?? "";
      expect(body.split(NOTE)).toHaveLength(2);
    });

    it("lets the owner try again after a failure", async () => {
      let fail = true;
      const { dialog } = await setup({
        note: NOTE,
        notes: (base) => ({
          ...base,
          append: (spaceId, entry) =>
            fail
              ? Promise.reject(new Error("boom"))
              : base.append(spaceId, entry),
        }),
      });
      await moveTo(dialog, "Recipes");
      await within(dialog).findByRole("alert");
      fail = false;
      await userEvent.click(
        within(dialog).getByRole("button", {
          name: "Move note and create link",
        }),
      );
      expect(await within(dialog).findByLabelText("Invite link")).toBeVisible();
    });
  });

  it("doesn't ask again for a later invite", async () => {
    const { dialog } = await setup({ note: NOTE });
    await userEvent.click(await createLink(dialog));
    await userEvent.click(
      await within(dialog).findByRole("button", {
        name: "Show the note to invitees",
      }),
    );
    await within(dialog).findByLabelText("Invite link");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel this link" }),
    );

    await userEvent.click(await createLink(dialog));
    expect(await within(dialog).findByLabelText("Invite link")).toBeVisible();
    expect(
      within(dialog).queryByRole("group", { name: "This space has a note" }),
    ).toBeNull();
  });

  it("doesn't ask when the note changes after a first invite", async () => {
    const { dialog, notes, id } = await setup({ note: NOTE });
    await userEvent.click(await createLink(dialog));
    await userEvent.click(
      await within(dialog).findByRole("button", {
        name: "Show the note to invitees",
      }),
    );
    await within(dialog).findByLabelText("Invite link");
    const current = await notes.get(id);
    await notes.save(id, "More text", current?.version ?? 0);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel this link" }),
    );
    await userEvent.click(await createLink(dialog));
    await waitFor(() =>
      expect(within(dialog).getByLabelText("Invite link")).toBeVisible(),
    );
  });

  it("makes no link when the note can't be checked", async () => {
    const { dialog } = await setup({
      note: NOTE,
      notes: (base) => ({
        ...base,
        get: () => Promise.reject(new Error("boom")),
      }),
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Couldn't check this space's note. Try again.",
    );
    expect(
      within(dialog).getByRole("button", { name: "Create invite link" }),
    ).toBeDisabled();
  });

  it("offers Try again when the note can't be checked, and enables the button once it can", async () => {
    let fail = true;
    const { dialog } = await setup({
      note: NOTE,
      notes: (base) => ({
        ...base,
        get: (spaceId) =>
          fail ? Promise.reject(new Error("boom")) : base.get(spaceId),
      }),
    });
    await within(dialog).findByRole("alert");
    fail = false;
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Try again" }),
    );
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Create invite link" }),
      ).toBeEnabled(),
    );
    expect(within(dialog).queryByRole("alert")).toBeNull();
  });
});

describe("a note with text the panel has not saved yet", () => {
  const typeMore = async (panel: HTMLElement) => {
    const field = await within(panel).findByRole("textbox", {
      name: "Space note",
    });
    await waitFor(() => expect(field).toHaveValue(NOTE));
    await userEvent.type(field, " Not saved yet.");
  };

  it("offers no move while an earlier save has failed and the draft is still in the panel", async () => {
    const { dialog } = await setup({
      note: NOTE,
      notes: (base) => ({
        ...base,
        save: () => Promise.reject(new Error("offline")),
      }),
      withPanel: async (panel) => {
        await typeMore(panel);
        expect(
          await within(panel).findByText(
            "Couldn't save",
            {},
            { timeout: 3000 },
          ),
        ).toBeVisible();
      },
    });
    await userEvent.click(await createLink(dialog));
    const question = await within(dialog).findByRole("group", {
      name: "This space has a note",
    });
    expect(
      within(question).getByRole("button", {
        name: "Move the note to a personal space",
      }),
    ).toBeDisabled();
    expect(
      within(question).getByText(/Wait for the note to save/),
    ).toBeVisible();
  });

  it("still asks when the only text is unsaved, because it will reach the space after the link", async () => {
    const { dialog } = await setup({
      notes: (base) => ({
        ...base,
        save: () => Promise.reject(new Error("offline")),
      }),
      withPanel: async (panel) => {
        const field = await within(panel).findByRole("textbox", {
          name: "Space note",
        });
        await userEvent.type(field, "Only in the panel.");
        expect(
          await within(panel).findByText(
            "Couldn't save",
            {},
            { timeout: 3000 },
          ),
        ).toBeVisible();
      },
    });
    await userEvent.click(await createLink(dialog));
    expect(
      await within(dialog).findByRole("group", {
        name: "This space has a note",
      }),
    ).toBeVisible();
  });

  it("offers the move once the save goes through", async () => {
    let finish: () => void = () => {};
    const { dialog } = await setup({
      note: NOTE,
      notes: (base) => ({
        ...base,
        save: (spaceId, body, expectedVersion) =>
          new Promise((resolve, reject) => {
            finish = () =>
              base.save(spaceId, body, expectedVersion).then(resolve, reject);
          }),
      }),
      withPanel: async (panel) => {
        await typeMore(panel);
        expect(await within(panel).findByText("Saving…")).toBeVisible();
        await new Promise((r) => setTimeout(r, 1000));
      },
    });
    await userEvent.click(await createLink(dialog));
    const question = await within(dialog).findByRole("group", {
      name: "This space has a note",
    });
    const move = within(question).getByRole("button", {
      name: "Move the note to a personal space",
    });
    expect(move).toBeDisabled();
    finish();
    await waitFor(() => expect(move).toBeEnabled());
    expect(
      within(question).queryByText(/Wait for the note to save/),
    ).toBeNull();
  });
});
