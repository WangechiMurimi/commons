import { z } from "zod";

// Matches the check on feeds.url in the database (ADR 0015).
export const MAX_FEED_URL_LENGTH = 2048;

export const FeedUrlSchema = z
  .string()
  .trim()
  .min(1, "Enter the feed's address")
  .max(MAX_FEED_URL_LENGTH, "Addresses can be up to 2,048 characters")
  .refine(
    (url) => /^https?:\/\//i.test(url) && URL.canParse(url),
    "Enter a web address that starts with http:// or https://",
  );

export const NewFeedSchema = z.object({
  url: FeedUrlSchema,
  // guid, not uuid: seeded and test ids don't carry an RFC version digit.
  spaceId: z.guid("Choose a space"),
});

export const FeedSchema = z.object({
  id: z.guid(),
  spaceId: z.guid(),
  url: z.string(),
  // Null until the server reads the feed's own title.
  title: z.string().nullable(),
  // Postgres writes "+00:00", not "Z".
  createdAt: z.iso.datetime({ offset: true }),
});

export type NewFeed = z.input<typeof NewFeedSchema>;
export type Feed = z.infer<typeof FeedSchema>;
