import { useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useEndRecovery, useSession } from "./use-session";

/** Renders its child routes only with a session; otherwise sends the visitor to sign in. */
export function RequireAuth() {
  const { isLoading, session } = useSession();
  const location = useLocation();
  // Set once a session has been seen here, so losing it later means the user signed out.
  const [hadSession, setHadSession] = useState(false);
  if (session && !hadSession) setHadSession(true);
  // The reset page sits outside this guard, so reaching any page in here means the
  // user chose the app over setting a new password.
  useEndRecovery(session !== null);

  if (isLoading) {
    // Nothing visible, so a signed-in user doesn't see the sign-in page flash past.
    return (
      <p role="status" className="sr-only">
        Checking your session…
      </p>
    );
  }
  if (!session) {
    // Signing out isn't an attempt to open this page, so only a visitor who arrived
    // signed out is sent back to it after signing in.
    if (hadSession) return <Navigate to="/login" replace />;
    // No hash: router state lives in history, and an OAuth redirect that failed to
    // make a session can leave tokens in the fragment.
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }
  return <Outlet />;
}
