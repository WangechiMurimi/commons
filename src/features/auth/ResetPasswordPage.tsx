import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/lib/use-page-title";
import { LINK_CLASS } from "@/lib/link-class";
import { AuthField, AuthLayout } from "./AuthLayout";
import { SAME_PASSWORD_ERROR, WEAK_PASSWORD_ERROR } from "./auth-repository";
import { NewPasswordSchema, credentialErrors } from "./auth-schema";
import { useUpdatePassword } from "./use-auth";
import { useRecovery } from "./use-session";

const REQUEST_AGAIN = (
  <Link to="/forgot-password" className={LINK_CLASS}>
    Request a new link
  </Link>
);

/**
 * Where the reset link lands; the link has already signed the user in. The form
 * shows only for that recovery session, so an ordinary signed-in tab can't change
 * the password without the current one.
 */
export function ResetPasswordPage() {
  usePageTitle("Choose a new password");
  const recovery = useRecovery();

  if (recovery.isLoading) {
    return (
      <p role="status" className="sr-only">
        Checking your link…
      </p>
    );
  }
  if (!recovery.isRecovering) {
    return (
      <AuthLayout heading="This link doesn't work">
        <p className="text-muted-foreground text-sm">
          Reset links work once and expire after a while. {REQUEST_AGAIN}
        </p>
      </AuthLayout>
    );
  }
  return <NewPasswordForm />;
}

// Refusals the user can fix by choosing another password. They are signed in by
// then, so these say nothing about other accounts.
const FIXABLE_REFUSALS = new Set([SAME_PASSWORD_ERROR, WEAK_PASSWORD_ERROR]);

function updateErrorMessage(error: Error) {
  return FIXABLE_REFUSALS.has(error.message)
    ? `${error.message}.`
    : "Couldn't update your password. The link may have expired.";
}

function NewPasswordForm() {
  const passwordRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const navigate = useNavigate();
  const updatePassword = useUpdatePassword();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = NewPasswordSchema.safeParse({ password });
    if (parsed.success) {
      setError(undefined);
      updatePassword.mutate(parsed.data.password, {
        onSuccess: () => void navigate("/", { replace: true }),
      });
      return;
    }
    setError(credentialErrors(parsed.error).password);
    passwordRef.current?.focus();
  }

  return (
    <AuthLayout heading="Choose a new password">
      <form
        noValidate
        onSubmit={handleSubmit}
        aria-busy={updatePassword.isPending}
        className="space-y-6"
      >
        <AuthField
          id="reset-password"
          label="New password"
          hint="At least 8 characters"
          inputRef={passwordRef}
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          error={error}
        />

        {updatePassword.error && (
          <p role="alert" className="text-destructive text-sm">
            {updateErrorMessage(updatePassword.error)}
          </p>
        )}

        <Button
          type="submit"
          disabled={updatePassword.isPending}
          className="h-11 w-full text-base"
        >
          {updatePassword.isPending ? "Updating…" : "Update password"}
        </Button>
      </form>

      <p className="text-muted-foreground text-sm">
        Link not working? {REQUEST_AGAIN}
      </p>
    </AuthLayout>
  );
}
