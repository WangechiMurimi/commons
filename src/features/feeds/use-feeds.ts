import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { NewFeed } from "./feed-schema";
import type { FeedsRepository } from "./feeds-repository";

export const FeedsRepositoryContext = createContext<FeedsRepository | null>(
  null,
);

const FEEDS_KEY = ["feeds"];

function useFeedsRepository(): FeedsRepository {
  const repository = useContext(FeedsRepositoryContext);
  if (!repository)
    throw new Error("useFeeds must be used inside <AppProviders>");
  return repository;
}

export function useFeeds() {
  const repository = useFeedsRepository();
  return useQuery({ queryKey: FEEDS_KEY, queryFn: () => repository.list() });
}

function useFeedsMutation<TInput, TResult>(
  run: (repository: FeedsRepository, input: TInput) => Promise<TResult>,
) {
  const repository = useFeedsRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) => run(repository, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: FEEDS_KEY }),
  });
}

export function useAddFeed() {
  return useFeedsMutation((repo, input: NewFeed) => repo.add(input));
}

export function useRemoveFeed() {
  return useFeedsMutation((repo, id: string) => repo.remove(id));
}
