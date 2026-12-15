import { useState } from "react";
import {
  LET_GO_RETENTION_DAYS,
  daysUntilDeleted,
  hasFreeSlot,
  restoreOptions,
} from "@/features/items/rules";
import type { RestoreDays } from "@/features/items/rules";
import type { Item } from "@/features/items/item-schema";
import { useItems, useRestoreItem } from "@/features/items/use-items";
import { useSpaces } from "@/features/spaces/use-spaces";
import { cn } from "@/lib/utils";
import { useNow } from "@/lib/use-now";
import { usePageTitle } from "@/lib/use-page-title";

const RESTORE_LENGTH: Record<RestoreDays, string> = {
  7: "7 days",
  14: "2 weeks",
};

const RESTORE_BUTTON = cn(
  "border-border bg-card min-h-11 rounded-full border px-3.5 py-2 text-sm",
  "focus-visible:outline-ring focus-visible:outline-2",
);

export function RecentlyDeletedPage() {
  usePageTitle("Let go");
  const now = useNow();
  const allItems = useItems().data ?? [];
  const items = allItems.filter((i) => i.status === "let-go");
  const spaces = useSpaces().data;
  const restore = useRestoreItem();
  const [refusal, setRefusal] = useState("");

  function onRestore(item: Item, days?: RestoreDays) {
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
    restore.mutate({ id: item.id, days });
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
            <small className="text-muted-foreground text-sm">
              {daysUntilDeleted(item, now)} days left
            </small>
            {item.letGoReason !== "Expired" ? (
              <button
                type="button"
                onClick={() => onRestore(item)}
                aria-label={`Restore ${item.title}`}
                className={RESTORE_BUTTON}
              >
                Restore
              </button>
            ) : (
              // With Supabase, an item past its timer shows here before the
              // daily expiry job (#50) moves it, and restoring it fails until
              // then. The 90-day timer keeps that out of the pilot.
              restoreOptions(item).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => onRestore(item, days)}
                  aria-label={`Restore ${item.title} for ${RESTORE_LENGTH[days]}`}
                  className={RESTORE_BUTTON}
                >
                  Restore for {RESTORE_LENGTH[days]}
                </button>
              ))
            )}
          </li>
        ))}
      </ul>
      {items.length === 0 && (
        <p className="text-muted-foreground mt-10 text-center">Nothing here.</p>
      )}
    </div>
  );
}
