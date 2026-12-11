import {
  createInMemoryCaptureRepository,
  SaveItemError,
} from "./capture-repository";
import { describeCaptureRepositoryContract } from "./capture-repository.contract";

const ANIMALS = "a0000000-0000-0000-0000-000000000001";
const BIRDS = "b0000000-0000-0000-0000-000000000001";
const FURNITURE = "f0000000-0000-0000-0000-000000000001";

describeCaptureRepositoryContract("in-memory", async () => ({
  repository: createInMemoryCaptureRepository({
    spaces: [{ id: ANIMALS, kind: "personal" }],
  }),
  spaceId: ANIMALS,
}));

describe("createInMemoryCaptureRepository", () => {
  const spaces = [
    { id: ANIMALS, kind: "personal" as const },
    { id: BIRDS, kind: "personal" as const },
    { id: FURNITURE, kind: "shared" as const },
  ];

  it("starts the timer from the saving time", async () => {
    const repository = createInMemoryCaptureRepository({
      spaces,
      now: () => new Date("2026-12-11T10:00:00.000Z"),
      timerMonths: 3,
    });
    const result = await repository.saveItem({
      spaceId: ANIMALS,
      url: "https://example.com/a",
    });
    expect(result.expiresAt).toBe("2027-03-11T10:00:00.000Z");
  });

  it("shares one limit across personal spaces", async () => {
    const repository = createInMemoryCaptureRepository({
      spaces,
      personalCapacity: 1,
    });
    await repository.saveItem({ spaceId: ANIMALS, url: "https://e.com/1" });
    await expect(
      repository.saveItem({ spaceId: BIRDS, url: "https://e.com/2" }),
    ).rejects.toMatchObject({ code: "space_full" });
  });

  it("gives each shared space its own limit", async () => {
    const repository = createInMemoryCaptureRepository({
      spaces,
      personalCapacity: 1,
      sharedCapacity: 1,
    });
    await repository.saveItem({ spaceId: ANIMALS, url: "https://e.com/1" });
    await expect(
      repository.saveItem({ spaceId: FURNITURE, url: "https://e.com/1" }),
    ).resolves.toMatchObject({ outcome: "saved" });
    await expect(
      repository.saveItem({ spaceId: FURNITURE, url: "https://e.com/2" }),
    ).rejects.toMatchObject({ code: "space_full" });
  });

  it("reports a duplicate even when the space is full", async () => {
    const repository = createInMemoryCaptureRepository({
      spaces,
      personalCapacity: 1,
    });
    await repository.saveItem({ spaceId: ANIMALS, url: "https://e.com/1" });
    await expect(
      repository.saveItem({ spaceId: ANIMALS, url: "https://e.com/1" }),
    ).resolves.toMatchObject({ outcome: "already_saved" });
  });

  it("rejects links that aren't web links with a readable message", async () => {
    const repository = createInMemoryCaptureRepository({ spaces });
    const save = repository.saveItem({
      spaceId: ANIMALS,
      url: "ftp://example.com/file",
    });
    await expect(save).rejects.toBeInstanceOf(SaveItemError);
    await expect(save).rejects.toMatchObject({
      code: "invalid_request",
      message: "Only web links (http or https) can be saved",
    });
  });
});
