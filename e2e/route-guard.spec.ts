import { expect, test } from "@playwright/test";

// The demo account from AppProviders (in-memory until Supabase Auth lands, ADR 0003).
const EMAIL = "reader@commons.example";
const PASSWORD = "commons-demo";

test("sends a signed-out visitor to sign in, then back to the page", async ({
  page,
}) => {
  // A reload would start a fresh demo session, so sign out and go back in-app.
  await page.goto("/settings");
  await page
    .getByRole("navigation", { name: "Settings" })
    .getByRole("button", { name: "Privacy and account" })
    .click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Welcome back" }),
  ).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Welcome back" }),
  ).toBeVisible();

  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Profile and settings" }),
  ).toBeVisible();
});
