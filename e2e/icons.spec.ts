import { expect, test } from "@playwright/test";
import { ManifestSchema } from "../src/app/manifest-schema.ts";

test("serves every icon the page and the manifest point to (CAP-1)", async ({
  page,
}) => {
  await page.goto("/");
  const pageIcons = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const manifest = ManifestSchema.parse(
    await (await page.request.get("/manifest.webmanifest")).json(),
  );
  const hrefs = [...pageIcons, ...manifest.icons.map((icon) => icon.src)];

  expect(hrefs).toContain("/icons/apple-touch-icon-light-180.png");
  for (const href of hrefs) {
    expect(href, "icon link without an href").not.toBeNull();
    // The SPA fallback answers a missing file with index.html and a 200.
    const response = await page.request.get(href ?? "");
    expect(response.ok(), href ?? "").toBe(true);
    expect(response.headers()["content-type"]).toMatch(/^image\//);
  }
});
