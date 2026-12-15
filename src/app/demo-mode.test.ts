import { describe, expect, it } from "vitest";
import { onboardingStorageKey } from "@/features/onboarding/onboarding-repository";
import { createDefaultOnboardingRepository, isEmptyDemo } from "./demo-mode";

describe("isEmptyDemo", () => {
  it("is true for ?demo=empty", () => {
    expect(isEmptyDemo("?demo=empty")).toBe(true);
  });

  it.each(["", "?demo=full", "?x=empty"])("is false for %j", (search) => {
    expect(isEmptyDemo(search)).toBe(false);
  });
});

describe("createDefaultOnboardingRepository", () => {
  it("falls back to in-memory state when touching storage throws", async () => {
    const repository = createDefaultOnboardingRepository(false, () => {
      throw new DOMException("blocked", "SecurityError");
    });
    await repository.markStarted("u1");
    expect((await repository.get("u1")).startedAt).not.toBeNull();
  });

  it("persists to storage outside the empty demo", async () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
    await createDefaultOnboardingRepository(false, () => storage).markStarted(
      "u1",
    );
    const stored = data.get(onboardingStorageKey("u1"));
    expect(stored).toBeDefined();
    expect(JSON.parse(stored ?? "").startedAt).not.toBeNull();
  });

  it("ignores storage in the empty demo", async () => {
    const repository = createDefaultOnboardingRepository(true, () => {
      throw new Error("storage must not be touched");
    });
    await repository.markStarted("u1");
    expect((await repository.get("u1")).startedAt).not.toBeNull();
  });
});
