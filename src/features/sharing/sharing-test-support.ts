import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import type { AuthRepository } from "@/features/auth/auth-repository";
import { createInMemorySharingWorld } from "./sharing-repository";
import type { Person, SharingRepository } from "./sharing-repository";

export const OWNER: Person = {
  id: "9b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8",
  name: "Wanjiru",
};

const READER = { email: "reader@commons.example", password: "commons-demo" };

/**
 * A shared space owned by OWNER, and an app signed in (or not) as READER, whose
 * sharing repository acts as whoever the auth repository says is signed in.
 */
export function createSharingScene(opts: { signedIn?: boolean } = {}) {
  const world = createInMemorySharingWorld();
  const spaceId = world.addSpace(OWNER, "Our travels", "shared");
  const auth: AuthRepository = createInMemoryAuthRepository({
    accounts: [READER],
    ...(opts.signedIn === false ? {} : { signedInAs: READER.email }),
  });
  const sharing: SharingRepository = world.repositoryFor(async () => {
    const session = await auth.getSession();
    if (!session) throw new Error("Not signed in");
    return { id: session.userId, name: "Reader" };
  });
  const ownerRepository = world.repositoryFor(OWNER);

  /** A shared space the signed-in reader owns. */
  async function readerOwnedSpace() {
    const session = await auth.getSession();
    if (!session) throw new Error("Not signed in");
    return world.addSpace(
      { id: session.userId, name: "Reader" },
      "Reading group",
      "shared",
    );
  }

  /** The OWNER's shared space, joined by the signed-in reader. */
  async function readerJoinedSpace() {
    const { token } = await ownerRepository.createInvite(spaceId);
    await sharing.acceptInvite(token);
    return spaceId;
  }

  return {
    world,
    spaceId,
    auth,
    sharing,
    ownerRepository,
    reader: READER,
    readerOwnedSpace,
    readerJoinedSpace,
  };
}
