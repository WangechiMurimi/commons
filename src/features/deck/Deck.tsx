import type { KeyboardEvent } from "react";
import type { Item } from "@/features/items/item-schema";
import type { SpaceColour } from "@/features/spaces/space-schema";
import { cn } from "@/lib/utils";
import { PRIMARY_BUTTON, QUIET_BUTTON, WARN_BUTTON } from "./buttons";
import { ItemCard } from "./ItemCard";

export type DeckProps = {
  deck: Item[];
  tint: SpaceColour;
  looped: boolean;
  shelfFull: boolean;
  onRelease: (item: Item) => void;
  onLater: () => void;
  onOpen: (item: Item) => void;
};

// The phone shows big arrow buttons; desktop shows the words beside the arrows.
const SIDE_BUTTON = cn(
  QUIET_BUTTON,
  "bg-card h-14 w-16 text-lg md:bg-accent md:h-auto md:w-auto md:text-sm",
);

export function Deck({
  deck,
  tint,
  looped,
  shelfFull,
  onRelease,
  onLater,
  onOpen,
}: DeckProps) {
  const top = deck[0];
  if (!top) return <EmptyDeck />;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!top) return;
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

  const remaining = deck.length;
  return (
    <>
      {/* The buttons below are the equivalents for every key. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        role="group"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the deck takes arrow keys, so it needs focus
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label="Card deck. Left arrow releases, right arrow keeps for later, Enter opens."
        className="focus-visible:outline-ring relative isolate mt-3 mb-4 w-full max-w-110 rounded-panel pt-7.5 focus-visible:outline-2 focus-visible:outline-offset-4"
      >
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
        {looped && (
          <span
            role="img"
            aria-label="You have seen every card once"
            title="You've been round once"
            className="bg-primary text-primary-foreground absolute -top-2 -right-2 z-10 grid size-8.5 place-items-center rounded-full"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="size-4.5"
            >
              <path d="M20 12a8 8 0 1 1-2.3-5.6" />
              <path d="M20 4v5h-5" />
            </svg>
          </span>
        )}
        <ItemCard item={top} tint={tint} />
      </div>
      <div className="flex w-full max-w-110 items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => onRelease(top)}
          className={SIDE_BUTTON}
        >
          <span aria-hidden="true">←</span>
          <span className="sr-only md:not-sr-only">Release</span>
        </button>
        {shelfFull ? (
          <button
            type="button"
            onClick={() => onOpen(top)}
            aria-label="In progress is full. Swap an item out to open this one."
            className={cn(WARN_BUTTON, "h-14 flex-1 md:h-auto md:flex-none")}
          >
            <SwapIcon />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpen(top)}
            className={cn(
              PRIMARY_BUTTON,
              "h-14 flex-1 px-5 md:h-auto md:flex-none",
            )}
          >
            Open now
          </button>
        )}
        <button type="button" onClick={onLater} className={SIDE_BUTTON}>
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

function EmptyDeck() {
  return (
    <div className="border-progress mt-3 w-full max-w-110 rounded-chip border border-dashed px-6 py-10 text-center">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="text-progress mx-auto size-10"
      >
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 12l2 2 4-4" />
      </svg>
      <h2 className="font-heading mt-2.5 mb-1 text-2xl font-normal">
        Nothing waiting here.
      </h2>
      <p className="text-muted-foreground">
        Save something new, or pick up what’s in progress.
      </p>
    </div>
  );
}
