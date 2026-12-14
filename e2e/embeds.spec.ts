import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

const main = (page: Page) => page.getByRole("main");

test("opens an item with no embed as a link card", async ({ page }) => {
  await page.goto("/");
  await expect(
    main(page).getByText("Paper prototyping in 60 seconds"),
  ).toBeVisible();
  await main(page).getByRole("button", { name: "Open now" }).click();

  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(
    main(page).getByRole("link", { name: /Open on TikTok/ }),
  ).toHaveAttribute("rel", "noopener noreferrer");
  await expectNoViolations(page);
});

test("loads the player only after Play, in a sandboxed frame", async ({
  page,
}) => {
  const requested: string[] = [];
  // No real provider is contacted: the frame gets a stand-in page.
  await page.route("https://www.youtube-nocookie.com/**", async (route) => {
    requested.push(route.request().url());
    await route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Player</title><p>Stub player</p>",
    });
  });

  await page.goto("/save");
  await page
    .getByRole("textbox", { name: "Link" })
    .fill("https://www.youtube.com/watch?v=slow-design");
  await page
    .getByRole("group", { name: "Space" })
    .getByText("Little joys", { exact: true })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved to Little joys")).toBeVisible();
  await page.getByRole("link", { name: "Go to Little joys" }).click();

  // The new item has the longest timer, so it comes last in the deck.
  const heading = main(page).getByRole("heading", {
    level: 2,
    name: "Slow design",
  });
  for (let i = 0; i < 10 && !(await heading.isVisible()); i++) {
    await main(page).getByRole("button", { name: "Later" }).click();
  }
  await expect(heading).toBeVisible();
  await main(page).getByRole("button", { name: "Open now" }).click();

  const play = main(page).getByRole("button", {
    name: /Play here through YouTube/,
  });
  await expect(play).toBeVisible();
  expect(requested).toEqual([]);
  await expectNoViolations(page);

  await play.click();
  const frame = page.locator("iframe");
  await expect(frame).toHaveAttribute(
    "src",
    "https://www.youtube-nocookie.com/embed/slow-design",
  );
  await expect(frame).toHaveAttribute(
    "sandbox",
    "allow-scripts allow-same-origin allow-presentation",
  );
  await expect.poll(() => requested.length).toBeGreaterThan(0);
  await expectNoViolations(page);
});
