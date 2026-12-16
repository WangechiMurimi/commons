import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

// The in-memory build forgets everything on a reload, so every step stays in the app.
async function openNewSpaceForm(page: Page) {
  await page.goto("/?demo=empty");
  await page.getByRole("link", { name: "+ New space" }).first().click();
  await expect(page.getByRole("heading", { name: "New space" })).toBeVisible();
}

// The radio inside each label is screen-reader-only, so users click the visible card.
async function chooseKind(page: Page, kind: "Personal" | "Shared") {
  const radio = page.getByRole("radio", { name: kind, exact: true });
  await page.locator("label").filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

test.describe("creating a shared space (SHR-1)", () => {
  test("from an empty account: create a shared space, then an invite, and see it", async ({
    page,
  }) => {
    await openNewSpaceForm(page);
    await expect(
      page.getByRole("radio", { name: "Personal", exact: true }),
    ).toBeChecked();

    await page.getByLabel("Name", { exact: true }).fill("Furniture");
    await chooseKind(page, "Shared");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(
      page.getByRole("list", { name: "Shared" }).getByText("Furniture"),
    ).toBeVisible();
    // Back to the default for the next space.
    await expect(
      page.getByRole("radio", { name: "Personal", exact: true }),
    ).toBeChecked();

    await page.getByRole("link", { name: "Open Furniture" }).click();
    await page.getByRole("button", { name: "People" }).click();
    const dialog = page.getByRole("dialog", { name: "People in Furniture" });
    await expect(dialog.getByRole("list", { name: "Members" })).toBeVisible();

    await dialog.getByRole("button", { name: "Create invite link" }).click();
    await expect(dialog.getByLabel("Invite link")).toHaveValue(
      /\/invite\/\S+$/,
    );
    await expectNoViolations(page);
  });

  test("a personal space has no sharing controls", async ({ page }) => {
    await openNewSpaceForm(page);
    await page.getByLabel("Name", { exact: true }).fill("Notes");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(
      page.getByRole("list", { name: "Personal" }).getByText("Notes"),
    ).toBeVisible();

    await page.getByRole("link", { name: "Open Notes" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Notes" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "People" })).toHaveCount(0);
  });

  for (const kind of ["Personal", "Shared"] as const) {
    test(`the form has no axe violations with ${kind} chosen`, async ({
      page,
    }) => {
      await openNewSpaceForm(page);
      await chooseKind(page, kind);
      await expectNoViolations(page);
    });
  }

  test("the form fits a 360 px phone with Shared chosen", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openNewSpaceForm(page);
    await chooseKind(page, "Shared");
    const sideways = await page.evaluate(
      "document.documentElement.scrollWidth - document.documentElement.clientWidth",
    );
    expect(sideways).toBeLessThanOrEqual(0);
    await expectNoViolations(page);
  });
});
