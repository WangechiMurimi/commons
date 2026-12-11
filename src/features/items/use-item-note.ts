import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { UpdateItemNote } from "./item-note-schema";
import type { ItemsRepository } from "./items-repository";

export const ItemsRepositoryContext = createContext<ItemsRepository | null>(
  null,
);

function useItemsRepository(): ItemsRepository {
  const repository = useContext(ItemsRepositoryContext);
  if (!repository)
    throw new Error("useUpdateItemNote must be used inside <AppProviders>");
  return repository;
}

/**
 * Sets or removes the signed-in member's note on an item. On failure,
 * `error` is an ItemNoteError (show its message) or a ZodError.
 */
export function useUpdateItemNote() {
  const repository = useItemsRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateItemNote) => repository.updateNote(input),
    // Item queries (the deck, #43) live under ["items", ...].
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["items"] }),
  });
}
