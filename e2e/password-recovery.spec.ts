import { expect, test } from "@playwright/test";

// The demo account from AppProviders (in-memory until Supabase Auth lands, ADR 0003).
const EMAIL = "reader@commons.example";
const SENT =
  "If an account exists for that email, we've sent a link to reset your password.";

test("asks for a reset link from the sign-in page", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Reset your password" }),
  ).toBeVisible();
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toHaveText(SENT);
});

test("says the same for an email with no account", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("nobody@commons.example");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toHaveText(SENT);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("doesn't offer a new password without a reset link", async ({ page }) => {
  await page.goto("/reset-password");
  await expect(
    page.getByRole("heading", { level: 1, name: "This link doesn't work" }),
  ).toBeVisible();
  await expect(page.getByLabel("New password")).toHaveCount(0);
});

test("goes back to sign in", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Welcome back" }),
  ).toBeVisible();
});

test("sets a new password from the reset link and signs in with it", async ({
  page,
}) => {
  // The demo starts signed in, standing in for the session the reset link opens;
  // the fragment marks it as a recovery session, as Supabase's link does.
  await page.goto("/reset-password#type=recovery");
  await page.getByLabel("New password").fill("a-new-password");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Design" }),
  ).toBeVisible();

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Profile and settings" })
    .click();
  await page
    .getByRole("navigation", { name: "Settings" })
    .getByRole("button", { name: "Privacy and account" })
    .click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill("a-new-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Design" }),
  ).toBeVisible();
});
