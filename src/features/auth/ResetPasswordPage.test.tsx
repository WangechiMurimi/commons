import { QueryClient } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UserEvent } from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { AppProviders } from "@/app/providers";
import { createInMemoryAuthRepository } from "./auth-repository";
import type { AuthRepository } from "./auth-repository";
import { ResetPasswordPage } from "./ResetPasswordPage";

const accounts = [{ email: "reader@commons.test", password: "correct-horse" }];

// The reset link signs the user in before they land here, as Supabase does.
function signedIn() {
  return createInMemoryAuthRepository({
    accounts,
    signedInAs: "reader@commons.test",
  });
}

function renderReset(authRepository: AuthRepository = signedIn()) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(
    <AppProviders authRepository={authRepository} queryClient={queryClient}>
      <MemoryRouter initialEntries={["/reset-password"]}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/forgot-password" element={<p>Forgot page</p>} />
          <Route path="/" element={<p>Home</p>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

async function submit(user: UserEvent, password: string) {
  if (password)
    await user.type(screen.getByLabelText("New password"), password);
  await user.click(screen.getByRole("button", { name: "Update password" }));
}

describe("ResetPasswordPage", () => {
  it("has a heading, a new-password field with its rule, and a title", () => {
    renderReset();
    expect(
      screen.getByRole("heading", { level: 1, name: "Choose a new password" }),
    ).toBeInTheDocument();
    const field = screen.getByLabelText("New password");
    expect(field).toHaveAttribute("type", "password");
    expect(field).toHaveAttribute("autocomplete", "new-password");
    expect(field).toHaveAccessibleDescription("At least 8 characters");
    expect(document.title).toBe("Choose a new password");
  });

  it("updates the password and goes home", async () => {
    const user = userEvent.setup();
    const repository = signedIn();
    renderReset(repository);
    await submit(user, "a-new-password");
    expect(await screen.findByText("Home")).toBeInTheDocument();
    await repository.signOut();
    await expect(
      repository.signInWithPassword({
        email: "reader@commons.test",
        password: "a-new-password",
      }),
    ).resolves.toMatchObject({ email: "reader@commons.test" });
  });

  it("explains a short password and keeps focus on it", async () => {
    const user = userEvent.setup();
    const updatePassword = vi.fn(() => Promise.resolve());
    renderReset({ ...signedIn(), updatePassword });
    await submit(user, "short");
    const field = screen.getByLabelText("New password");
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription(
      "Password must be at least 8 characters",
    );
    expect(field).toHaveFocus();
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it("requires a password", async () => {
    const user = userEvent.setup();
    renderReset();
    await submit(user, "");
    expect(screen.getByLabelText("New password")).toHaveAccessibleDescription(
      "Password is required",
    );
  });

  it("shows a generic error and a way to ask again when the update fails", async () => {
    const user = userEvent.setup();
    // No session: the link was used already or has expired.
    renderReset(createInMemoryAuthRepository({ accounts }));
    await submit(user, "a-new-password");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't update your password. The link may have expired.",
    );
    await user.click(screen.getByRole("link", { name: "Request a new link" }));
    expect(screen.getByText("Forgot page")).toBeInTheDocument();
  });

  it("disables the button and marks the form busy while updating", async () => {
    const user = userEvent.setup();
    let resolve: () => void = () => {};
    renderReset({
      ...signedIn(),
      updatePassword: () =>
        new Promise<void>((r) => {
          resolve = r;
        }),
    });
    await submit(user, "a-new-password");
    const busy = await screen.findByRole("button", { name: "Updating…" });
    expect(busy).toBeDisabled();
    expect(busy.closest("form")).toHaveAttribute("aria-busy", "true");
    await act(async () => {
      resolve();
    });
    expect(await screen.findByText("Home")).toBeInTheDocument();
  });
});
