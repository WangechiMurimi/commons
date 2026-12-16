import { isAuthApiError } from "@supabase/supabase-js";
import type {
  AuthChangeEvent,
  Session as SupabaseSession,
  SupabaseClient,
} from "@supabase/supabase-js";
import {
  GENERIC_SIGN_IN_ERROR,
  SAME_EMAIL_ERROR,
  SAME_PASSWORD_ERROR,
  UPDATE_EMAIL_ERROR,
  UPDATE_PASSWORD_ERROR,
  WEAK_PASSWORD_ERROR,
} from "./auth-repository";
import type { AuthRepository } from "./auth-repository";
import {
  EmailSchema,
  PasswordSchema,
  SessionSchema,
  SignInSchema,
  SignUpSchema,
} from "./auth-schema";
import type { Session } from "./auth-schema";
import { sameOriginPath } from "./return-path";

// Supabase's two ways of saying an email is taken; both become "check your email",
// at sign-up and when changing the email.
const TAKEN_EMAIL_CODES = new Set(["user_already_exists", "email_exists"]);

// Supabase's refusals of a new password that the user can fix by choosing another.
const PASSWORD_REFUSALS = new Map([
  ["same_password", SAME_PASSWORD_ERROR],
  ["weak_password", WEAK_PASSWORD_ERROR],
]);

const SESSION_EVENTS = new Set<AuthChangeEvent>([
  "SIGNED_IN",
  "SIGNED_OUT",
  "PASSWORD_RECOVERY",
]);

export type SupabaseAuthOptions = {
  /**
   * Where Google sign-in, sign-up confirmation and email-change confirmation
   * return to. Supabase's site URL when omitted.
   */
  redirectTo?: string;
  /** The page a password-reset link opens. Supabase's site URL when omitted. */
  passwordResetRedirectTo?: string;
};

/**
 * The configured redirect's origin plus the page to return to. Supabase allows
 * any path on the app's origin, so the path is checked here to stop an open redirect.
 */
function googleRedirect(
  configured: string | undefined,
  returnTo: string | undefined,
): string | undefined {
  if (configured === undefined || returnTo === undefined) return configured;
  const { origin } = new URL(configured);
  const url = new URL(sameOriginPath(returnTo, origin), origin);
  // Supabase returns the session in the fragment, which a hash of ours would clash with.
  url.hash = "";
  return url.href;
}

/** Parsed at the trust boundary; null for a session this app can't use, such as one with no email. */
function toSession(session: SupabaseSession | null): Session | null {
  if (!session) return null;
  const parsed = SessionSchema.safeParse({
    userId: session.user.id,
    email: session.user.email,
  });
  return parsed.success ? parsed.data : null;
}

/**
 * Lets a timer queued earlier run first. supabase-js (auth-js 2.x, in
 * GoTrueClient's _initialize) reads a reset link from the URL, saves the session,
 * then fires PASSWORD_RECOVERY from a zero-delay setTimeout. That is internal, so
 * recheck this after a supabase-js upgrade; only the mocked unit test covers it.
 */
function afterQueuedTimers() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

export function createSupabaseAuthRepository(
  client: SupabaseClient,
  options: SupabaseAuthOptions = {},
): AuthRepository {
  // The user a password-reset link signed in, until they set a new password, go
  // into the app instead, or sign out. Watched from creation, because Supabase
  // reads the link as the client starts and announces it only once.
  let recoveringUserId: string | null = null;
  client.auth.onAuthStateChange((event, supabaseSession) => {
    if (event === "PASSWORD_RECOVERY") {
      recoveringUserId = supabaseSession?.user.id ?? null;
    } else if (event === "SIGNED_OUT") {
      recoveringUserId = null;
    }
  });

  return {
    async signInWithPassword(input) {
      const credentials = SignInSchema.parse(input);
      const { data, error } = await client.auth.signInWithPassword(credentials);
      const session = error ? null : toSession(data.session);
      // Every failure reads the same, so sign-in can't reveal whether an account exists.
      if (!session) throw new Error(GENERIC_SIGN_IN_ERROR);
      return session;
    },

    async signInWithGoogle(returnTo) {
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: googleRedirect(options.redirectTo, returnTo) },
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
      // account, is reported. The cost: a user over the email rate limit
      // (over_email_send_rate_limit) is told an email is coming when none is.
      if (error && !isAuthApiError(error)) {
        throw new Error("Could not send the reset email");
      }
    },

    async updatePassword(password) {
      const next = PasswordSchema.parse(password);
      const { error } = await client.auth.updateUser({ password: next });
      if (!error) {
        recoveringUserId = null;
        return;
      }
      const refusal = isAuthApiError(error)
        ? PASSWORD_REFUSALS.get(error.code ?? "")
        : undefined;
      throw new Error(refusal ?? UPDATE_PASSWORD_ERROR);
    },

    async updateEmail(email) {
      const next = EmailSchema.parse(email);
      const { data } = await client.auth.getSession();
      const current = data.session?.user.email;
      if (!current) throw new Error(UPDATE_EMAIL_ERROR);
      if (current.toLowerCase() === next.toLowerCase()) {
        throw new Error(SAME_EMAIL_ERROR);
      }
      // With secure email change on, Supabase mails a link to both the current
      // and the new address and changes it only once both are followed, so the
      // session keeps the current address until then.
      const { error } = await client.auth.updateUser(
        { email: next },
        { emailRedirectTo: options.redirectTo },
      );
      if (!error) return;
      // A taken address resolves like a sent link, so this can't reveal whether
      // an account exists; the user waits for an email that never comes.
      if (isAuthApiError(error) && TAKEN_EMAIL_CODES.has(error.code ?? "")) {
        return;
      }
      throw new Error(UPDATE_EMAIL_ERROR);
    },

    async isRecovering() {
      if (recoveringUserId === null) {
        // Supabase reads a reset link while it starts, then announces it on a
        // timer, so wait for both before answering.
        await client.auth.getSession();
        await afterQueuedTimers();
      }
      if (recoveringUserId === null) return false;
      const { data } = await client.auth.getSession();
      // Recovery belongs to the user the link signed in, not whoever is signed in now.
      return data.session?.user.id === recoveringUserId;
    },

    async endRecovery() {
      recoveringUserId = null;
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
      // repeats SIGNED_IN when a tab regains focus. A password-reset link signs
      // in with PASSWORD_RECOVERY in place of SIGNED_IN.
      let current: string | null | undefined;
      const { data } = client.auth.onAuthStateChange(
        (event, supabaseSession) => {
          const session = toSession(supabaseSession);
          const next = session?.userId ?? null;
          if (event === "INITIAL_SESSION") {
            current = next;
            return;
          }
          if (!SESSION_EVENTS.has(event)) return;
          if (next === current) return;
          current = next;
          listener(session);
        },
      );
      return () => data.subscription.unsubscribe();
    },
  };
}
