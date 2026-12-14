import { isAuthApiError } from "@supabase/supabase-js";
import type {
  Session as SupabaseSession,
  SupabaseClient,
} from "@supabase/supabase-js";
import { GENERIC_SIGN_IN_ERROR } from "./auth-repository";
import type { AuthRepository } from "./auth-repository";
import {
  EmailSchema,
  SessionSchema,
  SignInSchema,
  SignUpSchema,
} from "./auth-schema";
import type { Session } from "./auth-schema";

// Supabase's two ways of saying an email is taken; both become "check your email".
const TAKEN_EMAIL_CODES = new Set(["user_already_exists", "email_exists"]);

export type SupabaseAuthOptions = {
  /** Where Google sign-in and email confirmation return to. Supabase's site URL when omitted. */
  redirectTo?: string;
  /** The page a password-reset link opens. Supabase's site URL when omitted. */
  passwordResetRedirectTo?: string;
};

/** Parsed at the trust boundary; null for a session this app can't use, such as one with no email. */
function toSession(session: SupabaseSession | null): Session | null {
  if (!session) return null;
  const parsed = SessionSchema.safeParse({
    userId: session.user.id,
    email: session.user.email,
  });
  return parsed.success ? parsed.data : null;
}

export function createSupabaseAuthRepository(
  client: SupabaseClient,
  options: SupabaseAuthOptions = {},
): AuthRepository {
  return {
    async signInWithPassword(input) {
      const credentials = SignInSchema.parse(input);
      const { data, error } = await client.auth.signInWithPassword(credentials);
      const session = error ? null : toSession(data.session);
      // Every failure reads the same, so sign-in can't reveal whether an account exists.
      if (!session) throw new Error(GENERIC_SIGN_IN_ERROR);
      return session;
    },

    async signInWithGoogle() {
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: options.redirectTo },
      });
      if (error) throw new Error("Could not sign in with Google");
      // The browser is on its way to Google; the session arrives through
      // onSessionChange when it comes back, so this never settles.
      return new Promise<Session>(() => {});
    },

    async signUp(input) {
      const { email, password } = SignUpSchema.parse(input);
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: options.redirectTo },
      });
      if (error) {
        // A taken email looks the same as one awaiting confirmation (null),
        // so sign-up can't reveal whether an account exists.
        if (isAuthApiError(error) && TAKEN_EMAIL_CODES.has(error.code ?? "")) {
          return null;
        }
        throw new Error("Could not create the account");
      }
      return toSession(data.session);
    },

    async signOut() {
      // Local scope removes this device's session before the request goes out,
      // and leaves the user's other devices signed in.
      const { error } = await client.auth.signOut({ scope: "local" });
      if (!error) return;
      // The request only revokes the refresh token; if the device is signed
      // out, sign-out worked as far as the user can tell.
      const { data } = await client.auth.getSession();
      if (data.session) throw new Error("Could not sign out");
    },

    async requestPasswordReset(email) {
      const address = EmailSchema.parse(email);
      const { error } = await client.auth.resetPasswordForEmail(address, {
        redirectTo: options.passwordResetRedirectTo,
      });
      // Supabase refuses only when it tries to send, which it does only for a
      // real account (rate limits, a failed send), so a refusal resolves like
      // success. Only an unreachable server, which says nothing about the
      // account, is reported.
      if (error && !isAuthApiError(error)) {
        throw new Error("Could not send the reset email");
      }
    },

    async getSession() {
      // Read from storage without a server check: fine for routing, and the
      // database checks the token on every request (RLS).
      const { data, error } = await client.auth.getSession();
      if (error) throw new Error("Could not read the session");
      return toSession(data.session);
    },

    onSessionChange(listener) {
      // Only real changes of user: Supabase also reports token refreshes and
      // repeats SIGNED_IN when a tab regains focus.
      let current: string | null | undefined;
      const { data } = client.auth.onAuthStateChange(
        (event, supabaseSession) => {
          const session = toSession(supabaseSession);
          const next = session?.userId ?? null;
          if (event === "INITIAL_SESSION") {
            current = next;
            return;
          }
          if (event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;
          if (next === current) return;
          current = next;
          listener(session);
        },
      );
      return () => data.subscription.unsubscribe();
    },
  };
}
