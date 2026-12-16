import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/lib/use-page-title";
import { LINK_CLASS } from "@/lib/link-class";
import { AuthField, AuthLayout } from "./AuthLayout";
import { SignUpSchema, credentialErrors } from "./auth-schema";
import type { CredentialErrors } from "./auth-schema";
import { returnPath } from "./return-path";
import { useSignUp } from "./use-auth";

export function SignUpPage() {
  usePageTitle("Create an account");
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<CredentialErrors>({});
  const navigate = useNavigate();
  const location = useLocation();
  const signUp = useSignUp();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = SignUpSchema.safeParse({ email, password });
    if (parsed.success) {
      setErrors({});
      signUp.mutate(parsed.data, {
        onSuccess: (session) => {
          if (session)
            void navigate(returnPath(location.state), { replace: true });
        },
      });
      return;
    }
    const next = credentialErrors(parsed.error);
    setErrors(next);
    (next.email ? emailRef : passwordRef).current?.focus();
  }

  // No session means the email is taken or needs confirming. Both get the same
  // message, so the page never confirms that an account exists.
  const awaitingEmail = signUp.isSuccess && signUp.data === null;

  return (
    <AuthLayout heading="Create your account">
      <form
        noValidate
        onSubmit={handleSubmit}
        aria-busy={signUp.isPending}
        className="space-y-6"
      >
        <AuthField
          id="signup-email"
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
          id="signup-password"
          label="Password"
          hint="At least 8 characters"
          inputRef={passwordRef}
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          error={errors.password}
        />

        {signUp.isError && (
          <p role="alert" className="text-destructive text-sm">
            Couldn&apos;t create your account. Please try again.
          </p>
        )}

        <p role="status" className="text-sm empty:hidden">
          {awaitingEmail && "Check your email to finish creating your account."}
        </p>

        <Button
          type="submit"
          disabled={signUp.isPending}
          className="h-11 w-full text-base"
        >
          {signUp.isPending ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="text-muted-foreground text-sm">
        Already have an account?{" "}
        <Link to="/login" state={location.state} className={LINK_CLASS}>
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
