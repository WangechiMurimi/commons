import { useEffect, useRef } from "react";
import { useSession } from "@/features/auth/use-session";
import { useItems } from "@/features/items/use-items";
import { useSpaces } from "@/features/spaces/use-spaces";
import { firstRun } from "./first-run";
import type { FirstRun } from "./first-run";
import { useMarkOnboarding, useOnboarding } from "./use-onboarding";
import type { OnboardingStep } from "./use-onboarding";

type Steps = { space: boolean; link: boolean; deck: boolean };

export type FirstRunStatus =
  | { status: "loading" }
  | { status: "hidden" }
  | { status: "show"; steps: Steps; skip: () => void };

const SIDE_EFFECT_STEP: Partial<Record<FirstRun["kind"], OnboardingStep>> = {
  start: "started",
  finishSilently: "finished",
};

export function useFirstRun(): FirstRunStatus {
  const { isLoading: sessionLoading, session } = useSession();
  const userId = session?.userId;
  const onboarding = useOnboarding(userId);
  const spaces = useSpaces();
  const items = useItems();
  const { mutate, isError: writeFailed } = useMarkOnboarding();

  // A failed read must not block the home page, so an error counts as "nothing to show".
  const failed = onboarding.isError || spaces.isError || items.isError;
  // A finished checklist needs no data, so a returning user never waits on the other reads.
  const finished =
    onboarding.data !== undefined && onboarding.data.finishedAt !== null;
  const loading =
    !finished &&
    (sessionLoading ||
      (userId !== undefined &&
        (onboarding.data === undefined ||
          spaces.data === undefined ||
          items.data === undefined)));

  const result: FirstRun | null =
    !failed &&
    !finished &&
    !loading &&
    userId !== undefined &&
    onboarding.data &&
    spaces.data &&
    items.data
      ? firstRun({
          state: onboarding.data,
          spaceCount: spaces.data.length,
          itemCount: items.data.length,
        })
      : null;

  const step: OnboardingStep | undefined = result
    ? (SIDE_EFFECT_STEP[result.kind] ??
      (result.kind === "show" && result.allDone ? "finished" : undefined))
    : undefined;

  // Each step is written at most once per mount: StrictMode reruns effects, and a
  // refetch can hand back the same state before the write lands.
  const written = useRef(new Set<string>());
  useEffect(() => {
    if (!step || userId === undefined) return;
    const key = `${userId}:${step}`;
    if (written.current.has(key)) return;
    written.current.add(key);
    mutate({ userId, step });
  }, [step, userId, mutate]);

  if (failed || finished || (!loading && userId === undefined)) {
    return { status: "hidden" };
  }
  if (!result) return { status: "loading" };
  if (result.kind === "show") {
    return {
      status: "show",
      steps: result.steps,
      skip: () => {
        if (userId !== undefined) mutate({ userId, step: "finished" });
      },
    };
  }
  // start and finishSilently resolve to show/hidden once their write lands; if it
  // fails the state never changes, so give up rather than wait forever.
  if (result.kind === "hidden" || writeFailed) return { status: "hidden" };
  return { status: "loading" };
}
