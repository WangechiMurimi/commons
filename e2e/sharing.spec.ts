import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const TRAVELS = "/s/00000000-0000-4000-8000-a00000000005";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

// The in-memory build forgets everything on a reload, so move to a link in-app.
async function goInApp(page: Page, path: string) {
  // A string, not a function: the e2e project's types have no DOM.
  await page.evaluate(
    `history.pushState({}, "", ${JSON.stringify(path)}); dispatchEvent(new PopStateEvent("popstate"));`,
  );
}

test.describe("shared spaces", () => {
  test("shows who added each item and the new count, with no axe violations", async ({
    page,
  }) => {
    await page.goto(TRAVELS);
    await expect(page.getByText("2 new since you last opened")).toBeVisible();
    await expect(page.getByText("Added by Kamau").first()).toBeVisible();
    await expectNoViolations(page);

    await page.getByRole("button", { name: "List view" }).click();
    await expect(page.getByText("Added by Kamau")).toHaveCount(2);
    await expectNoViolations(page);
  });

  test("the owner creates a link, which previews as the invitee will see it", async ({
    page,
  }) => {
    await page.goto(TRAVELS);
    await page.getByRole("button", { name: "People" }).click();
    const dialog = page.getByRole("dialog", { name: "People in Our travels" });
    await expect(dialog.getByRole("list", { name: "Members" })).toBeVisible();
    await expectNoViolations(page);

    await dialog.getByRole("button", { name: "Create invite link" }).click();
    const link = dialog.getByLabel("Invite link");
    await expect(link).toHaveValue(/\/invite\/\S+$/);
    await expect(dialog).toContainText("works once and expires in 7 days");
    await expectNoViolations(page);

    const url = new URL(await link.inputValue());
    await page.keyboard.press("Escape");
    await goInApp(page, url.pathname);
    await expect(
      page.getByRole("heading", { name: "Join Our travels" }),
    ).toBeVisible();
    await expectNoViolations(page);
  });

  test("a link that doesn't work says so, with no axe violations", async ({
    page,
  }) => {
    await page.goto("/invite/not-a-real-invite-link-at-all");
    await expect(page.getByRole("alert")).toHaveText(
      "This invite link isn't valid any more.",
    );
    await expectNoViolations(page);
  });

  test("fits a 360 px phone without sideways scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(TRAVELS);
    await page.getByRole("button", { name: "People" }).click();
    const dialog = page.getByRole("dialog", { name: "People in Our travels" });
    await dialog.getByRole("button", { name: "Create invite link" }).click();
    await expect(dialog.getByLabel("Invite link")).toBeVisible();

    const overflow = await page.evaluate<number>(
      "document.documentElement.scrollWidth - document.documentElement.clientWidth",
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoViolations(page);
  });
});
