import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuthRepository } from "@/features/auth/auth-repository";
import { createSupabaseAuthRepository } from "@/features/auth/supabase-auth-repository";

/**
 * The app's auth repository: Supabase when it is configured, otherwise
 * undefined, so AppProviders keeps the in-memory one (tests, CI, fresh clones).
 * Chosen in main.tsx rather than in AppProviders, because Vitest also loads
 * .env.local and would otherwise send every app-level test to Supabase.
 */
export function createAppAuthRepository(
  client: SupabaseClient | null,
  origin: string,
): AuthRepository | undefined {
  if (!client) return undefined;
  return createSupabaseAuthRepository(client, {
    redirectTo: `${origin}/`,
    passwordResetRedirectTo: `${origin}/reset-password`,
  });
}
