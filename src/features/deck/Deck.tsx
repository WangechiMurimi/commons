import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, RefObject } from "react";
import type { Item } from "@/features/items/item-schema";
import type { SpaceColour } from "@/features/spaces/space-schema";
import { cn } from "@/lib/utils";
import { PRIMARY_BUTTON, QUIET_BUTTON, WARN_BUTTON } from "./buttons";
import { ItemCard } from "./ItemCard";
import { SwipeCard } from "./SwipeCard";
import type { DeckEnd } from "./use-deck";

export type DeckProps = {
  deck: Item[];
  tint: SpaceColour;
  end: DeckEnd | null;
  shelfFull: boolean;
  onRelease: (item: Item) => void;
  onLater: () => void;
  onOpen: (item: Item) => void;
  onGoRound: () => void;
  /** Reports while a swiped card flies off, so the page can hold Undo until it lands. */
  onBusyChange: (busy: boolean) => void;
};

// The stack, the card and the button row share one width. It grows on wide screens, where
// the phone width leaves a small card in a large workspace.
const DECK_WIDTH = "w-full max-w-110 xl:max-w-170 2xl:max-w-200";

// The phone shows big arrow buttons; desktop shows the words beside the arrows.
const SIDE_BUTTON = cn(
  QUIET_BUTTON,
  "bg-card h-14 w-16 text-lg md:bg-accent md:h-auto md:w-auto md:text-sm",
);

export function Deck({
  deck,
  tint,
  end,
  shelfFull,
  onRelease,
  onLater,
  onOpen,
  onGoRound,
  onBusyChange,
}: DeckProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLElement>(null);
  const previousEnd = useRef(end);
  const [flyingId, setFlyingId] = useState<string | null>(null);

  // The control that had focus unmounts as the pass ends or restarts, so focus follows
  // the deck. A deck that opens on the end card leaves focus alone.
  useEffect(() => {
    if (previousEnd.current === null && end !== null) endRef.current?.focus();
    if (previousEnd.current !== null && end === null) groupRef.current?.focus();
    previousEnd.current = end;
  }, [end]);

  const top = deck[0];
  const remaining = deck.length;
  // While the swiped card flies off it is still the top card, so a button or key
  // would act on it and the swipe would then act on the next card.
  // The lock ends when the swipe acts or another card reaches the top. Clearing it,
  // rather than comparing ids, matters because Undo can bring the same card back.
  if (flyingId !== null && flyingId !== top?.id) setFlyingId(null);
  const busy = top !== undefined && flyingId === top.id;
  // The cleanup also runs if the deck unmounts mid-flight, as when switching to the list.
  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);
  function landed(action: () => void) {
    return () => {
      setFlyingId(null);
      action();
    };
  }
  const stack = (
    <>
      {remaining > 5 && (
        <div
          aria-hidden="true"
          className="bg-space-sage/70 absolute inset-x-7.5 top-0 bottom-6 -z-30 rounded-panel"
        />
      )}
      {remaining > 3 && (
        <div
          aria-hidden="true"
          className="bg-space-sage/45 absolute inset-x-4.5 top-2.5 bottom-4 -z-20 rounded-panel"
        />
      )}
      {remaining > 1 && (
        <div
          aria-hidden="true"
          className="bg-accent border-border absolute inset-x-2 top-5 bottom-2 -z-10 rounded-panel border"
        />
      )}
    </>
  );

  if (end !== null || !top)
    return (
      <div className={cn("relative isolate mt-3 mb-4 pt-7.5", DECK_WIDTH)}>
        {stack}
        <EndCard
          end={end ?? "done"}
          count={remaining}
          onGoRound={onGoRound}
          focusRef={endRef}
        />
      </div>
    );

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!top || busy) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onRelease(top);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onLater();
    } else if (event.key === "Enter") {
      event.preventDefault();
      onOpen(top);
    }
  }

  const goneOnFullShelf = shelfFull && Boolean(top.goneAt);

  return (
    <>
      {/* The buttons below are the equivalents for every key. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        ref={groupRef}
        role="group"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the deck takes arrow keys, so it needs focus
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label="Card deck. Left arrow releases, right arrow keeps for later, Enter opens."
        className={cn(
          "focus-visible:outline-ring relative isolate mt-3 mb-4 rounded-panel pt-7.5 focus-visible:outline-2 focus-visible:outline-offset-4",
          DECK_WIDTH,
        )}
      >
        {stack}
        {/* Keyed so a new top card starts at rest, not mid-swipe. */}
        <SwipeCard
          key={top.id}
          onLater={landed(onLater)}
          onRelease={landed(() => onRelease(top))}
          onOpen={landed(() => onOpen(top))}
          onFlyOff={() => setFlyingId(top.id)}
        >
          <ItemCard item={top} tint={tint} />
        </SwipeCard>
      </div>
      <div
        className={cn("flex items-center justify-between gap-2.5", DECK_WIDTH)}
      >
        {goneOnFullShelf ? (
          // The main button releases this card, so a second Release would only be
          // announced twice; the placeholder keeps the row's layout.
          <span aria-hidden="true" className={cn(SIDE_BUTTON, "invisible")} />
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => onRelease(top)}
            className={SIDE_BUTTON}
          >
            <span aria-hidden="true">←</span>
            <span className="sr-only md:not-sr-only">Release</span>
          </button>
        )}
        {goneOnFullShelf ? (
          // With no free shelf slot, opening a gone card can only release it, so say so.
          <button
            type="button"
            disabled={busy}
            onClick={() => onRelease(top)}
            className={cn(
              PRIMARY_BUTTON,
              "h-14 flex-1 px-5 md:h-auto md:flex-none",
            )}
          >
            Release
          </button>
        ) : shelfFull ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpen(top)}
            aria-label="In progress is full. Swap an item out to open this one."
            className={cn(WARN_BUTTON, "h-14 flex-1 md:h-auto md:flex-none")}
          >
            <SwapIcon />
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpen(top)}
            className={cn(
              PRIMARY_BUTTON,
              "h-14 flex-1 px-5 md:h-auto md:flex-none",
            )}
          >
            Open now
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onLater}
          className={SIDE_BUTTON}
        >
          <span className="sr-only md:not-sr-only">Later</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </>
  );
}

function SwapIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      className="size-4.5"
    >
      <path d="M4 8h13l-3-3M20 16H7l3 3" />
    </svg>
  );
}

function EndCard({
  end,
  count,
  onGoRound,
  focusRef,
}: {
  end: DeckEnd;
  count: number;
  onGoRound: () => void;
  focusRef: RefObject<HTMLElement | null>;
}) {
  const done = end === "done";
  const headingId = useId();
  const setFocusTarget = (el: HTMLElement | null) => {
    focusRef.current = el;
  };
  return (
    <section
      aria-labelledby={headingId}
      className="bg-card/80 text-card-foreground border-line shadow-raised rounded-chip border px-6 py-10 text-center backdrop-blur-sm"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="text-progress mx-auto size-10"
      >
        {done ? (
          <>
            <rect x="5" y="4" width="14" height="17" rx="2" />
            <path d="M9 12l2 2 4-4" />
          </>
        ) : (
          <>
            <path d="M20 12a8 8 0 1 1-2.3-5.6" />
            <path d="M20 4v5h-5" />
          </>
        )}
      </svg>
      <h2
        id={headingId}
        ref={done ? setFocusTarget : undefined}
        tabIndex={done ? -1 : undefined}
        className="font-heading mt-2.5 mb-1 text-2xl font-normal focus:outline-none"
      >
        {done ? "All done!" : "Saved for later"}
      </h2>
      <p className="text-muted-foreground">
        {done
          ? "Save something new, or pick up what’s in progress."
          : `${count} ${count === 1 ? "card" : "cards"} put off this time round.`}
      </p>
      {!done && (
        <button
          type="button"
          ref={setFocusTarget}
          onClick={onGoRound}
          className={cn(PRIMARY_BUTTON, "mt-5 px-5")}
        >
          Go round again
        </button>
      )}
    </section>
  );
}
