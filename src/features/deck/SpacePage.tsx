import { useId, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import type { Item } from "@/features/items/item-schema";
import { itemsIn, SHELF_SIZE } from "@/features/items/rules";
import {
  useFinishItem,
  useItems,
  useMarkUnfinished,
  useReleaseItem,
  useRestoreItem,
  useSetBackItem,
} from "@/features/items/use-items";
import { useMarkDeckTried } from "@/features/onboarding/use-mark-deck-tried";
import { SharedSpaceBar } from "@/features/sharing/SharedSpaceBar";
import { Workspace } from "@/features/shell/AppShell";
import { SpaceNotesPanel } from "@/features/space-notes/SpaceNotesPanel";
import { useNoteAuthor } from "@/features/space-notes/use-note-author";
import { useAppendSpaceNote } from "@/features/space-notes/use-space-note";
import type { Space } from "@/features/spaces/space-schema";
import { useSpaces } from "@/features/spaces/use-spaces";
import { usePageTitle } from "@/lib/use-page-title";
import { cn } from "@/lib/utils";
import { PRIMARY_BUTTON } from "./buttons";
import { Deck } from "./Deck";
import { ItemGrid } from "./ItemGrid";
import { canRenameItem } from "./item-display";
import { OpenItem } from "./OpenItem";
import { UndoToast } from "./UndoToast";
import { useDeck } from "./use-deck";

type View = "deck" | "grid";

export function SpacePage() {
  const { spaceId } = useParams();
  const spaces = useSpaces();
  const space = spaces.data?.find((s) => s.id === spaceId);
  usePageTitle(space?.name ?? "Space");
  // Lives above the per-space workspace so the choice holds while moving between spaces.
  const [view, setView] = useState<View>("deck");

  if (spaces.isSuccess && !space) {
    return (
      <Workspace>
        <h1 className="font-heading text-title-sm font-normal">
          Space not found
        </h1>
        <p className="mt-2">
          <Link to="/" className="text-link underline">
            Back to my spaces
          </Link>
        </p>
      </Workspace>
    );
  }

  if (!space) return <Workspace>{null}</Workspace>;

  // Keyed so the deck order, pass and open item start fresh in each space.
  return (
    <SpaceWorkspace
      key={space.id}
      space={space}
      view={view}
      onViewChange={setView}
    />
  );
}

type Opened = { id: string; from: "deck" | "shelf" };

function SpaceWorkspace({
  space,
  view,
  onViewChange,
}: {
  space: Space;
  view: View;
  onViewChange: (view: View) => void;
}) {
  const items = useItems().data;
  const { waiting, inProgress } = useMemo(
    () => itemsIn(items ?? [], space.id),
    [items, space.id],
  );
  const deck = useDeck(waiting);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  // True after releasing from the open view, whose button was the focus and is gone.
  const [undoTakesFocus, setUndoTakesFocus] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  // Undo during a fly-off would replace the flying card and drop its action.
  const [deckBusy, setDeckBusy] = useState(false);
  const panelId = useId();

  const release = useReleaseItem();
  const restore = useRestoreItem();
  const finish = useFinishItem();
  const markUnfinished = useMarkUnfinished();
  const setBack = useSetBackItem();
  const appendNote = useAppendSpaceNote();
  const author = useNoteAuthor(space);
  const markDeckTried = useMarkDeckTried();

  const shelfFull = inProgress.length >= SHELF_SIZE;
  const openedItem = opened && items?.find((i) => i.id === opened.id);

  function onRelease(item: Item) {
    markDeckTried();
    setUndoTakesFocus(false);
    deck.release(item);
    release.mutate(item.id);
  }

  function onUndo() {
    setUndoTakesFocus(false);
    const { undo } = deck;
    if (!undo) return;
    const { id, stop } = undo;
    // A shelf item goes back on the shelf, unless it filled meanwhile: then it goes on
    // top of the deck without its stop point, as a swapped-out item does.
    const reshelve = stop !== undefined && !shelfFull;
    restore.mutate(
      { id },
      {
        onSuccess: () => {
          // The item stays dismissed while it waits to be shelved, so if shelving
          // fails it must be dealt into the deck or it would vanish until a reload.
          if (reshelve)
            markUnfinished.mutate(
              { id, stop },
              { onError: () => deck.putBack(id) },
            );
        },
      },
    );
    deck.undoRelease();
    if (stop !== undefined && shelfFull) deck.putBack(id);
  }

  function onOpen(item: Item) {
    markDeckTried();
    // A gone item can't be opened, so it needs no free shelf slot: it can only be released.
    if (shelfFull && item.goneAt) {
      onRelease(item);
      return;
    }
    if (shelfFull) {
      setPendingId(item.id);
      deck.clearUndo();
      return;
    }
    deck.take(item.id);
    setOpened({ id: item.id, from: "deck" });
  }

  function onSetBack(outId: string) {
    if (!pendingId) return;
    setBack.mutate(outId);
    deck.forget(outId);
    deck.take(pendingId);
    setOpened({ id: pendingId, from: "deck" });
    setPendingId(null);
  }

  function closeOpened() {
    if (opened?.from === "deck") deck.putBack(opened.id);
    setOpened(null);
  }

  function onResume(id: string) {
    closeOpened();
    setPendingId(null);
    deck.clearUndo();
    setOpened({ id, from: "shelf" });
  }

  // The entry is headed with the item's title and link as they are now (SPC-4).
  async function addToNote(item: Item, text: string) {
    await appendNote.mutateAsync({
      spaceId: space.id,
      entry: { text, title: item.title, url: item.url, ...author },
    });
  }

  const shelfLabel = `In progress, ${inProgress.length} of ${SHELF_SIZE}`;
  const swapping = pendingId !== null;

  return (
    <>
      <Workspace>
        <Link
          to="/"
          className="text-link focus-visible:outline-ring mb-1 inline-flex min-h-11 items-center self-start rounded-md focus-visible:outline-2 md:hidden"
        >
          ← Spaces
        </Link>
        <div className="flex flex-col items-center gap-2.5 md:flex-row md:flex-wrap md:justify-between">
          <h1 className="font-heading text-title md:text-title-sm font-normal">
            {space.name}
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              aria-expanded={panelOpen}
              aria-controls={panelId}
              onClick={() => setPanelOpen((open) => !open)}
              className={cn(
                PRIMARY_BUTTON,
                "bg-card text-card-foreground px-3.5 md:hidden",
              )}
            >
              Space notes
            </button>
            <button
              type="button"
              aria-label={shelfLabel}
              aria-expanded={panelOpen}
              aria-controls={panelId}
              onClick={() => setPanelOpen((open) => !open)}
              className={cn(
                PRIMARY_BUTTON,
                "bg-card text-card-foreground px-3.5 md:hidden",
              )}
            >
              In progress <ShelfPips count={inProgress.length} />
            </button>
            {!opened && <ViewSwitch view={view} onViewChange={onViewChange} />}
            <Link
              to="/save"
              className={cn(PRIMARY_BUTTON, "hidden md:inline-flex")}
            >
              + Save
            </Link>
          </div>
        </div>

        <SharedSpaceBar space={space} />

        {opened ? (
          openedItem && (
            <OpenItem
              key={openedItem.id}
              item={openedItem}
              spaceName={space.name}
              canRename={canRenameItem(openedItem, space)}
              onBack={closeOpened}
              onFinish={() => finish.mutate(openedItem.id)}
              onSaveStop={(stop) => {
                markUnfinished.mutate({ id: openedItem.id, stop });
                setOpened(null);
              }}
              onAddToNote={(text) => addToNote(openedItem, text)}
              onRelease={() => {
                onRelease(openedItem);
                setUndoTakesFocus(true);
                setOpened(null);
              }}
              onDone={() => setOpened(null)}
            />
          )
        ) : view === "deck" ? (
          // A dragged or flying card reaches past the column; clip it so the page
          // never scrolls sideways. Padding, not overflow-clip-margin, leaves room for
          // the deck's focus outline, since Safari doesn't support the margin.
          <div className="flex flex-1 flex-col items-center justify-center overflow-x-clip px-2">
            {items === undefined ? (
              <p role="status" className="text-sm text-muted-foreground">
                Loading cards…
              </p>
            ) : (
              <Deck
                deck={deck.deck}
                tint={space.colour}
                end={deck.end}
                shelfFull={shelfFull}
                onRelease={onRelease}
                onLater={() => {
                  markDeckTried();
                  deck.later();
                }}
                onOpen={onOpen}
                onGoRound={deck.goRound}
                onBusyChange={setDeckBusy}
              />
            )}
            <UndoToast
              message={deck.undo && `Released “${deck.undo.title}”`}
              onUndo={onUndo}
              disabled={deckBusy}
              takeFocus={undoTakesFocus}
            />
          </div>
        ) : (
          <>
            <ItemGrid
              items={deck.deck}
              shelfFull={shelfFull}
              canRename={(item) => canRenameItem(item, space)}
              onRelease={onRelease}
              onOpen={onOpen}
            />
            <UndoToast
              message={deck.undo && `Released “${deck.undo.title}”`}
              onUndo={onUndo}
              takeFocus={undoTakesFocus}
            />
          </>
        )}
      </Workspace>
      {/* Always beside the workspace on desktop; on the phone it opens from the header, or when a swap needs it. */}
      <div
        id={panelId}
        className={cn(
          panelOpen || swapping ? "contents" : "hidden md:contents",
        )}
      >
        <SpaceNotesPanel
          space={space}
          shelf={inProgress}
          swapping={swapping}
          onResume={onResume}
          onSetBack={onSetBack}
          onCancelSwap={() => setPendingId(null)}
        />
      </div>
    </>
  );
}

function ViewSwitch({
  view,
  onViewChange,
}: {
  view: View;
  onViewChange: (view: View) => void;
}) {
  const segment = (on: boolean) =>
    cn(
      "focus-visible:outline-ring grid h-11 w-11 place-items-center rounded-full focus-visible:outline-2",
      on && "bg-card",
    );
  return (
    <div
      role="group"
      aria-label="View"
      className="bg-accent flex rounded-full p-0.75"
    >
      <button
        type="button"
        aria-label="Deck view"
        aria-pressed={view === "deck"}
        onClick={() => onViewChange("deck")}
        className={segment(view === "deck")}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          className="size-4.5"
        >
          <rect x="6" y="7" width="12" height="14" rx="2" />
          <path d="M8 4h8" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="Grid view"
        aria-pressed={view === "grid"}
        onClick={() => onViewChange("grid")}
        className={segment(view === "grid")}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          className="size-4.5"
        >
          <rect x="4" y="4" width="7" height="7" rx="1.5" />
          <rect x="13" y="4" width="7" height="7" rx="1.5" />
          <rect x="4" y="13" width="7" height="7" rx="1.5" />
          <rect x="13" y="13" width="7" height="7" rx="1.5" />
        </svg>
      </button>
    </div>
  );
}

/** One dot per shelf slot; clay once the shelf is full. */
function ShelfPips({ count }: { count: number }) {
  const full = count >= SHELF_SIZE;
  return (
    <span aria-hidden="true" className="flex gap-0.75">
      {Array.from({ length: SHELF_SIZE }, (_, i) => (
        <span
          key={i}
          className={cn(
            "size-1.75 rounded-full",
            i < count
              ? full
                ? "bg-warn"
                : "bg-progress"
              : "border-space-sage border",
          )}
        />
      ))}
    </span>
  );
}
