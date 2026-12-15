import { useMutation } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { AuthRepository } from "./auth-repository";
import type { SignIn, SignUp } from "./auth-schema";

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
  return useMutation({
    mutationFn: (returnTo?: string) => repository.signInWithGoogle(returnTo),
  });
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

export function useRequestPasswordReset() {
  const repository = useAuthRepository("useRequestPasswordReset");
  return useMutation({
    mutationFn: (email: string) => repository.requestPasswordReset(email),
  });
}

export function useUpdatePassword() {
  const repository = useAuthRepository("useUpdatePassword");
  return useMutation({
    mutationFn: (password: string) => repository.updatePassword(password),
  });
}

export function useUpdateEmail() {
  const repository = useAuthRepository("useUpdateEmail");
  return useMutation({
    mutationFn: (email: string) => repository.updateEmail(email),
  });
}
