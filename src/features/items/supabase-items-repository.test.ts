// @vitest-environment node
import { createClient } from "@supabase/supabase-js";
import type { Session } from "@supabase/supabase-js";
import { ZodError } from "zod";
import {
  DuplicateItemError,
  ItemActionError,
  ItemNotFoundError,
  RestoreNotAllowedError,
} from "./items-repository";
import { describeItemsRepositoryContract } from "./items-repository.contract";
import { DAY_MS } from "./rules";
import { createSupabaseItemsRepository } from "./supabase-items-repository";

const ITEM_ID = "c0000000-0000-0000-0000-000000000001";
const SPACE_ID = "a0000000-0000-0000-0000-000000000001";
const USER_ID = "11111111-1111-1111-1111-111111111111";
const NOW = new Date("2026-12-14T12:00:00.000Z");
const at = (days: number) =>
  new Date(NOW.getTime() + days * DAY_MS).toISOString();

const SESSION: Session = {
  access_token: "user-jwt",
  refresh_token: "refresh",
  expires_in: 3600,
  token_type: "bearer",
  user: {
    id: USER_ID,
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-12-01T00:00:00Z",
  },
};

type Reply = () => Response;

/** A client whose requests get `replies` in order; the last one repeats. */
function clientReplying(
  replies: Reply | Reply[],
  session: Session | null = SESSION,
) {
  const queue = Array.isArray(replies) ? [...replies] : [replies];
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (!next) throw new Error("no reply queued");
    return next();
  });
  const client = createClient("http://supabase.test", "test-key", {
    auth: { persistSession: false },
    global: { fetch },
  });
  vi.spyOn(client.auth, "getSession").mockResolvedValue(
    session
      ? { data: { session }, error: null }
      : { data: { session: null }, error: null },
  );
  const repository = createSupabaseItemsRepository(client, { now: () => NOW });
  return { repository, fetch };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** How PostgREST reports an exception raised in a database function. */
const raised = (message: string) => () =>
  json({ code: "P0001", message, details: null, hint: null }, 400);

/** A list_items row: an item with the member's progress on it. */
function row(extra: Record<string, unknown> = {}) {
  return {
    item_id: ITEM_ID,
    space_id: SPACE_ID,
    url: "https://www.youtube.com/watch?v=abc",
    title: "Otters",
    source: "youtube.com",
    kind: "video",
    meta: "2 min",
    excerpt: null,
    status: "unopened",
    stop_point: null,
    expires_at: "2027-03-14T12:00:00.123456+00:00",
    opened_at: null,
    deleted_at: null,
    deleted_reason: null,
    created_at: "2026-12-14T11:00:00+00:00",
    swap_bonus_used: false,
    not_finished_bonus_used: false,
    restore_days_used: 0,
    added_by: null,
    added_by_name: null,
    added_at: null,
    ...extra,
  };
}

const calls = (fetch: ReturnType<typeof clientReplying>["fetch"]) =>
  fetch.mock.calls.map(([url, init]) => ({
    url: decodeURIComponent(String(url)),
    method: init?.method,
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  }));

describe("createSupabaseItemsRepository", () => {
  describe("list", () => {
    it("reads the member's items through list_items", async () => {
      const { repository, fetch } = clientReplying(() => json([]));
      await repository.list();
      const [call] = calls(fetch);
      expect(call?.url).toContain("/rest/v1/rpc/list_items");
      // Let go keeps items for 30 days, so nothing older is asked for.
      expect(call?.body).toEqual({ deleted_after: at(-30) });
    });

    it("maps a waiting row to a card", async () => {
      const { repository } = clientReplying(() => json([row()]));
      expect(await repository.list()).toEqual([
        {
          id: ITEM_ID,
          spaceId: SPACE_ID,
          url: "https://www.youtube.com/watch?v=abc",
          title: "Otters",
          source: "youtube.com",
          kind: "video",
          meta: "2 min",
          expiresAt: "2027-03-14T12:00:00.123Z",
          status: "waiting",
          swapBonusUsed: false,
          notFinishedBonusUsed: false,
          restoreDaysUsed: 0,
        },
      ]);
    });

    it("falls back to the link's site when the title, source or length are missing", async () => {
      const { repository } = clientReplying(() =>
        json([row({ title: null, source: null, meta: null })]),
      );
      const [item] = await repository.list();
      expect(item).toMatchObject({
        title: "youtube.com",
        source: "youtube.com",
        meta: "",
      });
    });

    it("puts a shelved row in progress with where the member stopped", async () => {
      const { repository } = clientReplying(() =>
        json([row({ status: "in_progress", stop_point: "At 2:10" })]),
      );
      const [item] = await repository.list();
      expect(item).toMatchObject({ status: "in-progress", stop: "At 2:10" });
    });

    it.each([
      ["released", "Released"],
      ["finished", "Finished"],
      ["expired", "Expired"],
      // Let go has no reason of its own for a deleted space; restoring it
      // fails with space_deleted.
      ["space_deleted", "Released"],
    ])("shows a row deleted as %s in Let go as %s", async (reason, shown) => {
      const { repository } = clientReplying(() =>
        json([
          row({
            status: reason === "finished" ? "finished" : "unopened",
            deleted_at: "2026-12-13T12:00:00+00:00",
            deleted_reason: reason,
          }),
        ]),
      );
      const [item] = await repository.list();
      expect(item).toMatchObject({
        status: "let-go",
        letGoReason: shown,
        deletedAt: "2026-12-13T12:00:00.000Z",
      });
    });

    describe("before the daily expiry job runs", () => {
      it("shows a waiting row past its timer as expired", async () => {
        const { repository } = clientReplying(() =>
          json([row({ expires_at: at(-2) })]),
        );
        const [item] = await repository.list();
        expect(item).toMatchObject({
          status: "let-go",
          letGoReason: "Expired",
          deletedAt: at(-2),
        });
      });

      it.each([
        ["more than 30 days ago", row({ expires_at: at(-31) })],
        [
          "with no restore days left",
          row({ expires_at: at(-2), restore_days_used: 14 }),
        ],
      ])("leaves out one that expired %s", async (_, expired) => {
        const { repository } = clientReplying(() => json([expired]));
        expect(await repository.list()).toEqual([]);
      });
    });

    it.each(["javascript:alert(1)", "data:text/html,x", "ftp://a.test/f"])(
      "leaves out a row whose url is %s",
      async (url) => {
        const other = "c0000000-0000-0000-0000-000000000009";
        const { repository } = clientReplying(() =>
          json([row({ item_id: other, url }), row()]),
        );
        expect((await repository.list()).map((i) => i.id)).toEqual([ITEM_ID]);
      },
    );

    it("lists the most recently changed item first", async () => {
      const older = "c0000000-0000-0000-0000-000000000002";
      const opened = "c0000000-0000-0000-0000-000000000003";
      const { repository } = clientReplying(() =>
        json([
          row({ item_id: older, created_at: "2026-12-01T00:00:00+00:00" }),
          row({
            item_id: opened,
            status: "in_progress",
            stop_point: "Halfway",
            created_at: "2026-12-02T00:00:00+00:00",
            opened_at: "2026-12-13T00:00:00+00:00",
          }),
          row({ created_at: "2026-12-10T00:00:00+00:00" }),
        ]),
      );
      expect((await repository.list()).map((i) => i.id)).toEqual([
        opened,
        ITEM_ID,
        older,
      ]);
    });

    it("leaves out a row it can't read and lists the rest", async () => {
      const { repository } = clientReplying(() =>
        json([{ item_id: 1 }, row({ kind: "hologram" }), row()]),
      );
      expect((await repository.list()).map((i) => i.id)).toEqual([ITEM_ID]);
    });

    it("keeps an item with more restore days used than today's allowance", async () => {
      // The allowance is set in app_config and can change; restoreOptions
      // applies it, so the card still shows, with no restore left.
      const { repository } = clientReplying(() =>
        json([
          row({
            deleted_at: "2026-12-13T12:00:00+00:00",
            deleted_reason: "expired",
            restore_days_used: 21,
          }),
        ]),
      );
      expect(await repository.list()).toMatchObject([
        { id: ITEM_ID, restoreDaysUsed: 21 },
      ]);
    });

    it("reports a reply that isn't a list of rows as a server error", async () => {
      const { repository } = clientReplying(() => json({ item_id: 1 }));
      await expect(repository.list()).rejects.toMatchObject({
        code: "server_error",
      });
    });

    it("asks for nothing without a signed-in user", async () => {
      const { repository, fetch } = clientReplying(() => json([]), null);
      await expect(repository.list()).rejects.toBeInstanceOf(ItemActionError);
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("who added an item (SHR-2)", () => {
    const OTHER = "22222222-2222-2222-2222-222222222222";
    const shared = (extra: Record<string, unknown>) =>
      row({ added_at: "2026-12-13T08:00:00.5+00:00", ...extra });

    it("says which other member added an item, and when", async () => {
      const { repository } = clientReplying(() =>
        json([shared({ added_by: OTHER, added_by_name: "Kamau" })]),
      );
      const [item] = await repository.list();
      expect(item).toMatchObject({
        addedBy: { userId: OTHER, name: "Kamau" },
        addedAt: "2026-12-13T08:00:00.500Z",
      });
    });

    it("keeps a blank name blank, for the card to call them a member", async () => {
      const { repository } = clientReplying(() =>
        json([shared({ added_by: OTHER, added_by_name: "" })]),
      );
      const [item] = await repository.list();
      expect(item?.addedBy).toEqual({ userId: OTHER, name: "" });
    });

    it.each([
      ["the viewer's own item", { added_by: USER_ID, added_by_name: "Me" }],
      ["an item whose adder is gone", { added_by: null, added_by_name: null }],
      [
        "an item in a personal space",
        { added_by: null, added_by_name: null, added_at: null },
      ],
    ])("names no one on %s", async (_, extra) => {
      const { repository } = clientReplying(() => json([shared(extra)]));
      const [item] = await repository.list();
      expect(item).not.toHaveProperty("addedBy");
      expect(item).not.toHaveProperty("addedAt");
    });
  });

  describe("save", () => {
    const input = {
      spaceId: SPACE_ID,
      url: "https://www.youtube.com/watch?v=abc&utm_source=share",
      title: "Otters",
      source: "youtube.com",
      kind: "video" as const,
      meta: "",
    };

    it("saves through save_item and returns the saved card", async () => {
      const { repository, fetch } = clientReplying([
        () =>
          json([{ item_id: ITEM_ID, outcome: "saved", expires_at: at(90) }]),
        () => json([row()]),
      ]);
      await expect(repository.save(input)).resolves.toMatchObject({
        id: ITEM_ID,
        status: "waiting",
      });

      const [save, read] = calls(fetch);
      expect(save?.url).toContain("/rest/v1/rpc/save_item");
      expect(save?.body).toEqual({
        target_space_id: SPACE_ID,
        // Tracking parameters go, and the dedupe key is the normalised link.
        item_url: "https://www.youtube.com/watch?v=abc",
        item_normalized_url: expect.any(String),
        item_source: "youtube.com",
        item_title: "Otters",
        item_kind: "video",
        item_meta: null,
      });
      expect(read?.url).toContain("/rest/v1/rpc/list_items");
      expect(read?.body).toEqual({
        deleted_after: at(-30),
        target_item_id: ITEM_ID,
      });
    });

    it("refuses a link already waiting in the space", async () => {
      const { repository } = clientReplying(() =>
        json([
          { item_id: ITEM_ID, outcome: "already_saved", expires_at: at(9) },
        ]),
      );
      await expect(repository.save(input)).rejects.toBeInstanceOf(
        DuplicateItemError,
      );
    });

    it("validates before calling the database", async () => {
      const { repository, fetch } = clientReplying(() => json([]));
      await expect(
        repository.save({ ...input, url: "not a link" }),
      ).rejects.toBeInstanceOf(ZodError);
      // NewItemSchema takes its url from ItemSchema, which accepts only http(s),
      // so a non-web scheme stops at the parse, before normalizeUrl.
      await expect(
        repository.save({ ...input, url: "ftp://example.com/file" }),
      ).rejects.toBeInstanceOf(ZodError);
      expect(fetch).not.toHaveBeenCalled();
    });

    it.each([
      ["space full", "space_full"],
      ["space not found", "space_not_found"],
      // save_item never raises these; if it did, they aren't about an item the
      // caller named, so they carry no id.
      ["item not found", "server_error"],
      ["restore not allowed", "server_error"],
    ])("reports %s as %s", async (message, code) => {
      const { repository } = clientReplying(raised(message));
      await expect(repository.save(input)).rejects.toMatchObject({ code });
    });
  });

  describe("lifecycle", () => {
    it.each([
      ["release", "release_item", {}],
      ["finish", "finish_item", {}],
      ["setBack", "set_item_back", {}],
    ] as const)(
      "%s calls %s, then reads the item back",
      async (method, fn, args) => {
        const { repository, fetch } = clientReplying([
          () => json({}),
          () => json([row()]),
        ]);
        await expect(repository[method](ITEM_ID)).resolves.toMatchObject({
          id: ITEM_ID,
        });
        const [change, read] = calls(fetch);
        expect(change?.url).toContain(`/rest/v1/rpc/${fn}`);
        expect(change?.body).toEqual({ target_item_id: ITEM_ID, ...args });
        expect(read?.url).toContain("/rest/v1/rpc/list_items");
        expect(read?.body).toMatchObject({ target_item_id: ITEM_ID });
      },
    );

    it("sends where the member stopped", async () => {
      const { repository, fetch } = clientReplying([
        () => json({}),
        () => json([row({ status: "in_progress", stop_point: "At 2:10" })]),
      ]);
      await repository.markUnfinished(ITEM_ID, " At 2:10 ");
      expect(calls(fetch)[0]?.body).toEqual({
        target_item_id: ITEM_ID,
        stopped_at: "At 2:10",
      });
    });

    it("rejects a stop over 500 characters before calling the database", async () => {
      const { repository, fetch } = clientReplying(() => json({}));
      await expect(
        repository.markUnfinished(ITEM_ID, "a".repeat(501)),
      ).rejects.toBeInstanceOf(ZodError);
      expect(fetch).not.toHaveBeenCalled();
    });

    it.each([
      [undefined, null],
      [7, 7],
    ] as const)("restores with %s days", async (days, sent) => {
      const { repository, fetch } = clientReplying([
        () => json({}),
        () => json([row()]),
      ]);
      await repository.restore(ITEM_ID, days);
      expect(calls(fetch)[0]?.body).toEqual({
        target_item_id: ITEM_ID,
        restore_days: sent,
      });
    });

    it.each([
      ["item not found", ItemNotFoundError],
      ["restore not allowed", RestoreNotAllowedError],
    ])("turns %s into its error", async (message, type) => {
      const { repository } = clientReplying(raised(message));
      await expect(repository.restore(ITEM_ID, 7)).rejects.toBeInstanceOf(type);
    });

    it.each([
      ["shelf full", "shelf_full"],
      ["space full", "space_full"],
      ["space deleted", "space_deleted"],
    ])("reports %s as %s", async (message, code) => {
      const { repository } = clientReplying(raised(message));
      await expect(repository.restore(ITEM_ID)).rejects.toMatchObject({
        code,
      });
    });

    it("renames through rename_item with the trimmed title", async () => {
      const { repository, fetch } = clientReplying([
        () => json({}),
        () => json([row({ title: "Oak chair" })]),
      ]);
      await expect(
        repository.rename(ITEM_ID, "  Oak chair "),
      ).resolves.toMatchObject({ id: ITEM_ID, title: "Oak chair" });
      const [change] = calls(fetch);
      expect(change?.url).toContain("/rest/v1/rpc/rename_item");
      expect(change?.body).toEqual({
        target_item_id: ITEM_ID,
        new_title: "Oak chair",
      });
    });

    it.each(["  ", "a".repeat(501)])(
      "rejects the title %j before calling the database",
      async (title) => {
        const { repository, fetch } = clientReplying(() => json({}));
        await expect(repository.rename(ITEM_ID, title)).rejects.toBeInstanceOf(
          ZodError,
        );
        expect(fetch).not.toHaveBeenCalled();
      },
    );

    it("reports a member who may not rename the item as not allowed", async () => {
      const { repository } = clientReplying(raised("rename not allowed"));
      await expect(
        repository.rename(ITEM_ID, "Mine now"),
      ).rejects.toMatchObject({
        code: "rename_not_allowed",
        message:
          "Only the person who added this item or the space owner can rename it.",
      });
    });

    it("reports anything else as a server error without its details", async () => {
      const { repository } = clientReplying(raised("secret internals"));
      await expect(repository.release(ITEM_ID)).rejects.toMatchObject({
        code: "server_error",
        message: "Something went wrong. Try again.",
      });
    });

    it("treats an item the read-back can't find as not found", async () => {
      const { repository } = clientReplying([() => json({}), () => json([])]);
      await expect(repository.release(ITEM_ID)).rejects.toBeInstanceOf(
        ItemNotFoundError,
      );
    });

    it("treats an id that isn't one as not found, without asking", async () => {
      const { repository, fetch } = clientReplying(() => json({}));
      await expect(repository.release("nope")).rejects.toBeInstanceOf(
        ItemNotFoundError,
      );
      expect(fetch).not.toHaveBeenCalled();
    });
  });
});

// Runs against local Supabase as the seeded user alice. Opt in with
// SUPABASE_TEST_URL and SUPABASE_TEST_ANON_KEY.
const testUrl = import.meta.env.SUPABASE_TEST_URL;
const testKey = import.meta.env.SUPABASE_TEST_ANON_KEY;
const ALICES_ANIMALS = "5eed0000-0000-0000-0001-000000000001";
const ALICES_OTTERS = "5eed0000-0000-0000-0002-000000000001";
const FURNITURE = "5eed0000-0000-0000-0001-000000000003";
// bob saved the shelves into Furniture; alice has no row for them until she
// acts on them.
const BOBS_SHELVES = "5eed0000-0000-0000-0002-000000000004";
const ALICES_CHAIR = "5eed0000-0000-0000-0002-000000000003";

async function signInAsAlice() {
  const client = createClient(testUrl ?? "", testKey ?? "", {
    auth: { persistSession: false },
  });
  const { error } = await client.auth.signInWithPassword({
    email: "alice@example.com",
    password: "password123",
  });
  if (error) throw new Error("Could not sign in as the seeded user");
  return createSupabaseItemsRepository(client);
}

describe.skipIf(!testUrl || !testKey)("against local Supabase", () => {
  describeItemsRepositoryContract("supabase", async () => ({
    repository: await signInAsAlice(),
    spaceId: ALICES_ANIMALS,
    itemId: ALICES_OTTERS,
  }));

  it("lists an item another member saved to a shared space, and acts on it", async () => {
    const repository = await signInAsAlice();
    const listed = await repository.list();
    expect(listed.find((i) => i.id === BOBS_SHELVES)).toMatchObject({
      spaceId: FURNITURE,
      status: "waiting",
      addedBy: { name: "Bob" },
    });
    // alice's own item in the same space doesn't name her (SHR-2, #148).
    expect(listed.find((i) => i.id === ALICES_CHAIR)).not.toHaveProperty(
      "addedBy",
    );

    // Restoring puts it back, so the seeded state holds for the next run.
    await expect(repository.release(BOBS_SHELVES)).resolves.toMatchObject({
      status: "let-go",
    });
    await expect(repository.restore(BOBS_SHELVES)).resolves.toMatchObject({
      status: "waiting",
    });
  });

  it("lets the owner of a shared space rename an item another member saved", async () => {
    const repository = await signInAsAlice();
    try {
      await expect(
        repository.rename(BOBS_SHELVES, "Wall shelves"),
      ).resolves.toMatchObject({
        title: "Wall shelves",
        addedBy: { name: "Bob" },
      });
    } finally {
      // Puts the seeded title back for the next run.
      await repository.rename(BOBS_SHELVES, "Floating shelves");
    }
  });
});
