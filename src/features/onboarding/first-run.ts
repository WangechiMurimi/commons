import type { OnboardingState } from "./onboarding-schema";

export type FirstRun =
  | { kind: "hidden" }
  | { kind: "start" }
  | { kind: "finishSilently" }
  | {
      kind: "show";
      steps: { space: boolean; link: boolean; deck: boolean };
      allDone: boolean;
    };

type FirstRunInput = {
  state: OnboardingState;
  spaceCount: number;
  itemCount: number;
};

// Pure: the home page calls this from a hook, so it must not touch storage or React.
export function firstRun({
  state,
  spaceCount,
  itemCount,
}: FirstRunInput): FirstRun {
  if (state.finishedAt !== null) {
    return { kind: "hidden" };
  }

  if (state.startedAt === null) {
    // An account with data but no checklist state predates onboarding; don't show it a checklist.
    if (spaceCount === 0 && itemCount === 0) {
      return { kind: "start" };
    }
    return { kind: "finishSilently" };
  }

  // Checked against the started state rather than the data, so the checklist survives step 1 (a space now exists).
  const steps = {
    space: spaceCount > 0,
    link: itemCount > 0,
    deck: state.deckTriedAt !== null,
  };
  return {
    kind: "show",
    steps,
    allDone: steps.space && steps.link && steps.deck,
  };
}
