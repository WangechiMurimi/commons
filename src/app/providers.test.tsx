import { QueryClient, useQuery } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import { useAuthRepository } from "@/features/auth/use-auth";
import { createInMemorySpacesRepository } from "@/features/spaces/spaces-repository";
import type { SpacesRepository } from "@/features/spaces/spaces-repository";
import { useSpaces } from "@/features/spaces/use-spaces";
import { createInMemorySharingWorld } from "@/features/sharing/sharing-repository";
import { renderAt as renderApp } from "@/test/render-app";
import * as demoSharing from "./demo-sharing";
import { AppProviders } from "./providers";

vi.mock(import("./demo-sharing"), { spy: true });

const accounts = [
  { email: "reader@commons.test", password: "correct-horse" },
  { email: "other@commons.test", password: "battery-staple" },
];

async function setUp() {
  const queryClient = new QueryClient();
  const authRepository = createInMemoryAuthRepository({
    accounts,
    signedInAs: "reader@commons.test",
  });
  render(
    <AppProviders authRepository={authRepository} queryClient={queryClient}>
      <p>App</p>
    </AppProviders>,
  );
  // Let the providers read the starting session before anything changes.
  await act(async () => {});
  queryClient.setQueryData(["spaces"], ["reader's space"]);
  return { queryClient, authRepository };
}

describe("AppProviders", () => {
  // Cached data belongs to whoever was signed in, so it must not reach the next account.
  it("clears cached data on sign-out", async () => {
    const { queryClient, authRepository } = await setUp();
    await act(() => authRepository.signOut());
    expect(queryClient.getQueryData(["spaces"])).toBeUndefined();
  });

  it("clears cached data when another account signs in", async () => {
    const { queryClient, authRepository } = await setUp();
    await act(() =>
      authRepository.signInWithPassword({
        email: "other@commons.test",
        password: "battery-staple",
      }),
    );
    expect(queryClient.getQueryData(["spaces"])).toBeUndefined();
  });

  it("keeps cached data when the same account's session refreshes", async () => {
    const { queryClient, authRepository } = await setUp();
    await act(() =>
      authRepository.signInWithPassword({
        email: "reader@commons.test",
        password: "correct-horse",
      }),
    );
    expect(queryClient.getQueryData(["spaces"])).toEqual(["reader's space"]);
  });

  it("refetches what's on screen for the new account", async () => {
    // Clearing the cache alone leaves mounted queries showing the old account's data.
    function SignedInAs() {
      const auth = useAuthRepository("SignedInAs");
      const { data } = useQuery({
        queryKey: ["who"],
        queryFn: async () => (await auth.getSession())?.email ?? "nobody",
      });
      return <p>{data ?? "loading"}</p>;
    }
    const authRepository = createInMemoryAuthRepository({
      accounts,
      signedInAs: "reader@commons.test",
    });
    render(
      <AppProviders
        authRepository={authRepository}
        queryClient={new QueryClient()}
      >
        <SignedInAs />
      </AppProviders>,
    );
    expect(await screen.findByText("reader@commons.test")).toBeInTheDocument();
    await act(() =>
      authRepository.signInWithPassword({
        email: "other@commons.test",
        password: "battery-staple",
      }),
    );
    expect(await screen.findByText("other@commons.test")).toBeInTheDocument();
    expect(screen.queryByText("reader@commons.test")).not.toBeInTheDocument();
  });

  it("builds the demo sharing data only when no sharing repository is given", () => {
    vi.mocked(demoSharing.createDemoSharingRepository).mockClear();
    const sharingRepository = createInMemorySharingWorld().repositoryFor({
      id: crypto.randomUUID(),
      name: "Reader",
    });
    render(
      <AppProviders sharingRepository={sharingRepository}>
        <p>App</p>
      </AppProviders>,
    );
    expect(demoSharing.createDemoSharingRepository).not.toHaveBeenCalled();
  });
});

describe("AppProviders under ?demo=empty", () => {
  function SpaceNames() {
    const { data } = useSpaces();
    return <p>{data ? data.map((s) => s.name).join(", ") || "none" : "…"}</p>;
  }

  async function renderAt(search: string, spacesRepository?: SpacesRepository) {
    window.history.replaceState(null, "", `/${search}`);
    render(
      <AppProviders spacesRepository={spacesRepository}>
        <SpaceNames />
      </AppProviders>,
    );
    await act(async () => {});
  }

  afterEach(() => window.history.replaceState(null, "", "/"));

  it("starts the default repositories empty", async () => {
    await renderAt("?demo=empty");
    expect(await screen.findByText("none")).toBeInTheDocument();
  });

  it("seeds the default repositories otherwise", async () => {
    await renderAt("");
    expect(await screen.findByText(/Design/)).toBeInTheDocument();
  });

  it("leaves a passed-in repository alone", async () => {
    await renderAt(
      "?demo=empty",
      createInMemorySpacesRepository({
        seed: [
          {
            id: "00000000-0000-4000-8000-000000000001",
            name: "Passed in",
            colour: "sage",
            createdAt: "2026-12-01T09:00:00.000Z",
          },
        ],
      }),
    );
    expect(await screen.findByText("Passed in")).toBeInTheDocument();
  });

  // The demo's session id is new on every load, so a stored key would never be read again.
  it("keeps onboarding out of localStorage without a real auth repository", async () => {
    localStorage.clear();
    await renderApp("/");
    expect(await screen.findByText(/slots in use/)).toBeInTheDocument();
    // The checklist's write follows its reads, so give it time to land.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(localStorage.length).toBe(0);
  });
});
