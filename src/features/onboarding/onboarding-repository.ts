import { EMPTY_ONBOARDING, OnboardingStateSchema } from "./onboarding-schema";
import type { OnboardingState } from "./onboarding-schema";

export interface OnboardingRepository {
  /** Empty until the user's first step is recorded. */
  get(userId: string): Promise<OnboardingState>;
  /** Each mark records the time only if its step is still unset, and resolves with the new state. */
  markStarted(userId: string): Promise<OnboardingState>;
  markDeckTried(userId: string): Promise<OnboardingState>;
  markFinished(userId: string): Promise<OnboardingState>;
}

type Store = {
  read(userId: string): OnboardingState;
  write(userId: string, state: OnboardingState): void;
};

function createRepository(store: Store, now: () => Date): OnboardingRepository {
  function mark(field: keyof OnboardingState) {
    return async (userId: string) => {
      const current = store.read(userId);
      if (current[field] !== null) return current;
      const next = { ...current, [field]: now().toISOString() };
      store.write(userId, next);
      return next;
    };
  }

  return {
    async get(userId) {
      return store.read(userId);
    },
    markStarted: mark("startedAt"),
    markDeckTried: mark("deckTriedAt"),
    markFinished: mark("finishedAt"),
  };
}

export function createInMemoryOnboardingRepository(
  opts: { now?: () => Date } = {},
): OnboardingRepository {
  const states = new Map<string, OnboardingState>();
  return createRepository(
    {
      read: (userId) => states.get(userId) ?? EMPTY_ONBOARDING,
      write: (userId, state) => void states.set(userId, state),
    },
    opts.now ?? (() => new Date()),
  );
}

export const onboardingStorageKey = (userId: string) =>
  `commons-onboarding:${userId}`;

// localStorage is user-editable and can throw (blocked storage), so treat it as untrusted.
export function createLocalStorageOnboardingRepository(opts: {
  storage: Pick<Storage, "getItem" | "setItem">;
  now?: () => Date;
}): OnboardingRepository {
  return createRepository(
    {
      read(userId) {
        try {
          const raw = opts.storage.getItem(onboardingStorageKey(userId));
          if (raw === null) return EMPTY_ONBOARDING;
          const parsed = OnboardingStateSchema.safeParse(JSON.parse(raw));
          return parsed.success ? parsed.data : EMPTY_ONBOARDING;
        } catch {
          return EMPTY_ONBOARDING;
        }
      },
      write(userId, state) {
        try {
          opts.storage.setItem(
            onboardingStorageKey(userId),
            JSON.stringify(state),
          );
        } catch {
          // The step still counts for this visit; it just won't persist.
        }
      },
    },
    opts.now ?? (() => new Date()),
  );
}
