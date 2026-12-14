import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Item } from "@/features/items/item-schema";
import { AddNote } from "@/features/space-notes/AddNote";
import { cn } from "@/lib/utils";
import { OUTLINE_BUTTON, PRIMARY_BUTTON, QUIET_BUTTON } from "./buttons";
import { DaysLeft, PlayMark } from "./ItemCard";
import { kindMeta } from "./item-display";

type Phase = "choice" | "stop" | "note";

const STAGE_CLASS: Record<Item["kind"], string> = {
  video:
    "min-h-75 bg-linear-155 from-border from-40% via-progress/80 via-41% to-progress to-75%",
  visual: "min-h-75 bg-linear-135 from-space-heather/70 to-space-heather",
  audio: "min-h-75 bg-accent",
  article: "min-h-30 bg-muted",
};

const FIELD =
  "border-line bg-muted rounded-lg border px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-ring";

export type OpenItemProps = {
  item: Item;
  spaceName: string;
  onBack: () => void;
  onFinish: () => void;
  onSaveStop: (stop: string) => void;
  /** Adds an entry to the space note; rejects when it can't, so the text can be kept. */
  onAddToNote: (text: string) => Promise<void>;
  onDone: () => void;
};

/** An opened item: it plays or reads here, then the person says how far they got. */
export function OpenItem({
  item,
  spaceName,
  onBack,
  onFinish,
  onSaveStop,
  onAddToNote,
  onDone,
}: OpenItemProps) {
  const [phase, setPhase] = useState<Phase>("choice");
  const [stopDraft, setStopDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [notePending, setNotePending] = useState(false);
  // Finished carries the editor's text into the prompt, so it waits for an add that is under way.
  const [editorSending, setEditorSending] = useState(false);
  // State alone can't stop a second submit that lands before the re-render.
  const noteSending = useRef(false);
  const noteField = useRef<HTMLTextAreaElement>(null);
  const stopId = useId();
  const noteId = useId();
  const noteErrorId = useId();
  const stop = item.status === "in-progress" ? item.stop : undefined;

  async function submitNote(event: FormEvent) {
    event.preventDefault();
    if (noteSending.current) return;
    const text = noteDraft.trim();
    if (text) {
      noteSending.current = true;
      setNotePending(true);
      try {
        await onAddToNote(text);
      } catch {
        // Stay here with the text, so nothing written is lost.
        setNoteError(
          "Couldn't add to the note. Your text is still here; try again, or skip.",
        );
        // The submit button is disabled while sending, which would drop focus to the page.
        noteField.current?.focus();
        return;
      } finally {
        noteSending.current = false;
        setNotePending(false);
      }
    }
    onDone();
  }

  return (
    <div className="mt-4 flex flex-col gap-3.5">
      <button
        type="button"
        onClick={onBack}
        className="text-link focus-visible:outline-ring min-h-11 self-start rounded-md focus-visible:outline-2"
      >
        <span aria-hidden="true">← </span>Back to the deck
      </button>

      <article className="bg-card text-card-foreground border-line rounded-chip border p-5">
        <div className="flex justify-between gap-2">
          <b>{item.source}</b>
          <DaysLeft item={item} />
        </div>
        <div
          className={cn(
            "my-3 flex flex-col items-center justify-center gap-3.5 rounded-xl p-5",
            STAGE_CLASS[item.kind],
          )}
        >
          {item.kind === "article" ? (
            <>
              {item.excerpt && (
                <p className="max-w-115 self-stretch text-left">
                  {item.excerpt}
                </p>
              )}
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className={PRIMARY_BUTTON}
              >
                Read on the source <span aria-hidden="true">↗</span>
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </>
          ) : (
            <>
              <PlayMark className="size-14" />
              <small className="bg-card/80 rounded-chip px-2.5 py-1 text-sm">
                Plays here through the official {item.source} player
              </small>
            </>
          )}
        </div>
        <h2 className="font-heading text-title mt-1.5 mb-1 font-normal">
          {item.title}
        </h2>
        <small className="text-muted-foreground text-sm">
          {kindMeta(item)}
        </small>
        {stop && (
          <div className="bg-muted mt-2.5 rounded-lg p-2.5">
            <small className="text-label text-muted-foreground block uppercase">
              Where I stopped
            </small>
            {stop}
          </div>
        )}
      </article>

      {phase === "choice" && (
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={editorSending}
            onClick={() => {
              onFinish();
              setPhase("note");
            }}
            className={cn(PRIMARY_BUTTON, "px-5")}
          >
            Finished
          </button>
          <button
            type="button"
            onClick={() => {
              setStopDraft(stop ?? "");
              setPhase("stop");
            }}
            className={cn(OUTLINE_BUTTON, "px-5")}
          >
            Not finished
          </button>
        </div>
      )}

      {phase !== "note" && (
        <AddNote
          spaceName={spaceName}
          draft={noteDraft}
          onDraftChange={setNoteDraft}
          onAdd={async (text) => {
            setEditorSending(true);
            try {
              await onAddToNote(text);
            } finally {
              setEditorSending(false);
            }
          }}
        />
      )}

      {phase === "stop" && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSaveStop(stopDraft.trim() || "Partway through");
          }}
          className="bg-card text-card-foreground flex flex-col gap-2 rounded-2xl p-4"
        >
          <label htmlFor={stopId} className="font-semibold">
            Where did you stop?
          </label>
          <input
            id={stopId}
            value={stopDraft}
            onChange={(e) => setStopDraft(e.target.value)}
            maxLength={500}
            placeholder="e.g. 08:21, or the second section"
            className={FIELD}
          />
          <button type="submit" className={cn(PRIMARY_BUTTON, "self-start")}>
            Keep it in progress
          </button>
        </form>
      )}

      {phase === "note" && (
        <form
          onSubmit={submitNote}
          className="bg-card text-card-foreground flex flex-col gap-2 rounded-2xl p-4"
        >
          <label htmlFor={noteId} className="font-semibold">
            Anything to add to the {spaceName} note?
          </label>
          <textarea
            ref={noteField}
            id={noteId}
            rows={3}
            value={noteDraft}
            onChange={(e) => {
              setNoteDraft(e.target.value);
              setNoteError(null);
            }}
            aria-invalid={noteError ? true : undefined}
            aria-describedby={noteError ? noteErrorId : undefined}
            className={cn(FIELD, "resize-y")}
          />
          {noteError && (
            <p
              id={noteErrorId}
              role="alert"
              className="text-destructive text-sm"
            >
              {noteError}
            </p>
          )}
          <div className="flex gap-2.5">
            <button
              type="submit"
              disabled={notePending}
              className={PRIMARY_BUTTON}
            >
              {notePending ? "Adding…" : "Add to note"}
            </button>
            <button
              type="button"
              disabled={notePending}
              onClick={onDone}
              className={QUIET_BUTTON}
            >
              Skip
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
