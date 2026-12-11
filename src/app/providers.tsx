import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import type { AuthRepository } from "@/features/auth/auth-repository";
import { AuthRepositoryContext } from "@/features/auth/use-auth";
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
const DEMO_ACCOUNTS = [
  { email: "reader@commons.example", password: "commons-demo" },
];

export function AppProviders({
  children,
  authRepository,
  spacesRepository,
  spaceNotesRepository,
  itemsRepository,
  queryClient,
}: {
  children: ReactNode;
  authRepository?: AuthRepository;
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
  const [defaultAuth] = useState(() =>
    createInMemoryAuthRepository({ accounts: DEMO_ACCOUNTS }),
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
              {children}
            </ItemsRepositoryContext.Provider>
          </SpaceNotesRepositoryContext.Provider>
        </SpacesRepositoryContext.Provider>
      </AuthRepositoryContext.Provider>
    </QueryClientProvider>
  );
}
