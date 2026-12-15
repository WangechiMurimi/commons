import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

const main = (page: Page) => page.getByRole("main");

// The demo marks "A walk through Lamu old town" gone, as if its source had removed it.
test("shows a gone item on its card, open view and list row, and releases it", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("complementary", { name: "My spaces" })
    .getByRole("link", { name: /Around the world/ })
    .click();

  await expect(
    main(page).getByRole("heading", {
      level: 2,
      name: "A walk through Lamu old town",
    }),
  ).toBeVisible();
  await expect(main(page).getByText("Gone from the source")).toBeVisible();
  await expectNoViolations(page);

  await main(page).getByRole("button", { name: "Open now" }).click();
  await expect(main(page).getByText("Gone from the source")).toBeVisible();
  await expect(
    main(page).getByRole("button", { name: "Release" }),
  ).toBeVisible();
  await expectNoViolations(page);
  await main(page).getByRole("button", { name: "Back to the deck" }).click();

  await page.getByRole("button", { name: "Grid view" }).click();
  const row = main(page).getByRole("listitem").filter({
    hasText: "A walk through Lamu old town",
  });
  await expect(row.getByText("Gone from the source")).toBeVisible();
  await expectNoViolations(page);

  await row
    .getByRole("button", { name: "Release A walk through Lamu old town" })
    .click();
  await expect(row).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await expectNoViolations(page);
});
