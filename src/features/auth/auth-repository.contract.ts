import { ZodError } from "zod";
import {
  GENERIC_SIGN_IN_ERROR,
  SAME_PASSWORD_ERROR,
  UPDATE_PASSWORD_ERROR,
} from "./auth-repository";
import type { AuthRepository } from "./auth-repository";
import type { Session } from "./auth-schema";

const PASSWORD = "correct-horse";
const NEW_PASSWORD = "battery-staple";

// Unique per test so the suite can run against a shared Supabase instance.
function freshEmail() {
  return `reader-${crypto.randomUUID()}@commons.test`;
}

/**
 * One suite for every AuthRepository implementation (in-memory now, Supabase later).
 * Assumes email confirmation is off, as it is in local Supabase, so sign-up starts a session.
 * Google sign-in is left out: on Supabase it is a browser redirect.
 */
export function describeAuthRepositoryContract(
  name: string,
  makeRepository: () => AuthRepository,
  /**
   * Opens a fresh repository the way following a password reset email does, for an
   * account that already exists with this password. On Supabase that is verifying a
   * recovery token, which fires PASSWORD_RECOVERY.
   */
  followResetLink: (email: string, password: string) => Promise<AuthRepository>,
) {
  describe(`${name} AuthRepository contract`, () => {
    let repo: AuthRepository;
    beforeEach(() => {
      repo = makeRepository();
    });

    it("has no session on a new repository", async () => {
      expect(await repo.getSession()).toBeNull();
    });

    it("signs up a new account and starts its session", async () => {
      const email = freshEmail();
      const session = await repo.signUp({ email, password: PASSWORD });
      expect(session).toMatchObject({ email });
      expect(await repo.getSession()).toEqual(session);
    });

    it("rejects an invalid sign-up with a ZodError", async () => {
      await expect(
        repo.signUp({ email: "nope", password: "short" }),
      ).rejects.toBeInstanceOf(ZodError);
    });

    it("does not reveal that an email is taken when signing up again", async () => {
      const email = freshEmail();
      await repo.signUp({ email, password: PASSWORD });
      await repo.signOut();
      expect(
        await repo.signUp({ email, password: "another-password" }),
      ).toBeNull();
      expect(await repo.getSession()).toBeNull();
    });

    it("signs out and clears the session", async () => {
      await repo.signUp({ email: freshEmail(), password: PASSWORD });
      await repo.signOut();
      expect(await repo.getSession()).toBeNull();
    });

    it("signs back in to the same user", async () => {
      const email = freshEmail();
      const first = await repo.signUp({ email, password: PASSWORD });
      await repo.signOut();
      const again = await repo.signInWithPassword({
        email,
        password: PASSWORD,
      });
      expect(again).toEqual(first);
      expect(await repo.getSession()).toEqual(again);
    });

    it("gives the generic error for a wrong password and an unknown email", async () => {
      const email = freshEmail();
      await repo.signUp({ email, password: PASSWORD });
      await repo.signOut();
      await expect(
        repo.signInWithPassword({ email, password: "wrong-password" }),
      ).rejects.toThrow(GENERIC_SIGN_IN_ERROR);
      await expect(
        repo.signInWithPassword({ email: freshEmail(), password: PASSWORD }),
      ).rejects.toThrow(GENERIC_SIGN_IN_ERROR);
      expect(await repo.getSession()).toBeNull();
    });

    it("tells listeners about sign-in and sign-out until they unsubscribe", async () => {
      const seen: (Session | null)[] = [];
      const unsubscribe = repo.onSessionChange((s) => seen.push(s));
      const session = await repo.signUp({
        email: freshEmail(),
        password: PASSWORD,
      });
      await repo.signOut();
      unsubscribe();
      await repo.signInWithPassword({
        email: session?.email ?? "",
        password: PASSWORD,
      });
      expect(seen).toEqual([session, null]);
    });

    it("accepts a password reset for known and unknown emails alike", async () => {
      const email = freshEmail();
      await repo.signUp({ email, password: PASSWORD });
      await expect(repo.requestPasswordReset(email)).resolves.toBeUndefined();
      await expect(
        repo.requestPasswordReset(freshEmail()),
      ).resolves.toBeUndefined();
    });

    it("rejects a password reset for an invalid email with a ZodError", async () => {
      await expect(repo.requestPasswordReset("nope")).rejects.toBeInstanceOf(
        ZodError,
      );
    });

    it("updates the password, so only the new one signs in", async () => {
      const email = freshEmail();
      await repo.signUp({ email, password: PASSWORD });
      await repo.updatePassword(NEW_PASSWORD);
      await repo.signOut();
      await expect(
        repo.signInWithPassword({ email, password: PASSWORD }),
      ).rejects.toThrow(GENERIC_SIGN_IN_ERROR);
      await expect(
        repo.signInWithPassword({ email, password: NEW_PASSWORD }),
      ).resolves.toMatchObject({ email });
    });

    it("refuses the current password as the new one", async () => {
      await repo.signUp({ email: freshEmail(), password: PASSWORD });
      await expect(repo.updatePassword(PASSWORD)).rejects.toThrow(
        SAME_PASSWORD_ERROR,
      );
    });

    it("rejects a short new password with a ZodError", async () => {
      await repo.signUp({ email: freshEmail(), password: PASSWORD });
      await expect(repo.updatePassword("short")).rejects.toBeInstanceOf(
        ZodError,
      );
    });

    it("refuses to update the password when signed out", async () => {
      await expect(repo.updatePassword(NEW_PASSWORD)).rejects.toThrow(
        UPDATE_PASSWORD_ERROR,
      );
    });
  });
}
