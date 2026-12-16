import { ITEM_KIND_LABEL } from "@/features/items/item-schema";
import type { Item } from "@/features/items/item-schema";
import { cn } from "@/lib/utils";
import { PRIMARY_BUTTON, QUIET_BUTTON } from "./buttons";
import { DaysLeft, GoneNotice } from "./ItemCard";
import { RenameItem } from "./RenameItem";

export function ItemGrid({
  items,
  onRelease,
  onOpen,
  shelfFull = false,
  canRename,
}: {
  items: Item[];
  /** With no free shelf slot a gone item can't be opened, only released. */
  shelfFull?: boolean;
  /** Who sees Rename on a tile; nobody when left out. */
  canRename?: (item: Item) => boolean;
  onRelease: (item: Item) => void;
  onOpen: (item: Item) => void;
}) {
  if (items.length === 0)
    return (
      <p className="text-muted-foreground mt-10 text-center">
        Nothing waiting here.
      </p>
    );

  // Columns follow the width this grid actually gets, not the viewport: beside
  // the space note and shelf at medium widths the area is narrow even on a wide
  // screen. Fixed counts keep every row full width, and auto-rows-fr keeps
  // every tile the same height, so rows stay even.
  // A list of tiles, not role="grid": that role promises arrow-key cell
  // navigation, and Tab through each tile's buttons is all this needs.
  return (
    <div className="@container mt-5">
      <ul
        role="list"
        aria-label="Items"
        className="grid auto-rows-fr grid-cols-1 gap-4 @lg:grid-cols-2 @4xl:grid-cols-3 @7xl:grid-cols-4"
      >
        {items.map((item) => (
          <li
            key={item.id}
            className="bg-card text-card-foreground border-line flex min-h-44 flex-col gap-4 rounded-2xl border p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                aria-hidden="true"
                className="bg-accent rounded-chip shrink-0 px-2.25 py-0.75 text-label uppercase"
              >
                {ITEM_KIND_LABEL[item.kind]}
              </span>
              <DaysLeft item={item} />
            </div>
            <span className="flex min-w-0 grow flex-col gap-1.5">
              <b className="text-lg leading-snug font-semibold">{item.title}</b>
              <small className="text-muted-foreground text-sm">
                {item.source} · {item.meta}
              </small>
              {item.addedBy && (
                <small className="text-muted-foreground text-sm">
                  Added by {item.addedBy.name || "a member"}
                </small>
              )}
            </span>
            {canRename?.(item) && <RenameItem item={item} />}
            {item.goneAt && (
              <GoneNotice className="mt-0">
                Release it to free the slot.
              </GoneNotice>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => onRelease(item)}
                aria-label={`Release ${item.title}`}
                className={cn(QUIET_BUTTON, "px-3")}
              >
                Release
              </button>
              {!(shelfFull && item.goneAt) && (
                <button
                  type="button"
                  onClick={() => onOpen(item)}
                  aria-label={`Open ${item.title}`}
                  className={cn(PRIMARY_BUTTON, "px-3.5")}
                >
                  Open
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
