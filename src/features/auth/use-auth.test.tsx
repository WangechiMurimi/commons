import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AppProviders } from "@/app/providers";
import {
  GENERIC_SIGN_IN_ERROR,
  UPDATE_PASSWORD_ERROR,
  createInMemoryAuthRepository,
} from "./auth-repository";
import type { AuthRepository } from "./auth-repository";
import type { Session } from "./auth-schema";
import {
  useGoogleSignIn,
  useSession,
  useSignIn,
  useSignOut,
  useSignUp,
  useUpdatePassword,
} from "./use-auth";

const accounts = [{ email: "reader@commons.test", password: "correct-horse" }];

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return (
    <AppProviders
      authRepository={createInMemoryAuthRepository({ accounts })}
      queryClient={queryClient}
    >
      {children}
    </AppProviders>
  );
}

describe("useSignIn", () => {
  it("starts idle", () => {
    const { result } = renderHook(() => useSignIn(), { wrapper });
    expect(result.current.isIdle).toBe(true);
  });

  it("stays pending until the repository resolves, then succeeds", async () => {
    // A held promise makes the pending state observable; the in-memory repository settles too fast.
    let resolve: (session: Session) => void = () => {};
    const slow: AuthRepository = {
      ...createInMemoryAuthRepository(),
      signInWithPassword: () =>
        new Promise<Session>((r) => {
          resolve = r;
        }),
    };
    const { result } = renderHook(() => useSignIn(), {
      wrapper: ({ children }) => (
        <AppProviders authRepository={slow}>{children}</AppProviders>
      ),
    });
    act(() => {
      result.current.mutate({
        email: "reader@commons.test",
        password: "correct-horse",
      });
    });
    await waitFor(() => expect(result.current.isPending).toBe(true));
    await act(async () => {
      resolve({ userId: "u1", email: "reader@commons.test" });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.email).toBe("reader@commons.test");
  });

  it("surfaces the generic error on bad credentials", async () => {
    const { result } = renderHook(() => useSignIn(), { wrapper });
    act(() => {
      result.current.mutate({
        email: "reader@commons.test",
        password: "wrong-password",
      });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe(GENERIC_SIGN_IN_ERROR);
  });

  it("throws a clear error outside <AppProviders>", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useSignIn())).toThrow(
      "useSignIn must be used inside <AppProviders>",
    );
    spy.mockRestore();
  });
});

describe("useGoogleSignIn", () => {
  it("succeeds with a session", async () => {
    const { result } = renderHook(() => useGoogleSignIn(), { wrapper });
    act(() => {
      result.current.mutate();
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.userId).not.toBe("");
  });
});

describe("useSignUp", () => {
  it("creates an account and resolves its session", async () => {
    const { result } = renderHook(() => useSignUp(), { wrapper });
    act(() => {
      result.current.mutate({
        email: "new@commons.test",
        password: "correct-horse",
      });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.email).toBe("new@commons.test");
  });

  it("resolves null for an email that is taken", async () => {
    const { result } = renderHook(() => useSignUp(), { wrapper });
    act(() => {
      result.current.mutate({
        email: "reader@commons.test",
        password: "another-password",
      });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });
});

describe("useSignOut", () => {
  it("ends the session", async () => {
    const repository = createInMemoryAuthRepository({ accounts });
    await repository.signInWithPassword({
      email: "reader@commons.test",
      password: "correct-horse",
    });
    const { result } = renderHook(() => useSignOut(), {
      wrapper: ({ children }) => (
        <AppProviders authRepository={repository}>{children}</AppProviders>
      ),
    });
    act(() => {
      result.current.mutate();
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(await repository.getSession()).toBeNull();
  });
});

describe("useSession", () => {
  it("is pending until the stored session is read, then signed out", async () => {
    let resolve: (session: Session | null) => void = () => {};
    const slow: AuthRepository = {
      ...createInMemoryAuthRepository(),
      getSession: () =>
        new Promise<Session | null>((r) => {
          resolve = r;
        }),
    };
    const { result } = renderHook(() => useSession(), {
      wrapper: ({ children }) => (
        <AppProviders authRepository={slow}>{children}</AppProviders>
      ),
    });
    expect(result.current.isPending).toBe(true);
    await act(async () => {
      resolve(null);
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("returns the session already stored", async () => {
    const repository = createInMemoryAuthRepository({ accounts });
    const session = await repository.signInWithPassword({
      email: "reader@commons.test",
      password: "correct-horse",
    });
    const { result } = renderHook(() => useSession(), {
      wrapper: ({ children }) => (
        <AppProviders authRepository={repository}>{children}</AppProviders>
      ),
    });
    await waitFor(() => expect(result.current.data).toEqual(session));
  });

  it("follows sign-ins and sign-outs", async () => {
    const repository = createInMemoryAuthRepository({ accounts });
    const { result } = renderHook(() => useSession(), {
      wrapper: ({ children }) => (
        <AppProviders authRepository={repository}>{children}</AppProviders>
      ),
    });
    // Reading data here also subscribes to it: TanStack Query re-renders only
    // for fields already read.
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();

    let session: Session | undefined;
    await act(async () => {
      session = await repository.signInWithPassword({
        email: "reader@commons.test",
        password: "correct-horse",
      });
    });
    await waitFor(() => expect(result.current.data).toEqual(session));

    await act(async () => {
      await repository.signOut();
    });
    await waitFor(() => expect(result.current.data).toBeNull());
  });

  it("stops listening when unmounted", async () => {
    const repository = createInMemoryAuthRepository({ accounts });
    const unsubscribe = vi.fn();
    vi.spyOn(repository, "onSessionChange").mockReturnValue(unsubscribe);
    const { unmount } = renderHook(() => useSession(), {
      wrapper: ({ children }) => (
        <AppProviders authRepository={repository}>{children}</AppProviders>
      ),
    });
    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it("reports an error when the stored session can't be read", async () => {
    const broken: AuthRepository = {
      ...createInMemoryAuthRepository(),
      getSession: () => Promise.reject(new Error("Could not read the session")),
    };
    const { result } = renderHook(() => useSession(), {
      wrapper: ({ children }) => (
        <AppProviders
          authRepository={broken}
          queryClient={
            new QueryClient({ defaultOptions: { queries: { retry: false } } })
          }
        >
          {children}
        </AppProviders>
      ),
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe("Could not read the session");
  });
});

describe("useUpdatePassword", () => {
  it("sets the new password for the signed-in user", async () => {
    const repository = createInMemoryAuthRepository({ accounts });
    await repository.signInWithPassword({
      email: "reader@commons.test",
      password: "correct-horse",
    });
    const { result } = renderHook(() => useUpdatePassword(), {
      wrapper: ({ children }) => (
        <AppProviders authRepository={repository}>{children}</AppProviders>
      ),
    });
    act(() => {
      result.current.mutate("battery-staple");
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await repository.signOut();
    await expect(
      repository.signInWithPassword({
        email: "reader@commons.test",
        password: "battery-staple",
      }),
    ).resolves.toMatchObject({ email: "reader@commons.test" });
  });

  it("surfaces the error when no one is signed in", async () => {
    const { result } = renderHook(() => useUpdatePassword(), { wrapper });
    act(() => {
      result.current.mutate("battery-staple");
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe(UPDATE_PASSWORD_ERROR);
  });
});
