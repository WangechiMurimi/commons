import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

export type FailedNote = { spaceId: string; spaceName: string; text: string };

// A slot in the query cache, so the shell can show what a space page couldn't save once it has gone.
const failedNotesKey = ["failed-space-notes"];
const NONE: FailedNote[] = [];

export function useFailedNotes() {
  return useQuery({
    queryKey: failedNotesKey,
    queryFn: () => NONE,
    initialData: NONE,
    staleTime: Infinity,
    gcTime: Infinity,
  }).data;
}

export function useFailedNoteSlot() {
  const queryClient = useQueryClient();
  const set = useCallback(
    (update: (notes: FailedNote[]) => FailedNote[]) =>
      queryClient.setQueryData<FailedNote[]>(failedNotesKey, (notes) =>
        update(notes ?? NONE),
      ),
    [queryClient],
  );
  return {
    /** One per space: a newer failure replaces the older text. */
    keep: useCallback(
      (note: FailedNote) =>
        set((notes) => [
          ...notes.filter((n) => n.spaceId !== note.spaceId),
          note,
        ]),
      [set],
    ),
    drop: useCallback(
      (spaceId: string) =>
        set((notes) => notes.filter((n) => n.spaceId !== spaceId)),
      [set],
    ),
  };
}
