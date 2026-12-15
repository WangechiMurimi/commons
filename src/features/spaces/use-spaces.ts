import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { spacesPolling } from "@/features/sharing/shared-polling";
import { SPACES_KEY } from "./query-keys";
import type { NewSpace } from "./space-schema";
import type { SpacesRepository } from "./spaces-repository";

export const SpacesRepositoryContext = createContext<SpacesRepository | null>(
  null,
);

function useSpacesRepository(): SpacesRepository {
  const repository = useContext(SpacesRepositoryContext);
  if (!repository)
    throw new Error("useSpaces must be used inside <AppProviders>");
  return repository;
}

export function useSpaces() {
  const repository = useSpacesRepository();
  return useQuery({
    queryKey: SPACES_KEY,
    queryFn: () => repository.list(),
    ...spacesPolling,
  });
}

function useSpacesMutation<TInput, TResult>(
  run: (repository: SpacesRepository, input: TInput) => Promise<TResult>,
) {
  const repository = useSpacesRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) => run(repository, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SPACES_KEY }),
  });
}

export function useCreateSpace() {
  return useSpacesMutation((repo, input: NewSpace) => repo.create(input));
}

export function useRenameSpace() {
  return useSpacesMutation((repo, input: { id: string; name: string }) =>
    repo.rename(input.id, input.name),
  );
}

export function useDeleteSpace() {
  return useSpacesMutation((repo, id: string) => repo.remove(id));
}
