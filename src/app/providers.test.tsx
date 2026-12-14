import { QueryClient } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import { AppProviders } from "./providers";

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
});
