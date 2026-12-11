import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

const main = (page: Page) => page.getByRole("main");
const shelf = (page: Page) =>
  page
    .getByRole("complementary", { name: "Space notes and in progress" })
    .getByRole("region", { name: "In progress" });

test("works through the Design deck", async ({ page }) => {
  await page.goto("/");
  await expect(
    main(page).getByText("Paper prototyping in 60 seconds"),
  ).toBeVisible();
  await expectNoViolations(page);

  await main(page).getByRole("button", { name: "Later" }).click();
  await expect(main(page).getByText("Defaults are decisions")).toBeVisible();

  await main(page).getByRole("button", { name: "Release" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(main(page).getByText("Defaults are decisions")).toBeVisible();

  await main(page).getByRole("button", { name: "Open now" }).click();
  await main(page).getByRole("button", { name: "Not finished" }).click();
  await main(page).getByLabel("Where did you stop?").fill("Second heading");
  await expectNoViolations(page);
  await main(page).getByRole("button", { name: "Keep it in progress" }).click();

  await expect(shelf(page).getByText("Second heading")).toBeVisible();
  await expect(
    main(page).getByRole("button", { name: /Swap an item out/ }),
  ).toBeVisible();
});

test("saves a link to a space and finds it there", async ({ page }) => {
  await page.goto("/save");
  await page
    .getByRole("textbox", { name: "Link" })
    .fill("https://www.youtube.com/watch?v=slow-design");
  // The radio is screen-reader-only inside its label, so click the visible name.
  await page
    .getByRole("group", { name: "Space" })
    .getByText("Little joys", { exact: true })
    .click();
  await expect(page.getByRole("radio", { name: /Little joys/ })).toBeChecked();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved to Little joys")).toBeVisible();
  await expectNoViolations(page);

  await page.getByRole("link", { name: "Go to Little joys" }).click();
  await expect(
    page
      .getByRole("complementary", { name: "My spaces" })
      .getByRole("link", { name: /Little joys/ }),
  ).toContainText("4");
});
