import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

const main = (page: Page) => page.getByRole("main");

test("saves a link under an edited title and finds it in the grid (CAP-4)", async ({
  page,
}) => {
  await page.goto("/save");
  await page
    .getByRole("textbox", { name: "Link" })
    .fill("https://www.youtube.com/watch?v=slow-design");
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(
    "Slow design",
  );
  await expectNoViolations(page);

  await page.getByRole("textbox", { name: "Title" }).fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Give it a title");
  await expectNoViolations(page);

  await page.getByRole("textbox", { name: "Title" }).fill("Slow design, mine");
  await page
    .getByRole("group", { name: "Space" })
    .getByText("Little joys", { exact: true })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved to Little joys")).toBeVisible();

  await page.getByRole("link", { name: "Go to Little joys" }).click();
  await page.getByRole("button", { name: "Grid view" }).click();
  await expect(
    main(page).getByRole("button", { name: "Open Slow design, mine" }),
  ).toBeVisible();
});

test("renames the open item, and the deck and the grid show it (DECK-2)", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    main(page).getByText("Paper prototyping in 60 seconds"),
  ).toBeVisible();

  await main(page).getByRole("button", { name: "Open now" }).click();
  await main(page)
    .getByRole("button", { name: "Rename Paper prototyping in 60 seconds" })
    .click();
  const title = main(page).getByRole("textbox", { name: "Title" });
  await expect(title).toBeFocused();
  await expectNoViolations(page);

  await title.fill("");
  await main(page).getByRole("button", { name: "Save title" }).click();
  await expect(main(page).getByRole("alert")).toHaveText("Give it a title");
  await expectNoViolations(page);

  await title.fill("Paper prototyping, quickly");
  await main(page).getByRole("button", { name: "Save title" }).click();
  await expect(
    main(page).getByRole("heading", { name: "Paper prototyping, quickly" }),
  ).toBeVisible();

  await main(page)
    .getByRole("button", { name: /Back to the deck/ })
    .click();
  await expect(
    main(page).getByText("Paper prototyping, quickly"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Grid view" }).click();
  await expect(
    main(page).getByRole("button", {
      name: "Open Paper prototyping, quickly",
    }),
  ).toBeVisible();
  await expectNoViolations(page);
});
