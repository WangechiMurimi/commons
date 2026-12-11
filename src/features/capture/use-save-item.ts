import { useMutation } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { CaptureRepository, SaveItemRequest } from "./capture-repository";

export const CaptureRepositoryContext = createContext<CaptureRepository | null>(
  null,
);

function useCaptureRepository(): CaptureRepository {
  const repository = useContext(CaptureRepositoryContext);
  if (!repository)
    throw new Error("useSaveItem must be used inside <AppProviders>");
  return repository;
}

/**
 * Saves a link to a space. On failure, `error` is a SaveItemError (show its
 * message; `code` tells "space_full" apart) or a ZodError for invalid input.
 */
export function useSaveItem() {
  const repository = useCaptureRepository();
  return useMutation({
    mutationFn: (input: SaveItemRequest) => repository.saveItem(input),
  });
}
