import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseItemsRepository } from "@/features/items/supabase-items-repository";
import type { ItemsRepository } from "@/features/items/items-repository";
import { createSupabaseSharingRepository } from "@/features/sharing/supabase-sharing-repository";
import type { SharingRepository } from "@/features/sharing/sharing-repository";
import { createSupabaseSpacesRepository } from "@/features/spaces/supabase-spaces-repository";
import type { SpacesRepository } from "@/features/spaces/spaces-repository";

export type AppRepositories = {
  spacesRepository?: SpacesRepository;
  itemsRepository?: ItemsRepository;
  sharingRepository?: SharingRepository;
};

/**
 * The app's data repositories: Supabase when it is configured, otherwise none,
 * so AppProviders keeps the in-memory ones (tests, CI, fresh clones). Chosen in
 * main.tsx for the same reason as createAppAuthRepository.
 *
 * Space notes stay in memory until their Supabase repository lands (#126).
 */
export function createAppRepositories(
  client: SupabaseClient | null,
): AppRepositories {
  if (!client) return {};
  return {
    spacesRepository: createSupabaseSpacesRepository(client),
    itemsRepository: createSupabaseItemsRepository(client),
    // Given here, AppProviders never builds the demo sharing repository (#145).
    sharingRepository: createSupabaseSharingRepository(client),
  };
}
