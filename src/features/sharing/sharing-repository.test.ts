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
  return {
    owner: world.repositoryFor(people.owner),
    member: world.repositoryFor(people.member),
    outsider: world.repositoryFor(people.outsider),
    people,
    sharedSpaceId: world.addSpace(people.owner, "Our travels", "shared"),
    personalSpaceId: world.addSpace(people.owner, "Design", "personal"),
    async advanceDays(days) {
      offsetMs += days * 24 * 60 * 60 * 1000;
    },
  };
});
