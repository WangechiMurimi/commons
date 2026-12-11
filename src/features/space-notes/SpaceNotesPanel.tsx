import { ArrowLeftRight, X } from "lucide-react";
import { useId, useState } from "react";
import type { Item } from "@/features/items/item-schema";
import { SHELF_SIZE } from "@/features/items/rules";
import type { Space } from "@/features/spaces/space-schema";
import { cn } from "@/lib/utils";
import { useSaveSpaceNote, useSpaceNote } from "./use-space-note";

export type SpaceNotesPanelProps = {
  space: Space;
  /** This space's in-progress items, newest first. */
  shelf: Item[];
  /** True while a card is waiting to open and the shelf is full: the shelf asks which item to set back. */
  swapping: boolean;
  onResume: (itemId: string) => void;
  onSetBack: (itemId: string) => void;
  onCancelSwap: () => void;
};

const FOCUS = "focus-visible:outline-2 focus-visible:outline-ring";

// The note is one body; a thought is a paragraph, so blank lines separate them.
const splitThoughts = (body: string) =>
  body
    .split(/\n\s*\n/)
    .map((t) => t.trim())
    .filter(Boolean);

export function SpaceNotesPanel({
  space,
  shelf,
  swapping,
  onResume,
  onSetBack,
  onCancelSwap,
}: SpaceNotesPanelProps) {
  const note = useSpaceNote(space.id);
  const save = useSaveSpaceNote(space.id);
  const [draft, setDraft] = useState("");
  const draftId = useId();

  const body = note.data?.body ?? "";
  const thoughts = splitThoughts(body);

  function addThought() {
    const text = draft.trim();
    if (!text) return;
    save.mutate(body.trim() ? `${body.trimEnd()}\n\n${text}` : text);
    setDraft("");
  }

  return (
    <aside
      aria-label="Space notes and in progress"
      className="bg-card text-card-foreground rounded-panel flex min-h-0 flex-col p-5 lg:w-72 lg:shrink-0 lg:overflow-y-auto"
    >
      <h2 className="font-heading text-title-sm font-normal">Space notes</h2>
      <small className="text-muted-foreground text-sm">
        A place to put things together.
      </small>
      <hr className="border-border my-3" />

      {thoughts.map((text, i) => (
        <p key={`${i}-${text}`} className="mb-3">
          {text}
        </p>
      ))}

      <label htmlFor={draftId} className="sr-only">
        Add a thought
      </label>
      <textarea
        id={draftId}
        rows={2}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Add a thought…"
        className={cn(
          "bg-muted border-line mt-3 min-h-16 shrink-0 resize-y rounded-lg border px-2.5 py-2",
          FOCUS,
        )}
      />
      <button
        type="button"
        onClick={addThought}
        className={cn("text-link min-h-11 self-start py-2.5", FOCUS)}
      >
        + Record thought
      </button>

      <section
        aria-label="In progress"
        className={cn(
          "mt-auto rounded-xl px-3 py-2.5",
          swapping
            ? "bg-warn-wash border-warn border-2"
            : "border-border border-t",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-heading my-2 text-xl font-normal">In progress</h3>
          <div
            role="img"
            aria-label={`${shelf.length} of ${SHELF_SIZE} in progress`}
            className="flex gap-1"
          >
            {Array.from({ length: SHELF_SIZE }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "size-2.5 rounded-full",
                  i < shelf.length
                    ? swapping
                      ? "bg-warn"
                      : "bg-progress"
                    : "border-progress-empty border-[1.5px]",
                )}
              />
            ))}
          </div>
        </div>

        {swapping && (
          <div className="text-warn flex items-center gap-2">
            <ArrowLeftRight aria-hidden="true" className="size-4" />
            <small className="text-sm">Pick one to set back in the deck</small>
            <button
              type="button"
              onClick={onCancelSwap}
              aria-label="Cancel swap"
              className={cn(
                "ml-auto grid size-11 place-items-center rounded-full",
                FOCUS,
              )}
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        )}

        <ul>
          {shelf.map((item) => (
            <li
              key={item.id}
              className="border-line flex items-center justify-between gap-2 border-b py-2"
            >
              <p className="min-w-0">
                {item.title}
                <br />
                <small className="text-muted-foreground text-sm">
                  {item.stop}
                </small>
              </p>
              {swapping ? (
                <button
                  type="button"
                  onClick={() => onSetBack(item.id)}
                  aria-label={`Set ${item.title} back in the deck`}
                  className={cn(
                    "bg-warn text-card grid h-11 w-11 shrink-0 place-items-center rounded-chip",
                    FOCUS,
                  )}
                >
                  <ArrowLeftRight aria-hidden="true" className="size-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onResume(item.id)}
                  aria-label={`Resume ${item.title}`}
                  className={cn(
                    "border-border bg-card min-h-11 shrink-0 rounded-chip border px-3 py-1.5 text-xs",
                    FOCUS,
                  )}
                >
                  Resume
                </button>
              )}
            </li>
          ))}
        </ul>
        {shelf.length === 0 && (
          <p className="text-muted-foreground my-1 text-sm">
            Nothing in progress in this space.
          </p>
        )}
      </section>
    </aside>
  );
}
