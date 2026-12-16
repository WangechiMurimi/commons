import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

const main = (page: Page) => page.getByRole("main");
const spaceNote = (page: Page) =>
  page
    .getByRole("complementary", { name: "Space notes and in progress" })
    .getByRole("textbox", { name: "Space note" });

test("adds a note when saving a link, under its title and link in the space note", async ({
  page,
}) => {
  await page.goto("/save");
  await page
    .getByRole("textbox", { name: "Link" })
    .fill("https://www.youtube.com/watch?v=slow-design");
  await page
    .getByRole("group", { name: "Space" })
    .getByText("Little joys", { exact: true })
    .click();

  const toggle = page.getByRole("button", { name: "Add a note" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel(/^Note/)).toHaveCount(0);
  await expectNoViolations(page);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByLabel(/^Note/)).toBeFocused();
  await page.getByLabel(/^Note/).fill("For the bread weekend");
  await expectNoViolations(page);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved to Little joys")).toBeVisible();
  await expectNoViolations(page);

  await page.getByRole("link", { name: "Go to Little joys" }).click();
  await expect(spaceNote(page)).toHaveValue(
    /From "Slow design" · https:\/\/www\.youtube\.com\/watch\?v=slow-design\nFor the bread weekend$/,
  );

  // The item was saved with that note, and still carries none of its own.
  await main(page).getByRole("button", { name: "Grid view" }).click();
  const list = main(page).getByRole("list", { name: "Items" });
  await expect(list.getByText("Slow design")).toBeVisible();
  await expect(main(page).getByText(/bread weekend/)).toHaveCount(0);
});

test("adds a note from an open card, and the open space note shows it", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    main(page).getByText("Paper prototyping in 60 seconds"),
  ).toBeVisible();
  await main(page).getByRole("button", { name: "Open now" }).click();

  const toggle = main(page).getByRole("button", {
    name: "Add a note to the space note",
  });
  await expectNoViolations(page);
  await toggle.click();
  const box = main(page).getByRole("textbox", {
    name: "Note for the Design note",
  });
  await expect(box).toBeFocused();
  await expectNoViolations(page);

  await box.fill("Sketch first, then pixels");
  await main(page).getByRole("button", { name: "Add to note" }).click();
  await expect(main(page).getByText("Added to the Design note")).toBeVisible();
  await expect(toggle).toBeFocused();
  await expectNoViolations(page);

  await expect(spaceNote(page)).toHaveValue(
    /From "Paper prototyping in 60 seconds" · \S+\nSketch first, then pixels$/,
  );
});

test("asks the browser to confirm leaving while the space note is unsaved, and not once it is saved", async ({
  page,
}) => {
  await page.goto("/");
  await expect(spaceNote(page)).toBeVisible();
  await expectNoViolations(page);

  await spaceNote(page).pressSequentially(" Unsaved words.");
  const asked = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  expect(page.isClosed()).toBe(false);

  await expect(
    page
      .getByRole("complementary", { name: "Space notes and in progress" })
      .getByRole("status"),
  ).toHaveText("Saved");
  const closed = page.waitForEvent("close");
  await page.close({ runBeforeUnload: true });
  await closed;
  expect(page.isClosed()).toBe(true);
});
