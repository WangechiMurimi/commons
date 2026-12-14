import { useEffect, useState } from "react";
import type { Session } from "./auth-schema";
import { useAuthRepository } from "./use-auth";

type SessionState = { isLoading: boolean; session: Session | null };

/** The current session, kept in sync with sign-in and sign-out. */
export function useSession(): SessionState {
  const repository = useAuthRepository("useSession");
  const [state, setState] = useState<SessionState>({
    isLoading: true,
    session: null,
  });

  useEffect(() => {
    let active = true;
    // A change that arrives while getSession is in flight is newer than its result.
    let changed = false;
    const unsubscribe = repository.onSessionChange((session) => {
      changed = true;
      setState({ isLoading: false, session });
    });
    repository.getSession().then(
      (session) => {
        if (active && !changed) setState({ isLoading: false, session });
      },
      () => {
        if (active && !changed) setState({ isLoading: false, session: null });
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [repository]);

  return state;
}

type RecoveryState = { isLoading: boolean; isRecovering: boolean };

/** Whether this visit came from a password reset link, read once on arrival. */
export function useRecovery(): RecoveryState {
  const repository = useAuthRepository("useRecovery");
  const [state, setState] = useState<RecoveryState>({
    isLoading: true,
    isRecovering: false,
  });

  useEffect(() => {
    let active = true;
    repository.isRecovering().then(
      (isRecovering) => {
        if (active) setState({ isLoading: false, isRecovering });
      },
      () => {
        if (active) setState({ isLoading: false, isRecovering: false });
      },
    );
    return () => {
      active = false;
    };
  }, [repository]);

  return state;
}
