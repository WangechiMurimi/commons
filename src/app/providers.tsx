import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import type { AuthRepository } from "@/features/auth/auth-repository";
import { AuthRepositoryContext } from "@/features/auth/use-auth";
import { createInMemoryCaptureRepository } from "@/features/capture/capture-repository";
import type { CaptureRepository } from "@/features/capture/capture-repository";
import { CaptureRepositoryContext } from "@/features/capture/use-save-item";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import type { ItemsRepository } from "@/features/items/items-repository";
import { ItemsRepositoryContext } from "@/features/items/use-items";
import { createInMemorySpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import type { SpaceNotesRepository } from "@/features/space-notes/space-notes-repository";
import { SpaceNotesRepositoryContext } from "@/features/space-notes/use-space-note";
import { createInMemorySpacesRepository } from "@/features/spaces/spaces-repository";
import type { SpacesRepository } from "@/features/spaces/spaces-repository";
import { SpacesRepositoryContext } from "@/features/spaces/use-spaces";
import { DEMO_ITEMS, DEMO_SPACE_NOTES, DEMO_SPACES } from "./demo-data";

// Placeholder account until Supabase Auth replaces the in-memory repository (ADR 0003).
const DEMO_ACCOUNT = {
  email: "reader@commons.example",
  password: "commons-demo",
};

export function AppProviders({
  children,
  authRepository,
  captureRepository,
  spacesRepository,
  spaceNotesRepository,
  itemsRepository,
  queryClient,
}: {
  children: ReactNode;
  authRepository?: AuthRepository;
  captureRepository?: CaptureRepository;
  spacesRepository?: SpacesRepository;
  spaceNotesRepository?: SpaceNotesRepository;
  itemsRepository?: ItemsRepository;
  queryClient?: QueryClient;
}) {
  const [defaultClient] = useState(() => new QueryClient());
  const [defaultSpaces] = useState(() =>
    createInMemorySpacesRepository({ seed: DEMO_SPACES }),
  );
  const [defaultSpaceNotes] = useState(() =>
    createInMemorySpaceNotesRepository({ seed: DEMO_SPACE_NOTES }),
  );
  const [defaultItems] = useState(() =>
    createInMemoryItemsRepository({ seed: DEMO_ITEMS }),
  );
  // No spaces until the save sheet (#29) and Supabase Auth (#24) supply them.
  const [defaultCapture] = useState(() => createInMemoryCaptureRepository());
  const [defaultAuth] = useState(() =>
    // Signed in from the start so the demo and its tests open any page directly.
    createInMemoryAuthRepository({
      accounts: [DEMO_ACCOUNT],
      signedInAs: DEMO_ACCOUNT.email,
    }),
  );

  return (
    <QueryClientProvider client={queryClient ?? defaultClient}>
      <AuthRepositoryContext.Provider value={authRepository ?? defaultAuth}>
        <SpacesRepositoryContext.Provider
          value={spacesRepository ?? defaultSpaces}
        >
          <SpaceNotesRepositoryContext.Provider
            value={spaceNotesRepository ?? defaultSpaceNotes}
          >
            <ItemsRepositoryContext.Provider
              value={itemsRepository ?? defaultItems}
            >
              <CaptureRepositoryContext.Provider
                value={captureRepository ?? defaultCapture}
              >
                {children}
              </CaptureRepositoryContext.Provider>
            </ItemsRepositoryContext.Provider>
          </SpaceNotesRepositoryContext.Provider>
        </SpacesRepositoryContext.Provider>
      </AuthRepositoryContext.Provider>
    </QueryClientProvider>
  );
}
