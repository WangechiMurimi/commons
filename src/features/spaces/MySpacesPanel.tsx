import { Sprout } from "lucide-react";
import { useId, useState } from "react";
import { Link, NavLink } from "react-router";
import { PERSONAL_CAPACITY } from "@/features/items/rules";
import { useItems } from "@/features/items/use-items";
import { cn } from "@/lib/utils";
import { SpaceSwatch } from "./SpaceSwatch";
import { personalSlotsUsed, spaceCounts } from "./space-counts";
import type { Space } from "./space-schema";
import { useSpaces } from "./use-spaces";

const ROW =
  "flex min-h-11 w-full items-center justify-between gap-1.5 rounded-lg px-2 py-3 text-left hover:bg-accent/60";
const GROUP_LABEL = "text-label mt-4.5 mb-1 font-bold uppercase";

export function MySpacesPanel() {
  const spaces = useSpaces().data ?? [];
  const items = useItems().data ?? [];
  const [search, setSearch] = useState("");
  const searchId = useId();

  const query = search.trim().toLowerCase();
  const visible = spaces.filter(
    (s) => !query || s.name.toLowerCase().includes(query),
  );
  const used = personalSlotsUsed(items, spaces);
  const letGoCount = items.filter((i) => i.status === "let-go").length;

  return (
    <aside
      aria-label="My spaces"
      className="bg-card text-card-foreground hidden min-h-0 flex-col rounded-panel p-5 md:flex md:overflow-y-auto lg:w-60 lg:shrink-0"
    >
      <h2 className="font-heading text-title-sm mb-3 font-normal">My spaces</h2>
      <label htmlFor={searchId} className="sr-only">
        Search spaces
      </label>
      <input
        id={searchId}
        type="search"
        placeholder="Search spaces…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="bg-muted border-line focus-visible:outline-ring rounded-lg border px-3 py-2.5 focus-visible:outline-2"
      />

      <SpaceGroup
        label="Personal"
        spaces={visible.filter((s) => !s.shared)}
        items={items}
      />
      <SpaceGroup
        label="Shared"
        spaces={visible.filter((s) => s.shared)}
        items={items}
      />
      {visible.length === 0 && (
        <p className="text-muted-foreground text-sm">No spaces match.</p>
      )}
      <Link to="/spaces" className="text-link px-2 py-2.5">
        + New space
      </Link>

      <div className="border-border mt-auto flex flex-col gap-2.5 border-t pt-3">
        <NavLink
          to="/let-go"
          className={({ isActive }) => cn(ROW, isActive && "bg-accent")}
        >
          <span className="flex items-center gap-2.5">
            <Sprout aria-hidden="true" strokeWidth={1.8} className="size-4.5" />
            Let go
          </span>
          <span>{letGoCount}</span>
        </NavLink>
        <div>
          <small className="text-muted-foreground text-sm">
            Personal capacity · {used} / {PERSONAL_CAPACITY}
          </small>
          <div
            role="progressbar"
            aria-label="Personal capacity"
            aria-valuemin={0}
            aria-valuemax={PERSONAL_CAPACITY}
            aria-valuenow={used}
            className="bg-accent mt-1.5 h-2 overflow-hidden rounded-full"
          >
            <div
              className="bg-progress h-full rounded-full"
              style={{
                width: `${Math.min(100, Math.round((used / PERSONAL_CAPACITY) * 100))}%`,
              }}
            />
          </div>
        </div>
      </div>
    </aside>
  );
}

function SpaceGroup({
  label,
  spaces,
  items,
}: {
  label: string;
  spaces: Space[];
  items: Parameters<typeof spaceCounts>[0];
}) {
  if (spaces.length === 0) return null;
  return (
    <section aria-label={label}>
      <h3 className={GROUP_LABEL}>{label}</h3>
      <ul>
        {spaces.map((space) => {
          const { waiting, inProgress } = spaceCounts(items, space.id);
          return (
            <li key={space.id}>
              <NavLink
                to={`/s/${space.id}`}
                className={({ isActive }) =>
                  cn(ROW, "my-0.75", isActive && "bg-accent")
                }
              >
                <span className="flex items-center gap-2.5">
                  <SpaceSwatch colour={space.colour} />
                  {space.name}
                </span>
                <span>{waiting + inProgress}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
