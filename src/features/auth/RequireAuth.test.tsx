import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { renderAt } from "@/test/render-app";
import { createInMemoryAuthRepository } from "./auth-repository";
import { RequireAuth } from "./RequireAuth";
import type { Session } from "./auth-schema";

const accounts = [{ email: "reader@commons.test", password: "correct-horse" }];

function signedOut() {
  return createInMemoryAuthRepository({ accounts });
}

describe("RequireAuth", () => {
  it("sends a signed-out visitor to sign in", async () => {
    await renderAt("/settings", { authRepository: signedOut() });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Welcome back" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Profile and settings" }),
    ).not.toBeInTheDocument();
  });

  it("renders the page for a signed-in user", async () => {
    await renderAt("/settings", {
      authRepository: createInMemoryAuthRepository({
        accounts,
        signedInAs: "reader@commons.test",
      }),
    });
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Profile and settings",
      }),
    ).toBeInTheDocument();
  });

  it("shows only a status while the session is being read", () => {
    // Not renderAt: it waits for the session, which never arrives here.
    render(
      <AppProviders
        authRepository={{
          ...signedOut(),
          getSession: () => new Promise<Session | null>(() => {}),
        }}
      >
        <MemoryRouter initialEntries={["/settings"]}>
          <App />
        </MemoryRouter>
      </AppProviders>,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking your session…",
    );
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("keeps the URL fragment out of the saved return path", async () => {
    // A failed OAuth redirect can leave tokens in the fragment, and router state
    // is stored in history, where tokens must never be kept.
    function ShowState() {
      return <p>{JSON.stringify(useLocation().state)}</p>;
    }
    render(
      <AppProviders authRepository={signedOut()}>
        <MemoryRouter initialEntries={["/settings?tab=a#access_token=secret"]}>
          <Routes>
            <Route element={<RequireAuth />}>
              <Route path="/settings" element={<p>Settings</p>} />
            </Route>
            <Route path="/login" element={<ShowState />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );
    expect(
      await screen.findByText('{"from":"/settings?tab=a"}'),
    ).toBeInTheDocument();
  });

  it("returns to the page first asked for after signing in", async () => {
    const user = userEvent.setup();
    await renderAt("/settings?tab=privacy", { authRepository: signedOut() });
    await user.type(
      await screen.findByLabelText("Email"),
      "reader@commons.test",
    );
    await user.type(screen.getByLabelText("Password"), "correct-horse");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Profile and settings",
      }),
    ).toBeInTheDocument();
  });

  it("doesn't return to a page the user signed out from", async () => {
    // Signing out isn't an attempt to open the page, so signing back in starts at home.
    const user = userEvent.setup();
    await renderAt("/settings", {
      authRepository: createInMemoryAuthRepository({
        accounts,
        signedInAs: "reader@commons.test",
      }),
    });
    await user.click(
      await screen.findByRole("button", { name: "Privacy and account" }),
    );
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await user.type(
      await screen.findByLabelText("Email"),
      "reader@commons.test",
    );
    await user.type(screen.getByLabelText("Password"), "correct-horse");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "My spaces" }),
    ).toBeInTheDocument();
  });

  it("keeps the sign-in and sign-up pages open to a signed-in user", async () => {
    await renderAt("/signup");
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Create your account",
      }),
    ).toBeInTheDocument();
  });

  describe("after a password reset link", () => {
    function fromResetLink() {
      return createInMemoryAuthRepository({
        accounts,
        signedInAs: "reader@commons.test",
        recovering: true,
      });
    }

    it("ends recovery once the user goes into the app instead", async () => {
      const repository = fromResetLink();
      await renderAt("/settings", { authRepository: repository });
      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "Profile and settings",
        }),
      ).toBeInTheDocument();
      await waitFor(async () =>
        expect(await repository.isRecovering()).toBe(false),
      );
    });

    it("keeps recovery on the reset page itself", async () => {
      const repository = fromResetLink();
      await renderAt("/reset-password", { authRepository: repository });
      expect(await screen.findByLabelText("New password")).toBeInTheDocument();
      expect(await repository.isRecovering()).toBe(true);
    });
  });
});
