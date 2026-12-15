import { z } from "zod";
import { ShareParamsSchema } from "@/features/capture/share-params";
import manifestText from "../../public/manifest.webmanifest?raw";

const ManifestSchema = z.object({
  name: z.literal("Commons"),
  short_name: z.string().min(1),
  start_url: z.literal("/"),
  display: z.literal("standalone"),
  theme_color: z.string(),
  background_color: z.string(),
  icons: z
    .array(
      z.object({
        src: z.string(),
        sizes: z.string(),
        type: z.string(),
        purpose: z.string().optional(),
      }),
    )
    .min(1),
  share_target: z.object({
    action: z.string(),
    method: z.string(),
    params: z.record(z.string(), z.string()),
  }),
});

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
