import { act, renderHook, waitFor } from "@testing-library/react";
import { AppProviders } from "@/app/providers";
import { createInMemoryAuthRepository } from "./auth-repository";
import type { AuthRepository } from "./auth-repository";
import type { Session } from "./auth-schema";
import { useSession } from "./use-session";

const accounts = [{ email: "reader@commons.test", password: "correct-horse" }];

function renderUseSession(repository: AuthRepository) {
  return renderHook(() => useSession(), {
    wrapper: ({ children }) => (
      <AppProviders authRepository={repository}>{children}</AppProviders>
    ),
  });
}

describe("useSession", () => {
  it("is loading until the session has been read", async () => {
    let resolve: (session: Session | null) => void = () => {};
    // One promise for every caller: the providers read the session too.
    const pending = new Promise<Session | null>((r) => {
      resolve = r;
    });
    const { result } = renderUseSession({
      ...createInMemoryAuthRepository(),
      getSession: () => pending,
    });
    expect(result.current).toEqual({ isLoading: true, session: null });
    await act(async () => {
      resolve({ userId: "u1", email: "reader@commons.test" });
    });
    expect(result.current).toEqual({
      isLoading: false,
      session: { userId: "u1", email: "reader@commons.test" },
    });
  });

  it("reads a signed-out session as null", async () => {
    const { result } = renderUseSession(createInMemoryAuthRepository());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.session).toBeNull();
  });

  it("follows sign-in and sign-out", async () => {
    const repository = createInMemoryAuthRepository({ accounts });
    const { result } = renderUseSession(repository);
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await repository.signInWithPassword({
        email: "reader@commons.test",
        password: "correct-horse",
      });
    });
    expect(result.current.session).toMatchObject({
      email: "reader@commons.test",
    });

    await act(async () => {
      await repository.signOut();
    });
    expect(result.current.session).toBeNull();
  });

  it("stops listening after unmounting", async () => {
    const repository = createInMemoryAuthRepository({ accounts });
    const unsubscribe = vi.fn();
    const { result, unmount } = renderUseSession({
      ...repository,
      onSessionChange: () => unsubscribe,
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it("treats a failed read as signed out", async () => {
    const { result } = renderUseSession({
      ...createInMemoryAuthRepository(),
      getSession: () => Promise.reject(new Error("offline")),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.session).toBeNull();
  });
});
