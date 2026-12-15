import { useSyncExternalStore } from "react";

// The panel owns the draft, but other features (the first-invite move) must not act on the saved
// note while a newer draft exists: the panel's next autosave would write the draft back over it.
const unsaved = new Set<string>();
const listeners = new Set<() => void>();

export function setNoteUnsaved(spaceId: string, isUnsaved: boolean) {
  if (unsaved.has(spaceId) === isUnsaved) return;
  if (isUnsaved) unsaved.add(spaceId);
  else unsaved.delete(spaceId);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** True while the space note's panel holds text that has not reached the server. */
export function useNoteUnsaved(spaceId: string) {
  return useSyncExternalStore(subscribe, () => unsaved.has(spaceId));
}
