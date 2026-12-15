import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const welcome = (page: import("@playwright/test").Page) =>
  page.getByRole("heading", { name: "Welcome to Commons" });

test("a brand-new account is walked through spaces and saving", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/?demo=empty");
  await expect(welcome(page)).toBeVisible();

  await page.getByRole("link", { name: "Create your first space" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Reading");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(
    page.getByRole("list", { name: "Personal" }).getByText("Reading"),
  ).toBeVisible();

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Spaces", exact: true })
    .click();
  await expect(welcome(page)).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^Create your first space\s*, done$/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Try the deck" })).toBeVisible();

  await page
    .getByRole("main")
    .getByRole("link", { name: "Save a link", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Link" })
    .fill("https://www.youtube.com/watch?v=slow-design");
  // The radio is screen-reader-only inside its label, so click the visible name.
  await page
    .getByRole("group", { name: "Space" })
    .getByText("Reading", { exact: true })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved to Reading")).toBeVisible();

  await page.getByRole("link", { name: "Go to Reading" }).click();
  await page.getByRole("main").getByRole("button", { name: "Later" }).click();

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Spaces", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "My spaces" })).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
});

test("skipping hides the checklist", async ({ page }) => {
  await page.goto("/?demo=empty");
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(welcome(page)).toHaveCount(0);
});

for (const [name, size] of [
  ["desktop", { width: 1280, height: 800 }],
  ["phone", { width: 360, height: 780 }],
] as const) {
  test(`the checklist has no axe violations on ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/?demo=empty");
    await expect(welcome(page)).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}
