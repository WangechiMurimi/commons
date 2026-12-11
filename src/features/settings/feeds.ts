import { z } from "zod";

export const FEED_CAP = 5;

export const FeedUrlSchema = z.url({
  protocol: /^https?$/,
  error: "Enter a web address, such as https://example.com/feed.xml",
});

export const FeedSchema = z.object({
  id: z.string(),
  name: z.string(),
  space: z.string(),
  cap: z.number().int().positive(),
});

export type Feed = z.infer<typeof FeedSchema>;

export function feedName(url: string) {
  return new URL(url).hostname.replace(/^www\./, "");
}
