import { describeOnboardingRepositoryContract } from "./onboarding-repository.contract";
import {
  createInMemoryOnboardingRepository,
  createLocalStorageOnboardingRepository,
  onboardingStorageKey,
} from "./onboarding-repository";
import { EMPTY_ONBOARDING } from "./onboarding-schema";

const USER = "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f";

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

describeOnboardingRepositoryContract("in-memory", (opts) =>
  createInMemoryOnboardingRepository(opts),
);

describeOnboardingRepositoryContract("localStorage", (opts) =>
  createLocalStorageOnboardingRepository({ storage: fakeStorage(), ...opts }),
);

describe("createLocalStorageOnboardingRepository", () => {
  it("treats unreadable storage as no state", async () => {
    const repo = createLocalStorageOnboardingRepository({
      storage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {},
      },
    });
    expect(await repo.get(USER)).toEqual(EMPTY_ONBOARDING);
  });

  it.each(["{oops", '{"startedAt":5}'])(
    "ignores a malformed stored value (%s)",
    async (stored) => {
      const storage = fakeStorage({ [onboardingStorageKey(USER)]: stored });
      const repo = createLocalStorageOnboardingRepository({ storage });
      expect(await repo.get(USER)).toEqual(EMPTY_ONBOARDING);
    },
  );

  it("stores under commons-onboarding:<userId>", async () => {
    const storage = fakeStorage();
    const repo = createLocalStorageOnboardingRepository({
      storage,
      now: () => new Date("2026-12-14T09:00:00.000Z"),
    });
    await repo.markDeckTried(USER);
    expect(onboardingStorageKey(USER)).toBe(`commons-onboarding:${USER}`);
    expect(
      JSON.parse(storage.map.get(`commons-onboarding:${USER}`) ?? ""),
    ).toEqual({
      startedAt: null,
      deckTriedAt: "2026-12-14T09:00:00.000Z",
      finishedAt: null,
    });
  });

  it("still resolves with the new state when saving throws", async () => {
    const repo = createLocalStorageOnboardingRepository({
      storage: {
        getItem: () => null,
        setItem: () => {
          throw new Error("quota");
        },
      },
      now: () => new Date("2026-12-14T09:00:00.000Z"),
    });
    expect((await repo.markStarted(USER)).startedAt).toBe(
      "2026-12-14T09:00:00.000Z",
    );
  });
});
