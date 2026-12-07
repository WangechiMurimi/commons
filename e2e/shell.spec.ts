import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const PHONE = { width: 390, height: 844 };

async function expectNoViolations(page: Page, include?: string) {
  const builder = new AxeBuilder({ page });
  const results = await (
    include ? builder.include(include) : builder
  ).analyze();
  expect(results.violations).toEqual([]);
}

function mainNav(page: Page) {
  return page.getByRole("navigation", { name: "Main" });
}

test("shows the sidebar on desktop and moves between sections", async ({
  page,
}) => {
  await page.goto("/");
  const nav = mainNav(page);
  await expect(nav).toHaveCount(1);
  await expect(
    nav.getByRole("link", { name: "All spaces", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Recently Deleted" }).click();
  await expect(page).toHaveURL("/deleted");
  await expect(
    nav.getByRole("link", { name: "Recently Deleted" }),
  ).toHaveAttribute("aria-current", "page");
});

test("shows a top bar and a bottom tab bar on a phone", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  const nav = mainNav(page);
  await expect(nav).toHaveCount(1);
  await expect(nav.getByRole("link", { name: "Spaces" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Add to Commons" })).toBeVisible();
  await expect(
    nav.getByRole("link", { name: "Recently Deleted" }),
  ).toBeVisible();
  await expect(
    page.getByRole("banner").getByRole("button", { name: "Account" }),
  ).toBeVisible();
});

test("switches theme from the account menu and keeps it after reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});

test("follows the system theme by default", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});

test("signs out to the sign-in page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
});

test("is usable by keyboard: skip link and account menu", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  await page.getByRole("button", { name: "Account" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`has no axe violations in the ${colorScheme} theme on desktop`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await expectNoViolations(page);
  });

  test(`has no axe violations in the ${colorScheme} theme on a phone`, async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await expectNoViolations(page);
  });

  test(`has no axe violations with the account menu open (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await page.getByRole("button", { name: "Account" }).click();
    await expect(page.getByRole("menu")).toBeVisible();
    // The open menu is modal: Radix hides #root from assistive tech and traps focus,
    // so page-level rules (main landmark, hidden focusables) don't apply; check the menu itself.
    await expectNoViolations(page, '[role="menu"]');
  });
}
