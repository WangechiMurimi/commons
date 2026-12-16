import { z } from "zod";

/** The parts of public/manifest.webmanifest the app relies on; shared by unit and e2e tests. */
export const ManifestSchema = z.object({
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
