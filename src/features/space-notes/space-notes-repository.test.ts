import { describeSpaceNotesRepositoryContract } from "./space-notes-repository.contract";
import { createInMemorySpaceNotesRepository } from "./space-notes-repository";

describeSpaceNotesRepositoryContract("in-memory", (opts) =>
  createInMemorySpaceNotesRepository(opts),
);

describe("createInMemorySpaceNotesRepository", () => {
  it("includes seed notes", async () => {
    const note = {
      spaceId: "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f",
      body: "Seeded",
      updatedAt: "2026-12-11T09:00:00.000Z",
      version: 1,
    };
    const repo = createInMemorySpaceNotesRepository({ seed: [note] });
    expect(await repo.get(note.spaceId)).toEqual(note);
  });
});
