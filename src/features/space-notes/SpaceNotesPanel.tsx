import { ArrowLeftRight, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useAuthRepository } from "@/features/auth/use-auth";
import { useSession } from "@/features/auth/use-session";
import type { Item } from "@/features/items/item-schema";
import { SHELF_SIZE } from "@/features/items/rules";
import type { Space } from "@/features/spaces/space-schema";
import { cn } from "@/lib/utils";
import { useFailedNoteSlot } from "./failed-notes";
import { SpaceNoteBodySchema } from "./space-note-schema";
import { setNoteUnsaved } from "./unsaved-note";
import { useSaveSpaceNote, useSpaceNote } from "./use-space-note";
import { useWarnBeforeUnload } from "./use-warn-before-unload";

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

const AUTOSAVE_DELAY_MS = 800;

export function SpaceNotesPanel({
  space,
  shelf,
  swapping,
  onResume,
  onSetBack,
  onCancelSwap,
}: SpaceNotesPanelProps) {
  const note = useSpaceNote(space.id);
  const { mutateAsync, isPending, isError, isSuccess } = useSaveSpaceNote(
    space.id,
  );
  const fieldId = useId();
  const errorId = useId();
  // Null while the user isn't mid-edit, so the field follows the cache (e.g. text the deck appends).
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef<string | null>(null);

  // Entries from a card or the finish prompt reach the cache while the panel is open. With nothing
  // unsaved the field follows the cache; with typing unsaved, an entry is added after the typing,
  // so the next autosave keeps both. The panel's own saves are not entries and are skipped.
  const cached = note.data === undefined ? null : (note.data?.body ?? "");
  const [seen, setSeen] = useState(cached);
  const [ownSave, setOwnSave] = useState<string | null>(null);
  if (cached !== seen) {
    setSeen(cached);
    if (draft !== null && cached !== null && cached !== ownSave) {
      // An entry lands on the text the panel last saw or the text it has sent, whichever the
      // server had when the entry was appended: the longer of the two that the cache starts with
      // is where the entry begins. Anything else is a change that can't be placed.
      const base = [ownSave, seen]
        .filter((b): b is string => b !== null && cached.startsWith(b))
        .sort((x, y) => y.length - x.length)[0];
      if (base !== undefined) setDraft(draft + cached.slice(base.length));
    }
  }

  const value = draft ?? cached ?? "";
  const parsed = SpaceNoteBodySchema.safeParse(value);
  const error = parsed.success ? null : parsed.error.issues[0]?.message;

  // One save at a time: while one is pending the newest text waits in `latest`, and is sent when
  // that save settles. Two in flight could answer out of order and put the older text back.
  const sending = useRef(false);
  const mounted = useRef(true);
  const { keep } = useFailedNoteSlot();
  const auth = useAuthRepository("SpaceNotesPanel");
  const userId = useRef<string | null>(null);
  const { session } = useSession();
  useEffect(() => {
    userId.current = session?.userId ?? null;
  }, [session]);
  const flush = useCallback(
    async function send() {
      clearTimeout(timer.current);
      if (sending.current) return;
      const body = latest.current;
      if (body === null || !SpaceNoteBodySchema.safeParse(body).success) return;
      sending.current = true;
      const startedAs = userId.current;
      // Recorded before sending: the hook writes the saved note to the cache first, and a render
      // between that and any later bookkeeping would take the user's own typing for an entry.
      setOwnSave(body);
      try {
        await mutateAsync(body);
        if (latest.current === body) {
          latest.current = null;
          setDraft(null);
        }
      } catch {
        // The failure shows in the status line; the text stays in the field. What was sent never
        // reached the server, so it can't be where a later entry begins.
        setOwnSave(null);
        // Nothing on screen will show this failure once the space has been left.
        if (!mounted.current) {
          const text = latest.current ?? body;
          // The session can end while the save is in flight (it expired, say) and another account
          // sign in on this tab. The text is the first user's, so the next one must not see it.
          const now = await auth.getSession().catch(() => null);
          if (startedAs !== null && now?.userId === startedAs) {
            keep({ spaceId: space.id, spaceName: space.name, text });
          }
        }
      } finally {
        sending.current = false;
        if (latest.current !== null && latest.current !== body) void send();
      }
    },
    [mutateAsync, keep, auth, space.id, space.name],
  );

  // `draft` is set from the first keystroke until a save of the newest text succeeds, so it also
  // covers a failed save. A panel that mounts with no draft clears a flag a previous one left.
  useEffect(() => {
    setNoteUnsaved(space.id, draft !== null);
  }, [space.id, draft]);

  // Leaving the space within the debounce window must not lose the last words.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void flush();
    };
  }, [flush]);

  // Unsaved while a save is pending or has failed: the draft is only cleared once it is saved.
  useWarnBeforeUnload(draft !== null || isPending);

  // A draft changed by an added entry still has to be saved.
  useEffect(() => {
    if (draft === null || latest.current === draft) return;
    latest.current = draft;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, AUTOSAVE_DELAY_MS);
  }, [draft, flush]);

  function edit(next: string) {
    latest.current = next;
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, AUTOSAVE_DELAY_MS);
  }

  const status = error
    ? null
    : isError
      ? "Couldn't save"
      : isPending || draft !== null
        ? "Saving…"
        : isSuccess
          ? "Saved"
          : "";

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

      <label htmlFor={fieldId} className="sr-only">
        Space note
      </label>
      <textarea
        id={fieldId}
        value={value}
        onChange={(e) => edit(e.target.value)}
        onBlur={flush}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        placeholder="Add a thought…"
        className={cn(
          "bg-muted border-line min-h-40 flex-1 resize-y rounded-lg border px-2.5 py-2",
          error && "border-destructive",
          FOCUS,
        )}
      />
      {error && (
        <p id={errorId} role="alert" className="text-destructive mt-1 text-sm">
          {error}
        </p>
      )}
      <p role="status" className="text-muted-foreground mb-3 min-h-5 text-sm">
        {status}
      </p>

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
                  {item.goneAt ? "Gone from the source" : item.stop}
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
