import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("restores a released item from Let go (LIFE-4)", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Release" }).click();

  await page
    .getByRole("complementary", { name: "My spaces" })
    .getByRole("link", { name: /Let go/ })
    .click();
  const list = main.getByRole("list", { name: "Let go" });
  await expect(list.getByText("Design · Released")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await list.getByRole("button", { name: /^Restore / }).click();
  await expect(main.getByText("Nothing here.")).toBeVisible();
});
