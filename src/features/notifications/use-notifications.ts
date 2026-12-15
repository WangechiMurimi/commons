import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { NotificationPrefsPatch } from "./notification-schema";
import type { NotificationsRepository } from "./notifications-repository";

export const NotificationsRepositoryContext =
  createContext<NotificationsRepository | null>(null);

const PREFS_KEY = ["notification-prefs"];

function useNotificationsRepository(): NotificationsRepository {
  const repository = useContext(NotificationsRepositoryContext);
  if (!repository)
    throw new Error(
      "The notification hooks must be used inside <AppProviders>",
    );
  return repository;
}

export function useNotificationPrefs() {
  const repository = useNotificationsRepository();
  return useQuery({ queryKey: PREFS_KEY, queryFn: () => repository.get() });
}

export function useUpdateNotificationPrefs() {
  const repository = useNotificationsRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: NotificationPrefsPatch) => repository.update(patch),
    // Refetch rather than write the reply in, so replies landing out of order
    // can't leave an older row in the cache.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: PREFS_KEY }),
  });
}
