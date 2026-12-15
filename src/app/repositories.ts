import type { SupabaseClient } from "@supabase/supabase-js";
import type { CaptureRepository } from "@/features/capture/capture-repository";
import { createSupabaseCaptureRepository } from "@/features/capture/supabase-capture-repository";
import { createSupabaseItemsRepository } from "@/features/items/supabase-items-repository";
import type { ItemsRepository } from "@/features/items/items-repository";
import { createSupabaseSharingRepository } from "@/features/sharing/supabase-sharing-repository";
import type { SharingRepository } from "@/features/sharing/sharing-repository";
import { createSupabaseSpaceNotesRepository } from "@/features/space-notes/supabase-space-notes-repository";
import type { SpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import { createSupabaseSpacesRepository } from "@/features/spaces/supabase-spaces-repository";
import type { SpacesRepository } from "@/features/spaces/spaces-repository";

export type AppRepositories = {
  captureRepository?: CaptureRepository;
  spacesRepository?: SpacesRepository;
  itemsRepository?: ItemsRepository;
  sharingRepository?: SharingRepository;
  spaceNotesRepository?: SpaceNotesRepository;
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
    captureRepository: createSupabaseCaptureRepository(client),
    spacesRepository: createSupabaseSpacesRepository(client),
    itemsRepository: createSupabaseItemsRepository(client),
    // Given here, AppProviders never builds the demo sharing repository (#145).
    sharingRepository: createSupabaseSharingRepository(client),
    spaceNotesRepository: createSupabaseSpaceNotesRepository(client),
  };
}
