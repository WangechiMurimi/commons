// @vitest-environment node
import {
  AuthApiError,
  AuthRetryableFetchError,
  createClient,
} from "@supabase/supabase-js";
import type {
  AuthChangeEvent,
  Session as SupabaseSession,
  SupabaseClient,
  User,
} from "@supabase/supabase-js";
import { ZodError } from "zod";
import {
  GENERIC_SIGN_IN_ERROR,
  SAME_PASSWORD_ERROR,
  UPDATE_PASSWORD_ERROR,
  WEAK_PASSWORD_ERROR,
} from "./auth-repository";
import { describeAuthRepositoryContract } from "./auth-repository.contract";
import type { Session } from "./auth-schema";
import { createSupabaseAuthRepository } from "./supabase-auth-repository";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const EMAIL = "reader@commons.test";
const PASSWORD = "correct-horse";

function user(id = USER_ID, email = EMAIL): User {
  return {
    id,
    email,
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-12-13T00:00:00Z",
  };
}

function supabaseSession(id = USER_ID, email = EMAIL): SupabaseSession {
  return {
    access_token: "user-jwt",
    refresh_token: "refresh",
    expires_in: 3600,
    token_type: "bearer",
    user: user(id, email),
  };
}

const SESSION: Session = { userId: USER_ID, email: EMAIL };

// A real client whose auth methods are replaced per test; any request that
// slips through fails loudly.
function fakeClient(): SupabaseClient {
  return createClient("http://supabase.test", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: () => Promise.reject(new Error("unexpected request")),
    },
  });
}

function signedOut() {
  return { data: { session: null }, error: null } as const;
}

describe("createSupabaseAuthRepository", () => {
  describe("signInWithPassword", () => {
    it("signs in and returns the session", async () => {
      const client = fakeClient();
      const signIn = vi
        .spyOn(client.auth, "signInWithPassword")
        .mockResolvedValue({
          data: { user: user(), session: supabaseSession() },
          error: null,
        });
      await expect(
        createSupabaseAuthRepository(client).signInWithPassword({
          email: ` ${EMAIL} `,
          password: PASSWORD,
        }),
      ).resolves.toEqual(SESSION);
      expect(signIn).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
    });

    it("rejects invalid input before asking Supabase", async () => {
      const client = fakeClient();
      const signIn = vi.spyOn(client.auth, "signInWithPassword");
      await expect(
        createSupabaseAuthRepository(client).signInWithPassword({
          email: "nope",
          password: "x",
        }),
      ).rejects.toBeInstanceOf(ZodError);
      expect(signIn).not.toHaveBeenCalled();
    });

    it.each([
      [
        "wrong credentials",
        new AuthApiError(
          "Invalid login credentials",
          400,
          "invalid_credentials",
        ),
      ],
      [
        "an unconfirmed email",
        new AuthApiError("Email not confirmed", 400, "email_not_confirmed"),
      ],
      ["a network failure", new AuthRetryableFetchError("Failed to fetch", 0)],
    ])("gives the generic error for %s", async (_, error) => {
      const client = fakeClient();
      vi.spyOn(client.auth, "signInWithPassword").mockResolvedValue({
        data: { user: null, session: null },
        error,
      });
      await expect(
        createSupabaseAuthRepository(client).signInWithPassword({
          email: EMAIL,
          password: PASSWORD,
        }),
      ).rejects.toThrow(GENERIC_SIGN_IN_ERROR);
    });
  });

  describe("signUp", () => {
    it("returns the session when the account can be used at once", async () => {
      const client = fakeClient();
      const signUp = vi.spyOn(client.auth, "signUp").mockResolvedValue({
        data: { user: user(), session: supabaseSession() },
        error: null,
      });
      await expect(
        createSupabaseAuthRepository(client, {
          redirectTo: "https://commons.example",
        }).signUp({ email: EMAIL, password: PASSWORD }),
      ).resolves.toEqual(SESSION);
      expect(signUp).toHaveBeenCalledWith({
        email: EMAIL,
        password: PASSWORD,
        options: { emailRedirectTo: "https://commons.example" },
      });
    });

    it("resolves null while the email waits for confirmation", async () => {
      const client = fakeClient();
      vi.spyOn(client.auth, "signUp").mockResolvedValue({
        data: { user: user(), session: null },
        error: null,
      });
      await expect(
        createSupabaseAuthRepository(client).signUp({
          email: EMAIL,
          password: PASSWORD,
        }),
      ).resolves.toBeNull();
    });

    it.each(["user_already_exists", "email_exists"])(
      "resolves null for a taken email (%s), the same as awaiting confirmation",
      async (code) => {
        const client = fakeClient();
        vi.spyOn(client.auth, "signUp").mockResolvedValue({
          data: { user: null, session: null },
          error: new AuthApiError("User already registered", 422, code),
        });
        await expect(
          createSupabaseAuthRepository(client).signUp({
            email: EMAIL,
            password: PASSWORD,
          }),
        ).resolves.toBeNull();
      },
    );

    it("throws a fixed message for any other failure", async () => {
      const client = fakeClient();
      vi.spyOn(client.auth, "signUp").mockResolvedValue({
        data: { user: null, session: null },
        error: new AuthApiError("Signups not allowed", 422, "signup_disabled"),
      });
      await expect(
        createSupabaseAuthRepository(client).signUp({
          email: EMAIL,
          password: PASSWORD,
        }),
      ).rejects.toThrow("Could not create the account");
    });

    it("rejects invalid input before asking Supabase", async () => {
      const client = fakeClient();
      const signUp = vi.spyOn(client.auth, "signUp");
      await expect(
        createSupabaseAuthRepository(client).signUp({
          email: "nope",
          password: "short",
        }),
      ).rejects.toBeInstanceOf(ZodError);
      expect(signUp).not.toHaveBeenCalled();
    });
  });

  describe("signInWithGoogle", () => {
    it("starts the Google redirect and never settles, as the page is leaving", async () => {
      const client = fakeClient();
      const oauth = vi.spyOn(client.auth, "signInWithOAuth").mockResolvedValue({
        data: { provider: "google", url: "https://accounts.google.test" },
        error: null,
      });
      const settled = vi.fn();
      void createSupabaseAuthRepository(client, {
        redirectTo: "https://commons.example",
      })
        .signInWithGoogle()
        .then(settled, settled);
      await vi.waitFor(() => expect(oauth).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(oauth).toHaveBeenCalledWith({
        provider: "google",
        options: { redirectTo: "https://commons.example" },
      });
      expect(settled).not.toHaveBeenCalled();
    });

    it("throws when the redirect can't start", async () => {
      const client = fakeClient();
      vi.spyOn(client.auth, "signInWithOAuth").mockResolvedValue({
        data: { provider: "google", url: null },
        error: new AuthApiError(
          "Unsupported provider",
          400,
          "provider_disabled",
        ),
      });
      await expect(
        createSupabaseAuthRepository(client).signInWithGoogle(),
      ).rejects.toThrow("Could not sign in with Google");
    });
  });

  describe("signOut", () => {
    it("signs out this device only", async () => {
      const client = fakeClient();
      const signOut = vi
        .spyOn(client.auth, "signOut")
        .mockResolvedValue({ error: null });
      await createSupabaseAuthRepository(client).signOut();
      expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    });

    it("resolves when the device is signed out but the server didn't hear", async () => {
      const client = fakeClient();
      vi.spyOn(client.auth, "signOut").mockResolvedValue({
        error: new AuthRetryableFetchError("Failed to fetch", 0),
      });
      vi.spyOn(client.auth, "getSession").mockResolvedValue(signedOut());
      await expect(
        createSupabaseAuthRepository(client).signOut(),
      ).resolves.toBeUndefined();
    });

    it("throws when the session is still there", async () => {
      const client = fakeClient();
      vi.spyOn(client.auth, "signOut").mockResolvedValue({
        error: new AuthRetryableFetchError("Failed to fetch", 0),
      });
      vi.spyOn(client.auth, "getSession").mockResolvedValue({
        data: { session: supabaseSession() },
        error: null,
      });
      await expect(
        createSupabaseAuthRepository(client).signOut(),
      ).rejects.toThrow("Could not sign out");
    });
  });

  describe("requestPasswordReset", () => {
    it("asks Supabase to send the reset email", async () => {
      const client = fakeClient();
      const reset = vi
        .spyOn(client.auth, "resetPasswordForEmail")
        .mockResolvedValue({ data: {}, error: null });
      await createSupabaseAuthRepository(client, {
        passwordResetRedirectTo: "https://commons.example/reset-password",
      }).requestPasswordReset(` ${EMAIL} `);
      expect(reset).toHaveBeenCalledWith(EMAIL, {
        redirectTo: "https://commons.example/reset-password",
      });
    });

    // Rate limits and failed sends only happen for real accounts, so passing
    // them on would reveal that the account exists.
    it.each([
      new AuthApiError("Too many emails", 429, "over_email_send_rate_limit"),
      new AuthApiError(
        "Error sending recovery email",
        500,
        "unexpected_failure",
      ),
    ])("resolves the same way when Supabase refuses ($code)", async (error) => {
      const client = fakeClient();
      vi.spyOn(client.auth, "resetPasswordForEmail").mockResolvedValue({
        data: null,
        error,
      });
      await expect(
        createSupabaseAuthRepository(client).requestPasswordReset(EMAIL),
      ).resolves.toBeUndefined();
    });

    it("throws when Supabase can't be reached", async () => {
      const client = fakeClient();
      vi.spyOn(client.auth, "resetPasswordForEmail").mockResolvedValue({
        data: null,
        error: new AuthRetryableFetchError("Failed to fetch", 0),
      });
      await expect(
        createSupabaseAuthRepository(client).requestPasswordReset(EMAIL),
      ).rejects.toThrow("Could not send the reset email");
    });

    it("rejects an invalid email before asking Supabase", async () => {
      const client = fakeClient();
      const reset = vi.spyOn(client.auth, "resetPasswordForEmail");
      await expect(
        createSupabaseAuthRepository(client).requestPasswordReset("nope"),
      ).rejects.toBeInstanceOf(ZodError);
      expect(reset).not.toHaveBeenCalled();
    });
  });

  describe("updatePassword", () => {
    it("asks Supabase to set the new password", async () => {
      const client = fakeClient();
      const update = vi.spyOn(client.auth, "updateUser").mockResolvedValue({
        data: { user: user() },
        error: null,
      });
      await createSupabaseAuthRepository(client).updatePassword(PASSWORD);
      expect(update).toHaveBeenCalledWith({ password: PASSWORD });
    });

    it.each([
      [
        "the current password",
        new AuthApiError("Same password", 422, "same_password"),
        SAME_PASSWORD_ERROR,
      ],
      [
        "a password Supabase thinks is weak",
        new AuthApiError("Weak password", 422, "weak_password"),
        WEAK_PASSWORD_ERROR,
      ],
      [
        "an expired session",
        new AuthApiError("Session expired", 403, "session_expired"),
        UPDATE_PASSWORD_ERROR,
      ],
      [
        "a network failure",
        new AuthRetryableFetchError("Failed to fetch", 0),
        UPDATE_PASSWORD_ERROR,
      ],
    ])("throws a fixed message for %s", async (_, error, message) => {
      const client = fakeClient();
      vi.spyOn(client.auth, "updateUser").mockResolvedValue({
        data: { user: null },
        error,
      });
      await expect(
        createSupabaseAuthRepository(client).updatePassword(PASSWORD),
      ).rejects.toThrow(message);
    });

    it("rejects a short password before asking Supabase", async () => {
      const client = fakeClient();
      const update = vi.spyOn(client.auth, "updateUser");
      await expect(
        createSupabaseAuthRepository(client).updatePassword("short"),
      ).rejects.toBeInstanceOf(ZodError);
      expect(update).not.toHaveBeenCalled();
    });
  });

  describe("getSession", () => {
    it("returns null when signed out", async () => {
      const client = fakeClient();
      vi.spyOn(client.auth, "getSession").mockResolvedValue(signedOut());
      expect(
        await createSupabaseAuthRepository(client).getSession(),
      ).toBeNull();
    });

    it("returns the stored session", async () => {
      const client = fakeClient();
      vi.spyOn(client.auth, "getSession").mockResolvedValue({
        data: { session: supabaseSession() },
        error: null,
      });
      expect(await createSupabaseAuthRepository(client).getSession()).toEqual(
        SESSION,
      );
    });

    it("throws when the stored session can't be read", async () => {
      const client = fakeClient();
      vi.spyOn(client.auth, "getSession").mockResolvedValue({
        data: { session: null },
        error: new AuthRetryableFetchError("Failed to fetch", 0),
      });
      await expect(
        createSupabaseAuthRepository(client).getSession(),
      ).rejects.toThrow("Could not read the session");
    });
  });

  describe("onSessionChange", () => {
    function capture(client: SupabaseClient) {
      let emit: (
        event: AuthChangeEvent,
        s: SupabaseSession | null,
      ) => void = () => {};
      const unsubscribe = vi.fn();
      vi.spyOn(client.auth, "onAuthStateChange").mockImplementation(
        (callback) => {
          emit = (event, s) => void callback(event, s);
          return {
            data: { subscription: { id: "sub", callback, unsubscribe } },
          };
        },
      );
      return {
        emit: (...args: Parameters<typeof emit>) => emit(...args),
        unsubscribe,
      };
    }

    it("passes on sign-ins and sign-outs, once each", () => {
      const client = fakeClient();
      const { emit } = capture(client);
      const seen: (Session | null)[] = [];
      createSupabaseAuthRepository(client).onSessionChange((s) => seen.push(s));

      emit("INITIAL_SESSION", null);
      emit("SIGNED_IN", supabaseSession());
      // Supabase repeats SIGNED_IN when a tab regains focus.
      emit("SIGNED_IN", supabaseSession());
      emit("TOKEN_REFRESHED", supabaseSession());
      emit("SIGNED_OUT", null);
      emit("SIGNED_OUT", null);

      expect(seen).toEqual([SESSION, null]);
    });

    it("doesn't repeat the session it started with", () => {
      const client = fakeClient();
      const { emit } = capture(client);
      const seen: (Session | null)[] = [];
      createSupabaseAuthRepository(client).onSessionChange((s) => seen.push(s));

      emit("INITIAL_SESSION", supabaseSession());
      emit("SIGNED_IN", supabaseSession());
      emit(
        "SIGNED_IN",
        supabaseSession(
          "22222222-2222-4222-8222-222222222222",
          "other@commons.test",
        ),
      );

      expect(seen).toEqual([
        {
          userId: "22222222-2222-4222-8222-222222222222",
          email: "other@commons.test",
        },
      ]);
    });

    // A reset link signs the user in with PASSWORD_RECOVERY in place of SIGNED_IN.
    it("passes on the session a password-reset link starts", () => {
      const client = fakeClient();
      const { emit } = capture(client);
      const seen: (Session | null)[] = [];
      createSupabaseAuthRepository(client).onSessionChange((s) => seen.push(s));

      emit("PASSWORD_RECOVERY", supabaseSession());
      emit("INITIAL_SESSION", supabaseSession());
      emit("SIGNED_IN", supabaseSession());

      expect(seen).toEqual([SESSION]);
    });

    it("stops listening when unsubscribed", () => {
      const client = fakeClient();
      const { unsubscribe } = capture(client);
      createSupabaseAuthRepository(client).onSessionChange(() => {})();
      expect(unsubscribe).toHaveBeenCalled();
    });
  });
});

const testUrl = import.meta.env.SUPABASE_TEST_URL;
const testKey = import.meta.env.SUPABASE_TEST_ANON_KEY;

describe.skipIf(!testUrl || !testKey)("against local Supabase", () => {
  // A client per repository, so each test starts signed out.
  describeAuthRepositoryContract("supabase", () =>
    createSupabaseAuthRepository(
      createClient(testUrl ?? "", testKey ?? "", {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    ),
  );
});
