import { NewFeedSchema } from "./feed-schema";
import type { Feed, NewFeed } from "./feed-schema";

/** The feed is already routed to that space. `spaceId` says which one. */
export class DuplicateFeedError extends Error {
  readonly spaceId: string;

  constructor(spaceId: string) {
    super("This feed already goes to that space.");
    this.name = "DuplicateFeedError";
    this.spaceId = spaceId;
  }
}

export class FeedNotFoundError extends Error {
  constructor() {
    super("That feed isn't there any more.");
    this.name = "FeedNotFoundError";
  }
}

/**
 * A failure the server reported, including refusals a retry can't fix (such as
 * a deleted space); `message` is safe to show the user.
 */
export class FeedsServerError extends Error {
  constructor() {
    super("Couldn't save your feeds.");
    this.name = "FeedsServerError";
  }
}

/**
 * Feeds the signed-in user has added (RSS-1). Everything here maps to the
 * `feeds` table; RLS limits its rows to the user, so no method filters by user.
 */
export interface FeedsRepository {
  /** select from feeds, newest created_at first. */
  list(): Promise<Feed[]>;
  /**
   * insert into feeds with user_id = the signed-in user's id (the column has
   * no default). Validates with NewFeedSchema (throws ZodError). `title` stays
   * null until the server fills it. Postgres error 23505 (unique user_id,
   * space_id, url) becomes DuplicateFeedError; the insert policy needs a space
   * the user belongs to, and its violation (42501) is a failed add, not a
   * duplicate.
   *
   * Duplicates compare the trimmed URL as typed, on both sides. Nobody should
   * normalise one side only, or the unique index and the check disagree.
   *
   * For the fetcher (#64): the URL is user-supplied and fetched server-side,
   * so it needs an SSRF guard: block private and loopback addresses, and limit
   * redirects and response size.
   */
  add(newFeed: NewFeed): Promise<Feed>;
  /**
   * delete from feeds where id = $1. RLS turns a denial into 0 rows deleted
   * with no error, so request the deleted rows back and throw FeedNotFoundError
   * when there are none.
   */
  remove(id: string): Promise<void>;
}

export function createInMemoryFeedsRepository(
  opts: { seed?: Feed[]; now?: () => Date } = {},
): FeedsRepository {
  const feeds = new Map((opts.seed ?? []).map((feed) => [feed.id, feed]));
  const now = opts.now ?? (() => new Date());

  return {
    async list() {
      // Reversed first, so feeds made in the same millisecond still list newest first.
      return [...feeds.values()]
        .reverse()
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },
    async add(newFeed) {
      const { url, spaceId } = NewFeedSchema.parse(newFeed);
      for (const feed of feeds.values()) {
        if (feed.spaceId === spaceId && feed.url === url) {
          throw new DuplicateFeedError(spaceId);
        }
      }
      const feed: Feed = {
        id: crypto.randomUUID(),
        spaceId,
        url,
        title: null,
        createdAt: now().toISOString(),
      };
      feeds.set(feed.id, feed);
      return feed;
    },
    async remove(id) {
      if (!feeds.delete(id)) throw new FeedNotFoundError();
    },
  };
}
