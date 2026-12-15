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
  SAME_EMAIL_ERROR,
  SAME_PASSWORD_ERROR,
  UPDATE_EMAIL_ERROR,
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

// Stands in for Supabase's auth events; emit reaches every subscriber, as the
// repository listens once for recovery and once per onSessionChange.
function capture(client: SupabaseClient) {
  const callbacks = new Set<
    (event: AuthChangeEvent, s: SupabaseSession | null) => void
  >();
  const unsubscribe = vi.fn();
  vi.spyOn(client.auth, "onAuthStateChange").mockImplementation((callback) => {
    callbacks.add((event, s) => void callback(event, s));
    return {
      data: { subscription: { id: "sub", callback, unsubscribe } },
    };
  });
  return {
    emit: (event: AuthChangeEvent, s: SupabaseSession | null) => {
      for (const callback of callbacks) callback(event, s);
    },
    unsubscribe,
  };
}

function signedInAs(client: SupabaseClient, id = USER_ID) {
  vi.spyOn(client.auth, "getSession").mockResolvedValue({
    data: { session: supabaseSession(id) },
    error: null,
  });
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

    function googleRedirectFor(returnTo: string | undefined, base?: string) {
      const client = fakeClient();
      const oauth = vi.spyOn(client.auth, "signInWithOAuth").mockResolvedValue({
        data: { provider: "google", url: "https://accounts.google.test" },
        error: null,
      });
      void createSupabaseAuthRepository(client, {
        redirectTo: base,
      }).signInWithGoogle(returnTo);
      return vi.waitFor(() => {
        expect(oauth).toHaveBeenCalled();
        return oauth.mock.calls[0]?.[0].options?.redirectTo;
      });
    }

    it("comes back to the page the user signed in from", async () => {
      await expect(
        googleRedirectFor("/spaces/1?view=grid", "https://commons.example/"),
      ).resolves.toBe("https://commons.example/spaces/1?view=grid");
    });

    // Supabase returns the session in the fragment, so a hash of our own would clash with it.
    it("leaves out the return path's hash", async () => {
      await expect(
        googleRedirectFor("/settings#profile", "https://commons.example/"),
      ).resolves.toBe("https://commons.example/settings");
    });

    it.each([
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "/.//evil.example",
      "/..//evil.example",
      "/%2e//evil.example",
      "/./\\evil.example",
      "https://evil.example/",
      "javascript:alert(1)",
      "//[x",
      "/.//[x",
      "settings",
    ])("comes back home rather than following %j", async (returnTo) => {
      await expect(
        googleRedirectFor(returnTo, "https://commons.example/"),
      ).resolves.toBe("https://commons.example/");
    });

    it("leaves Supabase's site URL in charge when no redirect is configured", async () => {
      await expect(googleRedirectFor("/settings")).resolves.toBeUndefined();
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

  describe("updateEmail", () => {
    const NEW_EMAIL = "new-reader@commons.test";

    it("asks Supabase to change the email, returning to the app from the link", async () => {
      const client = fakeClient();
      signedInAs(client);
      const update = vi.spyOn(client.auth, "updateUser").mockResolvedValue({
        data: { user: user() },
        error: null,
      });
      await createSupabaseAuthRepository(client, {
        redirectTo: "https://commons.test/",
      }).updateEmail(` ${NEW_EMAIL} `);
      expect(update).toHaveBeenCalledWith(
        { email: NEW_EMAIL },
        { emailRedirectTo: "https://commons.test/" },
      );
    });

    it.each([
      ["user_already_exists", 422],
      ["email_exists", 422],
    ])(
      "resolves like success when the address is taken (%s)",
      async (code, status) => {
        const client = fakeClient();
        signedInAs(client);
        vi.spyOn(client.auth, "updateUser").mockResolvedValue({
          data: { user: null },
          error: new AuthApiError("Email taken", status, code),
        });
        await expect(
          createSupabaseAuthRepository(client).updateEmail(NEW_EMAIL),
        ).resolves.toBeUndefined();
      },
    );

    it.each([
      [
        "an email rate limit",
        new AuthApiError("Rate limit", 429, "over_email_send_rate_limit"),
      ],
      [
        "an expired session",
        new AuthApiError("Session expired", 403, "session_expired"),
      ],
      ["a network failure", new AuthRetryableFetchError("Failed to fetch", 0)],
    ])("throws the generic message for %s", async (_, error) => {
      const client = fakeClient();
      signedInAs(client);
      vi.spyOn(client.auth, "updateUser").mockResolvedValue({
        data: { user: null },
        error,
      });
      await expect(
        createSupabaseAuthRepository(client).updateEmail(NEW_EMAIL),
      ).rejects.toThrow(UPDATE_EMAIL_ERROR);
    });

    it("refuses the current address without asking Supabase", async () => {
      const client = fakeClient();
      signedInAs(client);
      const update = vi.spyOn(client.auth, "updateUser");
      await expect(
        createSupabaseAuthRepository(client).updateEmail(EMAIL.toUpperCase()),
      ).rejects.toThrow(SAME_EMAIL_ERROR);
      expect(update).not.toHaveBeenCalled();
    });

    it("throws the generic message when signed out", async () => {
      const client = fakeClient();
      vi.spyOn(client.auth, "getSession").mockResolvedValue(signedOut());
      const update = vi.spyOn(client.auth, "updateUser");
      await expect(
        createSupabaseAuthRepository(client).updateEmail(NEW_EMAIL),
      ).rejects.toThrow(UPDATE_EMAIL_ERROR);
      expect(update).not.toHaveBeenCalled();
    });

    it("rejects an invalid email before asking Supabase", async () => {
      const client = fakeClient();
      signedInAs(client);
      const update = vi.spyOn(client.auth, "updateUser");
      await expect(
        createSupabaseAuthRepository(client).updateEmail("nope"),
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

  describe("isRecovering", () => {
    it("isn't recovering after an ordinary sign-in", async () => {
      const client = fakeClient();
      const { emit } = capture(client);
      signedInAs(client);
      const repo = createSupabaseAuthRepository(client);
      emit("SIGNED_IN", supabaseSession());
      expect(await repo.isRecovering()).toBe(false);
    });

    it("is recovering after a reset link signs the user in", async () => {
      const client = fakeClient();
      const { emit } = capture(client);
      signedInAs(client);
      const repo = createSupabaseAuthRepository(client);
      emit("PASSWORD_RECOVERY", supabaseSession());
      expect(await repo.isRecovering()).toBe(true);
    });

    it("waits for the link Supabase announces on a timer as it starts", async () => {
      const client = fakeClient();
      const { emit } = capture(client);
      signedInAs(client);
      const repo = createSupabaseAuthRepository(client);
      setTimeout(() => emit("PASSWORD_RECOVERY", supabaseSession()), 0);
      expect(await repo.isRecovering()).toBe(true);
    });

    it("stops once the new password is set", async () => {
      const client = fakeClient();
      const { emit } = capture(client);
      signedInAs(client);
      vi.spyOn(client.auth, "updateUser").mockResolvedValue({
        data: { user: user() },
        error: null,
      });
      const repo = createSupabaseAuthRepository(client);
      emit("PASSWORD_RECOVERY", supabaseSession());
      await repo.updatePassword("battery-staple");
      expect(await repo.isRecovering()).toBe(false);
    });

    it("keeps recovering when the new password is refused", async () => {
      const client = fakeClient();
      const { emit } = capture(client);
      signedInAs(client);
      vi.spyOn(client.auth, "updateUser").mockResolvedValue({
        data: { user: null },
        error: new AuthApiError("Weak password", 422, "weak_password"),
      });
      const repo = createSupabaseAuthRepository(client);
      emit("PASSWORD_RECOVERY", supabaseSession());
      await expect(repo.updatePassword("battery-staple")).rejects.toThrow();
      expect(await repo.isRecovering()).toBe(true);
    });

    it("stops when the user goes into the app instead", async () => {
      const client = fakeClient();
      const { emit } = capture(client);
      signedInAs(client);
      const repo = createSupabaseAuthRepository(client);
      emit("PASSWORD_RECOVERY", supabaseSession());
      await repo.endRecovery();
      expect(await repo.isRecovering()).toBe(false);
    });

    it("stops on sign-out", async () => {
      const client = fakeClient();
      const { emit } = capture(client);
      signedInAs(client);
      const repo = createSupabaseAuthRepository(client);
      emit("PASSWORD_RECOVERY", supabaseSession());
      emit("SIGNED_OUT", null);
      expect(await repo.isRecovering()).toBe(false);
    });

    it("isn't recovering for another user signed in since", async () => {
      const client = fakeClient();
      const { emit } = capture(client);
      signedInAs(client, "22222222-2222-4222-8222-222222222222");
      const repo = createSupabaseAuthRepository(client);
      emit("PASSWORD_RECOVERY", supabaseSession());
      expect(await repo.isRecovering()).toBe(false);
    });
  });

  describe("onSessionChange", () => {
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

const testServiceKey = import.meta.env.SUPABASE_TEST_SERVICE_ROLE_KEY;

describe.skipIf(!testUrl || !testKey || !testServiceKey)(
  "against local Supabase",
  () => {
    // A client per repository, so each test starts signed out.
    function freshClient(key: string) {
      return createClient(testUrl ?? "", key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }

    describeAuthRepositoryContract(
      "supabase",
      () => createSupabaseAuthRepository(freshClient(testKey ?? "")),
      // What following the emailed link does, without sending email: the admin
      // API makes the link's token, and verifying it fires PASSWORD_RECOVERY.
      async (email) => {
        const admin = freshClient(testServiceKey ?? "");
        const { data, error } = await admin.auth.admin.generateLink({
          type: "recovery",
          email,
        });
        if (error) throw error;
        const client = freshClient(testKey ?? "");
        const repo = createSupabaseAuthRepository(client);
        const verified = await client.auth.verifyOtp({
          token_hash: data.properties.hashed_token,
          type: "recovery",
        });
        if (verified.error) throw verified.error;
        return repo;
      },
    );
  },
);
