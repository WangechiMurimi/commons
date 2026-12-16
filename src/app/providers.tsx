import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import type { AuthRepository } from "@/features/auth/auth-repository";
import { AuthRepositoryContext } from "@/features/auth/use-auth";
import { createInMemoryFeedsRepository } from "@/features/feeds/feeds-repository";
import type { FeedsRepository } from "@/features/feeds/feeds-repository";
import { FeedsEnabledContext } from "@/features/feeds/feeds-enabled";
import { FeedsRepositoryContext } from "@/features/feeds/use-feeds";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import type { ItemsRepository } from "@/features/items/items-repository";
import { ItemsRepositoryContext } from "@/features/items/use-items";
import { createInMemoryNotificationsRepository } from "@/features/notifications/notifications-repository";
import type { NotificationsRepository } from "@/features/notifications/notifications-repository";
import { NotificationsRepositoryContext } from "@/features/notifications/use-notifications";
import type { OnboardingRepository } from "@/features/onboarding/onboarding-repository";
import { OnboardingRepositoryContext } from "@/features/onboarding/use-onboarding";
import { createInMemoryProfileRepository } from "@/features/profile/profile-repository";
import type { ProfileRepository } from "@/features/profile/profile-repository";
import { ProfileRepositoryContext } from "@/features/profile/use-profile";
import type { SharingRepository } from "@/features/sharing/sharing-repository";
import { SharingRepositoryContext } from "@/features/sharing/use-sharing";
import { createInMemorySpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import type { SpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import { SpaceNotesRepositoryContext } from "@/features/space-notes/use-space-note";
import { createInMemorySpacesRepository } from "@/features/spaces/spaces-repository";
import type { SpacesRepository } from "@/features/spaces/spaces-repository";
import { SpacesRepositoryContext } from "@/features/spaces/use-spaces";
import {
  DEMO_ITEMS,
  DEMO_PROFILE_NAME,
  DEMO_SPACE_NOTES,
  DEMO_SPACES,
} from "./demo-data";
import { createDefaultOnboardingRepository, isEmptyDemo } from "./demo-mode";
import { createDemoSharingRepository } from "./demo-sharing";

// The in-memory fallback's account, used when Supabase isn't configured (tests,
// CI, fresh clones); main.tsx passes the Supabase repository when it is.
const DEMO_ACCOUNT = {
  email: "reader@commons.example",
  password: "commons-demo",
};

function isRecoveryLink(hash: string) {
  return new URLSearchParams(hash.replace(/^#/, "")).get("type") === "recovery";
}

export function AppProviders({
  children,
  authRepository,
  spacesRepository,
  spaceNotesRepository,
  itemsRepository,
  sharingRepository,
  feedsRepository,
  feedsEnabled = true,
  notificationsRepository,
  onboardingRepository,
  profileRepository,
  queryClient,
}: {
  children: ReactNode;
  authRepository?: AuthRepository;
  spacesRepository?: SpacesRepository;
  spaceNotesRepository?: SpaceNotesRepository;
  itemsRepository?: ItemsRepository;
  sharingRepository?: SharingRepository;
  feedsRepository?: FeedsRepository;
  feedsEnabled?: boolean;
  notificationsRepository?: NotificationsRepository;
  onboardingRepository?: OnboardingRepository;
  profileRepository?: ProfileRepository;
  queryClient?: QueryClient;
}) {
  const [defaultClient] = useState(() => new QueryClient());
  const [emptyDemo] = useState(() => isEmptyDemo(window.location.search));
  const [defaultSpaces] = useState(() =>
    createInMemorySpacesRepository({
      seed: emptyDemo ? undefined : DEMO_SPACES,
    }),
  );
  const [defaultSpaceNotes] = useState(() =>
    createInMemorySpaceNotesRepository({
      seed: emptyDemo ? undefined : DEMO_SPACE_NOTES,
    }),
  );
  const [defaultItems] = useState(() =>
    createInMemoryItemsRepository({
      seed: emptyDemo ? undefined : DEMO_ITEMS,
      // The demo reader is only a member of the spaces that say so.
      ownsSpace: (id) =>
        DEMO_SPACES.find((space) => space.id === id)?.role !== "member",
    }),
  );
  const [defaultFeeds] = useState(() => createInMemoryFeedsRepository());
  const [defaultProfile] = useState(() =>
    createInMemoryProfileRepository({
      name: emptyDemo ? undefined : DEMO_PROFILE_NAME,
    }),
  );
  // The demo session gets a new id on every load, so anything stored for it is
  // never read again. Only a real auth repository gives a stable id to key by.
  const [defaultOnboarding] = useState(() =>
    createDefaultOnboardingRepository(
      emptyDemo || authRepository === undefined,
    ),
  );
  const [defaultAuth] = useState(() =>
    // Signed in from the start so the demo and its tests open any page directly.
    createInMemoryAuthRepository({
      accounts: [DEMO_ACCOUNT],
      signedInAs: DEMO_ACCOUNT.email,
      // Supabase's reset link ends in "#...&type=recovery"; the demo reads the same
      // marker so the reset page can be tried without email.
      recovering: isRecoveryLink(window.location.hash),
    }),
  );
  const auth = authRepository ?? defaultAuth;
  const [defaultSharing] = useState(() =>
    sharingRepository
      ? null
      : createDemoSharingRepository({
          auth,
          spaces: spacesRepository ?? defaultSpaces,
          accountEmail: DEMO_ACCOUNT.email,
        }),
  );

  const [defaultNotifications] = useState(() =>
    notificationsRepository
      ? null
      : createInMemoryNotificationsRepository({
          userId: async () => (await auth.getSession())?.userId ?? null,
        }),
  );

  const client = queryClient ?? defaultClient;

  // Cached queries belong to whoever was signed in, so another account (or a
  // signed-out visitor) must never see them, even for a moment.
  useEffect(() => {
    let userId: string | null | undefined;
    let changed = false;
    const unsubscribe = auth.onSessionChange((session) => {
      changed = true;
      const next = session?.userId ?? null;
      if (next !== userId) {
        // clear() alone would leave mounted queries showing the old account's data,
        // so drop what's off screen and refetch what's on it.
        client.removeQueries({ type: "inactive" });
        void client.resetQueries();
      }
      userId = next;
    });
    auth.getSession().then(
      (session) => {
        if (!changed) userId = session?.userId ?? null;
      },
      () => {},
    );
    return unsubscribe;
  }, [auth, client]);

  return (
    <QueryClientProvider client={client}>
      <AuthRepositoryContext.Provider value={auth}>
        <SpacesRepositoryContext.Provider
          value={spacesRepository ?? defaultSpaces}
        >
          <SpaceNotesRepositoryContext.Provider
            value={spaceNotesRepository ?? defaultSpaceNotes}
          >
            <ItemsRepositoryContext.Provider
              value={itemsRepository ?? defaultItems}
            >
              <SharingRepositoryContext.Provider
                value={sharingRepository ?? defaultSharing}
              >
                <FeedsRepositoryContext.Provider
                  value={feedsRepository ?? defaultFeeds}
                >
                  <FeedsEnabledContext.Provider value={feedsEnabled}>
                    <NotificationsRepositoryContext.Provider
                      value={notificationsRepository ?? defaultNotifications}
                    >
                      <OnboardingRepositoryContext.Provider
                        value={onboardingRepository ?? defaultOnboarding}
                      >
                        <ProfileRepositoryContext.Provider
                          value={profileRepository ?? defaultProfile}
                        >
                          {children}
                        </ProfileRepositoryContext.Provider>
                      </OnboardingRepositoryContext.Provider>
                    </NotificationsRepositoryContext.Provider>
                  </FeedsEnabledContext.Provider>
                </FeedsRepositoryContext.Provider>
              </SharingRepositoryContext.Provider>
            </ItemsRepositoryContext.Provider>
          </SpaceNotesRepositoryContext.Provider>
        </SpacesRepositoryContext.Provider>
      </AuthRepositoryContext.Provider>
    </QueryClientProvider>
  );
}
