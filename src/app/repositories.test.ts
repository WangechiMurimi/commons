// @vitest-environment node
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ComponentProps } from "react";
import type { AppProviders } from "./providers";
import { createAppRepositories } from "./repositories";

// Only props named `...Repository` are checked. Auth is left out: main.tsx
// builds it with createAppAuthRepository, covered by auth-repository.test.ts.
type RepositoryProp = Exclude<
  Extract<keyof ComponentProps<typeof AppProviders>, `${string}Repository`>,
  "authRepository"
>;

// A Record, so a repository prop added to AppProviders fails typecheck until it
// is listed here, and fails the test below until Supabase supplies it or it is
// marked as not backed by Supabase on purpose. "supabase" means the repository
// is wired, not that its page is shown: Feeds stay hidden behind feedsEnabled.
const REPOSITORY_SOURCES: Record<
  RepositoryProp,
  "supabase" | "in-memory" | "local"
> = {
  spacesRepository: "supabase",
  spaceNotesRepository: "supabase",
  itemsRepository: "supabase",
  sharingRepository: "supabase",
  notificationsRepository: "supabase",
  feedsRepository: "supabase",
  onboardingRepository: "local", // localStorage once a real account signs in
  profileRepository: "supabase",
};

const SESSION = {
  access_token: "user-jwt",
  refresh_token: "refresh",
  expires_in: 3600,
  token_type: "bearer" as const,
  user: {
    id: "11111111-1111-1111-1111-111111111111",
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-12-01T00:00:00Z",
  },
};

function clientAnswering(fetch: typeof globalThis.fetch): SupabaseClient {
  const client = createClient("http://supabase.test", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch },
  });
  vi.spyOn(client.auth, "getSession").mockResolvedValue({
    data: { session: SESSION },
    error: null,
  });
  return client;
}

const empty = () =>
  new Response("[]", { headers: { "content-type": "application/json" } });

describe("createAppRepositories", () => {
  it("leaves every choice to AppProviders when Supabase isn't configured", () => {
    expect(createAppRepositories(null)).toEqual({});
  });

  it.each([
    ["spaces", "spacesRepository", "/rest/v1/spaces"],
    ["items", "itemsRepository", "/rest/v1/rpc/list_items"],
    ["feeds", "feedsRepository", "/rest/v1/feeds"],
  ] as const)("reads %s from Supabase", async (_, key, path) => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => empty());
    const repositories = createAppRepositories(clientAnswering(fetch));
    await expect(repositories[key]?.list()).resolves.toEqual([]);
    expect(String(fetch.mock.calls[0]?.[0])).toContain(path);
  });

  it("reads members from Supabase instead of the demo sharing seed", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => empty());
    const { sharingRepository } = createAppRepositories(clientAnswering(fetch));
    await expect(
      sharingRepository?.listMembers("f0000000-0000-0000-0000-000000000001"),
    ).resolves.toEqual([]);
    expect(String(fetch.mock.calls[0]?.[0])).toContain(
      "/rest/v1/space_members",
    );
  });

  it("reads space notes from Supabase", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response("null", {
          headers: { "content-type": "application/json" },
        }),
    );
    const { spaceNotesRepository } = createAppRepositories(
      clientAnswering(fetch),
    );
    await expect(
      spaceNotesRepository?.get("f0000000-0000-0000-0000-000000000001"),
    ).resolves.toBeNull();
    expect(String(fetch.mock.calls[0]?.[0])).toContain("/rest/v1/space_notes");
  });

  it("reads the profile from Supabase", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(JSON.stringify([{ display_name: "Amani" }]), {
          headers: { "content-type": "application/json" },
        }),
    );
    const { profileRepository } = createAppRepositories(clientAnswering(fetch));
    await expect(profileRepository?.get()).resolves.toEqual({ name: "Amani" });
    expect(String(fetch.mock.calls[0]?.[0])).toContain("/rest/v1/profiles");
  });

  it("supplies every repository AppProviders takes, unless it is kept off Supabase on purpose", () => {
    const fromSupabase = Object.entries(REPOSITORY_SOURCES)
      .filter(([, source]) => source === "supabase")
      .map(([prop]) => prop);
    const repositories = createAppRepositories(clientAnswering(vi.fn()));
    expect(Object.keys(repositories).sort()).toEqual(fromSupabase.sort());
  });

  it("reads notification switches from the user's Supabase profile", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(
          JSON.stringify([
            {
              notify_expiring: true,
              notify_shelf: false,
              notify_let_go: false,
            },
          ]),
          { headers: { "content-type": "application/json" } },
        ),
    );
    const { notificationsRepository } = createAppRepositories(
      clientAnswering(fetch),
    );
    await expect(notificationsRepository?.get()).resolves.toMatchObject({
      expiring: true,
    });
    expect(String(fetch.mock.calls[0]?.[0])).toContain("/rest/v1/profiles");
  });
});
