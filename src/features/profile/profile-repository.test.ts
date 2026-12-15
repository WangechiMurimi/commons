import { describeProfileRepositoryContract } from "./profile-repository.contract";
import { createInMemoryProfileRepository } from "./profile-repository";

describeProfileRepositoryContract("in-memory", () =>
  createInMemoryProfileRepository(),
);

describe("createInMemoryProfileRepository", () => {
  it("starts with the name it is given", async () => {
    const repo = createInMemoryProfileRepository({ name: "Reader" });
    expect(await repo.get()).toEqual({ name: "Reader" });
  });
});
