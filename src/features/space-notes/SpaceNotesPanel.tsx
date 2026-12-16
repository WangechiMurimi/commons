import { ArrowLeftRight, Maximize2, Minimize2, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useAuthRepository } from "@/features/auth/use-auth";
import { useSession } from "@/features/auth/use-session";
import type { Item } from "@/features/items/item-schema";
import { SHELF_SIZE } from "@/features/items/rules";
import type { Space } from "@/features/spaces/space-schema";
import { cn } from "@/lib/utils";
import { useFailedNoteSlot } from "./failed-notes";
import { SpaceNoteBodySchema } from "./space-note-schema";
import { SpaceNoteConflictError } from "./space-notes-repository";
import { isNoteUnsaved, setNoteUnsaved } from "./unsaved-note";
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
  const { refetch } = note;
  const {
    mutateAsync,
    isPending,
    isError,
    isSuccess,
    error: saveError,
  } = useSaveSpaceNote(space.id);
  const fieldId = useId();
  const [expanded, setExpanded] = useState(false);
  const errorId = useId();
  // Null while the user isn't mid-edit, so the field follows the cache (e.g. text the deck appends).
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef<string | null>(null);

  // Entries from a card or the finish prompt reach the cache while the panel is open. With nothing
  // unsaved the field follows the cache; with typing unsaved, an entry is added after the typing,
  // so the next autosave keeps both. The panel's own saves are not entries and are skipped.
  const cached = note.data === undefined ? null : (note.data?.body ?? "");
  const cachedVersion = note.data?.version ?? 0;
  const [seen, setSeen] = useState(cached);
  const [seenVersion, setSeenVersion] = useState(cachedVersion);
  // The save the panel has sent and not yet seen in the cache, with the version it makes. Both
  // must match for a cached note to count as the panel's own: another member can write the same
  // text later, and taking that for ours would move the base past their change.
  const [ownSave, setOwnSave] = useState<{
    body: string;
    version: number;
  } | null>(null);
  // The note the field's text is built on, and its version. An autosave sends the version, and
  // the repository refuses the save if the note has moved on since, rather than drop what another
  // member or a card added (#141). Both move only when the field takes in the newer note: it
  // follows the cache, the panel saved it, or an entry was placed after the typing. A change the
  // field couldn't place leaves them, so a later entry can't make it look placed.
  const [base, setBase] = useState({
    body: cached ?? "",
    version: cachedVersion,
  });
  const baseVersion = base.version;
  // The note changed elsewhere in a way that can't be placed around the typing: autosave
  // stops and the user chooses which text to keep.
  const [conflict, setConflict] = useState(false);
  if (cached !== seen || cachedVersion !== seenVersion) {
    setSeen(cached);
    setSeenVersion(cachedVersion);
    const own =
      ownSave !== null &&
      cached === ownSave.body &&
      cachedVersion === ownSave.version;
    // Once the base reaches the panel's save, that save has landed and can't match anything else.
    const forgetOwn = () => {
      if (ownSave !== null && cachedVersion >= ownSave.version)
        setOwnSave(null);
    };
    if (draft === null || own) {
      setBase({ body: cached ?? "", version: cachedVersion });
      forgetOwn();
    } else if (cached !== null) {
      // An entry lands on the note the field is built on or the text the panel has sent,
      // whichever the server had when the entry was appended: the longer of the two that the
      // cache starts with is where the entry begins. Anything else is a change that can't be
      // placed, and an open conflict stays open.
      const start = [ownSave?.body ?? null, base.body]
        .filter((b): b is string => b !== null && cached.startsWith(b))
        .sort((x, y) => y.length - x.length)[0];
      if (start !== undefined) {
        setDraft(draft + cached.slice(start.length));
        setBase({ body: cached, version: cachedVersion });
        setConflict(false);
        forgetOwn();
      }
    }
  }

  // Read by the autosave, which runs after the render that set them. Versions only go up, so
  // the base never moves back: a save that settles before the next render has already moved it.
  const baseRef = useRef(baseVersion);
  const conflictRef = useRef(conflict);
  const draftRef = useRef(draft);
  useEffect(() => {
    baseRef.current = Math.max(baseRef.current, baseVersion);
    conflictRef.current = conflict;
    draftRef.current = draft;
  });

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
  // Nothing on screen will show unsaved text once the space has been left, so it goes to the
  // failed-note notice instead.
  const hold = useCallback(
    async (text: string, startedAs: string | null) => {
      // The session can end while a save is in flight (it expired, say) and another account sign
      // in on this tab. The text is the first user's, so the next one must not see it.
      const now = await auth.getSession().catch(() => null);
      if (startedAs !== null && now?.userId === startedAs) {
        keep({ spaceId: space.id, spaceName: space.name, text });
      }
    },
    [auth, keep, space.id, space.name],
  );
  const flush = useCallback(
    async function send() {
      clearTimeout(timer.current);
      if (sending.current) return;
      if (conflictRef.current) {
        // Autosave is stopped until the user chooses. Leaving the space is no choice, so the
        // typing is kept as a failed note rather than dropped or saved over the newer note.
        const text = draftRef.current;
        if (!mounted.current && text !== null) await hold(text, userId.current);
        return;
      }
      const body = latest.current;
      if (body === null || !SpaceNoteBodySchema.safeParse(body).success) return;
      sending.current = true;
      const startedAs = userId.current;
      const expectedVersion = baseRef.current;
      let retry = false;
      // Recorded before sending: the hook writes the saved note to the cache first, and a render
      // between that and any later bookkeeping would take the user's own typing for an entry.
      setOwnSave({ body, version: expectedVersion + 1 });
      try {
        const saved = await mutateAsync({ body, expectedVersion });
        // Typing that waits for this save is built on what it saved.
        baseRef.current = Math.max(baseRef.current, saved.version);
        if (latest.current === body) {
          latest.current = null;
          setDraft(null);
        }
      } catch (failure) {
        // The failure shows in the status line; the text stays in the field. What was sent never
        // reached the server, so it can't be where a later entry begins.
        setOwnSave(null);
        if (!mounted.current) {
          // Includes a refused stale save: no one is left to choose between the two texts.
          await hold(latest.current ?? body, startedAs);
        } else if (failure instanceof SpaceNoteConflictError) {
          if (baseRef.current !== expectedVersion) {
            // The field already took in the newer note while this save was out: send again.
            retry = true;
          } else {
            // Fetch the newer note. If it only added entries, the field places them after the
            // typing and the base moves on, which saves again; if not, the user chooses.
            latest.current = null;
            setConflict(true);
            void refetch();
          }
        }
      } finally {
        sending.current = false;
        if (retry || (latest.current !== null && latest.current !== body))
          void send();
      }
    },
    [mutateAsync, refetch, hold],
  );

  const unsaved = isNoteUnsaved({ draft, isPending });

  // A panel that mounts with nothing unsaved clears a flag a previous one left.
  useEffect(() => {
    setNoteUnsaved(space.id, unsaved);
  }, [space.id, unsaved]);

  // Leaving the space within the debounce window must not lose the last words.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void flush();
    };
  }, [flush]);

  useWarnBeforeUnload(unsaved);

  // A draft changed by an added entry, or moved onto a newer note, still has to be saved.
  useEffect(() => {
    if (draft === null || latest.current === draft) return;
    latest.current = draft;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, AUTOSAVE_DELAY_MS);
  }, [draft, baseVersion, flush]);

  function edit(next: string) {
    latest.current = next;
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, AUTOSAVE_DELAY_MS);
  }

  /** Saves the typing over the newer note. */
  function keepMine() {
    setConflict(false);
    setBase({ body: cached ?? "", version: cachedVersion });
    edit(draft ?? "");
  }

  /** Drops the typing and shows the newer note. */
  function takeTheirs() {
    clearTimeout(timer.current);
    latest.current = null;
    setDraft(null);
    setConflict(false);
    setBase({ body: cached ?? "", version: cachedVersion });
  }

  const status = error
    ? null
    : conflict
      ? "Not saved"
      : // A refused stale save is handled above: the field takes in the newer note and saves again.
        isError && !(saveError instanceof SpaceNoteConflictError)
        ? "Couldn't save"
        : // The label follows the same rule as the leave warning and the first-invite move.
          unsaved
          ? "Saving…"
          : isSuccess
            ? "Saved"
            : "";

  return (
    <aside
      aria-label="Space notes and in progress"
      className="bg-card text-card-foreground rounded-panel flex min-h-0 flex-col p-5 lg:w-72 lg:shrink-0 lg:overflow-y-auto"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-title-sm font-normal">Space notes</h2>
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          aria-controls={fieldId}
          aria-label="Expand note"
          className={cn(
            "text-muted-foreground hover:text-foreground grid size-11 place-items-center rounded-full",
            FOCUS,
          )}
        >
          {expanded ? (
            <Minimize2 aria-hidden="true" className="size-4" />
          ) : (
            <Maximize2 aria-hidden="true" className="size-4" />
          )}
        </button>
      </div>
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
        placeholder="A place to put things together"
        className={cn(
          "bg-muted border-line min-h-40 shrink-0 resize-none rounded-lg border px-2.5 py-2",
          expanded ? "h-note-open" : "h-note",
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
      {conflict && (
        <div role="alert" className="mb-3 text-sm">
          <p className="text-destructive">
            This note was changed somewhere else, so your text isn&rsquo;t
            saved.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={keepMine}
              className={cn(
                "border-border bg-card min-h-11 rounded-chip border px-3 py-1.5 text-xs",
                FOCUS,
              )}
            >
              Keep my text
            </button>
            <button
              type="button"
              onClick={takeTheirs}
              className={cn(
                "border-border bg-card min-h-11 rounded-chip border px-3 py-1.5 text-xs",
                FOCUS,
              )}
            >
              Use the new text
            </button>
          </div>
        </div>
      )}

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
