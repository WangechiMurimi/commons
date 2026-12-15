import { describe, expect, it } from "vitest";
import { firstRun } from "./first-run";
import { EMPTY_ONBOARDING, type OnboardingState } from "./onboarding-schema";

const STARTED = "2026-12-14T09:00:00.000Z";
const TRIED = "2026-12-14T09:05:00.000Z";
const FINISHED = "2026-12-14T09:10:00.000Z";

const started: OnboardingState = { ...EMPTY_ONBOARDING, startedAt: STARTED };

describe("firstRun", () => {
  it("is hidden once finishedAt is set", () => {
    const state: OnboardingState = {
      startedAt: STARTED,
      deckTriedAt: TRIED,
      finishedAt: FINISHED,
    };
    expect(firstRun({ state, spaceCount: 0, itemCount: 0 })).toEqual({
      kind: "hidden",
    });
  });

  it("is hidden when finishedAt is set even with no other progress", () => {
    const state: OnboardingState = {
      ...EMPTY_ONBOARDING,
      finishedAt: FINISHED,
    };
    expect(firstRun({ state, spaceCount: 0, itemCount: 0 })).toEqual({
      kind: "hidden",
    });
  });

  it("starts the checklist for a brand-new account with no data", () => {
    expect(
      firstRun({ state: EMPTY_ONBOARDING, spaceCount: 0, itemCount: 0 }),
    ).toEqual({
      kind: "start",
    });
  });

  it("finishes silently for an account with data but no onboarding state", () => {
    expect(
      firstRun({ state: EMPTY_ONBOARDING, spaceCount: 1, itemCount: 0 }),
    ).toEqual({
      kind: "finishSilently",
    });
    expect(
      firstRun({ state: EMPTY_ONBOARDING, spaceCount: 0, itemCount: 3 }),
    ).toEqual({
      kind: "finishSilently",
    });
  });

  it("shows the checklist with no steps done once startedAt is set", () => {
    expect(firstRun({ state: started, spaceCount: 0, itemCount: 0 })).toEqual({
      kind: "show",
      steps: { space: false, link: false, deck: false },
      allDone: false,
    });
  });

  it("still shows after step 1 adds a space", () => {
    expect(firstRun({ state: started, spaceCount: 1, itemCount: 0 })).toEqual({
      kind: "show",
      steps: { space: true, link: false, deck: false },
      allDone: false,
    });
  });

  it("marks the link step done when an item exists", () => {
    expect(firstRun({ state: started, spaceCount: 1, itemCount: 2 })).toEqual({
      kind: "show",
      steps: { space: true, link: true, deck: false },
      allDone: false,
    });
  });

  it("marks the deck step done when the deck has been tried", () => {
    const state: OnboardingState = { ...started, deckTriedAt: TRIED };
    expect(firstRun({ state, spaceCount: 0, itemCount: 0 })).toEqual({
      kind: "show",
      steps: { space: false, link: false, deck: true },
      allDone: false,
    });
  });

  it("is all done once the deck is tried and data exists", () => {
    const state: OnboardingState = { ...started, deckTriedAt: TRIED };
    expect(firstRun({ state, spaceCount: 1, itemCount: 1 })).toEqual({
      kind: "show",
      steps: { space: true, link: true, deck: true },
      allDone: true,
    });
  });
});
