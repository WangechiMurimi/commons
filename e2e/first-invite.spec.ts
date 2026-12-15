import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

const TRAVELS = "/s/00000000-0000-4000-8000-a00000000005";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

async function expectInsideViewport(dialog: Locator, width: number) {
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(width);
  const sideways = await dialog.evaluate(
    (el) => el.scrollWidth - el.clientWidth,
  );
  expect(sideways).toBeLessThanOrEqual(0);
}

async function openPeople(page: Page) {
  await page.getByRole("button", { name: "People" }).click();
  const dialog = page.getByRole("dialog", { name: "People in Our travels" });
  await expect(dialog.getByRole("list", { name: "Members" })).toBeVisible();
  return dialog;
}

// The demo's "Our travels" is owned by the reader and already has a note.
for (const [label, width, height] of [
  ["desktop", 1280, 800],
  ["a 360 px phone", 360, 740],
] as const) {
  test.describe(`the first invite for a space with a note, on ${label}`, () => {
    test.use({ viewport: { width, height } });

    test("asks, offers the personal spaces, then moves the note and makes the link (SHR-1, SPC-2)", async ({
      page,
    }) => {
      await page.goto(TRAVELS);
      const dialog = await openPeople(page);

      await dialog.getByRole("button", { name: "Create invite link" }).click();
      const question = dialog.getByRole("group", {
        name: "This space has a note",
      });
      await expect(question).toBeFocused();
      await expect(dialog.getByLabel("Invite link")).toHaveCount(0);
      await expectInsideViewport(dialog, width);
      await expectNoViolations(page);

      await dialog
        .getByRole("button", { name: "Move the note to a personal space" })
        .click();
      const picker = dialog.getByLabel("Personal space");
      await expect(picker).toBeFocused();
      await expectInsideViewport(dialog, width);
      await expectNoViolations(page);

      await picker.selectOption({ label: "Design" });
      await dialog
        .getByRole("button", { name: "Move note and create link" })
        .click();
      await expect(dialog.getByLabel("Invite link")).toHaveValue(
        /\/invite\/\S+$/,
      );
      await expect(dialog.getByLabel("Invite link")).toBeFocused();
      await expectNoViolations(page);
    });

    test("a later invite makes the link without asking", async ({ page }) => {
      await page.goto(TRAVELS);
      const dialog = await openPeople(page);

      await dialog.getByRole("button", { name: "Create invite link" }).click();
      await dialog
        .getByRole("button", { name: "Show the note to invitees" })
        .click();
      await expect(dialog.getByLabel("Invite link")).toBeVisible();
      await dialog.getByRole("button", { name: "Cancel this link" }).click();

      await dialog.getByRole("button", { name: "Create invite link" }).click();
      await expect(dialog.getByLabel("Invite link")).toBeVisible();
      await expect(
        dialog.getByRole("group", { name: "This space has a note" }),
      ).toHaveCount(0);
    });
  });
}
