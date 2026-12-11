import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

async function createSpace(page: Page, name: string) {
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(
    page.getByRole("list", { name: "Personal" }).getByText(name),
  ).toBeVisible();
}

test("creates, renames and deletes a space (SPC-1)", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Manage spaces" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your spaces" }),
  ).toBeVisible();

  await page.getByLabel("Name", { exact: true }).fill("Garden");
  // Users click the visible swatch; the radio inside the label is screen-reader-only.
  const heather = page.getByRole("radio", { name: "Heather" });
  await page.locator("label").filter({ has: heather }).click();
  await expect(heather).toBeChecked();
  await page.getByRole("button", { name: "Create" }).click();
  const list = page.getByRole("list", { name: "Personal" });
  await expect(list.getByText("Garden")).toBeVisible();

  await list.getByRole("button", { name: "Rename Garden" }).click();
  await expect(list.getByLabel("New name")).toBeFocused();
  await list.getByLabel("New name").fill("Small garden");
  await list.getByRole("button", { name: "Save" }).click();
  await expect(list.getByText("Small garden")).toBeVisible();

  await list.getByRole("button", { name: "Delete Small garden" }).click();
  await list.getByRole("button", { name: "Delete space" }).click();
  await expect(list.getByText("Small garden")).toBeHidden();
  await expect(page.getByRole("status")).toContainText("Small garden deleted.");
});

test("has no axe violations at /spaces with spaces", async ({ page }) => {
  await page.goto("/spaces");
  await createSpace(page, "Garden");
  await expectNoViolations(page);
});

test("has no axe violations while renaming and confirming a delete", async ({
  page,
}) => {
  await page.goto("/spaces");
  const list = page.getByRole("list", { name: "Personal" });
  await list.getByRole("button", { name: "Rename Design" }).click();
  await list.getByRole("button", { name: "Delete Things to read" }).click();
  await expectNoViolations(page);
});

test("has no axe violations with a validation error", async ({ page }) => {
  await page.goto("/spaces");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expectNoViolations(page);
});

test("has no axe violations at /spaces in the dark theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/spaces");
  await createSpace(page, "Garden");
  await expectNoViolations(page);
});
