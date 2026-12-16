import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { TitleSchema } from "@/features/items/item-schema";
import type { Item } from "@/features/items/item-schema";
import {
  ItemActionError,
  ItemNotFoundError,
} from "@/features/items/items-repository";
import { useRenameItem } from "@/features/items/use-items";
import { cn } from "@/lib/utils";
import { PRIMARY_BUTTON, QUIET_BUTTON } from "./buttons";

function renameFailure(failure: unknown) {
  if (
    failure instanceof ItemActionError &&
    failure.code === "rename_not_allowed"
  )
    return failure.message;
  // It moved to Let go while the form was open; trying again can't work.
  if (failure instanceof ItemNotFoundError)
    return "This item is in Let go now.";
  return "Couldn't rename it. Try again.";
}

/**
 * Rename for one item. The parent decides who may see it; the repository still
 * refuses anyone who isn't allowed, and that message is shown here.
 */
export function RenameItem({ item }: { item: Item }) {
  const rename = useRenameItem();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(item.title);
  const [error, setError] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const errorId = useId();
  const formId = useId();

  // Focus goes where the person is about to type.
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);

  function close() {
    setOpen(false);
    setError(null);
    // The form unmounts with the focused control inside it.
    trigger.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    // aria-disabled keeps the button focusable but doesn't stop a second submit.
    if (rename.isPending) return;
    const parsed = TitleSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the title");
      field.current?.focus();
      return;
    }
    if (parsed.data === item.title) {
      close();
      return;
    }
    try {
      await rename.mutateAsync({ id: item.id, title: parsed.data });
    } catch (failure) {
      setError(renameFailure(failure));
      field.current?.focus();
      return;
    }
    close();
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={open ? formId : undefined}
        aria-label={`Rename ${item.title}`}
        onClick={() => {
          setDraft(item.title);
          setOpen(true);
        }}
        className={cn(QUIET_BUTTON, "self-start px-3")}
      >
        Rename
      </button>
      {open && (
        <form
          id={formId}
          onSubmit={submit}
          noValidate
          className="bg-card text-card-foreground border-line flex flex-col gap-2 rounded-xl border p-3"
        >
          <label htmlFor={fieldId} className="font-semibold">
            Title
          </label>
          <input
            ref={field}
            id={fieldId}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="border-line bg-muted focus-visible:outline-ring rounded-lg border px-3 py-2.5 focus-visible:outline-2"
          />
          {error && (
            <p id={errorId} role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <div className="flex gap-2.5">
            <button
              type="submit"
              aria-disabled={rename.isPending}
              className={PRIMARY_BUTTON}
            >
              Save title
            </button>
            <button type="button" onClick={close} className={QUIET_BUTTON}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
