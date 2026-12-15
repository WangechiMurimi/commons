import { ShareParamsSchema } from "@/features/capture/share-params";
import { ManifestSchema } from "./manifest-schema";
import manifestText from "../../public/manifest.webmanifest?raw";

describe("web app manifest", () => {
  const manifest = ManifestSchema.parse(JSON.parse(manifestText));

  it("installs as a standalone app named Commons", () => {
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/");
  });

  // Vitest skips CSS, so these mirror --frame and --background in src/index.css.
  it("uses the light theme's frame and background colours", () => {
    expect(manifest.theme_color).toBe("#29372e");
    expect(manifest.background_color).toBe("#f5f4ef");
  });

  // Android and Chrome need 192 and 512 PNGs to offer installation.
  it("has the 192 and 512 PNG app icons", () => {
    expect(manifest.icons).toEqual(
      expect.arrayContaining([
        {
          src: "/icons/commons-icon-light-192.png",
          sizes: "192x192",
          type: "image/png",
        },
        {
          src: "/icons/commons-icon-light-512.png",
          sizes: "512x512",
          type: "image/png",
        },
      ]),
    );
  });

  // The full-bleed art keeps the c. inside the maskable safe zone, so Android
  // can crop it to any shape without clipping the mark.
  it("has a maskable icon", () => {
    expect(manifest.icons).toContainEqual({
      src: "/icons/commons-icon-light-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    });
  });

  it("is an Android share target that opens the save sheet (CAP-1)", () => {
    expect(manifest.share_target).toEqual({
      action: "/save",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    });
    expect(Object.keys(manifest.share_target.params).sort()).toEqual(
      Object.keys(ShareParamsSchema.shape).sort(),
    );
  });
});
