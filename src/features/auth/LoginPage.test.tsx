import { QueryClient } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { AppProviders } from "@/app/providers";
import {
  GENERIC_SIGN_IN_ERROR,
  createInMemoryAuthRepository,
} from "./auth-repository";
import type { AuthRepository } from "./auth-repository";
import type { Session } from "./auth-schema";
import { LoginPage } from "./LoginPage";

const accounts = [{ email: "reader@commons.test", password: "correct-horse" }];

export function renderLogin(
  authRepository: AuthRepository = createInMemoryAuthRepository({ accounts }),
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(
    <AppProviders authRepository={authRepository} queryClient={queryClient}>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<p>Home</p>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

describe("LoginPage content", () => {
  it("shows the brand and a short product introduction", () => {
    renderLogin();
    expect(screen.getByRole("img", { name: "Commons" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Welcome back" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/finite, curated reading/i)).toBeInTheDocument();
  });

  it("has labelled email and password fields", () => {
    renderLogin();
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "type",
      "password",
    );
  });

  it("offers email sign-in and Google sign-in as buttons", () => {
    renderLogin();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Continue with Google" }),
    ).toBeInTheDocument();
  });

  it("links to password recovery and account creation", () => {
    renderLogin();
    expect(
      screen.getByRole("link", { name: "Forgot password?" }),
    ).toHaveAttribute("href", "/forgot-password");
    expect(
      screen.getByRole("link", { name: "Create an account" }),
    ).toHaveAttribute("href", "/signup");
  });

  it("tabs from email to password before reaching the recovery link", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.click(screen.getByLabelText("Email"));
    await user.tab();
    expect(screen.getByLabelText("Password")).toHaveFocus();
    await user.tab();
    expect(
      screen.getByRole("link", { name: "Forgot password?" }),
    ).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveFocus();
  });

  it("autofills credentials via autocomplete hints", () => {
    renderLogin();
    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "autocomplete",
      "email",
    );
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
  });
});

describe("LoginPage validation", () => {
  it("announces both errors and focuses the email field on an empty submit", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const email = screen.getByLabelText("Email");
    const password = screen.getByLabelText("Password");
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(email).toBeInvalid();
    expect(email).toHaveAccessibleDescription("Email is required");
    expect(password).toBeInvalid();
    expect(password).toHaveAccessibleDescription("Password is required");
    expect(email).toHaveFocus();
  });

  it("focuses the password field when only the password is invalid", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.type(screen.getByLabelText("Email"), "reader@commons.test");
    await user.type(screen.getByLabelText("Password"), "short");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(
      "Password must be at least 8 characters",
    );
    expect(screen.getByLabelText("Email")).toBeValid();
    expect(screen.getByLabelText("Password")).toHaveFocus();
  });

  it("explains a malformed email", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.type(screen.getByLabelText("Password"), "long-enough-pw");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(
      "Enter a valid email address",
    );
  });
});

async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  password = "correct-horse",
) {
  await user.type(screen.getByLabelText("Email"), "reader@commons.test");
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("LoginPage authentication states", () => {
  it("goes to the home page after a successful sign-in", async () => {
    const user = userEvent.setup();
    renderLogin();
    await fillAndSubmit(user);
    expect(await screen.findByText("Home")).toBeInTheDocument();
  });

  it("shows one generic error for bad credentials and keeps the form", async () => {
    const user = userEvent.setup();
    renderLogin();
    await fillAndSubmit(user, "wrong-password");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      GENERIC_SIGN_IN_ERROR,
    );
    expect(screen.getByLabelText("Email")).toHaveValue("reader@commons.test");
  });

  it("disables the button and marks the form busy while signing in", async () => {
    const user = userEvent.setup();
    let resolve: (session: Session) => void = () => {};
    renderLogin({
      ...createInMemoryAuthRepository(),
      signInWithPassword: () =>
        new Promise<Session>((r) => {
          resolve = r;
        }),
    });
    await fillAndSubmit(user);

    const busy = await screen.findByRole("button", { name: "Signing in…" });
    expect(busy).toBeDisabled();
    expect(busy.closest("form")).toHaveAttribute("aria-busy", "true");

    await act(async () => {
      resolve({ userId: "u1", email: "reader@commons.test" });
    });
    expect(await screen.findByText("Home")).toBeInTheDocument();
  });

  it("signs in with Google", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.click(
      screen.getByRole("button", { name: "Continue with Google" }),
    );
    expect(await screen.findByText("Home")).toBeInTheDocument();
  });

  it("explains a Google failure without leaving the page", async () => {
    const user = userEvent.setup();
    renderLogin({
      ...createInMemoryAuthRepository(),
      signInWithGoogle: () => Promise.reject(new Error("popup closed")),
    });
    await user.click(
      screen.getByRole("button", { name: "Continue with Google" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not sign in with Google. Please try again.",
    );
  });
});

describe("LoginPage return path", () => {
  function renderLoginFrom(
    state: unknown,
    authRepository: AuthRepository = createInMemoryAuthRepository({
      accounts,
    }),
  ) {
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    render(
      <AppProviders authRepository={authRepository} queryClient={queryClient}>
        <MemoryRouter initialEntries={[{ pathname: "/login", state }]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<p>Home</p>} />
            <Route path="/settings" element={<p>Settings</p>} />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );
  }

  it("returns to the page the guard sent the user from", async () => {
    const user = userEvent.setup();
    renderLoginFrom({ from: "/settings" });
    await fillAndSubmit(user);
    expect(await screen.findByText("Settings")).toBeInTheDocument();
  });

  it("returns there after Google sign-in too", async () => {
    const user = userEvent.setup();
    renderLoginFrom({ from: "/settings" });
    await user.click(
      screen.getByRole("button", { name: "Continue with Google" }),
    );
    expect(await screen.findByText("Settings")).toBeInTheDocument();
  });

  // On Supabase the page leaves for Google, so the return path has to travel with it.
  it.each([
    [
      "the saved page",
      { from: "/settings?tab=profile" },
      "/settings?tab=profile",
    ],
    ["home for a foreign URL", { from: "//evil.example" }, "/"],
    ["home without a saved page", null, "/"],
  ])("asks Google to come back to %s", async (_, state, expected) => {
    const user = userEvent.setup();
    const repository = createInMemoryAuthRepository({ accounts });
    const google = vi.spyOn(repository, "signInWithGoogle");
    renderLoginFrom(state, repository);
    await user.click(
      screen.getByRole("button", { name: "Continue with Google" }),
    );
    expect(google).toHaveBeenCalledWith(expected);
  });

  it.each([
    ["a protocol-relative URL", { from: "//evil.example" }],
    ["an absolute URL", { from: "https://evil.example" }],
    ["a backslash URL", { from: "/\\evil.example" }],
    ["a URL with a tab between slashes", { from: "/\t/evil.example" }],
    ["a malformed state", { from: 42 }],
  ])("goes home instead of following %s", async (_, state) => {
    const user = userEvent.setup();
    renderLoginFrom(state);
    await fillAndSubmit(user);
    expect(await screen.findByText("Home")).toBeInTheDocument();
  });
});
