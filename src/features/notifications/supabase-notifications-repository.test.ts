import { AuthError, createClient } from "@supabase/supabase-js";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { ZodError } from "zod";
import { DEFAULT_NOTIFICATION_PREFS } from "./notification-schema";
import { describeNotificationsRepositoryContract } from "./notifications-repository.contract";
import { createSupabaseNotificationsRepository } from "./supabase-notifications-repository";

const USER_ID = "11111111-1111-1111-1111-111111111111";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** A profiles row as PostgREST returns it, limited to the columns we select. */
function row(extra: Record<string, unknown> = {}) {
  return {
    notify_expiring: true,
    notify_shelf: false,
    notify_let_go: false,
    ...extra,
  };
}

function repositoryAnswering(
  replies: Array<() => Response>,
  opts: { signedIn?: boolean } = {},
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
  const session =
    opts.signedIn === false
      ? null
      : ({ user: { id: USER_ID } } as unknown as Session);
  vi.spyOn(client.auth, "getSession").mockResolvedValue(
    session
      ? { data: { session }, error: null }
      : { data: { session: null }, error: null },
  );
  return {
    repository: createSupabaseNotificationsRepository(client),
    fetch,
    client,
  };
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

describe("createSupabaseNotificationsRepository", () => {
  it("reads the signed-in user's three switches from their profile", async () => {
    const { repository, fetch } = repositoryAnswering([
      () => json([row({ notify_shelf: true })]),
    ]);
    await expect(repository.get()).resolves.toEqual({
      expiring: true,
      shelf: true,
      letGo: false,
    });
    const request = requestOf(fetch);
    expect(request.url).toContain("/rest/v1/profiles");
    expect(request.url).toContain("notify_expiring,notify_shelf,notify_let_go");
    expect(request.url).toContain(`id=eq.${USER_ID}`);
  });

  it("updates only the columns in the patch, for the user's own row", async () => {
    const { repository, fetch } = repositoryAnswering([
      () => json([row({ notify_let_go: true })]),
    ]);
    await expect(repository.update({ letGo: true })).resolves.toEqual({
      expiring: true,
      shelf: false,
      letGo: true,
    });
    const request = requestOf(fetch);
    expect(request.method).toBe("PATCH");
    expect(request.url).toContain(`id=eq.${USER_ID}`);
    expect(request.body).toEqual({ notify_let_go: true });
  });

  it("reads instead of writing when the patch is empty", async () => {
    const { repository, fetch } = repositoryAnswering([() => json([row()])]);
    await expect(repository.update({})).resolves.toEqual(
      DEFAULT_NOTIFICATION_PREFS,
    );
    expect(requestOf(fetch).method).toBe("GET");
  });

  it("rejects a bad patch before sending anything", async () => {
    const { repository, fetch } = repositoryAnswering([]);
    await expect(
      repository.update({ shelf: "yes" } as never),
    ).rejects.toBeInstanceOf(ZodError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a row with the wrong shape", async () => {
    const { repository } = repositoryAnswering([
      () => json([row({ notify_shelf: "yes" })]),
    ]);
    await expect(repository.get()).rejects.toBeInstanceOf(ZodError);
  });

  it("fails when the profile can't be read or written", async () => {
    const { repository } = repositoryAnswering([
      () => json([]),
      () => json([]),
    ]);
    await expect(repository.get()).rejects.toThrow(
      "Notification settings not found",
    );
    // RLS turns a denied update into zero rows and no error.
    await expect(repository.update({ shelf: true })).rejects.toThrow(
      "Notification settings not found",
    );
  });

  it("reports a failed request by its code, not its text", async () => {
    const { repository } = repositoryAnswering([
      () => json({ code: "42501", message: "secret detail" }, 403),
    ]);
    await expect(repository.get()).rejects.toThrow(
      "Notification settings request failed (42501)",
    );
  });

  it("fails when the session can't be read", async () => {
    const { repository, client } = repositoryAnswering([]);
    vi.spyOn(client.auth, "getSession").mockResolvedValue({
      data: { session: null },
      error: new AuthError("expired"),
    } as never);
    await expect(repository.get()).rejects.toThrow(
      "Could not read the session",
    );
  });

  it("refuses to run when nobody is signed in", async () => {
    const { repository, fetch } = repositoryAnswering([], { signedIn: false });
    await expect(repository.get()).rejects.toThrow("Not signed in");
    await expect(repository.update({ shelf: true })).rejects.toThrow(
      "Not signed in",
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});

// Runs against local Supabase as the seeded user alice. Opt in with
// SUPABASE_TEST_URL and SUPABASE_TEST_ANON_KEY.
const testUrl = import.meta.env.SUPABASE_TEST_URL;
const testKey = import.meta.env.SUPABASE_TEST_ANON_KEY;

async function signInAsAlice(): Promise<SupabaseClient> {
  const client = createClient(testUrl ?? "", testKey ?? "", {
    auth: { persistSession: false },
  });
  const { error } = await client.auth.signInWithPassword({
    email: "alice@example.com",
    password: "password123",
  });
  if (error) throw new Error("Could not sign in as the seeded user");
  return client;
}

describe.skipIf(!testUrl || !testKey)("against local Supabase", () => {
  describeNotificationsRepositoryContract("supabase", async () => {
    const repository = createSupabaseNotificationsRepository(
      await signInAsAlice(),
    );
    // alice's profile persists between tests, so start each from the defaults.
    await repository.update(DEFAULT_NOTIFICATION_PREFS);
    return { repository };
  });
});
