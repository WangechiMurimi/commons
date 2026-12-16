import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/lib/use-page-title";
import { LINK_CLASS } from "@/lib/link-class";
import { AuthField, AuthLayout } from "./AuthLayout";
import { EmailSchema } from "./auth-schema";
import { useRequestPasswordReset } from "./use-auth";

export function ForgotPasswordPage() {
  usePageTitle("Forgot password");
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const requestReset = useRequestPasswordReset();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = EmailSchema.safeParse(email);
    if (parsed.success) {
      setError(undefined);
      requestReset.mutate(parsed.data);
      return;
    }
    setError(parsed.error.issues[0]?.message);
    emailRef.current?.focus();
  }

  return (
    <AuthLayout heading="Reset your password">
      <p className="text-muted-foreground text-base leading-relaxed">
        Enter your email and we&apos;ll send you a link to choose a new
        password.
      </p>

      <form
        noValidate
        onSubmit={handleSubmit}
        aria-busy={requestReset.isPending}
        className="space-y-6"
      >
        <AuthField
          id="forgot-email"
          label="Email"
          inputRef={emailRef}
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          error={error}
        />

        {requestReset.isError && (
          <p role="alert" className="text-destructive text-sm">
            Couldn&apos;t send the reset link. Please try again.
          </p>
        )}

        {/* The same message whether or not the account exists, so the page never confirms one. */}
        <p role="status" className="text-sm empty:hidden">
          {requestReset.isSuccess &&
            "If an account exists for that email, we've sent a link to reset your password."}
        </p>

        <Button
          type="submit"
          disabled={requestReset.isPending}
          className="h-11 w-full text-base"
        >
          {requestReset.isPending ? "Sending…" : "Send reset link"}
        </Button>
      </form>

      <p className="text-muted-foreground text-sm">
        <Link to="/login" className={LINK_CLASS}>
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
