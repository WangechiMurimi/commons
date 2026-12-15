import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { OnboardingRepository } from "./onboarding-repository";

export const OnboardingRepositoryContext =
  createContext<OnboardingRepository | null>(null);

function useOnboardingRepository(): OnboardingRepository {
  const repository = useContext(OnboardingRepositoryContext);
  if (!repository)
    throw new Error("useOnboarding must be used inside <AppProviders>");
  return repository;
}

const onboardingKey = (userId: string | undefined) => ["onboarding", userId];

export type OnboardingStep = "started" | "deckTried" | "finished";

export function useOnboarding(userId: string | undefined) {
  const repository = useOnboardingRepository();
  return useQuery({
    queryKey: onboardingKey(userId),
    queryFn: () => repository.get(userId ?? ""),
    enabled: userId !== undefined,
  });
}

export function useMarkOnboarding() {
  const repository = useOnboardingRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, step }: { userId: string; step: OnboardingStep }) =>
      step === "started"
        ? repository.markStarted(userId)
        : step === "deckTried"
          ? repository.markDeckTried(userId)
          : repository.markFinished(userId),
    // The repository returns the full new state, so no refetch is needed.
    onSuccess: (state, { userId }) =>
      queryClient.setQueryData(onboardingKey(userId), state),
  });
}
