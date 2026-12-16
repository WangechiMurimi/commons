import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

function mainNav(page: Page) {
  return page.getByRole("navigation", { name: "Main" });
}

test.describe("desktop", () => {
  test("opens the first space beside My spaces", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: "Design" }),
    ).toBeVisible();
    const panel = page.getByRole("complementary", { name: "My spaces" });
    await panel.getByRole("link", { name: /Little joys/ }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Little joys" }),
    ).toBeVisible();
    await panel.getByRole("link", { name: /Let go/ }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Let go" }),
    ).toBeVisible();
  });

  test("moves between destinations from the rail", async ({ page }) => {
    await page.goto("/");
    await mainNav(page).getByRole("link", { name: "Manage spaces" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Your spaces" }),
    ).toBeVisible();
    await mainNav(page)
      .getByRole("link", { name: "Profile and settings" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Profile and settings" }),
    ).toBeVisible();
  });

  test("switches to the dark theme and keeps it after a reload", async ({
    page,
  }) => {
    await page.goto("/settings");
    await page.getByRole("button", { name: "Appearance" }).click();
    await page.getByText("Dark", { exact: true }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("follows the system colour scheme by default", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/dark/);
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test("lists spaces at home and opens one full screen", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: "My spaces" }),
    ).toBeVisible();
    await page.getByRole("link", { name: /Things to read/ }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Things to read" }),
    ).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "My spaces" }),
    ).toBeHidden();
    await page.getByRole("link", { name: "← Spaces" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "My spaces" }),
    ).toBeVisible();
  });

  test("has no axe violations at home", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("23 of 30 slots in use")).toBeVisible();
    await expectNoViolations(page);
  });
});

for (const path of ["/", "/let-go", "/save", "/settings"]) {
  test(`has no axe violations at ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoViolations(page);
  });
}

test("has no axe violations in the Notifications section of /settings", async ({
  page,
}) => {
  await page.goto("/settings");
  await page
    .getByRole("navigation", { name: "Settings" })
    .getByRole("button", { name: "Notifications" })
    .click();
  await expect(
    page.getByRole("switch", { name: "Items expiring soon" }),
  ).toBeVisible();
  await expectNoViolations(page);
});

test("has no axe violations in the dark theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoViolations(page);
});
