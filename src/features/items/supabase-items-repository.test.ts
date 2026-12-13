// @vitest-environment node
import { createClient } from "@supabase/supabase-js";
import type { Session } from "@supabase/supabase-js";
import { ZodError } from "zod";
import { ItemNoteError } from "./items-repository";
import { describeItemsRepositoryContract } from "./items-repository.contract";
import { createSupabaseItemsRepository } from "./supabase-items-repository";

const ITEM_ID = "c0000000-0000-0000-0000-000000000001";
const USER_ID = "11111111-1111-1111-1111-111111111111";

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

function clientReplying(
  response: () => Response,
  session: Session | null = SESSION,
) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => response());
  const client = createClient("http://supabase.test", "test-key", {
    auth: { persistSession: false },
    global: { fetch },
  });
  vi.spyOn(client.auth, "getSession").mockResolvedValue(
    session
      ? { data: { session }, error: null }
      : { data: { session: null }, error: null },
  );
  return { client, fetch };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("createSupabaseItemsRepository", () => {
  it("updates only the note on the member's row for that item", async () => {
    const { client, fetch } = clientReplying(() =>
      json([{ item_id: ITEM_ID, note: "Hi" }]),
    );
    await expect(
      createSupabaseItemsRepository(client).updateNote({
        itemId: ITEM_ID,
        note: " Hi ",
      }),
    ).resolves.toEqual({ itemId: ITEM_ID, note: "Hi" });

    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toContain("/rest/v1/member_item_state");
    expect(String(url)).toContain(`item_id=eq.${ITEM_ID}`);
    expect(String(url)).toContain(`user_id=eq.${USER_ID}`);
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual({ note: "Hi" });
  });

  it("sends null to remove the note", async () => {
    const { client, fetch } = clientReplying(() =>
      json([{ item_id: ITEM_ID, note: null }]),
    );
    await createSupabaseItemsRepository(client).updateNote({
      itemId: ITEM_ID,
      note: "",
    });
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({
      note: null,
    });
  });

  it("validates before calling the database", async () => {
    const { client, fetch } = clientReplying(() => json([]));
    await expect(
      createSupabaseItemsRepository(client).updateNote({
        itemId: ITEM_ID,
        note: "a".repeat(2001),
      }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("asks for nothing without a signed-in user", async () => {
    const { client, fetch } = clientReplying(() => json([]), null);
    await expect(
      createSupabaseItemsRepository(client).updateNote({
        itemId: ITEM_ID,
        note: "Hi",
      }),
    ).rejects.toMatchObject({ code: "item_not_found" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("treats no updated row as not found", async () => {
    const { client } = clientReplying(() => json([]));
    await expect(
      createSupabaseItemsRepository(client).updateNote({
        itemId: ITEM_ID,
        note: "Hi",
      }),
    ).rejects.toMatchObject({ code: "item_not_found" });
  });

  it.each([
    ["a database error", () => json({ code: "XX000", message: "boom" }, 500)],
    ["an unexpected row", () => json([{ id: 1 }])],
  ])("reports %s as a server error without its details", async (_, reply) => {
    const { client } = clientReplying(reply);
    const update = createSupabaseItemsRepository(client).updateNote({
      itemId: ITEM_ID,
      note: "Hi",
    });
    await expect(update).rejects.toBeInstanceOf(ItemNoteError);
    await expect(update).rejects.toMatchObject({
      code: "server_error",
      message: "Couldn't save the note. Try again.",
    });
  });
});

// Runs against local Supabase as the seeded user alice. Opt in with
// SUPABASE_TEST_URL and SUPABASE_TEST_ANON_KEY.
const testUrl = import.meta.env.SUPABASE_TEST_URL;
const testKey = import.meta.env.SUPABASE_TEST_ANON_KEY;
const ALICES_OTTERS = "5eed0000-0000-0000-0002-000000000001";
const BOBS_ITEM = "5eed0000-0000-0000-0002-000000000002";

describe.skipIf(!testUrl || !testKey)("against local Supabase", () => {
  describeItemsRepositoryContract("supabase", async () => {
    const client = createClient(testUrl ?? "", testKey ?? "", {
      auth: { persistSession: false },
    });
    const { error } = await client.auth.signInWithPassword({
      email: "alice@example.com",
      password: "password123",
    });
    if (error) throw new Error("Could not sign in as the seeded user");
    return {
      repository: createSupabaseItemsRepository(client),
      itemId: ALICES_OTTERS,
      othersItemId: BOBS_ITEM,
    };
  });
});
