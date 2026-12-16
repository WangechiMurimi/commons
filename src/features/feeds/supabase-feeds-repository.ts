import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NewFeedSchema } from "./feed-schema";
import type { Feed } from "./feed-schema";
import {
  DuplicateFeedError,
  FeedNotFoundError,
  FeedsServerError,
} from "./feeds-repository";
import type { FeedsRepository } from "./feeds-repository";

// guid, not uuid: seeded and test ids don't carry an RFC version digit.
const IdSchema = z.guid();

const FEED_COLUMNS = "id, space_id, url, title, created_at";

/** A feeds row as the database returns it (ADR 0015). */
const FeedRowSchema = z.object({
  id: IdSchema,
  space_id: IdSchema,
  // The feeds.url check, so a row from a database it didn't guard isn't trusted.
  url: z.string().regex(/^https?:\/\//i),
  title: z.string().nullable(),
  // Postgres returns timestamptz with an offset, such as +00:00.
  created_at: z.iso.datetime({ offset: true }),
});

// The unique index on (user_id, space_id, url).
const UNIQUE_VIOLATION = "23505";

function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new FeedsServerError();
  return result.data;
}

function toFeed(row: z.infer<typeof FeedRowSchema>): Feed {
  return {
    id: row.id,
    spaceId: row.space_id,
    url: row.url,
    title: row.title,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function createSupabaseFeedsRepository(
  client: SupabaseClient,
): FeedsRepository {
  async function signedInUserId() {
    const { data, error } = await client.auth.getSession();
    const userId = data.session?.user.id;
    if (error || !userId) throw new FeedsServerError();
    return userId;
  }

  return {
    async list() {
      // RLS returns only the caller's own feeds.
      const { data, error } = await client
        .from("feeds")
        .select(FEED_COLUMNS)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });
      if (error) throw new FeedsServerError();
      return parse(z.array(FeedRowSchema), data).map(toFeed);
    },

    async add(newFeed) {
      const { url, spaceId } = NewFeedSchema.parse(newFeed);
      const userId = await signedInUserId();
      const { data, error } = await client
        .from("feeds")
        .insert({ user_id: userId, space_id: spaceId, url })
        .select(FEED_COLUMNS)
        .single();
      if (error?.code === UNIQUE_VIOLATION) {
        throw new DuplicateFeedError(spaceId);
      }
      // The insert policy (42501, a space the user isn't in) and check_feed (a
      // deleted space) refuse an add the form can't fix; neither is a duplicate.
      if (error) throw new FeedsServerError();
      return toFeed(parse(FeedRowSchema, data));
    },

    async remove(id) {
      // Not a feed's id, so there is nothing to delete; Postgres would only
      // reject it as an invalid uuid.
      if (!IdSchema.safeParse(id).success) throw new FeedNotFoundError();
      // RLS turns someone else's feed into 0 rows deleted with no error, so ask
      // for the deleted rows back.
      const { data, error } = await client
        .from("feeds")
        .delete()
        .eq("id", id)
        .select("id");
      if (error) throw new FeedsServerError();
      if (parse(z.array(z.object({ id: IdSchema })), data).length === 0) {
        throw new FeedNotFoundError();
      }
    },
  };
}
