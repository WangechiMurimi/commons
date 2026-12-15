import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import type { Query } from "@tanstack/react-query";
import { SPACES_KEY } from "@/features/spaces/query-keys";
import type { Space } from "@/features/spaces/space-schema";

// Members of a shared space see each other's changes by asking again, not by a
// live connection (ADR 0012). Updates arrive within this long, not instantly.
export const SHARED_POLL_MS = 30_000;

// A hidden tab stops asking; coming back to the window refetches, which is
// react-query's default and is left on.
const WHILE_VISIBLE = { refetchIntervalInBackground: false } as const;

const hasSharedSpace = (spaces: Space[] | undefined) =>
  spaces?.some((space) => space.shared) ?? false;

/** The space list, polled only once it holds a shared space. */
export const spacesPolling = {
  ...WHILE_VISIBLE,
  refetchInterval: (query: Query<Space[]>) =>
    hasSharedSpace(query.state.data) ? SHARED_POLL_MS : false,
};

/** Always polled: members are only listed for a shared space. */
export const membersPolling = {
  ...WHILE_VISIBLE,
  refetchInterval: SHARED_POLL_MS,
};

/**
 * Items are listed across every space, so they are polled when the user is in
 * any shared one and left alone when all their spaces are personal. This
 * watches the space list's cache without fetching it, so it needs no spaces
 * repository.
 */
export function useItemsPolling(): {
  refetchInterval: number | false;
  refetchIntervalInBackground: boolean;
} {
  const queryClient = useQueryClient();
  // A new function each render would make React resubscribe on every render.
  const subscribe = useCallback(
    (onChange: () => void) => queryClient.getQueryCache().subscribe(onChange),
    [queryClient],
  );
  const inSharedSpace = useSyncExternalStore(subscribe, () =>
    hasSharedSpace(queryClient.getQueryData<Space[]>(SPACES_KEY)),
  );
  return {
    ...WHILE_VISIBLE,
    refetchInterval: inSharedSpace ? SHARED_POLL_MS : false,
  };
}
