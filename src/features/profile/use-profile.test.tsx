import { QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { AppProviders } from "@/app/providers";
import { createInMemoryProfileRepository } from "./profile-repository";
import { PROFILE_KEY, useUpdateName } from "./use-profile";

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <AppProviders
        profileRepository={createInMemoryProfileRepository({ name: "Amani" })}
        queryClient={queryClient}
      >
        {children}
      </AppProviders>
    );
  }
  const { result } = renderHook(() => useUpdateName(), { wrapper });
  return { result, queryClient, invalidate };
}

describe("useUpdateName", () => {
  it("caches the saved profile without refetching it", async () => {
    const { result, queryClient, invalidate } = setup();
    await act(() => result.current.mutateAsync("Wanjiru"));
    expect(queryClient.getQueryData(PROFILE_KEY)).toEqual({ name: "Wanjiru" });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: PROFILE_KEY });
  });

  // A shared space's member list names the user (SHR-2); "added by" names
  // only other members, so items are left alone.
  it("refetches the member lists, which show the name", async () => {
    const { result, invalidate } = setup();
    await act(() => result.current.mutateAsync("Wanjiru"));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["members"] });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ["items"] });
  });

  it("refetches nothing when the save fails", async () => {
    const { result, invalidate } = setup();
    await act(async () => {
      await expect(result.current.mutateAsync("  ")).rejects.toThrow();
    });
    expect(invalidate).not.toHaveBeenCalled();
  });
});
