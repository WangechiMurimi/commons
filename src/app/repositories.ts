import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseFeedsRepository } from "@/features/feeds/supabase-feeds-repository";
import type { FeedsRepository } from "@/features/feeds/feeds-repository";
import { createSupabaseItemsRepository } from "@/features/items/supabase-items-repository";
import type { ItemsRepository } from "@/features/items/items-repository";
import { createSupabaseNotificationsRepository } from "@/features/notifications/supabase-notifications-repository";
import type { NotificationsRepository } from "@/features/notifications/notifications-repository";
import { createSupabaseProfileRepository } from "@/features/profile/supabase-profile-repository";
import type { ProfileRepository } from "@/features/profile/profile-repository";
import { createSupabaseSharingRepository } from "@/features/sharing/supabase-sharing-repository";
import type { SharingRepository } from "@/features/sharing/sharing-repository";
import { createSupabaseSpaceNotesRepository } from "@/features/space-notes/supabase-space-notes-repository";
import type { SpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import { createSupabaseSpacesRepository } from "@/features/spaces/supabase-spaces-repository";
import type { SpacesRepository } from "@/features/spaces/spaces-repository";

export type AppRepositories = {
  spacesRepository?: SpacesRepository;
  itemsRepository?: ItemsRepository;
  profileRepository?: ProfileRepository;
  sharingRepository?: SharingRepository;
  spaceNotesRepository?: SpaceNotesRepository;
  notificationsRepository?: NotificationsRepository;
  feedsRepository?: FeedsRepository;
};

/**
 * The app's data repositories: Supabase when it is configured, otherwise none,
 * so AppProviders keeps the in-memory ones (tests, CI, fresh clones). Chosen in
 * main.tsx for the same reason as createAppAuthRepository.
 */
export function createAppRepositories(
  client: SupabaseClient | null,
): AppRepositories {
  if (!client) return {};
  return {
    spacesRepository: createSupabaseSpacesRepository(client),
    itemsRepository: createSupabaseItemsRepository(client),
    profileRepository: createSupabaseProfileRepository(client),
    // Given here, AppProviders never builds the demo sharing repository (#145).
    sharingRepository: createSupabaseSharingRepository(client),
    spaceNotesRepository: createSupabaseSpaceNotesRepository(client),
    notificationsRepository: createSupabaseNotificationsRepository(client),
    // Feeds stay hidden while feedsEnabled is false (main.tsx), until the parser
    // (#62) and the refresh job (#64) land.
    feedsRepository: createSupabaseFeedsRepository(client),
  };
}
