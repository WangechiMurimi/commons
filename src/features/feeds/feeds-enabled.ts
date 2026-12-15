import { createContext, useContext } from "react";

/**
 * Whether the app offers Feeds. Off with Supabase until feeds have a Supabase
 * repository, the parser (#62) and the refresh job (#64), so the deployed app
 * never keeps them only in memory or shows feeds nothing refreshes (#126).
 */
export const FeedsEnabledContext = createContext(true);

export function useFeedsEnabled(): boolean {
  return useContext(FeedsEnabledContext);
}
