import { useId } from "react";
import { Button } from "@/components/ui/button";
import { useFailedNoteSlot, useFailedNotes } from "./failed-notes";

/** Shown by the shell on any page, for notes whose last save failed after their space was left. */
export function FailedNoteNotice() {
  const notes = useFailedNotes();
  const { drop } = useFailedNoteSlot();
  const id = useId();
  return notes.map((note) => (
    <div
      key={note.spaceId}
      role="alert"
      className="bg-accent rounded-xl px-3.5 py-3 text-sm"
    >
      <p className="mb-2">
        Your note for {note.spaceName} wasn&rsquo;t saved. Your text is here so
        you can copy it.
      </p>
      <label htmlFor={`${id}-${note.spaceId}`} className="sr-only">
        Your note for {note.spaceName}
      </label>
      <textarea
        id={`${id}-${note.spaceId}`}
        readOnly
        rows={4}
        value={note.text}
        className="bg-muted border-line focus-visible:outline-ring mb-2 w-full resize-y rounded-lg border px-2.5 py-2 focus-visible:outline-2"
      />
      <Button
        type="button"
        variant="secondary"
        onClick={() => drop(note.spaceId)}
      >
        Dismiss
      </Button>
    </div>
  ));
}
