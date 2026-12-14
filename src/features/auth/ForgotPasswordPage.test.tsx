import { QueryClient } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UserEvent } from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { AppProviders } from "@/app/providers";
import { createInMemoryAuthRepository } from "./auth-repository";
import type { AuthRepository } from "./auth-repository";
import { ForgotPasswordPage } from "./ForgotPasswordPage";

const accounts = [{ email: "reader@commons.test", password: "correct-horse" }];
const SENT =
  "If an account exists for that email, we've sent a link to reset your password.";

function renderForgot(
  authRepository: AuthRepository = createInMemoryAuthRepository({ accounts }),
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(
    <AppProviders authRepository={authRepository} queryClient={queryClient}>
      <MemoryRouter initialEntries={["/forgot-password"]}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/login" element={<p>Sign in page</p>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

async function submit(user: UserEvent, email: string) {
  if (email) await user.type(screen.getByLabelText("Email"), email);
  await user.click(screen.getByRole("button", { name: "Send reset link" }));
}

describe("ForgotPasswordPage", () => {
  it("has a heading, a labelled email field and a title", () => {
    renderForgot();
    expect(
      screen.getByRole("heading", { level: 1, name: "Reset your password" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "autocomplete",
      "email",
    );
    expect(document.title).toBe("Forgot password");
  });

  it.each([
    ["a known account", "reader@commons.test"],
    ["an unknown email", "nobody@commons.test"],
  ])("gives the same confirmation for %s", async (_, email) => {
    const user = userEvent.setup();
    renderForgot();
    await submit(user, email);
    expect(await screen.findByRole("status")).toHaveTextContent(SENT);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("asks for a valid email before sending", async () => {
    const user = userEvent.setup();
    const requestPasswordReset = vi.fn(() => Promise.resolve());
    renderForgot({ ...createInMemoryAuthRepository(), requestPasswordReset });
    await submit(user, "not-an-email");
    const email = screen.getByLabelText("Email");
    expect(email).toBeInvalid();
    expect(email).toHaveAccessibleDescription("Enter a valid email address");
    expect(email).toHaveFocus();
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });

  it("requires an email", async () => {
    const user = userEvent.setup();
    renderForgot();
    await submit(user, "");
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(
      "Email is required",
    );
  });

  it("shows a generic error when sending fails", async () => {
    const user = userEvent.setup();
    renderForgot({
      ...createInMemoryAuthRepository(),
      requestPasswordReset: () => Promise.reject(new Error("rate limited")),
    });
    await submit(user, "reader@commons.test");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't send the reset link. Please try again.",
    );
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("disables the button and marks the form busy while sending", async () => {
    const user = userEvent.setup();
    let resolve: () => void = () => {};
    renderForgot({
      ...createInMemoryAuthRepository(),
      requestPasswordReset: () =>
        new Promise<void>((r) => {
          resolve = r;
        }),
    });
    await submit(user, "reader@commons.test");
    const busy = await screen.findByRole("button", { name: "Sending…" });
    expect(busy).toBeDisabled();
    expect(busy.closest("form")).toHaveAttribute("aria-busy", "true");
    await act(async () => {
      resolve();
    });
    expect(await screen.findByRole("status")).toHaveTextContent(SENT);
  });

  it("links back to sign in", async () => {
    const user = userEvent.setup();
    renderForgot();
    await user.click(screen.getByRole("link", { name: "Back to sign in" }));
    expect(screen.getByText("Sign in page")).toBeInTheDocument();
  });
});
