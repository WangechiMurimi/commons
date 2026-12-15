import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("finds the iPhone shortcut setup steps from Settings (CAP-2)", async ({
  page,
}) => {
  await page.goto("/settings");
  await page
    .getByRole("navigation", { name: "Settings" })
    .getByRole("button", { name: "Send to Commons setup" })
    .click();
  await page.getByRole("link", { name: "Set up the shortcut" }).click();

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Send to Commons on iPhone and iPad",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Setup steps" }).getByRole("listitem"),
  ).toHaveCount(3);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("link", { name: "Back to settings" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Profile and settings" }),
  ).toBeVisible();
});
