import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import { DEMO_SPACE_IDS, DEMO_SPACE_NOTES } from "@/app/demo-data";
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
