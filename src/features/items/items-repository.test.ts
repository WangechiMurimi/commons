import { createInMemoryItemsRepository } from "./items-repository";
import { describeItemsRepositoryContract } from "./items-repository.contract";

const MINE = "c0000000-0000-0000-0000-000000000001";
const THEIRS = "c0000000-0000-0000-0000-000000000002";

describeItemsRepositoryContract("in-memory", async () => ({
  repository: createInMemoryItemsRepository({ notes: { [MINE]: null } }),
  itemId: MINE,
  othersItemId: THEIRS,
}));

describe("createInMemoryItemsRepository", () => {
  it("starts from the seeded notes", async () => {
    const repository = createInMemoryItemsRepository({
      notes: { [MINE]: "Seeded" },
    });
    await expect(
      repository.updateNote({ itemId: MINE, note: "Seeded, then edited" }),
    ).resolves.toMatchObject({ note: "Seeded, then edited" });
  });

  it("knows no items by default", async () => {
    await expect(
      createInMemoryItemsRepository().updateNote({ itemId: MINE, note: "Hi" }),
    ).rejects.toMatchObject({ code: "item_not_found" });
  });
});
