import type { AuthRepository } from "@/features/auth/auth-repository";
import { createInMemorySharingWorld } from "@/features/sharing/sharing-repository";
import type { SharingRepository } from "@/features/sharing/sharing-repository";
import type { SpacesRepository } from "@/features/spaces/spaces-repository";
import { BOOK_CLUB_OWNER, DEMO_SPACE_IDS, TRAVEL_PARTNER } from "./demo-data";

/**
 * The demo's sharing repository, seeded to match the demo spaces and items: the demo
 * account owns "Our travels" with Kamau in it, and is a member of Njeri's "Book club".
 * It acts as whoever the auth repository says is signed in. A space joined through an
 * invite link isn't added to the spaces list, so opening it shows "Space not found"
 * until the Supabase repositories are wired. A space the account creates as shared
 * is registered with the sharing world on the next call, with the account as owner.
 */
export function createDemoSharingRepository({
  auth,
  spaces,
  accountEmail,
}: {
  auth: AuthRepository;
  spaces: SpacesRepository;
  accountEmail: string;
}): SharingRepository {
  const world = createInMemorySharingWorld({
    seed: [
      {
        id: DEMO_SPACE_IDS.travels,
        name: "Our travels",
        ownerEmail: accountEmail,
        // Before Kamau's items, so the demo shows what is new since then.
        lastOpenedAt: "2026-12-09T09:00:00.000Z",
        members: [{ id: TRAVEL_PARTNER.userId, name: TRAVEL_PARTNER.name }],
      },
      {
        id: DEMO_SPACE_IDS.club,
        name: "Book club",
        owner: { id: BOOK_CLUB_OWNER.userId, name: BOOK_CLUB_OWNER.name },
        memberEmails: [accountEmail],
      },
    ],
  });
  const repository = world.repositoryFor(async () => {
    const session = await auth.getSession();
    if (!session) throw new Error("Not signed in");
    const person = {
      id: session.userId,
      email: session.email,
      name: session.email.split("@")[0] ?? "Member",
    };
    // The spaces repository gives a space made as shared its own id; the sharing world
    // learns it here, so its invite controls work as they do against Supabase.
    for (const space of await spaces.list()) {
      if (space.shared && space.role === "owner")
        world.ensureSharedSpace(person, space.name, space.id);
    }
    return person;
  });

  return {
    ...repository,
    async leaveSpace(spaceId) {
      await repository.leaveSpace(spaceId);
      // The in-memory spaces store knows nothing of members; under Supabase, RLS hides
      // a space the caller has left, so take it out of the list here instead.
      await spaces.remove(spaceId);
    },
  };
}
