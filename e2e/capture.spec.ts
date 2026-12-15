import { expect, test } from "@playwright/test";

test("prefills the save sheet from ?url= (CAP-3)", async ({ page }) => {
  await page.goto(`/save?url=${encodeURIComponent("https://example.com/x")}`);
  await expect(page.getByRole("textbox", { name: "Link" })).toHaveValue(
    "https://example.com/x",
  );
});

test("prefills the save sheet from a shared ?text= (CAP-1)", async ({
  page,
}) => {
  await page.goto("/save?text=Look+https://example.com/x");
  await expect(page.getByRole("textbox", { name: "Link" })).toHaveValue(
    "https://example.com/x",
  );
});

test("serves a manifest with a share target (CAP-1)", async ({ page }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe("/manifest.webmanifest");

  const response = await page.request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest: unknown = await response.json();
  expect(manifest).toMatchObject({
    name: "Commons",
    display: "standalone",
    share_target: { action: "/save", method: "GET" },
  });
});

test("serves every icon the page and the manifest point to", async ({
  page,
}) => {
  await page.goto("/");
  const pageIcons = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const manifest = (await (
    await page.request.get("/manifest.webmanifest")
  ).json()) as { icons: { src: string }[] };
  const hrefs = [...pageIcons, ...manifest.icons.map((icon) => icon.src)];

  expect(hrefs).toContain("/icons/apple-touch-icon-light-180.png");
  for (const href of hrefs) {
    expect(href, "icon link without an href").not.toBeNull();
    const response = await page.request.get(href ?? "");
    expect(response.ok(), href ?? "").toBe(true);
    expect(response.headers()["content-type"]).toMatch(/^image\//);
  }
});
