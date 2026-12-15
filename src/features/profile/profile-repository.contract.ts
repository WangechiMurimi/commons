import { ZodError } from "zod";
import type { ProfileRepository } from "./profile-repository";

/**
 * One suite for every ProfileRepository implementation. The factory may sign in
 * first, so it can be async; each test needs a newly created account, whose
 * profile has no name yet.
 */
export function describeProfileRepositoryContract(
  name: string,
  makeRepository: () => ProfileRepository | Promise<ProfileRepository>,
) {
  describe(`${name} ProfileRepository contract`, () => {
    let repo: ProfileRepository;
    beforeEach(async () => {
      repo = await makeRepository();
    });

    it("reads an empty name for a new account", async () => {
      expect(await repo.get()).toEqual({ name: "" });
    });

    it("saves a trimmed name and reads it back", async () => {
      expect(await repo.updateName("  Amani Wanjiru ")).toEqual({
        name: "Amani Wanjiru",
      });
      expect(await repo.get()).toEqual({ name: "Amani Wanjiru" });
    });

    it("replaces a saved name", async () => {
      await repo.updateName("Amani");
      await repo.updateName("Wanjiru");
      expect(await repo.get()).toEqual({ name: "Wanjiru" });
    });

    it.each([
      ["a blank name", "   "],
      ["a name over 80 characters", "a".repeat(81)],
    ])("rejects %s with a ZodError and keeps the old one", async (_, bad) => {
      await repo.updateName("Amani");
      await expect(repo.updateName(bad)).rejects.toBeInstanceOf(ZodError);
      expect(await repo.get()).toEqual({ name: "Amani" });
    });
  });
}
