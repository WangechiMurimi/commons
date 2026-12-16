// @vitest-environment node
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ZodError, z } from "zod";
import { describeFeedsRepositoryContract } from "./feeds-repository.contract";
import {
  DuplicateFeedError,
  FeedNotFoundError,
  FeedsServerError,
} from "./feeds-repository";
import { createSupabaseFeedsRepository } from "./supabase-feeds-repository";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const SPACE_ID = "a0000000-0000-4000-8000-000000000001";
const FEED_ID = "f0000000-0000-4000-8000-000000000001";
const FEED_URL = "https://example.com/feed.xml";
const STORAGE_KEY = "commons-test-auth";

const row = {
  id: FEED_ID,
  space_id: SPACE_ID,
  url: FEED_URL,
  title: null,
  created_at: "2026-12-15T09:30:00.123456+00:00",
};

const feed = {
  id: FEED_ID,
  spaceId: SPACE_ID,
  url: FEED_URL,
  title: null,
  createdAt: "2026-12-15T09:30:00.123Z",
};

// A client whose requests go to a mock, signed in through a stored session so
// getSession() needs no network.
function clientReplying(response: () => Response, signedIn = true) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => response());
  const stored = new Map<string, string>();
  if (signedIn) {
    stored.set(
      STORAGE_KEY,
      JSON.stringify({
        access_token: "test-token",
        refresh_token: "test-refresh",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: {
          id: USER_ID,
          aud: "authenticated",
          app_metadata: {},
          user_metadata: {},
          created_at: "",
        },
      }),
    );
  }
  const client = createClient("http://supabase.test", "test-key", {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      storageKey: STORAGE_KEY,
      storage: {
        getItem: (key) => stored.get(key) ?? null,
        setItem: (key, value) => void stored.set(key, value),
        removeItem: (key) => void stored.delete(key),
      },
    },
    global: { fetch },
  });
  return { client, fetch };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function request(fetch: ReturnType<typeof clientReplying>["fetch"]) {
  const [url, init] = fetch.mock.calls[0] ?? [];
  return {
    url: decodeURIComponent(String(url)),
    method: init?.method,
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  };
}

describe("createSupabaseFeedsRepository", () => {
  describe("list", () => {
    it("reads the caller's feeds, newest first, and maps each row", async () => {
      const { client, fetch } = clientReplying(() => json([row]));
      await expect(
        createSupabaseFeedsRepository(client).list(),
      ).resolves.toEqual([feed]);
      const { url, method } = request(fetch);
      expect(method).toBe("GET");
      expect(url).toContain("/rest/v1/feeds?");
      expect(url).toContain("select=id,space_id,url,title,created_at");
      expect(url).toContain("order=created_at.desc,id.desc");
    });

    it("reports a malformed row as a server failure", async () => {
      const { client } = clientReplying(() => json([{ ...row, url: 7 }]));
      await expect(
        createSupabaseFeedsRepository(client).list(),
      ).rejects.toBeInstanceOf(FeedsServerError);
    });

    it.each(["javascript:alert(1)", "ftp://a.test/feed.xml"])(
      "reports a row whose url is %s as a server failure",
      async (url) => {
        const { client } = clientReplying(() => json([{ ...row, url }]));
        await expect(
          createSupabaseFeedsRepository(client).list(),
        ).rejects.toBeInstanceOf(FeedsServerError);
      },
    );

    it("reports a failed request as a server failure", async () => {
      const { client } = clientReplying(() =>
        json({ code: "XX000", message: "boom" }, 500),
      );
      await expect(
        createSupabaseFeedsRepository(client).list(),
      ).rejects.toBeInstanceOf(FeedsServerError);
    });
  });

  describe("add", () => {
    it("inserts the trimmed address for the signed-in user and returns the new feed", async () => {
      const { client, fetch } = clientReplying(() => json(row, 201));
      await expect(
        createSupabaseFeedsRepository(client).add({
          url: `  ${FEED_URL} `,
          spaceId: SPACE_ID,
        }),
      ).resolves.toEqual(feed);
      const { url, method, body } = request(fetch);
      expect(method).toBe("POST");
      expect(url).toContain("/rest/v1/feeds?");
      expect(body).toEqual({
        user_id: USER_ID,
        space_id: SPACE_ID,
        url: FEED_URL,
      });
    });

    it("turns the unique index's refusal into DuplicateFeedError for that space", async () => {
      const { client } = clientReplying(() =>
        json({ code: "23505", message: "duplicate key" }, 409),
      );
      const add = createSupabaseFeedsRepository(client).add({
        url: FEED_URL,
        spaceId: SPACE_ID,
      });
      await expect(add).rejects.toBeInstanceOf(DuplicateFeedError);
      await expect(add).rejects.toMatchObject({ spaceId: SPACE_ID });
    });

    it.each([
      ["a space the user isn't in (the insert policy)", "42501", 403],
      ["a deleted space (check_feed)", "P0001", 400],
    ])(
      "reports %s as a failed add, not a duplicate",
      async (_, code, status) => {
        const { client } = clientReplying(() =>
          json({ code, message: "no" }, status),
        );
        await expect(
          createSupabaseFeedsRepository(client).add({
            url: FEED_URL,
            spaceId: SPACE_ID,
          }),
        ).rejects.toBeInstanceOf(FeedsServerError);
      },
    );

    it("validates before sending anything", async () => {
      const { client, fetch } = clientReplying(() => json(row, 201));
      await expect(
        createSupabaseFeedsRepository(client).add({
          url: "example.com/feed",
          spaceId: SPACE_ID,
        }),
      ).rejects.toBeInstanceOf(ZodError);
      expect(fetch).not.toHaveBeenCalled();
    });

    it("sends nothing when no one is signed in", async () => {
      const { client, fetch } = clientReplying(() => json(row, 201), false);
      await expect(
        createSupabaseFeedsRepository(client).add({
          url: FEED_URL,
          spaceId: SPACE_ID,
        }),
      ).rejects.toBeInstanceOf(FeedsServerError);
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("remove", () => {
    it("deletes the feed by id and asks for the deleted row back", async () => {
      const { client, fetch } = clientReplying(() => json([{ id: FEED_ID }]));
      await expect(
        createSupabaseFeedsRepository(client).remove(FEED_ID),
      ).resolves.toBeUndefined();
      const { url, method } = request(fetch);
      expect(method).toBe("DELETE");
      expect(url).toContain(`id=eq.${FEED_ID}`);
      expect(url).toContain("select=id");
    });

    it("reports a feed RLS hid or that is gone as not found", async () => {
      const { client } = clientReplying(() => json([]));
      await expect(
        createSupabaseFeedsRepository(client).remove(FEED_ID),
      ).rejects.toBeInstanceOf(FeedNotFoundError);
    });

    it("reports an id that can't be a feed's as not found, without asking", async () => {
      const { client, fetch } = clientReplying(() => json([]));
      await expect(
        createSupabaseFeedsRepository(client).remove("not-an-id"),
      ).rejects.toBeInstanceOf(FeedNotFoundError);
      expect(fetch).not.toHaveBeenCalled();
    });

    it("reports a failed request as a server failure", async () => {
      const { client } = clientReplying(() =>
        json({ code: "XX000", message: "boom" }, 500),
      );
      await expect(
        createSupabaseFeedsRepository(client).remove(FEED_ID),
      ).rejects.toBeInstanceOf(FeedsServerError);
    });
  });
});

// Runs against local Supabase. Each test signs up a new user with two spaces of
// their own, so runs leave the seed data alone. Needs email confirmation off, as
// it is in supabase/config.toml. Opt in with SUPABASE_TEST_URL and
// SUPABASE_TEST_ANON_KEY.
const testUrl = import.meta.env.SUPABASE_TEST_URL;
const testKey = import.meta.env.SUPABASE_TEST_ANON_KEY;

async function newSignedInClient(): Promise<SupabaseClient> {
  const client = createClient(testUrl ?? "", testKey ?? "", {
    auth: { persistSession: false },
  });
  const { data, error } = await client.auth.signUp({
    email: `feeds-${crypto.randomUUID()}@commons.test`,
    password: "correct-horse-battery",
  });
  if (error || !data.session) throw new Error("Could not sign up a test user");
  return client;
}

async function createSpace(client: SupabaseClient, name: string) {
  const { data, error } = await client.rpc("create_space", {
    space_name: name,
    space_kind: "personal",
    space_colour: "sage",
  });
  if (error) throw error;
  return z.object({ id: z.guid() }).parse(data).id;
}

describe.skipIf(!testUrl || !testKey)("against local Supabase", () => {
  describeFeedsRepositoryContract("supabase", async () => {
    const client = await newSignedInClient();
    return {
      repository: createSupabaseFeedsRepository(client),
      spaceId: await createSpace(client, "Reading"),
      otherSpaceId: await createSpace(client, "Design"),
    };
  });

  it("refuses a feed routed to someone else's space", async () => {
    const owner = await newSignedInClient();
    const spaceId = await createSpace(owner, "Theirs");
    const other = createSupabaseFeedsRepository(await newSignedInClient());
    await expect(other.add({ url: FEED_URL, spaceId })).rejects.toBeInstanceOf(
      FeedsServerError,
    );
  });

  it("doesn't show or remove another user's feeds", async () => {
    const owner = await newSignedInClient();
    const mine = createSupabaseFeedsRepository(owner);
    const added = await mine.add({
      url: FEED_URL,
      spaceId: await createSpace(owner, "Mine"),
    });
    const other = createSupabaseFeedsRepository(await newSignedInClient());
    expect(await other.list()).toEqual([]);
    await expect(other.remove(added.id)).rejects.toBeInstanceOf(
      FeedNotFoundError,
    );
    expect(await mine.list()).toEqual([added]);
  });
});
