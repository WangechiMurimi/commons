import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { useItemsPolling } from "@/features/sharing/shared-polling";
import type { NewItem } from "./item-schema";
import type { ItemsRepository } from "./items-repository";
import type { RestoreDays } from "./rules";

export const ItemsRepositoryContext = createContext<ItemsRepository | null>(
  null,
);

const ITEMS_KEY = ["items"];

export function useItemsRepository(): ItemsRepository {
  const repository = useContext(ItemsRepositoryContext);
  if (!repository)
    throw new Error("Item hooks must be used inside <AppProviders>");
  return repository;
}

export function useItems() {
  const repository = useItemsRepository();
  const polling = useItemsPolling();
  return useQuery({
    queryKey: ITEMS_KEY,
    queryFn: () => repository.list(),
    ...polling,
  });
}

function useItemsMutation<TInput, TResult>(
  run: (repository: ItemsRepository, input: TInput) => Promise<TResult>,
) {
  const repository = useItemsRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) => run(repository, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ITEMS_KEY }),
  });
}

export const useSaveItem = () =>
  useItemsMutation((repo, input: NewItem) => repo.save(input));
export const useReleaseItem = () =>
  useItemsMutation((repo, id: string) => repo.release(id));
export const useFinishItem = () =>
  useItemsMutation((repo, id: string) => repo.finish(id));
export const useRenameItem = () =>
  useItemsMutation((repo, input: { id: string; title: string }) =>
    repo.rename(input.id, input.title),
  );
export const useMarkUnfinished = () =>
  useItemsMutation((repo, input: { id: string; stop: string }) =>
    repo.markUnfinished(input.id, input.stop),
  );
export const useSetBackItem = () =>
  useItemsMutation((repo, id: string) => repo.setBack(id));
export const useRestoreItem = () =>
  useItemsMutation((repo, { id, days }: { id: string; days?: RestoreDays }) =>
    repo.restore(id, days),
  );
