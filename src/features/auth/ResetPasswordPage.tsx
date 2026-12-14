import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/lib/use-page-title";
import { AUTH_LINK_CLASS, AuthField, AuthLayout } from "./AuthLayout";
import { NewPasswordSchema, credentialErrors } from "./auth-schema";
import { useUpdatePassword } from "./use-auth";
import { useRecovery } from "./use-session";

const REQUEST_AGAIN = (
  <Link to="/forgot-password" className={AUTH_LINK_CLASS}>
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

        {updatePassword.isError && (
          <p role="alert" className="text-destructive text-sm">
            Couldn&apos;t update your password. The link may have expired.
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
