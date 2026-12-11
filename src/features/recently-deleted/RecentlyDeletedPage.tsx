import { LET_GO_RETENTION_DAYS } from "@/features/items/rules";
import { useItems, useRestoreItem } from "@/features/items/use-items";
import { useSpaces } from "@/features/spaces/use-spaces";
import { cn } from "@/lib/utils";
import { usePageTitle } from "@/lib/use-page-title";

export function RecentlyDeletedPage() {
  usePageTitle("Let go");
  const items = (useItems().data ?? []).filter((i) => i.status === "let-go");
  const spaces = useSpaces().data ?? [];
  const restore = useRestoreItem();

  return (
    <div>
      <h1 className="font-heading text-title-sm md:text-title font-normal">
        Let go
      </h1>
      <p className="text-muted-foreground mt-1.5 mb-4">
        Released, finished and expired items rest here for{" "}
        {LET_GO_RETENTION_DAYS} days.
      </p>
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
                {spaces.find((s) => s.id === item.spaceId)?.name} ·{" "}
                {item.letGoReason}
              </small>
            </span>
            {/* TODO(#92): items carry no let-go timestamp yet, so every item shows the full retention. */}
            <small className="text-muted-foreground text-sm">
              {LET_GO_RETENTION_DAYS} days left
            </small>
            <button
              type="button"
              onClick={() => restore.mutate(item.id)}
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
