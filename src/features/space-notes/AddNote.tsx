import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NoteEntrySchema } from "./note-entry";
import { noteFailureReason } from "./note-failure";

function failureMessage(failure: unknown) {
  return (
    noteFailureReason(failure) ??
    "Couldn't add to the note. Your text is still here; try again."
  );
}

/**
 * An optional "Add a note" action (SPC-4): the text goes into the space note under the
 * item's title and link. Nothing is added until the person says so.
 *
 * The + button sits over the top-right corner of the card above it, so the parent wraps
 * both in a positioned element.
 */
export function AddNote({
  spaceName,
  draft,
  onDraftChange,
  onAdd,
}: {
  spaceName: string;
  /** Held by the parent, so text typed here can move to the finish prompt instead of being lost. */
  draft: string;
  onDraftChange: (text: string) => void;
  onAdd: (text: string) => Promise<void>;
}) {
  const ids = { form: useId(), box: useId(), error: useId() };
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [added, setAdded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const returnFocus = useRef(false);

  // The control that had focus is replaced, so focus is moved on purpose: into the text
  // box when it opens, back to the button when it closes.
  useEffect(() => {
    if (open) box.current?.focus();
    else if (returnFocus.current) {
      returnFocus.current = false;
      toggle.current?.focus();
    }
  }, [open]);

  function openEditor() {
    setError(null);
    setAdded(false);
    setOpen(true);
  }

  function close() {
    if (pending) return;
    returnFocus.current = true;
    onDraftChange("");
    setError(null);
    setOpen(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = NoteEntrySchema.shape.text.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Write something to add");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onAdd(parsed.data);
      returnFocus.current = true;
      onDraftChange("");
      setAdded(true);
      setOpen(false);
    } catch (failure) {
      setError(failureMessage(failure));
      // The button that had focus is disabled while sending; keep focus with the text.
      box.current?.focus();
    } finally {
      setPending(false);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    // Keys typed here never reach shortcuts elsewhere on the page.
    event.stopPropagation();
    if (event.key === "Escape") close();
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        ref={toggle}
        type="button"
        variant="outline"
        size="icon"
        className="group bg-card shadow-raised absolute -top-3 -right-3 size-11 rounded-full"
        aria-label="Add a note to the space note"
        aria-expanded={open}
        aria-controls={open ? ids.form : undefined}
        onClick={open ? close : openEditor}
      >
        {/* Turns into an × while the editor is open, the state aria-expanded announces. */}
        <Plus
          aria-hidden="true"
          className="size-5 transition-transform group-aria-expanded:rotate-45 motion-reduce:transition-none"
        />
      </Button>
      <p role="status" className="text-muted-foreground min-h-5 text-sm">
        {added && !open ? `Added to the ${spaceName} note` : ""}
      </p>

      {open && (
        // The form's controls stay keyboard-operable; this only contains their key presses.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <form
          id={ids.form}
          className="bg-card text-card-foreground flex flex-col gap-2 rounded-2xl p-4"
          onSubmit={submit}
          onKeyDown={onKeyDown}
          noValidate
        >
          <Label htmlFor={ids.box} className="font-semibold">
            Note for the {spaceName} note
          </Label>
          <Textarea
            ref={box}
            id={ids.box}
            rows={3}
            value={draft}
            onChange={(event) => {
              onDraftChange(event.target.value);
              setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? ids.error : undefined}
          />
          {error && (
            <p id={ids.error} role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending} className="rounded-full">
              {pending ? "Adding…" : "Add to note"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={close}
              className="rounded-full"
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
