import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { useFailedNoteSlot } from "./failed-notes";
import type { NoteEntry } from "./note-entry";
import type { SpaceNote } from "./space-note-schema";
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

/** A reply that arrives late, after a newer note is already cached, must not put the old text back. */
function keepNewest(cached: SpaceNote | null | undefined, reply: SpaceNote) {
  return cached && cached.version >= reply.version ? cached : reply;
}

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
  const { drop } = useFailedNoteSlot();
  return useMutation({
    mutationFn: ({
      body,
      expectedVersion,
    }: {
      body: string;
      /** The version the text was based on; a newer note refuses the save (#141). */
      expectedVersion: number;
    }) => repository.save(spaceId, body, expectedVersion),
    // Write the saved note straight into the cache: refetching mid-typing could overwrite the draft.
    onSuccess: (note) => {
      queryClient.setQueryData<SpaceNote | null>(
        spaceNoteKey(spaceId),
        (cached) => keepNewest(cached, note),
      );
      drop(spaceId);
    },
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
      queryClient.setQueryData<SpaceNote | null>(
        spaceNoteKey(note.spaceId),
        (cached) => keepNewest(cached, note),
      ),
  });
}
