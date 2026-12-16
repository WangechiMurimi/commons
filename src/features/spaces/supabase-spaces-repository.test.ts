// @vitest-environment node
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ZodError, z } from "zod";
import { describeSpacesRepositoryContract } from "./spaces-repository.contract";
import { SpaceNotFoundError, SpacesServerError } from "./spaces-repository";
import { createSupabaseSpacesRepository } from "./supabase-spaces-repository";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const SPACE_ID = "a0000000-0000-4000-8000-000000000001";
const STORAGE_KEY = "commons-test-auth";

const row = {
  id: SPACE_ID,
  name: "Design",
  kind: "personal",
  colour: "sage",
  created_at: "2026-12-13T09:30:00.123456+00:00",
};

const space = {
  id: SPACE_ID,
  name: "Design",
  colour: "sage",
  createdAt: "2026-12-13T09:30:00.123Z",
  shared: false,
  role: "owner",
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

describe("createSupabaseSpacesRepository", () => {
  it("lists the caller's spaces that aren't deleted, oldest first, with their role", async () => {
    const { client, fetch } = clientReplying(() =>
      json([
        { ...row, space_members: [{ role: "owner" }] },
        {
          ...row,
          id: "f0000000-0000-4000-8000-000000000001",
          name: "Furniture",
          kind: "shared",
          space_members: [{ role: "member" }],
        },
      ]),
    );
    await expect(
      createSupabaseSpacesRepository(client).list(),
    ).resolves.toEqual([
      space,
      {
        ...space,
        id: "f0000000-0000-4000-8000-000000000001",
        name: "Furniture",
        shared: true,
        role: "member",
      },
    ]);
    const { url } = request(fetch);
    expect(url).toContain("/rest/v1/spaces");
    expect(url).toContain("space_members!inner(role)");
    expect(url).toContain(`space_members.user_id=eq.${USER_ID}`);
    expect(url).toContain("deleted_at=is.null");
    expect(url).toContain("order=created_at.asc,id.asc");
  });

  it("creates a personal space through create_space", async () => {
    const { client, fetch } = clientReplying(() => json(row));
    await expect(
      createSupabaseSpacesRepository(client).create({
        name: " Design ",
        colour: "sage",
      }),
    ).resolves.toEqual(space);
    const { url, method, body } = request(fetch);
    expect(url).toContain("/rest/v1/rpc/create_space");
    expect(method).toBe("POST");
    expect(body).toEqual({
      space_name: "Design",
      space_kind: "personal",
      space_colour: "sage",
    });
  });

  it("creates a shared space through create_space when asked", async () => {
    const { client, fetch } = clientReplying(() =>
      json({ ...row, kind: "shared" }),
    );
    await expect(
      createSupabaseSpacesRepository(client).create({
        name: "Design",
        colour: "sage",
        kind: "shared",
      }),
    ).resolves.toEqual({ ...space, shared: true });
    expect(request(fetch).body).toEqual({
      space_name: "Design",
      space_kind: "shared",
      space_colour: "sage",
    });
  });

  it("renames by updating only the name of a space that isn't deleted", async () => {
    const { client, fetch } = clientReplying(() =>
      json([{ ...row, name: "Visual design" }]),
    );
    await expect(
      createSupabaseSpacesRepository(client).rename(
        SPACE_ID,
        " Visual design ",
      ),
    ).resolves.toEqual({ ...space, name: "Visual design" });
    const { url, method, body } = request(fetch);
    expect(method).toBe("PATCH");
    expect(url).toContain(`id=eq.${SPACE_ID}`);
    expect(url).toContain("deleted_at=is.null");
    expect(body).toEqual({ name: "Visual design" });
  });

  it("treats no renamed row as a missing space", async () => {
    const { client } = clientReplying(() => json([]));
    await expect(
      createSupabaseSpacesRepository(client).rename(SPACE_ID, "Design"),
    ).rejects.toBeInstanceOf(SpaceNotFoundError);
  });

  it("deletes through delete_space so the server sets the time", async () => {
    const { client, fetch } = clientReplying(
      () => new Response(null, { status: 204 }),
    );
    await createSupabaseSpacesRepository(client).remove(SPACE_ID);
    const { url, body } = request(fetch);
    expect(url).toContain("/rest/v1/rpc/delete_space");
    expect(body).toEqual({ target_space_id: SPACE_ID });
  });

  it("reports delete_space's not-found error as a missing space", async () => {
    const { client } = clientReplying(() =>
      json({ code: "P0001", message: "space not found" }, 400),
    );
    await expect(
      createSupabaseSpacesRepository(client).remove(SPACE_ID),
    ).rejects.toBeInstanceOf(SpaceNotFoundError);
  });

  it.each([
    [
      "rename",
      (repo: ReturnType<typeof createSupabaseSpacesRepository>) =>
        repo.rename("not-an-id", "Design"),
    ],
    [
      "remove",
      (repo: ReturnType<typeof createSupabaseSpacesRepository>) =>
        repo.remove("not-an-id"),
    ],
  ])(
    "treats a malformed id as missing on %s without a request",
    async (_, run) => {
      const { client, fetch } = clientReplying(() => json([]));
      await expect(
        run(createSupabaseSpacesRepository(client)),
      ).rejects.toBeInstanceOf(SpaceNotFoundError);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("validates before calling the database", async () => {
    const { client, fetch } = clientReplying(() => json(row));
    const repo = createSupabaseSpacesRepository(client);
    await expect(
      repo.create({ name: " ", colour: "sage" }),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(repo.rename(SPACE_ID, "a".repeat(61))).rejects.toBeInstanceOf(
      ZodError,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["a database error", () => json({ code: "XX000", message: "boom" }, 500)],
    ["an unexpected row", () => json([{ id: 1 }])],
  ])("reports %s as a server error without its details", async (_, reply) => {
    const { client } = clientReplying(reply);
    const list = createSupabaseSpacesRepository(client).list();
    await expect(list).rejects.toBeInstanceOf(SpacesServerError);
    await expect(list).rejects.toThrow(
      "Couldn't reach your spaces. Try again.",
    );
  });

  it("refuses to list without a signed-in user", async () => {
    const { client, fetch } = clientReplying(() => json([]), false);
    await expect(
      createSupabaseSpacesRepository(client).list(),
    ).rejects.toBeInstanceOf(SpacesServerError);
    expect(fetch).not.toHaveBeenCalled();
  });
});

// Runs against local Supabase. Each test signs up a new user, so the contract
// starts from no spaces and runs leave the seed data alone. Needs email
// confirmation off, as it is in supabase/config.toml. Opt in with
// SUPABASE_TEST_URL and SUPABASE_TEST_ANON_KEY.
const testUrl = import.meta.env.SUPABASE_TEST_URL;
const testKey = import.meta.env.SUPABASE_TEST_ANON_KEY;

async function newSignedInClient(): Promise<SupabaseClient> {
  const client = createClient(testUrl ?? "", testKey ?? "", {
    auth: { persistSession: false },
  });
  const { data, error } = await client.auth.signUp({
    email: `spaces-${crypto.randomUUID()}@commons.test`,
    password: "correct-horse-battery",
  });
  if (error || !data.session) throw new Error("Could not sign up a test user");
  return client;
}

describe.skipIf(!testUrl || !testKey)("against local Supabase", () => {
  describeSpacesRepositoryContract("supabase", async () =>
    createSupabaseSpacesRepository(await newSignedInClient()),
  );

  describe("shared spaces", () => {
    async function sharedSpaceWithMember() {
      const ownerClient = await newSignedInClient();
      const memberClient = await newSignedInClient();
      const { data: created, error: createError } = await ownerClient.rpc(
        "create_space",
        {
          space_name: "Furniture",
          space_kind: "shared",
          space_colour: "mist",
        },
      );
      if (createError) throw createError;
      const spaceId = z.object({ id: z.guid() }).parse(created).id;
      const { data: invite, error: inviteError } = await ownerClient
        .rpc("create_invite", { target_space_id: spaceId })
        .single();
      if (inviteError) throw inviteError;
      const { error: acceptError } = await memberClient.rpc("accept_invite", {
        invite_token: z.object({ token: z.string() }).parse(invite).token,
      });
      if (acceptError) throw acceptError;
      return {
        spaceId,
        owner: createSupabaseSpacesRepository(ownerClient),
        member: createSupabaseSpacesRepository(memberClient),
      };
    }

    it("lists a shared space for a member with their role", async () => {
      const { spaceId, member } = await sharedSpaceWithMember();
      expect(await member.list()).toEqual([
        expect.objectContaining({ id: spaceId, shared: true, role: "member" }),
      ]);
    });

    it("lets only the owner rename or delete it", async () => {
      const { spaceId, owner, member } = await sharedSpaceWithMember();
      await expect(member.rename(spaceId, "Mine")).rejects.toBeInstanceOf(
        SpaceNotFoundError,
      );
      await expect(member.remove(spaceId)).rejects.toBeInstanceOf(
        SpaceNotFoundError,
      );
      expect((await member.list())[0]?.name).toBe("Furniture");

      await owner.remove(spaceId);
      expect(await member.list()).toEqual([]);
    });
  });
});
