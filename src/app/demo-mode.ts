import {
  createInMemoryOnboardingRepository,
  createLocalStorageOnboardingRepository,
} from "@/features/onboarding/onboarding-repository";
import type { OnboardingRepository } from "@/features/onboarding/onboarding-repository";

// `?demo=empty` opens the in-memory build with no sample content, so the
// first-run checklist can be seen and tested. It only changes default repositories.
export function isEmptyDemo(search: string): boolean {
  return new URLSearchParams(search).get("demo") === "empty";
}

// Reading `localStorage` itself can throw (SecurityError in some privacy modes),
// and the provider tree must still mount.
export function createDefaultOnboardingRepository(
  emptyDemo: boolean,
  getStorage: () => Pick<Storage, "getItem" | "setItem"> = () => localStorage,
): OnboardingRepository {
  if (emptyDemo) return createInMemoryOnboardingRepository();
  try {
    return createLocalStorageOnboardingRepository({ storage: getStorage() });
  } catch {
    return createInMemoryOnboardingRepository();
  }
}
