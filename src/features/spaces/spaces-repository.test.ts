import { createInMemorySpacesRepository } from "./spaces-repository";
import { describeSpacesRepositoryContract } from "./spaces-repository.contract";

describeSpacesRepositoryContract("in-memory", () =>
  createInMemorySpacesRepository(),
);

describe("createInMemorySpacesRepository", () => {
  it("includes seed spaces", async () => {
    const seed = [
      {
        id: "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f",
        name: "Design",
        colour: "sage" as const,
        createdAt: "2026-12-10T12:00:00.000Z",
      },
    ];
    expect(await createInMemorySpacesRepository({ seed }).list()).toEqual(seed);
  });
});
