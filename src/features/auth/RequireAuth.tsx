import { Navigate, Outlet, useLocation } from "react-router";
import { useSession } from "./use-session";

/** Renders its child routes only with a session; otherwise sends the visitor to sign in. */
export function RequireAuth() {
  const { isLoading, session } = useSession();
  const location = useLocation();

  if (isLoading) {
    // Nothing visible, so a signed-in user doesn't see the sign-in page flash past.
    return (
      <p role="status" className="sr-only">
        Checking your session…
      </p>
    );
  }
  if (!session) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }
  return <Outlet />;
}
