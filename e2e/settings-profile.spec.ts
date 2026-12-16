import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// The in-memory demo: signed in as the demo account, named "Reader".
const EMAIL = "reader@commons.example";
const NEW_EMAIL = "new-reader@commons.example";

async function expectNoViolations(page: Page) {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}

async function openSettings(page: Page) {
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { level: 1, name: "Profile and settings" }),
  ).toBeVisible();
  const name = page.getByLabel("Name");
  await expect(name).toHaveValue("Reader");
  return { name, email: page.getByLabel("Email") };
}

test("saves a new name and shows it in the profile (ACC-1)", async ({
  page,
}) => {
  const { name } = await openSettings(page);

  await name.fill("");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("alert")).toHaveText("Name is required");
  await expectNoViolations(page);

  await name.fill("Wanjiru");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Name saved.")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Profile" }).getByText("Wanjiru"),
  ).toBeVisible();
  await expectNoViolations(page);
});

test("asks to confirm a new email from both inboxes (ACC-1)", async ({
  page,
}) => {
  const { email } = await openSettings(page);
  await expect(email).toHaveValue(EMAIL);

  await email.fill("nope");
  await page.getByRole("button", { name: "Change email" }).click();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expectNoViolations(page);

  await email.fill(NEW_EMAIL);
  await page.getByRole("button", { name: "Change email" }).click();
  await expect(
    page.getByText(
      `We sent confirmation links to ${EMAIL} and ${NEW_EMAIL}. Your email changes once you follow both. Until then, sign in with ${EMAIL}.`,
    ),
  ).toBeVisible();
  // The address changes only once both links are followed.
  await expect(email).toHaveValue(EMAIL);
  await expectNoViolations(page);
});
