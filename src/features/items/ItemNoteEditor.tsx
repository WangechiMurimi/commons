import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ItemNoteSchema, MAX_NOTE_LENGTH } from "./item-note-schema";
import { ItemNoteError } from "./items-repository";
import { useUpdateItemNote } from "./use-item-note";

// Show the count only once it matters, so it doesn't add noise.
const COUNT_FROM = MAX_NOTE_LENGTH - 200;

type ItemNoteEditorProps = {
  itemId: string;
  note: string | null;
  /** The note box's label; the not-finished flow (#52) asks where you stopped. */
  label?: string;
  onSaved?: (note: string | null) => void;
};

/**
 * Adds, edits or removes the member's note on an item (SPC-4). Saving is
 * explicit, so a half-typed note on a swipeable card is never saved.
 */
export function ItemNoteEditor({
  itemId,
  note,
  label = "Note",
  onSaved,
}: ItemNoteEditorProps) {
  const ids = {
    form: useId(),
    box: useId(),
    hint: useId(),
    count: useId(),
    error: useId(),
  };
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const returnFocus = useRef(false);
  const update = useUpdateItemNote();

  useEffect(() => {
    if (open) {
      boxRef.current?.focus();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      toggleRef.current?.focus();
    }
  }, [open]);

  function openEditor() {
    setDraft(note ?? "");
    setError(null);
    setOpen(true);
  }

  function close() {
    // Closing mid-save would look like a discard while the save still lands.
    if (update.isPending) return;
    returnFocus.current = true;
    setError(null);
    setOpen(false);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const parsed = ItemNoteSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the note.");
      return;
    }
    update.mutate(
      { itemId, note: draft },
      {
        onSuccess: (result) => {
          onSaved?.(result.note);
          close();
        },
        onError: (failure) =>
          setError(
            failure instanceof ItemNoteError
              ? failure.message
              : "Couldn't save the note. Try again.",
          ),
      },
    );
  }

  function onKeyDown(event: KeyboardEvent) {
    // Keys pressed in the form never reach the deck's shortcuts (#44), where
    // ← would release the card.
    event.stopPropagation();
    if (event.key === "Escape") close();
  }

  // Code points, as the schema and Postgres count them.
  const length = [...draft.trim()].length;
  const left = MAX_NOTE_LENGTH - length;
  const describedBy = [
    note ? ids.hint : null,
    length >= COUNT_FROM ? ids.count : null,
    error ? ids.error : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="mt-2 flex flex-col gap-2">
      <Button
        ref={toggleRef}
        type="button"
        variant="ghost"
        size="sm"
        className="self-start"
        aria-expanded={open}
        aria-controls={open ? ids.form : undefined}
        onClick={open ? close : openEditor}
      >
        {note ? "Edit note" : "Add note"}
      </Button>

      {open && (
        // The form's controls stay keyboard-operable; this only contains
        // their key presses.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <form
          id={ids.form}
          className="flex flex-col gap-2"
          onSubmit={save}
          onKeyDown={onKeyDown}
        >
          <Label htmlFor={ids.box}>{label}</Label>
          <Textarea
            ref={boxRef}
            id={ids.box}
            rows={3}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy || undefined}
          />
          {note && (
            <p id={ids.hint} className="text-xs text-muted-foreground">
              Leave empty to remove the note.
            </p>
          )}
          {error && (
            <p id={ids.error} role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={update.isPending}
              onClick={close}
            >
              Cancel
            </Button>
            <p
              id={ids.count}
              aria-live="polite"
              className="ml-auto text-xs text-muted-foreground"
            >
              {length >= COUNT_FROM &&
                (left >= 0
                  ? `${left} characters left`
                  : `${-left} characters over the limit`)}
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
