import { ITEM_KIND_LABEL } from "@/features/items/item-schema";
import type { Item } from "@/features/items/item-schema";
import { cn } from "@/lib/utils";
import { PRIMARY_BUTTON, QUIET_BUTTON } from "./buttons";
import { DaysLeft, GoneNotice } from "./ItemCard";

export function ItemList({
  items,
  onRelease,
  onOpen,
  shelfFull = false,
}: {
  items: Item[];
  /** With no free shelf slot a gone item can't be opened, only released. */
  shelfFull?: boolean;
  onRelease: (item: Item) => void;
  onOpen: (item: Item) => void;
}) {
  if (items.length === 0)
    return (
      <p className="text-muted-foreground mt-10 text-center">
        Nothing waiting here.
      </p>
    );

  return (
    <ul role="list" aria-label="Items" className="mt-5 flex flex-col gap-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="bg-card text-card-foreground border-line flex flex-wrap items-center gap-3 rounded-2xl border px-3.5 py-3"
        >
          <span
            aria-hidden="true"
            className="bg-accent rounded-chip shrink-0 px-2.25 py-0.75 text-label uppercase"
          >
            {ITEM_KIND_LABEL[item.kind]}
          </span>
          <span className="min-w-0 grow basis-50">
            <b className="font-semibold">{item.title}</b>
            <br />
            <small className="text-muted-foreground text-sm">
              {item.source} · {item.meta}
            </small>
            {item.addedBy && (
              <small className="text-muted-foreground block text-sm">
                Added by {item.addedBy.name || "a member"}
              </small>
            )}
          </span>
          <DaysLeft item={item} />
          {item.goneAt && (
            <GoneNotice className="mt-0 basis-full">
              Release it to free the slot.
            </GoneNotice>
          )}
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
        </li>
      ))}
    </ul>
  );
}
