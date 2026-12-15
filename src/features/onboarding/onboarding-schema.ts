import { z } from "zod";

export const OnboardingStateSchema = z.object({
  startedAt: z.iso.datetime().nullable(),
  deckTriedAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
});
export type OnboardingState = z.infer<typeof OnboardingStateSchema>;

export const EMPTY_ONBOARDING: OnboardingState = {
  startedAt: null,
  deckTriedAt: null,
  finishedAt: null,
};
