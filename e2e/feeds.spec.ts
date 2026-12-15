import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

// The nav doesn't link to Feeds until feeds reach Supabase and bring in posts (#126), so the
// page is opened by its address.
async function openFeeds(page: Page) {
  await page.goto("/feeds");
  await expect(
    page.getByRole("heading", { level: 1, name: "Feeds" }),
  ).toBeVisible();
}

test("adds a feed to a space, sees it listed and removes it (RSS-1)", async ({
  page,
}) => {
  await openFeeds(page);
  await expect(page.getByText("No feeds yet.")).toBeVisible();
  await expectNoViolations(page);

  await page.getByLabel("Feed URL").fill("https://news.example/atom.xml");
  await page
    .getByLabel("Space", { exact: true })
    .selectOption({ label: "Our travels (shared)" });
  await page.getByRole("button", { name: "Add feed" }).click();

  const list = page.getByRole("list", { name: "Your feeds" });
  await expect(list).toContainText("https://news.example/atom.xml");
  await expect(list).toContainText("Goes to Our travels");
  await expectNoViolations(page);

  await list
    .getByRole("button", { name: "Remove https://news.example/atom.xml" })
    .click();
  await expect(page.getByRole("button", { name: "Keep" })).toBeFocused();
  await page.getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByText("No feeds yet.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("explains a bad address and a feed that is already there (RSS-1)", async ({
  page,
}) => {
  await openFeeds(page);
  await page.getByLabel("Feed URL").fill("feed.example");
  await page.getByRole("button", { name: "Add feed" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Enter a web address that starts with http:// or https://",
  );
  await expectNoViolations(page);

  await page.getByLabel("Feed URL").fill("https://news.example/atom.xml");
  await page.getByRole("button", { name: "Add feed" }).click();
  await expect(page.getByRole("list", { name: "Your feeds" })).toBeVisible();

  await page.getByLabel("Feed URL").fill("https://news.example/atom.xml");
  await page.getByRole("button", { name: "Add feed" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "This feed already goes to",
  );
  await expectNoViolations(page);
});

test("fits a 360 px phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openFeeds(page);
  await page
    .getByLabel("Feed URL")
    .fill(`https://news.example/${"a".repeat(120)}/feed.xml`);
  await page.getByRole("button", { name: "Add feed" }).click();
  await expect(page.getByRole("list", { name: "Your feeds" })).toBeVisible();
  const overflow = await page.evaluate(
    "document.documentElement.scrollWidth - document.documentElement.clientWidth",
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await expectNoViolations(page);
});
