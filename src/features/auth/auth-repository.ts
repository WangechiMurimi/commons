import {
  EmailSchema,
  PasswordSchema,
  SignInSchema,
  SignUpSchema,
} from "./auth-schema";
import type { Session, SignIn, SignUp } from "./auth-schema";

export type Account = { email: string; password: string };

// One message for every credential failure, so the UI cannot reveal whether an account exists.
export const GENERIC_SIGN_IN_ERROR = "Invalid email or password";

// The user is signed in when these apply, so they reveal nothing about other accounts.
export const SAME_PASSWORD_ERROR =
  "Choose a password different from your current one";
export const WEAK_PASSWORD_ERROR =
  "That password is too easy to guess. Choose another one";
export const UPDATE_PASSWORD_ERROR = "Could not update the password";

// The signed-in user's own address, so saying so reveals nothing about others.
export const SAME_EMAIL_ERROR = "That is already your email";
// One message for every other failure. A taken address isn't one of them: it
// resolves like success, so changing the email can't reveal whether an account exists.
export const UPDATE_EMAIL_ERROR = "Could not change the email. Try again later";

type SessionListener = (session: Session | null) => void;

export interface AuthRepository {
  /** Validates with SignInSchema (throws ZodError); any credential failure throws GENERIC_SIGN_IN_ERROR. */
  signInWithPassword(input: SignIn): Promise<Session>;
  /**
   * `returnTo` is the page to land on after Google sends the user back. Only a
   * same-origin path is followed; anything else comes back home. Only the
   * Supabase repository uses it, since the in-memory one never leaves the page,
   * so its redirect cases are unit-tested there rather than in the contract suite.
   */
  signInWithGoogle(returnTo?: string): Promise<Session>;
  /**
   * Validates with SignUpSchema (throws ZodError). Resolves null, with no session,
   * when the email is taken, so sign-up cannot reveal whether an account exists.
   */
  signUp(input: SignUp): Promise<Session | null>;
  signOut(): Promise<void>;
  /** Validates the email (throws ZodError); resolves the same way whether or not the account exists. */
  requestPasswordReset(email: string): Promise<void>;
  /**
   * Sets a new password for the signed-in user, including one signed in by a
   * password-reset link. Validates with PasswordSchema (throws ZodError). Throws
   * SAME_PASSWORD_ERROR or WEAK_PASSWORD_ERROR when the password is refused, and
   * UPDATE_PASSWORD_ERROR for anything else, such as no one being signed in.
   */
  updatePassword(password: string): Promise<void>;
  /**
   * Asks to change the signed-in user's email. With Supabase's secure email
   * change, links go to both the current and the new address, and the address
   * changes only once both are followed, so the session keeps the current one
   * until then. Validates with EmailSchema (throws ZodError). Resolves the same
   * way when the address belongs to another account, which keeps its own. Throws SAME_EMAIL_ERROR for the current address and
   * UPDATE_EMAIL_ERROR for anything else, such as no one being signed in.
   */
  updateEmail(email: string): Promise<void>;
  /**
   * Whether this session was opened by a password reset link and its new password
   * isn't set yet. Only then may the reset form change the password without the
   * current one. On Supabase this follows the PASSWORD_RECOVERY event, which fires
   * only after the client has read the link, so wait for that (getSession) first.
   */
  isRecovering(): Promise<boolean>;
  /**
   * Ends recovery without changing the password, for when the user goes into the
   * app instead of setting one, so the reset form can't be reopened later from this
   * session. Keeps the session. Does nothing when not recovering.
   */
  endRecovery(): Promise<void>;
  getSession(): Promise<Session | null>;
  /**
   * Called on every sign-in and sign-out, including the sign-in a password-reset
   * link makes. Returns an unsubscribe function.
   */
  onSessionChange(listener: SessionListener): () => void;
}

export function createInMemoryAuthRepository(
  opts: {
    accounts?: Account[];
    signedInAs?: string;
    recovering?: boolean;
  } = {},
): AuthRepository {
  const accounts = (opts.accounts ?? []).map((a) => ({
    ...a,
    userId: crypto.randomUUID(),
  }));
  const listeners = new Set<SessionListener>();

  function findAccount(email: string) {
    return accounts.find((a) => a.email.toLowerCase() === email.toLowerCase());
  }

  let session: Session | null = null;
  if (opts.signedInAs !== undefined) {
    const account = findAccount(opts.signedInAs);
    if (!account) {
      throw new Error(`No account for signedInAs: ${opts.signedInAs}`);
    }
    session = { userId: account.userId, email: account.email };
  }
  if (opts.recovering && !session) {
    throw new Error(
      "recovering needs signedInAs: a reset link opens a session",
    );
  }
  let recovering = opts.recovering ?? false;

  function setSession<T extends Session | null>(next: T): T {
    session = next;
    recovering = false;
    for (const listener of listeners) listener(next);
    return next;
  }

  return {
    async signInWithPassword(input) {
      const { email, password } = SignInSchema.parse(input);
      const account = findAccount(email);
      if (!account || account.password !== password) {
        throw new Error(GENERIC_SIGN_IN_ERROR);
      }
      return setSession({ userId: account.userId, email: account.email });
    },
    async signInWithGoogle() {
      return setSession({
        userId: crypto.randomUUID(),
        email: "reader@gmail.example",
      });
    },
    async signUp(input) {
      const { email, password } = SignUpSchema.parse(input);
      if (findAccount(email)) return null;
      const account = { email, password, userId: crypto.randomUUID() };
      accounts.push(account);
      return setSession({ userId: account.userId, email });
    },
    async signOut() {
      setSession(null);
    },
    async requestPasswordReset(email) {
      EmailSchema.parse(email);
    },
    async updatePassword(password) {
      const next = PasswordSchema.parse(password);
      const account = accounts.find((a) => a.userId === session?.userId);
      if (!account) throw new Error(UPDATE_PASSWORD_ERROR);
      if (account.password === next) throw new Error(SAME_PASSWORD_ERROR);
      account.password = next;
      recovering = false;
    },
    async updateEmail(email) {
      const next = EmailSchema.parse(email);
      if (!session) throw new Error(UPDATE_EMAIL_ERROR);
      if (session.email.toLowerCase() === next.toLowerCase()) {
        throw new Error(SAME_EMAIL_ERROR);
      }
      // Nothing more: there are no inboxes here to confirm from, so the change
      // stays pending, as it would on Supabase until both links are followed.
    },
    async isRecovering() {
      return recovering;
    },
    async endRecovery() {
      recovering = false;
    },
    async getSession() {
      return session;
    },
    onSessionChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
