import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import type { AuthRepository } from "@/features/auth/auth-repository";
import { AuthRepositoryContext } from "@/features/auth/use-auth";
import { NotesRepositoryContext } from "@/features/notes/use-notes";
import { createInMemoryNotesRepository } from "@/features/notes/notes-repository";
import type { NotesRepository } from "@/features/notes/notes-repository";
import { createInMemorySpacesRepository } from "@/features/spaces/spaces-repository";
import type { SpacesRepository } from "@/features/spaces/spaces-repository";
import { SpacesRepositoryContext } from "@/features/spaces/use-spaces";

// Placeholder account until Supabase Auth replaces the in-memory repository (ADR 0003).
const DEMO_ACCOUNTS = [
  { email: "reader@commons.example", password: "commons-demo" },
];

export function AppProviders({
  children,
  authRepository,
  notesRepository,
  spacesRepository,
  queryClient,
}: {
  children: ReactNode;
  authRepository?: AuthRepository;
  notesRepository?: NotesRepository;
  spacesRepository?: SpacesRepository;
  queryClient?: QueryClient;
}) {
  const [defaultClient] = useState(() => new QueryClient());
  const [defaultNotes] = useState(() => createInMemoryNotesRepository());
  const [defaultSpaces] = useState(() => createInMemorySpacesRepository());
  const [defaultAuth] = useState(() =>
    createInMemoryAuthRepository({ accounts: DEMO_ACCOUNTS }),
  );

  return (
    <QueryClientProvider client={queryClient ?? defaultClient}>
      <AuthRepositoryContext.Provider value={authRepository ?? defaultAuth}>
        <NotesRepositoryContext.Provider
          value={notesRepository ?? defaultNotes}
        >
          <SpacesRepositoryContext.Provider
            value={spacesRepository ?? defaultSpaces}
          >
            {children}
          </SpacesRepositoryContext.Provider>
        </NotesRepositoryContext.Provider>
      </AuthRepositoryContext.Provider>
    </QueryClientProvider>
  );
}
