import { expect, test } from "@playwright/test";

// The demo account from AppProviders (in-memory until Supabase Auth lands, ADR 0003).
const TAKEN_EMAIL = "reader@commons.example";

test("creates an account and lands on the first space", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Create your account" }),
  ).toBeVisible();
  await page.getByLabel("Email").fill("new-reader@commons.example");
  await page.getByLabel("Password").fill("a-long-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Design" }),
  ).toBeVisible();
});

test("asks to check email, without saying the address is taken", async ({
  page,
}) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(TAKEN_EMAIL);
  await page.getByLabel("Password").fill("a-long-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Check your email to finish creating your account.",
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("signs out from settings", async ({ page }) => {
  await page.goto("/settings");
  await page
    .getByRole("navigation", { name: "Settings" })
    .getByRole("button", { name: "Privacy and account" })
    .click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Welcome back" }),
  ).toBeVisible();
});
