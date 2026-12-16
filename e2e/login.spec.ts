import { expect, test } from "@playwright/test";

// Demo account from AppProviders (in-memory until Supabase Auth lands, ADR 0003).
const EMAIL = "reader@commons.example";
const PASSWORD = "commons-demo";

test("signs in with email and password", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Design" }),
  ).toBeVisible();
});

test("shows one generic error for a wrong password", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText("Invalid email or password");
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
});

test("signs in with Google", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Design" }),
  ).toBeVisible();
});

test("links to recovery and account creation", async ({ page }) => {
  await page.goto("/login");
  await expect(
    page.getByRole("link", { name: "Forgot password?" }),
  ).toHaveAttribute("href", "/forgot-password");
  await expect(
    page.getByRole("link", { name: "Create an account" }),
  ).toHaveAttribute("href", "/signup");
});

test("is usable by keyboard alone", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").focus();
  await page.keyboard.type(EMAIL);
  await page.keyboard.press("Tab"); // password
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { level: 1, name: "Design" }),
  ).toBeVisible();
});

test("plays the Commons wordmark once, then rests on the word", async ({
  page,
}) => {
  await page.goto("/login");
  const wordmark = page.getByRole("img", { name: "Commons" });
  // "playing" means the glyphs were measured and the ball has a path to follow.
  await expect(wordmark).toHaveAttribute("data-state", "playing");
  // The last letter finishes about 4.5 s in.
  await expect(wordmark).toHaveAttribute("data-state", "done", {
    timeout: 8_000,
  });
  await expect(wordmark.getByText("s", { exact: true })).toHaveCSS(
    "opacity",
    "1",
  );
});

test("shows the finished wordmark when motion is reduced", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login");
  const wordmark = page.getByRole("img", { name: "Commons" });
  await expect(wordmark).toHaveAttribute("data-state", "done");
  await expect(wordmark.getByText("s", { exact: true })).toHaveCSS(
    "opacity",
    "1",
  );
});
