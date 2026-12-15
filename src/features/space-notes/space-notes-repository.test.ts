import { describeSpaceNotesRepositoryContract } from "./space-notes-repository.contract";
import { createInMemorySpaceNotesRepository } from "./space-notes-repository";

const SPACE_A = "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f";
const SPACE_B = "8b7e1f2a-3c4d-4e5f-9a0b-1c2d3e4f5a6b";

describeSpaceNotesRepositoryContract("in-memory", async () => ({
  repository: createInMemorySpaceNotesRepository(),
  spaceA: SPACE_A,
  spaceB: SPACE_B,
}));

describe("createInMemorySpaceNotesRepository", () => {
  it("has no note for a space until one is saved, and the first save starts from version 0", async () => {
    const repo = createInMemorySpaceNotesRepository();
    expect(await repo.get(SPACE_A)).toBeNull();
    expect((await repo.save(SPACE_A, "First", 0)).version).toBe(1);
  });

  it("stamps a save with its clock", async () => {
    const now = new Date("2026-12-11T09:00:00.000Z");
    const repo = createInMemorySpaceNotesRepository({ now: () => now });
    expect((await repo.save(SPACE_A, "First", 0)).updatedAt).toBe(
      now.toISOString(),
    );
  });

  it("includes seed notes", async () => {
    const note = {
      spaceId: SPACE_A,
      body: "Seeded",
      updatedAt: "2026-12-11T09:00:00.000Z",
      version: 1,
    };
    const repo = createInMemorySpaceNotesRepository({ seed: [note] });
    expect(await repo.get(note.spaceId)).toEqual(note);
  });
});
