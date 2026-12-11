import { useState } from "react";

/**
 * The time when the component mounted. Day counts only change at day boundaries,
 * so a value fixed per mount is close enough and keeps renders pure.
 */
export function useNow() {
  const [now] = useState(() => new Date());
  return now;
}
