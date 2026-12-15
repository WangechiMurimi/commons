import { createInMemoryNotificationsRepository } from "./notifications-repository";
import { describeNotificationsRepositoryContract } from "./notifications-repository.contract";

describeNotificationsRepositoryContract("in-memory", async () => ({
  repository: createInMemoryNotificationsRepository(),
}));

describe("in-memory notifications repository", () => {
  it("keeps each user's switches apart", async () => {
    let user: string | null = "user-a";
    const repository = createInMemoryNotificationsRepository({
      userId: async () => user,
    });
    await repository.update({ shelf: true });

    user = "user-b";
    expect((await repository.get()).shelf).toBe(false);

    user = "user-a";
    expect((await repository.get()).shelf).toBe(true);
  });

  it("refuses to save when nobody is signed in", async () => {
    const repository = createInMemoryNotificationsRepository({
      userId: async () => null,
    });
    await expect(repository.update({ shelf: true })).rejects.toThrow(
      "Not signed in",
    );
  });
});
