import { expect, test } from "@playwright/test";

// The demo app signs in on every load, so a visitor arriving signed out (and being
// returned to their page after sign-in) is covered by RequireAuth's unit tests.

test("doesn't show a page again through Back after signing out", async ({
  page,
}) => {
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
  await expect(
    page.getByRole("heading", { level: 1, name: "Profile and settings" }),
  ).toHaveCount(0);
});

test("starts at home when signing back in after signing out", async ({
  page,
}) => {
  await page.goto("/settings");
  await page
    .getByRole("navigation", { name: "Settings" })
    .getByRole("button", { name: "Privacy and account" })
    .click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Email").fill("reader@commons.example");
  await page.getByLabel("Password").fill("commons-demo");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Design" }),
  ).toBeVisible();
});
