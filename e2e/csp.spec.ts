import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// `vite preview` ignores public/_headers (Netlify applies it), so the real header is added to the
// page response here and the app is run under it.
const policy = /^\s*Content-Security-Policy:\s*(.+)$/m.exec(
  readFileSync("public/_headers", "utf8"),
)?.[1];

test("the app and its embeds work under the production frame-src policy", async ({
  page,
}) => {
  expect(policy).toBeDefined();
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "content-security-policy": policy ?? "",
      },
    });
  });
  // No provider is contacted: the allowed frame gets a stand-in page.
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Player</title><p>Stub player</p>",
    }),
  );

  const violations: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy"))
      violations.push(message.text());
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
  await page.getByRole("link", { name: "Go to Little joys" }).click();

  const main = page.getByRole("main");
  const heading = main.getByRole("heading", { level: 2, name: "Slow design" });
  for (let i = 0; i < 10 && !(await heading.isVisible()); i++) {
    await main.getByRole("button", { name: "Later" }).click();
  }
  await main.getByRole("button", { name: "Open now" }).click();
  await main.getByRole("button", { name: /Play here through YouTube/ }).click();

  const frame = page.locator("iframe");
  await expect(frame).toHaveAttribute(
    "src",
    "https://www.youtube-nocookie.com/embed/slow-design",
  );
  await expect(
    page.frameLocator("iframe").getByText("Stub player"),
  ).toBeVisible();
  expect(violations).toEqual([]);

  // A frame from any other origin is refused by the same policy.
  await page.evaluate(
    `document.body.append(Object.assign(document.createElement("iframe"), { src: "https://example.org/" }))`,
  );
  await expect.poll(() => violations.length).toBeGreaterThan(0);
});
