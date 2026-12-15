import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/lib/use-page-title";
import { GENERIC_SIGN_IN_ERROR } from "./auth-repository";
import { AUTH_LINK_CLASS, AuthField, AuthLayout } from "./AuthLayout";
import { SignInSchema, credentialErrors } from "./auth-schema";
import type { CredentialErrors } from "./auth-schema";
import { returnPath } from "./return-path";
import { useGoogleSignIn, useSignIn } from "./use-auth";

export function LoginPage() {
  usePageTitle("Sign in");
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<CredentialErrors>({});
  const navigate = useNavigate();
  const location = useLocation();
  const signIn = useSignIn();
  const googleSignIn = useGoogleSignIn();
  const busy = signIn.isPending || googleSignIn.isPending;

  function goBack() {
    void navigate(returnPath(location.state), { replace: true });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = SignInSchema.safeParse({ email, password });
    if (parsed.success) {
      setErrors({});
      googleSignIn.reset();
      signIn.mutate(parsed.data, { onSuccess: goBack });
      return;
    }
    const next = credentialErrors(parsed.error);
    setErrors(next);
    // Move focus to the first invalid field so keyboard and screen-reader users land on the problem.
    (next.email ? emailRef : passwordRef).current?.focus();
  }

  return (
    <AuthLayout heading="Welcome back">
      <form
        noValidate
        onSubmit={handleSubmit}
        aria-busy={signIn.isPending}
        className="space-y-6"
      >
        <AuthField
          id="login-email"
          label="Email"
          inputRef={emailRef}
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          error={errors.email}
        />

        <AuthField
          id="login-password"
          label="Password"
          footer={
            <Link
              to="/forgot-password"
              className={`${AUTH_LINK_CLASS} text-sm`}
            >
              Forgot password?
            </Link>
          }
          inputRef={passwordRef}
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          error={errors.password}
        />

        {signIn.isError && (
          // Fixed text on purpose: never echo the underlying error, so nothing about the account leaks.
          <p role="alert" className="text-destructive text-sm">
            {GENERIC_SIGN_IN_ERROR}
          </p>
        )}

        <Button type="submit" disabled={busy} className="h-11 w-full text-base">
          {signIn.isPending ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <div className="text-muted-foreground flex items-center gap-4 text-sm">
        <span className="bg-border h-px flex-1" aria-hidden="true" />
        <span>or</span>
        <span className="bg-border h-px flex-1" aria-hidden="true" />
      </div>

      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => {
          signIn.reset();
          googleSignIn.mutate(returnPath(location.state), {
            onSuccess: goBack,
          });
        }}
        className="h-11 w-full text-base"
      >
        Continue with Google
      </Button>

      {googleSignIn.isError && (
        <p role="alert" className="text-destructive text-sm">
          Could not sign in with Google. Please try again.
        </p>
      )}

      <p className="text-muted-foreground text-sm">
        New here?{" "}
        {/* Carries the guard's return path, so a new account lands where sign-in would. */}
        <Link to="/signup" state={location.state} className={AUTH_LINK_CLASS}>
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
