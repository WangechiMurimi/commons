import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import type { AuthRepository } from "@/features/auth/auth-repository";
import { createInMemoryCaptureRepository } from "@/features/capture/capture-repository";
import type { CaptureRepository } from "@/features/capture/capture-repository";
import { CaptureRepositoryContext } from "@/features/capture/use-save-item";
import { AuthRepositoryContext } from "@/features/auth/use-auth";
import { NotesRepositoryContext } from "@/features/notes/use-notes";
import { createInMemoryNotesRepository } from "@/features/notes/notes-repository";
import type { NotesRepository } from "@/features/notes/notes-repository";

// Placeholder account until Supabase Auth replaces the in-memory repository (ADR 0003).
const DEMO_ACCOUNTS = [
  { email: "reader@commons.example", password: "commons-demo" },
];

export function AppProviders({
  children,
  authRepository,
  captureRepository,
  notesRepository,
  queryClient,
}: {
  children: ReactNode;
  authRepository?: AuthRepository;
  captureRepository?: CaptureRepository;
  notesRepository?: NotesRepository;
  queryClient?: QueryClient;
}) {
  const [defaultClient] = useState(() => new QueryClient());
  const [defaultNotes] = useState(() => createInMemoryNotesRepository());
  // No spaces until the save sheet (#29) and Supabase Auth (#24) supply them.
  const [defaultCapture] = useState(() => createInMemoryCaptureRepository());
  const [defaultAuth] = useState(() =>
    createInMemoryAuthRepository({ accounts: DEMO_ACCOUNTS }),
  );

  return (
    <QueryClientProvider client={queryClient ?? defaultClient}>
      <AuthRepositoryContext.Provider value={authRepository ?? defaultAuth}>
        <CaptureRepositoryContext.Provider
          value={captureRepository ?? defaultCapture}
        >
          <NotesRepositoryContext.Provider
            value={notesRepository ?? defaultNotes}
          >
            {children}
          </NotesRepositoryContext.Provider>
        </CaptureRepositoryContext.Provider>
      </AuthRepositoryContext.Provider>
    </QueryClientProvider>
  );
}
