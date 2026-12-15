import { render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import { DEMO_SPACE_IDS, DEMO_SPACE_NOTES } from "@/app/demo-data";
import { useFailedNoteSlot } from "./failed-notes";
import { createInMemorySpaceNotesRepository } from "./space-notes-repository";

function setup(fail: boolean) {
  const inner = createInMemorySpaceNotesRepository({ seed: DEMO_SPACE_NOTES });
  const save = vi.fn(async (...args: Parameters<typeof inner.save>) => {
    if (fail) throw new Error("offline");
    return inner.save(...args);
  });
  render(
    <AppProviders spaceNotesRepository={{ ...inner, save }}>
      <MemoryRouter initialEntries={[`/s/${DEMO_SPACE_IDS.design}`]}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  );
  return { save };
}

async function typeThenLeave(user: ReturnType<typeof userEvent.setup>) {
  const field = await screen.findByRole("textbox", { name: "Space note" });
  await waitFor(() => expect(field).not.toHaveDisplayValue(""));
  await user.type(field, " Remember this.");
  await user.click(screen.getByRole("link", { name: "Manage spaces" }));
}

describe("a note that could not be saved after leaving its space", () => {
  it("tells the next page, with the text to copy", async () => {
    const user = userEvent.setup();
    setup(true);
    await typeThenLeave(user);

    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("Your note for Design wasn’t saved");
    expect(
      screen.getByRole("textbox", { name: "Your note for Design" }),
    ).toHaveDisplayValue(/Remember this\.$/);
    expect(
      screen.getByRole("textbox", { name: "Your note for Design" }),
    ).toHaveAttribute("readonly");
  });

  it("can be dismissed", async () => {
    const user = userEvent.setup();
    setup(true);
    await typeThenLeave(user);
    await screen.findByRole("alert");

    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is not shown when the save goes through", async () => {
    const user = userEvent.setup();
    const { save } = setup(false);
    await typeThenLeave(user);
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("leaving while the note was changed somewhere else (#141)", () => {
  function setupWithRewrite() {
    const repository = createInMemorySpaceNotesRepository({
      seed: DEMO_SPACE_NOTES,
    });
    render(
      <AppProviders spaceNotesRepository={repository}>
        <MemoryRouter initialEntries={[`/s/${DEMO_SPACE_IDS.design}`]}>
          <App />
        </MemoryRouter>
      </AppProviders>,
    );
    // Another member's save, which this browser's cache doesn't hear of.
    async function rewrite() {
      const current = await repository.get(DEMO_SPACE_IDS.design);
      await repository.save(
        DEMO_SPACE_IDS.design,
        "Rewritten elsewhere",
        current?.version ?? 0,
      );
    }
    return { repository, rewrite };
  }

  async function expectKeptAndNotSavedOver(
    repository: ReturnType<typeof createInMemorySpaceNotesRepository>,
  ) {
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your note for Design wasn’t saved",
    );
    expect(
      screen.getByRole("textbox", { name: "Your note for Design" }),
    ).toHaveDisplayValue(/Remember this\.$/);
    expect((await repository.get(DEMO_SPACE_IDS.design))?.body).toBe(
      "Rewritten elsewhere",
    );
  }

  it("keeps the typing when the user leaves without choosing", async () => {
    const user = userEvent.setup();
    const { repository, rewrite } = setupWithRewrite();
    const field = await screen.findByRole("textbox", { name: "Space note" });
    await waitFor(() => expect(field).not.toHaveDisplayValue(""));
    await user.type(field, " Remember this.");
    await rewrite();
    expect(await screen.findByText(/changed somewhere else/i)).toBeVisible();

    await user.click(screen.getByRole("link", { name: "Manage spaces" }));
    await expectKeptAndNotSavedOver(repository);
  });

  it("keeps the typing when the save made on leaving is refused", async () => {
    const user = userEvent.setup();
    const { repository, rewrite } = setupWithRewrite();
    const field = await screen.findByRole("textbox", { name: "Space note" });
    await waitFor(() => expect(field).not.toHaveDisplayValue(""));
    await rewrite();
    await user.type(field, " Remember this.");
    await user.click(screen.getByRole("link", { name: "Manage spaces" }));
    await expectKeptAndNotSavedOver(repository);
  });
});

describe("a failure that lands after the signed-in user has changed", () => {
  const ana = { email: "ana@example.com", password: "correct horse 1" };
  const ben = { email: "ben@example.com", password: "battery staple 2" };

  /** A save that stays pending until the test settles it, so the session can change first. */
  async function leaveWithSavePending(switchTo: typeof ana | null) {
    const user = userEvent.setup();
    const auth = createInMemoryAuthRepository({
      accounts: [ana, ben],
      signedInAs: ana.email,
    });
    const inner = createInMemorySpaceNotesRepository({
      seed: DEMO_SPACE_NOTES,
    });
    let fail: (error: Error) => void = () => {};
    const save = vi.fn(
      () =>
        new Promise<never>((_, reject) => {
          fail = reject;
        }),
    );
    render(
      <AppProviders
        authRepository={auth}
        spaceNotesRepository={{ ...inner, save }}
      >
        <MemoryRouter initialEntries={[`/s/${DEMO_SPACE_IDS.design}`]}>
          <App />
        </MemoryRouter>
      </AppProviders>,
    );
    await typeThenLeave(user);
    await waitFor(() => expect(save).toHaveBeenCalled());
    if (switchTo) await auth.signInWithPassword(switchTo);
    await waitFor(() =>
      expect(screen.queryByText("Checking your session…")).toBeNull(),
    );
    fail(new Error("session expired"));
  }

  it("is not shown to a different user", async () => {
    await leaveWithSavePending(ben);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is still shown to the same user", async () => {
    await leaveWithSavePending(null);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your note for Design wasn’t saved",
    );
  });
});

describe("where the notice sits in the shell", () => {
  function Seed() {
    const { keep } = useFailedNoteSlot();
    useEffect(() => {
      keep({
        spaceId: DEMO_SPACE_IDS.design,
        spaceName: "Design",
        text: "Kept",
      });
    }, [keep]);
    return null;
  }

  // From lg the page row is lg:flex-row, so a notice inside it would become a column
  // beside the page, not a banner above it.
  it("is above the page's row, not inside it, so it spans the width", async () => {
    render(
      <AppProviders>
        <Seed />
        <MemoryRouter initialEntries={["/spaces"]}>
          <App />
        </MemoryRouter>
      </AppProviders>,
    );
    const notice = await screen.findByRole("alert");
    const row = screen.getByRole("main").parentElement;
    if (!row) throw new Error("the page has no row");

    expect(row.contains(notice)).toBe(false);
    expect(notice.compareDocumentPosition(row)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(notice.parentElement).toBe(row.parentElement);
  });
});
