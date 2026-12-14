import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { NoteEntry } from "./note-entry";
import type { SpaceNotesRepository } from "./space-notes-repository";

export const SpaceNotesRepositoryContext =
  createContext<SpaceNotesRepository | null>(null);

function useSpaceNotesRepository(): SpaceNotesRepository {
  const repository = useContext(SpaceNotesRepositoryContext);
  if (!repository)
    throw new Error("useSpaceNote must be used inside <AppProviders>");
  return repository;
}

const spaceNoteKey = (spaceId: string) => ["space-note", spaceId];

export function useSpaceNote(spaceId: string) {
  const repository = useSpaceNotesRepository();
  return useQuery({
    queryKey: spaceNoteKey(spaceId),
    queryFn: () => repository.get(spaceId),
  });
}

export function useSaveSpaceNote(spaceId: string) {
  const repository = useSpaceNotesRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => repository.save(spaceId, body),
    // Write the saved note straight into the cache: refetching mid-typing could overwrite the draft.
    onSuccess: (note) => queryClient.setQueryData(spaceNoteKey(spaceId), note),
  });
}

/** Adds an entry to a space's note, for the card, the save sheet and the finish prompt. */
export function useAppendSpaceNote() {
  const repository = useSpaceNotesRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ spaceId, entry }: { spaceId: string; entry: NoteEntry }) =>
      repository.append(spaceId, entry),
    // Written straight into the cache, so an open space-note panel shows it at once.
    onSuccess: (note) =>
      queryClient.setQueryData(spaceNoteKey(note.spaceId), note),
  });
}
