import { createContext, useContext } from "react";

/**
 * Whether the app offers Feeds. Off while feeds have no Supabase repository,
 * so the deployed app doesn't keep them only in memory (#126).
 */
export const FeedsEnabledContext = createContext(true);

export function useFeedsEnabled(): boolean {
  return useContext(FeedsEnabledContext);
}
