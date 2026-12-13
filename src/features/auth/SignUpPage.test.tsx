import { QueryClient } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UserEvent } from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { AppProviders } from "@/app/providers";
import { createInMemoryAuthRepository } from "./auth-repository";
import type { AuthRepository } from "./auth-repository";
import type { Session } from "./auth-schema";
import { SignUpPage } from "./SignUpPage";

const accounts = [{ email: "reader@commons.test", password: "correct-horse" }];

function renderSignUp(
  authRepository: AuthRepository = createInMemoryAuthRepository({ accounts }),
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(
    <AppProviders authRepository={authRepository} queryClient={queryClient}>
      <MemoryRouter initialEntries={["/signup"]}>
        <Routes>
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/login" element={<p>Sign in page</p>} />
          <Route path="/" element={<p>Home</p>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

async function fillAndSubmit(
  user: UserEvent,
  email = "new@commons.test",
  password = "correct-horse",
) {
  if (email) await user.type(screen.getByLabelText("Email"), email);
  if (password) await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Create account" }));
}

describe("SignUpPage", () => {
  it("names the page and explains the password rule", () => {
    renderSignUp();
    expect(document.title).toBe("Create an account");
    expect(
      screen.getByRole("heading", { level: 1, name: "Create your account" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(
      "At least 8 characters",
    );
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
  });

  it("creates an account and goes home", async () => {
    const user = userEvent.setup();
    const repository = createInMemoryAuthRepository({ accounts });
    renderSignUp(repository);
    await fillAndSubmit(user);
    expect(await screen.findByText("Home")).toBeInTheDocument();
    expect(await repository.getSession()).toMatchObject({
      email: "new@commons.test",
    });
  });

  it("shows field errors and focuses the first invalid field", async () => {
    const user = userEvent.setup();
    renderSignUp();
    await fillAndSubmit(user, "not-an-email", "short");
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(
      "Enter a valid email address",
    );
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(
      "Password must be at least 8 characters",
    );
    expect(screen.getByLabelText("Email")).toHaveFocus();
  });

  it("asks the user to check their email when the address can't be signed up directly", async () => {
    // A taken email resolves null; the page must say nothing that confirms the account exists.
    const user = userEvent.setup();
    renderSignUp();
    await fillAndSubmit(user, "reader@commons.test");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Check your email to finish creating your account.",
    );
    expect(screen.queryByText("Home")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a generic error when sign-up fails", async () => {
    const user = userEvent.setup();
    renderSignUp({
      ...createInMemoryAuthRepository(),
      signUp: () => Promise.reject(new Error("network down")),
    });
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't create your account. Please try again.",
    );
  });

  it("disables the button and marks the form busy while creating", async () => {
    const user = userEvent.setup();
    let resolve: (session: Session | null) => void = () => {};
    renderSignUp({
      ...createInMemoryAuthRepository(),
      signUp: () =>
        new Promise<Session | null>((r) => {
          resolve = r;
        }),
    });
    await fillAndSubmit(user);
    const busy = await screen.findByRole("button", {
      name: "Creating account…",
    });
    expect(busy).toBeDisabled();
    expect(busy.closest("form")).toHaveAttribute("aria-busy", "true");
    await act(async () => {
      resolve({ userId: "u1", email: "new@commons.test" });
    });
    expect(await screen.findByText("Home")).toBeInTheDocument();
  });

  it("links back to sign in", async () => {
    const user = userEvent.setup();
    renderSignUp();
    await user.click(screen.getByRole("link", { name: "Sign in" }));
    expect(screen.getByText("Sign in page")).toBeInTheDocument();
  });
});
