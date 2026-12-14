import { createInMemorySharingWorld } from "./sharing-repository";
import { describeSharingRepositoryContract } from "./sharing-repository.contract";

describeSharingRepositoryContract("in-memory", () => {
  let offsetMs = 0;
  const world = createInMemorySharingWorld({
    now: () => new Date(Date.now() + offsetMs),
  });
  const people = {
    owner: { id: crypto.randomUUID(), name: "Wanjiru" },
    member: { id: crypto.randomUUID(), name: "Kamau" },
    outsider: { id: crypto.randomUUID(), name: "Achieng" },
  };
  const unnamed = { id: crypto.randomUUID(), name: "" };
  return {
    owner: world.repositoryFor(people.owner),
    member: world.repositoryFor(people.member),
    outsider: world.repositoryFor(people.outsider),
    people,
    sharedSpaceId: world.addSpace(people.owner, "Our travels", "shared"),
    personalSpaceId: world.addSpace(people.owner, "Design", "personal"),
    unnamed: {
      repository: world.repositoryFor(unnamed),
      person: unnamed,
      sharedSpaceId: world.addSpace(unnamed, "Quiet corner", "shared"),
    },
    async advanceDays(days) {
      offsetMs += days * 24 * 60 * 60 * 1000;
    },
  };
});

describe("createInMemorySharingWorld seed", () => {
  const OWNED = {
    id: "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f",
    name: "Our travels",
    ownerEmail: "reader@commons.example",
  };
  const JOINED = {
    id: "5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f",
    name: "Book club",
    owner: { id: "9b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8", name: "Njeri" },
    memberEmails: ["reader@commons.example"],
  };
  const READER = {
    id: "d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f70",
    name: "reader",
    email: "reader@commons.example",
  };

  it("makes the seeded owner the owner of their space on first use", async () => {
    const repo = createInMemorySharingWorld({
      seed: [OWNED],
    }).repositoryFor(READER);
    const members = await repo.listMembers(OWNED.id);
    expect(members).toMatchObject([{ userId: READER.id, role: "owner" }]);
  });

  it("gives the seeded owner the earlier visit the seed names", async () => {
    const repo = createInMemorySharingWorld({
      seed: [{ ...OWNED, lastOpenedAt: "2026-12-09T09:00:00.000Z" }],
    }).repositoryFor(READER);
    expect(await repo.markOpened(OWNED.id)).toEqual({
      previousOpenedAt: "2026-12-09T09:00:00.000Z",
    });
  });

  it("makes a seeded member a member of a space someone else owns", async () => {
    const repo = createInMemorySharingWorld({
      seed: [JOINED],
    }).repositoryFor(READER);
    const members = await repo.listMembers(JOINED.id);
    expect(members.map((m) => [m.name, m.role]).sort()).toEqual([
      ["Njeri", "owner"],
      ["reader", "member"],
    ]);
    await repo.leaveSpace(JOINED.id);
    expect(await repo.listMembers(JOINED.id)).toEqual([]);
  });

  it("leaves other people out of a seeded space", async () => {
    const stranger = {
      id: crypto.randomUUID(),
      name: "Achieng",
      email: "a@x.example",
    };
    const repo = createInMemorySharingWorld({
      seed: [JOINED],
    }).repositoryFor(stranger);
    expect(await repo.listMembers(JOINED.id)).toEqual([]);
  });
});
