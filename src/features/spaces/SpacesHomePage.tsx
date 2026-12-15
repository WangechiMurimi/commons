import { Link, Navigate } from "react-router";
import { PERSONAL_CAPACITY, SHELF_SIZE } from "@/features/items/rules";
import { useItems } from "@/features/items/use-items";
import { FirstRunChecklist } from "@/features/onboarding/FirstRunChecklist";
import { useFirstRun } from "@/features/onboarding/use-first-run";
import { Workspace } from "@/features/shell/AppShell";
import { DESKTOP_QUERY, useMediaQuery } from "@/features/shell/use-media-query";
import { usePageTitle } from "@/lib/use-page-title";
import { cn } from "@/lib/utils";
import { SpaceSwatch } from "./SpaceSwatch";
import { SPACE_WASH_CLASS } from "./space-wash";
import { countLabel, personalSlotsUsed, spaceCounts } from "./space-counts";
import { useSpaces } from "./use-spaces";

const GROUP_LABEL = "text-label mt-5.5 mb-2 font-bold uppercase";

/** Phone home. Desktop has no home of its own: it opens the first space, with My spaces beside it. */
export function SpacesHomePage() {
  usePageTitle("My spaces");
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const spacesQuery = useSpaces();
  const spaces = spacesQuery.data ?? [];
  const items = useItems().data ?? [];

  const firstRun = useFirstRun();

  const first = spaces[0];
  // Desktop redirects once the status is known, so it shows nothing until then.
  // A phone shows the page at once and only the checklist waits.
  if (isDesktop) {
    if (firstRun.status === "loading") return null;
    if (firstRun.status === "hidden") {
      if (!spacesQuery.isSuccess) return null;
      if (first) return <Navigate to={`/s/${first.id}`} replace />;
    }
  }

  const personal = spaces.filter((s) => !s.shared);
  const shared = spaces.filter((s) => s.shared);

  return (
    <Workspace>
      <p className="font-heading text-title-sm">c.</p>
      <h1 className="font-heading text-title mt-4.5 mb-1 font-normal">
        My spaces
      </h1>
      <p className="text-muted-foreground mb-4">
        {personalSlotsUsed(items, spaces)} of {PERSONAL_CAPACITY} slots in use
      </p>

      {firstRun.status === "show" && (
        <FirstRunChecklist
          steps={firstRun.steps}
          firstSpaceId={first?.id}
          onSkip={firstRun.skip}
        />
      )}

      {firstRun.status === "hidden" &&
        spacesQuery.isSuccess &&
        spaces.length === 0 && (
          <p className="text-muted-foreground">No spaces yet.</p>
        )}

      <ul className="grid grid-cols-2 gap-3">
        {personal.map((space) => {
          const counts = spaceCounts(items, space.id);
          return (
            <li key={space.id}>
              <Link
                to={`/s/${space.id}`}
                className={cn(
                  "focus-visible:outline-ring flex min-h-33 flex-col justify-between rounded-panel p-3.5 focus-visible:outline-2 focus-visible:outline-offset-2",
                  SPACE_WASH_CLASS[space.colour],
                )}
              >
                <ShelfDots count={counts.inProgress} />
                <span>
                  <b className="font-heading block text-xl font-normal">
                    {space.name}
                  </b>
                  <small className="text-sm">{countLabel(counts)}</small>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <Link
        to="/spaces"
        className="border-progress text-link mt-3 block rounded-panel border border-dashed p-3.5 text-center"
      >
        + New space
      </Link>

      {shared.length > 0 && (
        <>
          <h2 className={GROUP_LABEL}>Shared</h2>
          <ul className="space-y-2">
            {shared.map((space) => (
              <li key={space.id}>
                <Link
                  to={`/s/${space.id}`}
                  className="bg-card focus-visible:outline-ring flex items-center justify-between rounded-2xl px-3.5 py-3 focus-visible:outline-2"
                >
                  <span className="flex items-center gap-2.5">
                    <SpaceSwatch colour={space.colour} />
                    {space.name}
                  </span>
                  <small className="text-muted-foreground text-sm">
                    {countLabel(spaceCounts(items, space.id))}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Workspace>
  );
}

/** Up to three dots for items on the shelf; clay once the shelf is nearly full. */
function ShelfDots({ count }: { count: number }) {
  if (count === 0) return <span />;
  const nearlyFull = count >= SHELF_SIZE - 2;
  return (
    <span aria-hidden="true" className="flex gap-0.75">
      {Array.from({ length: Math.min(count, 3) }, (_, i) => (
        <span
          key={i}
          className={cn(
            "size-2 rounded-full",
            nearlyFull ? "bg-warn" : "bg-progress",
          )}
        />
      ))}
    </span>
  );
}
