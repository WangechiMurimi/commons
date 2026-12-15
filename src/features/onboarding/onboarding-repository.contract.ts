import { EMPTY_ONBOARDING } from "./onboarding-schema";
import type { OnboardingRepository } from "./onboarding-repository";

const U1 = "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f";
const U2 = "8b7e1f2a-3c4d-4e5f-9a0b-1c2d3e4f5a6b";
const NOW = "2026-12-14T09:00:00.000Z";

export function describeOnboardingRepositoryContract(
  name: string,
  makeRepository: (opts: { now: () => Date }) => OnboardingRepository,
) {
  describe(`${name} (onboarding contract)`, () => {
    it("starts empty for an unknown user", async () => {
      const repo = makeRepository({ now: () => new Date(NOW) });
      expect(await repo.get(U1)).toEqual(EMPTY_ONBOARDING);
    });

    it("records each step once, with the time", async () => {
      const repo = makeRepository({ now: () => new Date(NOW) });
      const expected = { startedAt: NOW, deckTriedAt: null, finishedAt: null };
      expect(await repo.markStarted(U1)).toEqual(expected);
      expect(await repo.get(U1)).toEqual(expected);
    });

    it("never overwrites a recorded time", async () => {
      let current = new Date(NOW);
      const repo = makeRepository({ now: () => current });
      await repo.markStarted(U1);
      current = new Date("2026-12-15T09:00:00.000Z");
      const state = await repo.markStarted(U1);
      expect(state.startedAt).toBe(NOW);
      expect((await repo.get(U1)).startedAt).toBe(NOW);
    });

    it("keeps each user separate", async () => {
      const repo = makeRepository({ now: () => new Date(NOW) });
      await repo.markFinished(U1);
      expect(await repo.get(U2)).toEqual(EMPTY_ONBOARDING);
    });
  });
}
