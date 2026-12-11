import { useState } from "react";
import { LET_GO_RETENTION_DAYS, hasFreeSlot } from "@/features/items/rules";
import type { Item } from "@/features/items/item-schema";
import { useItems, useRestoreItem } from "@/features/items/use-items";
import { useSpaces } from "@/features/spaces/use-spaces";
import { cn } from "@/lib/utils";
import { usePageTitle } from "@/lib/use-page-title";

export function RecentlyDeletedPage() {
  usePageTitle("Let go");
  const allItems = useItems().data ?? [];
  const items = allItems.filter((i) => i.status === "let-go");
  const spaces = useSpaces().data;
  const restore = useRestoreItem();
  const [refusal, setRefusal] = useState("");

  function onRestore(item: Item) {
    // Until the spaces load, a missing space can't be told from a deleted one.
    if (!spaces) return;
    const space = spaces.find((s) => s.id === item.spaceId);
    if (!space) {
      setRefusal(`Its space was deleted. ${item.title} stays in Let go.`);
      return;
    }
    if (!hasFreeSlot(allItems, spaces, item.spaceId)) {
      setRefusal(`${space.name} is full. ${item.title} stays in Let go.`);
      return;
    }
    setRefusal("");
    restore.mutate(item.id);
  }

  return (
    <div>
      <h1 className="font-heading text-title-sm md:text-title font-normal">
        Let go
      </h1>
      <p className="text-muted-foreground mt-1.5 mb-4">
        Released, finished and expired items rest here for{" "}
        {LET_GO_RETENTION_DAYS} days.
      </p>
      {refusal && (
        <p
          role="alert"
          className="border-border bg-card mb-3 rounded-xl border px-3.5 py-3 text-sm"
        >
          {refusal}
        </p>
      )}
      <ul aria-label="Let go" className="flex flex-col gap-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="bg-card border-border flex flex-wrap items-center gap-3 rounded-xl border px-3.5 py-3"
          >
            <span className="min-w-0 flex-[1_1_12rem]">
              <b className="font-semibold">{item.title}</b>
              <br />
              <small className="text-muted-foreground text-sm">
                {spaces?.find((s) => s.id === item.spaceId)?.name} ·{" "}
                {item.letGoReason}
              </small>
            </span>
            {/* TODO(#92): items carry no let-go timestamp yet, so every item shows the full retention. */}
            <small className="text-muted-foreground text-sm">
              {LET_GO_RETENTION_DAYS} days left
            </small>
            <button
              type="button"
              onClick={() => onRestore(item)}
              aria-label={`Restore ${item.title}`}
              className={cn(
                "border-border bg-card min-h-11 rounded-full border px-3.5 py-2 text-sm",
                "focus-visible:outline-ring focus-visible:outline-2",
              )}
            >
              Restore
            </button>
          </li>
        ))}
      </ul>
      {items.length === 0 && (
        <p className="text-muted-foreground mt-10 text-center">Nothing here.</p>
      )}
    </div>
  );
}
