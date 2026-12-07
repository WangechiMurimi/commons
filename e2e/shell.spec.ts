import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

// While the menu is open, Radix hides the rest of the page from assistive tech and traps focus
// (the intended modal pattern), which axe reports against the hidden page. Check the menu itself.
async function expectMenuHasNoViolations(page: Page) {
  await expect(page.getByRole("menu")).toBeVisible();
  const results = await new AxeBuilder({ page })
    .include('[role="menu"]')
    .analyze();
  expect(results.violations).toEqual([]);
}

function mainNav(page: Page) {
  return page.getByRole("navigation", { name: "Main" });
}

test.describe("desktop", () => {
  test("moves between sections from the sidebar", async ({ page }) => {
    await page.goto("/");
    await mainNav(page).getByRole("link", { name: "Recently Deleted" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Recently Deleted" }),
    ).toBeVisible();
    await mainNav(page).getByRole("link", { name: "Add to Commons" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Add to Commons" }),
    ).toBeVisible();
    await mainNav(page).getByRole("link", { name: "Spaces" }).click();
    await expect(page.getByRole("heading", { name: "Notes" })).toBeVisible();
  });

  test("switches to the dark theme and keeps it after a reload", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Account" }).click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("follows the system colour scheme by default", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("signs out from the account menu", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Account" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test("uses a bottom tab bar instead of the sidebar", async ({ page }) => {
    await page.goto("/");
    await expect(mainNav(page)).toHaveCount(1);
    await mainNav(page).getByRole("link", { name: "Recently Deleted" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Recently Deleted" }),
    ).toBeVisible();
    await expect(
      mainNav(page).getByRole("link", { name: "Recently Deleted" }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("has no axe violations", async ({ page }) => {
    await page.goto("/");
    await expectNoViolations(page);
  });

  test("has no axe violations with the account menu open", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Account" }).click();
    await expectMenuHasNoViolations(page);
  });
});

for (const path of ["/add", "/deleted"]) {
  test(`has no axe violations at ${path}`, async ({ page }) => {
    await page.goto(path);
    await expectNoViolations(page);
  });
}

test("has no axe violations in the dark theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/deleted");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expectNoViolations(page);
});

test("has no axe violations with the account menu open", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Account" }).click();
  await expectMenuHasNoViolations(page);
});
