import { useSession } from "@/features/auth/use-session";
import { useMarkOnboarding, useOnboarding } from "./use-onboarding";

/**
 * Returns a function that records the first deck action for the checklist's third
 * step. It never waits on or throws from the write, so a failure can't get in the
 * way of the deck action that called it.
 */
export function useMarkDeckTried(): () => void {
  const userId = useSession().session?.userId;
  const onboarding = useOnboarding(userId);
  const { mutate } = useMarkOnboarding();

  return () => {
    if (userId === undefined || !onboarding.data) return;
    const { startedAt, deckTriedAt, finishedAt } = onboarding.data;
    // Only someone on the checklist has a step to tick; the rest would write for nothing.
    if (startedAt === null || finishedAt !== null) return;
    if (deckTriedAt !== null) return;
    mutate({ userId, step: "deckTried" });
  };
}
