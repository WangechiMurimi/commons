import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect } from "react";
import type { AuthRepository } from "./auth-repository";
import type { Session, SignIn, SignUp } from "./auth-schema";

const SESSION_KEY = ["auth", "session"] as const;

export const AuthRepositoryContext = createContext<AuthRepository | null>(null);

export function useAuthRepository(hook: string): AuthRepository {
  const repository = useContext(AuthRepositoryContext);
  if (!repository)
    throw new Error(`${hook} must be used inside <AppProviders>`);
  return repository;
}

export function useSignIn() {
  const repository = useAuthRepository("useSignIn");
  return useMutation({
    mutationFn: (input: SignIn) => repository.signInWithPassword(input),
  });
}

export function useGoogleSignIn() {
  const repository = useAuthRepository("useGoogleSignIn");
  return useMutation({ mutationFn: () => repository.signInWithGoogle() });
}

export function useSignUp() {
  const repository = useAuthRepository("useSignUp");
  return useMutation({
    mutationFn: (input: SignUp) => repository.signUp(input),
  });
}

export function useSignOut() {
  const repository = useAuthRepository("useSignOut");
  return useMutation({ mutationFn: () => repository.signOut() });
}

export function useUpdatePassword() {
  const repository = useAuthRepository("useUpdatePassword");
  return useMutation({
    mutationFn: (password: string) => repository.updatePassword(password),
  });
}

/**
 * The signed-in user's session, or null when signed out. Pending until the
 * stored session has been read, so a route guard can wait instead of
 * redirecting a signed-in user.
 */
export function useSession() {
  const repository = useAuthRepository("useSession");
  const queryClient = useQueryClient();

  useEffect(
    () =>
      repository.onSessionChange((session) => {
        // A read still in flight could finish after this change and undo it.
        void queryClient.cancelQueries({ queryKey: SESSION_KEY });
        queryClient.setQueryData<Session | null>(SESSION_KEY, session);
      }),
    [repository, queryClient],
  );

  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: () => repository.getSession(),
    // The listener above keeps it current; refetching would only repeat it.
    staleTime: Infinity,
  });
}
