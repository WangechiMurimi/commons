import { screen } from "@testing-library/react";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import { renderAt } from "@/test/render-app";
import { fillIn, setupUser } from "@/test/user";

const SHARED = "/save?url=https%3A%2F%2Fexample.com%2Fshared";
const accounts = [{ email: "reader@commons.test", password: "correct-horse" }];

// A share from another app can arrive before the user has signed in on this device.
describe("sharing while signed out", () => {
  it("keeps the shared link through signing in", async () => {
    const user = setupUser();
    await renderAt(SHARED, {
      authRepository: createInMemoryAuthRepository({ accounts }),
    });
    await fillIn(
      user,
      await screen.findByLabelText("Email"),
      "reader@commons.test",
    );
    await fillIn(user, screen.getByLabelText("Password"), "correct-horse");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("textbox", { name: "Link" })).toHaveValue(
      "https://example.com/shared",
    );
  });

  it("keeps the shared link through creating an account", async () => {
    const user = setupUser();
    await renderAt(SHARED, {
      authRepository: createInMemoryAuthRepository(),
    });
    await user.click(
      await screen.findByRole("link", { name: "Create an account" }),
    );
    await fillIn(
      user,
      await screen.findByLabelText("Email"),
      "new@commons.test",
    );
    await fillIn(user, screen.getByLabelText("Password"), "correct-horse");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("textbox", { name: "Link" })).toHaveValue(
      "https://example.com/shared",
    );
  });

  it("keeps the shared link when going back from sign-up to sign in", async () => {
    const user = setupUser();
    await renderAt(SHARED, {
      authRepository: createInMemoryAuthRepository({ accounts }),
    });
    await user.click(
      await screen.findByRole("link", { name: "Create an account" }),
    );
    await user.click(await screen.findByRole("link", { name: "Sign in" }));
    await fillIn(
      user,
      await screen.findByLabelText("Email"),
      "reader@commons.test",
    );
    await fillIn(user, screen.getByLabelText("Password"), "correct-horse");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("textbox", { name: "Link" })).toHaveValue(
      "https://example.com/shared",
    );
  });
});
