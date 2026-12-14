import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

const main = (page: Page) => page.getByRole("main");
const card = (page: Page, title: string) =>
  main(page).getByRole("article", { name: title });

async function swipe(page: Page, target: Locator, dx: number) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error("The card has no box to swipe");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 10 });
  await page.mouse.up();
}

test("swipes the Design deck right to keep for later and left to let go", async ({
  page,
}) => {
  await page.goto("/");
  const first = card(page, "Paper prototyping in 60 seconds");
  await expect(first).toBeVisible();

  await swipe(page, first, 250);
  const second = card(page, "Defaults are decisions");
  await expect(second).toBeVisible();

  await swipe(page, second, -250);
  await expect(card(page, "Designing for finite feeds")).toBeVisible();
  await expect(main(page).getByRole("status")).toContainText(
    "Released “Defaults are decisions”",
  );

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(second).toBeVisible();
});

test("springs a short drag back without acting", async ({ page }) => {
  await page.goto("/");
  const first = card(page, "Paper prototyping in 60 seconds");
  await expect(first).toBeVisible();

  await swipe(page, first, 30);
  // Past the 200 ms fly-off, so a committed swipe would already have moved on.
  await page.waitForTimeout(400);
  await expect(first).toBeVisible();
  await expect(card(page, "Defaults are decisions")).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 740 } });

  // On a phone, home lists the spaces instead of opening the first one.
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /^Design/ }).click();
  });

  test("lets the card be pinch-zoomed", async ({ page }) => {
    const first = card(page, "Paper prototyping in 60 seconds");
    await expect(first).toBeVisible();
    const touchAction = await first.evaluate((el) => {
      const swipeable = el.closest("[class*='touch-']") ?? el;
      return el.ownerDocument.defaultView?.getComputedStyle(swipeable)
        .touchAction;
    });
    expect(touchAction).toContain("pinch-zoom");
  });

  test("doesn't scroll the page sideways while a card is dragged", async ({
    page,
  }) => {
    const first = card(page, "Paper prototyping in 60 seconds");
    await expect(first).toBeVisible();
    const box = await first.boundingBox();
    if (!box) throw new Error("The card has no box to drag");
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 300, y, { steps: 10 });
    const overflow = await page
      .locator("html")
      .evaluate((html) => html.scrollWidth - html.clientWidth);
    await page.mouse.up();
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
