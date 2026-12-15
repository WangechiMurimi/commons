import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

const TRAVELS = "/s/00000000-0000-4000-8000-a00000000005";
const BOOK_CLUB = "/s/00000000-0000-4000-8000-a00000000006";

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

async function openPeople(page: Page, spaceName: string) {
  await page.getByRole("button", { name: "People" }).click();
  const dialog = page.getByRole("dialog", {
    name: `People in ${spaceName}`,
  });
  await expect(dialog.getByRole("list", { name: "Members" })).toBeVisible();
  return dialog;
}

async function createLink(dialog: Locator) {
  await dialog.getByRole("button", { name: "Create invite link" }).click();
  const link = dialog.getByLabel("Invite link");
  // The demo's shared space has a note, so its first link asks about it (ADR 0019).
  const show = dialog.getByRole("button", {
    name: "Show the note to invitees",
  });
  await expect(show.or(link)).toBeVisible();
  if (await show.isVisible()) await show.click();
  await expect(link).toHaveValue(/\/invite\/\S+$/);
  return new URL(await link.inputValue()).pathname;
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

  test("the owner creates a single-use link and sees who is in the space", async ({
    page,
  }) => {
    await page.goto(TRAVELS);
    const dialog = await openPeople(page, "Our travels");
    await expect(dialog.getByRole("listitem")).toHaveCount(2);
    await expect(dialog).toContainText("Kamau");
    await expectNoViolations(page);

    await createLink(dialog);
    await expect(dialog.getByLabel("Invite link")).toBeFocused();
    await expect(dialog).toContainText("works once and expires in 7 days");
    await expectNoViolations(page);
  });

  test("the owner opening their own link is told they are already in", async ({
    page,
  }) => {
    await page.goto(TRAVELS);
    const dialog = await openPeople(page, "Our travels");
    const path = await createLink(dialog);
    await page.keyboard.press("Escape");

    await goInApp(page, path);
    await expect(
      page.getByRole("heading", { name: "You're already in Our travels" }),
    ).toBeVisible();
    await expectNoViolations(page);

    // The name match can be wrong, so the owner may press Join anyway.
    await page
      .getByRole("button", { name: "This is a different space" })
      .click();
    await page.getByRole("button", { name: "Join space" }).click();
    await expect(
      page.getByRole("heading", { name: "You're already in Our travels" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open Our travels" }),
    ).toHaveAttribute("href", TRAVELS);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  // SHR-1: another account follows the owner's link and joins.
  test("an invitee previews the link, joins, and lands on a focused confirmation", async ({
    page,
  }) => {
    await page.goto(TRAVELS);
    const dialog = await openPeople(page, "Our travels");
    const path = await createLink(dialog);
    await page.keyboard.press("Escape");

    // In-app, not page.goto: a reload would forget the invite.
    await goInApp(page, "/settings");
    await page
      .getByRole("navigation", { name: "Settings" })
      .getByRole("button", { name: "Privacy and account" })
      .click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByRole("button", { name: "Continue with Google" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await goInApp(page, path);
    // The demo's space list is shared by every account, so this account sees a space
    // with this name that it isn't in: the case the "different space" button is for.
    await page
      .getByRole("button", { name: "This is a different space" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Join Our travels" }),
    ).toBeVisible();
    await expectNoViolations(page);

    await page.getByRole("button", { name: "Join space" }).click();
    const joined = page.getByRole("heading", {
      name: "You've joined Our travels",
    });
    await expect(joined).toBeFocused();
    await expectNoViolations(page);
  });

  // SHR-4: a member leaves a space someone else owns.
  test("a member leaves after confirming, and lands back on the page", async ({
    page,
  }) => {
    await page.goto(BOOK_CLUB);
    await expect(page.getByText("Added by Njeri").first()).toBeVisible();
    const dialog = await openPeople(page, "Book club");
    await expect(dialog.getByRole("listitem")).toHaveCount(2);
    await expectNoViolations(page);

    await dialog.getByRole("button", { name: "Leave space" }).click();
    await expect(dialog).toContainText("Items you added stay");
    await expectNoViolations(page);
    await dialog.getByRole("button", { name: "Leave Book club" }).click();

    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(new RegExp(`${BOOK_CLUB}$`));
    await expect(page.locator("#content")).toBeFocused();
    await expect(
      page
        .getByRole("complementary", { name: "My spaces" })
        .getByRole("link", { name: /Book club/ }),
    ).toHaveCount(0);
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

  test("the people dialog fits a 360 px phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(TRAVELS);
    const dialog = await openPeople(page, "Our travels");
    await createLink(dialog);

    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(360);
    const sideways = await dialog.evaluate(
      (el) => el.scrollWidth - el.clientWidth,
    );
    expect(sideways).toBeLessThanOrEqual(0);
    await expectNoViolations(page);
  });
});
