// @vitest-environment node
import { createClient } from "@supabase/supabase-js";
import type { Session } from "@supabase/supabase-js";
import { z } from "zod";
import {
  AlreadyMemberError,
  InvalidInviteError,
  InviteNotRevocableError,
  SharingNotAllowedError,
  SharingServerError,
} from "./sharing-repository";
import { describeSharingRepositoryContract } from "./sharing-repository.contract";
import { createSupabaseSharingRepository } from "./supabase-sharing-repository";

const USER_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_ID = "22222222-2222-2222-2222-222222222222";
const SPACE_ID = "f0000000-0000-0000-0000-000000000001";
const INVITE_ID = "c0000000-0000-0000-0000-000000000001";
const TOKEN = "abcdefghijklmnopqrstuvwxyz0123456789-_AB";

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
  return { repository: createSupabaseSharingRepository(client), fetch };
}

function json(body: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

/** How PostgREST reports an exception raised in a database function. */
const raised =
  (code: string, message: string, details: string | null = null) =>
  () =>
    json({ code, message, details, hint: null }, 400);

/** A DELETE answered with how many rows went, as Prefer: count=exact asks. */
const deleted = (count: number) => () =>
  new Response(null, {
    status: 204,
    headers: { "content-range": `*/${count}` },
  });

const calls = (fetch: ReturnType<typeof clientReplying>["fetch"]) =>
  fetch.mock.calls.map(([url, init]) => ({
    url: decodeURIComponent(String(url)),
    method: init?.method,
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  }));

describe("createSupabaseSharingRepository", () => {
  describe("createInvite", () => {
    it("makes an invite through create_invite", async () => {
      const { repository, fetch } = clientReplying(() =>
        json([
          {
            invite_id: INVITE_ID,
            token: TOKEN,
            expires_at: "2026-12-22T12:00:00.123456+00:00",
          },
        ]),
      );
      await expect(repository.createInvite(SPACE_ID)).resolves.toEqual({
        inviteId: INVITE_ID,
        token: TOKEN,
        expiresAt: "2026-12-22T12:00:00.123Z",
      });
      expect(calls(fetch)).toEqual([
        {
          url: expect.stringContaining("/rest/v1/rpc/create_invite"),
          method: "POST",
          body: { target_space_id: SPACE_ID },
        },
      ]);
    });

    it("refuses by the error code, for a personal space or a non-owner", async () => {
      const { repository } = clientReplying(
        raised("42501", "only the owner of a shared space can invite"),
      );
      await expect(repository.createInvite(SPACE_ID)).rejects.toBeInstanceOf(
        SharingNotAllowedError,
      );
    });

    it("refuses a malformed space id without a request", async () => {
      const { repository, fetch } = clientReplying(() => json([]));
      await expect(repository.createInvite("nope")).rejects.toBeInstanceOf(
        SharingNotAllowedError,
      );
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("hasInvited", () => {
    it("reads at most one of the space's invite rows", async () => {
      const { repository, fetch } = clientReplying(() =>
        json([{ id: INVITE_ID }]),
      );
      await expect(repository.hasInvited(SPACE_ID)).resolves.toBe(true);
      const [call] = calls(fetch);
      expect(call?.method).toBe("GET");
      expect(call?.url).toContain("/rest/v1/space_invites?");
      expect(call?.url).toContain(`space_id=eq.${SPACE_ID}`);
      expect(call?.url).toContain("limit=1");
    });

    it("is false when RLS shows no rows, as for a member, an outsider or an unknown space", async () => {
      const { repository } = clientReplying(() => json([]));
      await expect(repository.hasInvited(SPACE_ID)).resolves.toBe(false);
    });

    it("is false for a malformed id without a request", async () => {
      const { repository, fetch } = clientReplying(() => json([]));
      await expect(repository.hasInvited("nope")).resolves.toBe(false);
      expect(fetch).not.toHaveBeenCalled();
    });

    it("reports a database error rather than guessing", async () => {
      const { repository } = clientReplying(() =>
        json({ code: "XX000", message: "boom" }, 500),
      );
      await expect(repository.hasInvited(SPACE_ID)).rejects.toBeInstanceOf(
        SharingServerError,
      );
    });
  });

  describe("previewInvite", () => {
    it("names the space and owner through preview_invite", async () => {
      const { repository, fetch } = clientReplying(() =>
        json([{ space_name: "Furniture", owner_name: "" }]),
      );
      await expect(repository.previewInvite(` ${TOKEN} `)).resolves.toEqual({
        spaceName: "Furniture",
        ownerName: "",
      });
      expect(calls(fetch)[0]).toMatchObject({
        url: expect.stringContaining("/rest/v1/rpc/preview_invite"),
        body: { invite_token: TOKEN },
      });
    });

    it.each([
      [
        "the database's invalid-invite error",
        raised("P0001", "invalid invite"),
      ],
      ["no row", () => json([])],
    ])("reports %s as an invalid link", async (_, reply) => {
      const { repository } = clientReplying(reply);
      await expect(repository.previewInvite(TOKEN)).rejects.toBeInstanceOf(
        InvalidInviteError,
      );
    });

    it("reports a blank link as invalid without a request", async () => {
      const { repository, fetch } = clientReplying(() => json([]));
      await expect(repository.previewInvite("  ")).rejects.toBeInstanceOf(
        InvalidInviteError,
      );
      expect(fetch).not.toHaveBeenCalled();
    });

    it("keeps another plpgsql error from passing as an invalid link", async () => {
      const { repository } = clientReplying(raised("P0001", "something else"));
      await expect(repository.previewInvite(TOKEN)).rejects.toBeInstanceOf(
        SharingServerError,
      );
    });
  });

  describe("acceptInvite", () => {
    it("joins through accept_invite and resolves the space id", async () => {
      const { repository, fetch } = clientReplying(() => json(SPACE_ID));
      await expect(repository.acceptInvite(TOKEN)).resolves.toBe(SPACE_ID);
      expect(calls(fetch)[0]).toMatchObject({
        url: expect.stringContaining("/rest/v1/rpc/accept_invite"),
        body: { invite_token: TOKEN },
      });
    });

    it("tells an existing member which space, from the error's detail", async () => {
      const { repository } = clientReplying(
        raised("23505", "already a member", SPACE_ID),
      );
      const accepted = repository.acceptInvite(TOKEN);
      await expect(accepted).rejects.toBeInstanceOf(AlreadyMemberError);
      await expect(accepted).rejects.toMatchObject({ spaceId: SPACE_ID });
    });

    it("reports a unique violation without a space id as a server error", async () => {
      const { repository } = clientReplying(
        raised("23505", "duplicate key", "Key (space_id, user_id) exists."),
      );
      await expect(repository.acceptInvite(TOKEN)).rejects.toBeInstanceOf(
        SharingServerError,
      );
    });

    it("reports an invalid link", async () => {
      const { repository } = clientReplying(raised("P0001", "invalid invite"));
      await expect(repository.acceptInvite(TOKEN)).rejects.toBeInstanceOf(
        InvalidInviteError,
      );
    });
  });

  describe("revokeInvite", () => {
    it("revokes through revoke_invite", async () => {
      const { repository, fetch } = clientReplying(
        () => new Response(null, { status: 204 }),
      );
      await repository.revokeInvite(INVITE_ID);
      expect(calls(fetch)[0]).toMatchObject({
        url: expect.stringContaining("/rest/v1/rpc/revoke_invite"),
        body: { target_invite_id: INVITE_ID },
      });
    });

    it("maps no_data_found to a link that can't be revoked", async () => {
      const { repository } = clientReplying(
        raised("P0002", "invite cannot be revoked"),
      );
      await expect(repository.revokeInvite(INVITE_ID)).rejects.toBeInstanceOf(
        InviteNotRevocableError,
      );
    });

    it("refuses a malformed id without a request", async () => {
      const { repository, fetch } = clientReplying(() => json([]));
      await expect(repository.revokeInvite("nope")).rejects.toBeInstanceOf(
        InviteNotRevocableError,
      );
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("listMembers", () => {
    it("reads members in joining order, then only their display names", async () => {
      const { repository, fetch } = clientReplying([
        () =>
          json([
            {
              user_id: USER_ID,
              role: "owner",
              joined_at: "2026-12-01T09:00:00.123456+00:00",
              last_opened_at: "2026-12-14T09:00:00+00:00",
            },
            {
              user_id: OTHER_ID,
              role: "member",
              joined_at: "2026-12-02T09:00:00+00:00",
              last_opened_at: null,
            },
          ]),
        () => json([{ id: USER_ID, display_name: "Wanjiru" }]),
      ]);
      await expect(repository.listMembers(SPACE_ID)).resolves.toEqual([
        {
          userId: USER_ID,
          name: "Wanjiru",
          role: "owner",
          joinedAt: "2026-12-01T09:00:00.123Z",
          lastOpenedAt: "2026-12-14T09:00:00.000Z",
        },
        // No readable profile: an empty name, as for a profile without one.
        {
          userId: OTHER_ID,
          name: "",
          role: "member",
          joinedAt: "2026-12-02T09:00:00.000Z",
          lastOpenedAt: null,
        },
      ]);
      const [members, profiles] = calls(fetch);
      expect(members?.url).toContain("/rest/v1/space_members");
      expect(members?.url).toContain(`space_id=eq.${SPACE_ID}`);
      expect(members?.url).toContain("order=joined_at.asc,user_id.asc");
      expect(profiles?.url).toContain("/rest/v1/profiles");
      expect(profiles?.url).toContain("select=id,display_name");
      expect(profiles?.url).toContain(`id=in.(${USER_ID},${OTHER_ID})`);
    });

    it("asks for no names when RLS shows no members", async () => {
      const { repository, fetch } = clientReplying(() => json([]));
      await expect(repository.listMembers(SPACE_ID)).resolves.toEqual([]);
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("lists nothing for a malformed id without a request", async () => {
      const { repository, fetch } = clientReplying(() => json([]));
      await expect(repository.listMembers("nope")).resolves.toEqual([]);
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("removeMember", () => {
    it("deletes the member's row and checks one went", async () => {
      const { repository, fetch } = clientReplying(deleted(1));
      await repository.removeMember(SPACE_ID, OTHER_ID);
      const [call] = calls(fetch);
      expect(call?.method).toBe("DELETE");
      expect(call?.url).toContain(`space_id=eq.${SPACE_ID}`);
      expect(call?.url).toContain(`user_id=eq.${OTHER_ID}`);
      expect(call?.url).not.toContain("role=");
      const init = fetch.mock.calls[0]?.[1];
      expect(new Headers(init?.headers).get("prefer")).toContain("count=exact");
    });

    it("refuses when RLS removes nothing", async () => {
      const { repository } = clientReplying(deleted(0));
      await expect(
        repository.removeMember(SPACE_ID, OTHER_ID),
      ).rejects.toBeInstanceOf(SharingNotAllowedError);
    });

    it("removes the caller only if they own the space, since that is leaving", async () => {
      const { repository, fetch } = clientReplying(deleted(0));
      await expect(
        repository.removeMember(SPACE_ID, USER_ID),
      ).rejects.toBeInstanceOf(SharingNotAllowedError);
      expect(calls(fetch)[0]?.url).toContain("role=eq.owner");
    });
  });

  describe("leaveSpace", () => {
    it("deletes the caller's own row", async () => {
      const { repository, fetch } = clientReplying(deleted(1));
      await repository.leaveSpace(SPACE_ID);
      const [call] = calls(fetch);
      expect(call?.method).toBe("DELETE");
      expect(call?.url).toContain(`user_id=eq.${USER_ID}`);
    });

    it("refuses when RLS removes nothing, as for a personal space", async () => {
      const { repository } = clientReplying(deleted(0));
      await expect(repository.leaveSpace(SPACE_ID)).rejects.toBeInstanceOf(
        SharingNotAllowedError,
      );
    });
  });

  describe("markOpened", () => {
    it.each([
      [null, null],
      ["2026-12-14T09:00:00.5+00:00", "2026-12-14T09:00:00.500Z"],
    ])(
      "records the visit through mark_space_opened (earlier visit %s)",
      async (reply, previousOpenedAt) => {
        const { repository, fetch } = clientReplying(() => json(reply));
        await expect(repository.markOpened(SPACE_ID)).resolves.toEqual({
          previousOpenedAt,
        });
        expect(calls(fetch)[0]).toMatchObject({
          url: expect.stringContaining("/rest/v1/rpc/mark_space_opened"),
          body: { target_space_id: SPACE_ID },
        });
      },
    );

    it("refuses a non-member by the error code", async () => {
      const { repository } = clientReplying(raised("42501", "not a member"));
      await expect(repository.markOpened(SPACE_ID)).rejects.toBeInstanceOf(
        SharingNotAllowedError,
      );
    });
  });

  it.each([
    ["a database error", () => json({ code: "XX000", message: "boom" }, 500)],
    ["an unexpected answer", () => json([{ id: 1 }])],
  ])("reports %s as a server error without its details", async (_, reply) => {
    const { repository } = clientReplying(reply);
    const listed = repository.listMembers(SPACE_ID);
    await expect(listed).rejects.toBeInstanceOf(SharingServerError);
    await expect(listed).rejects.toThrow(
      "Couldn't reach this space. Try again.",
    );
  });

  it("asks nothing of the database without a signed-in user", async () => {
    const { repository, fetch } = clientReplying(() => json([]), null);
    await expect(repository.listMembers(SPACE_ID)).rejects.toBeInstanceOf(
      SharingServerError,
    );
    await expect(repository.leaveSpace(SPACE_ID)).rejects.toBeInstanceOf(
      SharingServerError,
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});

// Runs against local Supabase. Each fixture signs up new users, so runs leave
// the seed data alone. Needs email confirmation off, as in supabase/config.toml.
// Opt in with SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY and, to backdate
// invites, SUPABASE_TEST_SERVICE_ROLE_KEY.
const testUrl = import.meta.env.SUPABASE_TEST_URL;
const testKey = import.meta.env.SUPABASE_TEST_ANON_KEY;
const testServiceKey = import.meta.env.SUPABASE_TEST_SERVICE_ROLE_KEY;

function freshClient(key: string) {
  return createClient(testUrl ?? "", key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signUp(name: string) {
  const client = freshClient(testKey ?? "");
  const { data, error } = await client.auth.signUp({
    email: `sharing-${crypto.randomUUID()}@commons.test`,
    password: "correct-horse-battery",
    // No display_name leaves the profile's name empty.
    options: name ? { data: { display_name: name } } : {},
  });
  const id = data.user?.id;
  if (error || !data.session || !id) {
    throw new Error("Could not sign up a test user");
  }
  return {
    client,
    person: { id, name },
    repository: createSupabaseSharingRepository(client),
  };
}

async function createSpace(
  client: ReturnType<typeof freshClient>,
  name: string,
  kind: "personal" | "shared",
) {
  const { data, error } = await client.rpc("create_space", {
    space_name: name,
    space_kind: kind,
    space_colour: "sage",
  });
  if (error) throw error;
  return z.object({ id: z.guid() }).parse(data).id;
}

describe.skipIf(!testUrl || !testKey || !testServiceKey)(
  "against local Supabase",
  () => {
    describeSharingRepositoryContract("supabase", async () => {
      const [owner, member, outsider, unnamed] = await Promise.all([
        signUp("Wanjiru"),
        signUp("Kamau"),
        signUp("Achieng"),
        signUp(""),
      ]);
      const sharedSpaceId = await createSpace(
        owner.client,
        "Our travels",
        "shared",
      );
      const unnamedSpaceId = await createSpace(
        unnamed.client,
        "Quiet corner",
        "shared",
      );
      return {
        owner: owner.repository,
        member: member.repository,
        outsider: outsider.repository,
        people: {
          owner: owner.person,
          member: member.person,
          outsider: outsider.person,
        },
        sharedSpaceId,
        personalSpaceId: await createSpace(owner.client, "Design", "personal"),
        unnamed: {
          repository: unnamed.repository,
          person: unnamed.person,
          sharedSpaceId: unnamedSpaceId,
        },
        // The database's clock can't move, so every invite to the fixture's
        // spaces expires instead. Only the service role may change invites.
        async advanceDays() {
          const { error } = await freshClient(testServiceKey ?? "")
            .from("space_invites")
            .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
            .in("space_id", [sharedSpaceId, unnamedSpaceId]);
          if (error) throw error;
        },
      };
    });
  },
);
