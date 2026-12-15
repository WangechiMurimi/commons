import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { SPACES_KEY } from "@/features/spaces/query-keys";
import { membersPolling } from "./shared-polling";
import type { SharingRepository } from "./sharing-repository";

export const SharingRepositoryContext = createContext<SharingRepository | null>(
  null,
);

function useSharingRepository(): SharingRepository {
  const repository = useContext(SharingRepositoryContext);
  if (!repository)
    throw new Error("Sharing hooks must be used inside <AppProviders>");
  return repository;
}

const membersKey = (spaceId: string) => ["members", spaceId];

export function useMembers(spaceId: string) {
  const repository = useSharingRepository();
  return useQuery({
    queryKey: membersKey(spaceId),
    queryFn: () => repository.listMembers(spaceId),
    ...membersPolling,
  });
}

/** `null` for a link that failed to parse: nothing is fetched. */
export function useInvitePreview(token: string | null) {
  const repository = useSharingRepository();
  return useQuery({
    queryKey: ["invite-preview", token],
    queryFn: () => repository.previewInvite(token ?? ""),
    enabled: token !== null,
    // A failed link stays failed; retrying would only delay the message.
    retry: false,
  });
}

export function useCreateInvite() {
  const repository = useSharingRepository();
  return useMutation({
    mutationFn: (spaceId: string) => repository.createInvite(spaceId),
  });
}

export function useRevokeInvite() {
  const repository = useSharingRepository();
  return useMutation({
    mutationFn: (inviteId: string) => repository.revokeInvite(inviteId),
  });
}

export function useAcceptInvite() {
  const repository = useSharingRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => repository.acceptInvite(token),
    // The joined space and its items now belong in the lists.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: SPACES_KEY }),
        queryClient.invalidateQueries({ queryKey: ["items"] }),
      ]),
  });
}

export function useRemoveMember(spaceId: string) {
  const repository = useSharingRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => repository.removeMember(spaceId, userId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: membersKey(spaceId) }),
  });
}

export function useLeaveSpace(spaceId: string) {
  const repository = useSharingRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => repository.leaveSpace(spaceId),
    // The space leaves the list, and its items stop being visible.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: SPACES_KEY }),
        queryClient.invalidateQueries({ queryKey: ["items"] }),
      ]),
  });
}

export function useMarkOpened(spaceId: string) {
  const repository = useSharingRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => repository.markOpened(spaceId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: membersKey(spaceId) }),
  });
}
