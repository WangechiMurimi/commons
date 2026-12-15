// @vitest-environment node
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ZodError } from "zod";
import { describeProfileRepositoryContract } from "./profile-repository.contract";
import { ProfileServerError } from "./profile-repository";
import { createSupabaseProfileRepository } from "./supabase-profile-repository";

const USER_ID = "11111111-1111-4111-8111-111111111111";

const SESSION = {
  access_token: "user-jwt",
  refresh_token: "refresh",
  expires_in: 3600,
  token_type: "bearer" as const,
  user: {
    id: USER_ID,
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-12-01T00:00:00Z",
  },
};

type Reply = () => Response;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function repositoryAnswering(
  replies: Reply[],
  { signedIn = true }: { signedIn?: boolean } = {},
) {
  const queue = [...replies];
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    const next = queue.shift();
    if (!next) throw new Error("no reply queued");
    return next();
  });
  const client = createClient("http://supabase.test", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch },
  });
  const getSession = vi.spyOn(client.auth, "getSession");
  if (signedIn) {
    getSession.mockResolvedValue({ data: { session: SESSION }, error: null });
  } else {
    getSession.mockResolvedValue({ data: { session: null }, error: null });
  }
  return { repository: createSupabaseProfileRepository(client), fetch };
}

const requestOf = (fetch: ReturnType<typeof vi.fn>, call = 0) => {
  const args = fetch.mock.calls[call];
  if (!args) throw new Error(`no request ${call}`);
  const [input, init] = args as [RequestInfo | URL, RequestInit | undefined];
  return {
    url: decodeURIComponent(String(input)),
    method: init?.method,
    body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
  };
};

describe("createSupabaseProfileRepository", () => {
  describe("get", () => {
    it("reads the signed-in user's own row, not a co-member's", async () => {
      const { repository, fetch } = repositoryAnswering([
        () => json([{ display_name: "Amani" }]),
      ]);
      await expect(repository.get()).resolves.toEqual({ name: "Amani" });
      const request = requestOf(fetch);
      expect(request.url).toContain("/rest/v1/profiles");
      expect(request.url).toContain(`id=eq.${USER_ID}`);
      expect(request.url).toContain("select=display_name");
    });

    it("reads an empty name as an empty name", async () => {
      const { repository } = repositoryAnswering([
        () => json([{ display_name: "" }]),
      ]);
      await expect(repository.get()).resolves.toEqual({ name: "" });
    });

    it.each([
      ["no row comes back", () => json([])],
      ["the row is malformed", () => json([{ display_name: 7 }])],
      ["the server fails", () => json({ message: "boom" }, 500)],
    ])("throws ProfileServerError when %s", async (_, reply) => {
      const { repository } = repositoryAnswering([reply]);
      await expect(repository.get()).rejects.toBeInstanceOf(ProfileServerError);
    });

    it("throws ProfileServerError without asking when signed out", async () => {
      const { repository, fetch } = repositoryAnswering([], {
        signedIn: false,
      });
      await expect(repository.get()).rejects.toBeInstanceOf(ProfileServerError);
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("updateName", () => {
    it("writes only display_name on the user's own row, trimmed", async () => {
      const { repository, fetch } = repositoryAnswering([
        () => json([{ display_name: "Amani" }]),
      ]);
      await expect(repository.updateName("  Amani ")).resolves.toEqual({
        name: "Amani",
      });
      const request = requestOf(fetch);
      expect(request.method).toBe("PATCH");
      expect(request.url).toContain(`id=eq.${USER_ID}`);
      expect(request.body).toEqual({ display_name: "Amani" });
    });

    it("rejects an invalid name before asking", async () => {
      const { repository, fetch } = repositoryAnswering([]);
      await expect(repository.updateName(" ")).rejects.toBeInstanceOf(ZodError);
      expect(fetch).not.toHaveBeenCalled();
    });

    it.each([
      ["no row was updated", () => json([])],
      ["the server fails", () => json({ message: "boom" }, 500)],
    ])("throws ProfileServerError when %s", async (_, reply) => {
      const { repository } = repositoryAnswering([reply]);
      await expect(repository.updateName("Amani")).rejects.toBeInstanceOf(
        ProfileServerError,
      );
    });
  });
});

const testUrl = import.meta.env.SUPABASE_TEST_URL;
const testKey = import.meta.env.SUPABASE_TEST_ANON_KEY;

async function newSignedInClient(): Promise<SupabaseClient> {
  const client = createClient(testUrl ?? "", testKey ?? "", {
    auth: { persistSession: false },
  });
  const { data, error } = await client.auth.signUp({
    email: `profile-${crypto.randomUUID()}@commons.test`,
    password: "correct-horse-battery",
  });
  if (error || !data.session) throw new Error("Could not sign up a test user");
  return client;
}

describe.skipIf(!testUrl || !testKey)("against local Supabase", () => {
  describeProfileRepositoryContract("supabase", async () =>
    createSupabaseProfileRepository(await newSignedInClient()),
  );
});
