import { ZodError } from "zod";
import type { SpaceNotesRepository } from "./space-notes-repository";

const SPACE_A = "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f";
const SPACE_B = "8b7e1f2a-3c4d-4e5f-9a0b-1c2d3e4f5a6b";

export function describeSpaceNotesRepositoryContract(
  name: string,
  makeRepository: (opts: { now: () => Date }) => SpaceNotesRepository,
) {
  describe(`${name} (space notes contract)`, () => {
    const now = new Date("2026-12-11T09:00:00.000Z");
    const make = () => makeRepository({ now: () => now });

    it("returns null for a space with no note yet", async () => {
      expect(await make().get(SPACE_A)).toBeNull();
    });

    it("saves a note with the time it was saved", async () => {
      const repo = make();
      const saved = await repo.save(SPACE_A, "First thought");
      expect(saved).toEqual({
        spaceId: SPACE_A,
        body: "First thought",
        updatedAt: now.toISOString(),
      });
      expect(await repo.get(SPACE_A)).toEqual(saved);
    });

    it("replaces the note on a later save", async () => {
      const repo = make();
      await repo.save(SPACE_A, "Draft");
      await repo.save(SPACE_A, "Draft, revised");
      expect((await repo.get(SPACE_A))?.body).toBe("Draft, revised");
    });

    it("keeps each space's note separate", async () => {
      const repo = make();
      await repo.save(SPACE_A, "About A");
      expect(await repo.get(SPACE_B)).toBeNull();
    });

    it("rejects a note that is too long and keeps the old one", async () => {
      const repo = make();
      await repo.save(SPACE_A, "Kept");
      await expect(
        repo.save(SPACE_A, "a".repeat(100_001)),
      ).rejects.toBeInstanceOf(ZodError);
      expect((await repo.get(SPACE_A))?.body).toBe("Kept");
    });

    it("removes a space's note", async () => {
      const repo = make();
      await repo.save(SPACE_A, "Gone soon");
      await repo.remove(SPACE_A);
      expect(await repo.get(SPACE_A)).toBeNull();
    });
  });
}
