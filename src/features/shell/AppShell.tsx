import { LayoutGrid, LayoutList, Plus, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./AccountMenu";
import { useTheme } from "./theme";

type Destination = { to: string; label: string; icon: LucideIcon };

const SPACES_PATH = "/";
const RECENTLY_DELETED: Destination = {
  to: "/deleted",
  label: "Let go",
  icon: Trash2,
};
const MANAGE_SPACES: Destination = {
  to: "/spaces",
  label: "Manage spaces",
  icon: LayoutList,
};
const ADD_PATH = "/add";
const ADD_LABEL = "Add to Commons";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
// Controls that sit on the frame need a ring that shows against the frame colour.
const FRAME_FOCUS_RING =
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-frame-foreground";

// TODO(SPC-1): tint the frame with the open space's colour; All spaces and Recently Deleted keep the ink frame.
export function AppShell() {
  const [theme, setTheme] = useTheme();

  return (
    <div className="bg-frame bg-grain text-frame-foreground flex h-dvh flex-col px-2.5 pt-3 md:grid md:h-auto md:min-h-dvh md:grid-cols-[17rem_minmax(0,1fr)] md:gap-3.5 md:p-3.5">
      <a
        href="#content"
        className={cn(
          "bg-primary text-primary-foreground sr-only z-50 rounded-lg px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3",
          FOCUS_RING,
        )}
      >
        Skip to content
      </a>

      <nav
        aria-label="Main"
        className="sticky top-3.5 hidden md:self-start h-[calc(100dvh_-_--spacing(7))] flex-col gap-7 px-2.5 pt-5.5 pb-2.5 md:flex"
      >
        <Wordmark className="text-wordmark px-3.5" />
        <NavLink
          to={ADD_PATH}
          className={cn(
            "bg-frame-foreground text-frame hover:bg-frame-foreground/90 flex min-h-13.5 items-center justify-center gap-2.5 rounded-full font-bold",
            FRAME_FOCUS_RING,
          )}
        >
          <Plus aria-hidden="true" strokeWidth={2.4} className="size-4.5" />
          {ADD_LABEL}
        </NavLink>
        <ColumnLink to={SPACES_PATH} label="All spaces" icon={LayoutGrid} />
        <ColumnLink {...MANAGE_SPACES} />

        <section aria-labelledby="your-spaces-heading" className="space-y-1">
          <h2
            id="your-spaces-heading"
            className="text-frame-foreground/86 px-4 pb-1 text-sm font-normal"
          >
            Your spaces
          </h2>
          {/* TODO(SPC-1, SHR-1): list personal spaces, then a "Shared with you" group, each with a colour dot and item count. */}
          <p className="text-frame-foreground/86 px-4 text-sm">No spaces yet</p>
        </section>

        <div className="mt-auto flex flex-col gap-1">
          {/* TODO(LIFE-5): personal slots meter above this link once the capacity limit is decided. */}
          {/* TODO(LIFE-4): show the Recently Deleted item count. */}
          <ColumnLink {...RECENTLY_DELETED} />
          <AccountMenu
            theme={theme}
            onThemeChange={setTheme}
            variant="sidebar"
          />
        </div>
      </nav>

      <header className="flex items-center gap-3 pr-1.5 pb-3.5 pl-3 md:hidden">
        <Wordmark className="text-wordmark-sm flex-1" />
        <AccountMenu theme={theme} onThemeChange={setTheme} variant="compact" />
      </header>

      <main
        id="content"
        tabIndex={-1}
        className="bg-background text-foreground rounded-sheet-sm md:rounded-sheet min-h-0 flex-1 overflow-y-auto px-5 pt-6.5 pb-6.5 outline-none md:overflow-visible md:px-15 md:pt-13 md:pb-13"
      >
        <div className="mx-auto w-full max-w-260">
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="Main"
        className="flex items-start gap-1.5 px-11 pb-[max(--spacing(6.5),env(safe-area-inset-bottom))] md:hidden"
      >
        <TabLink to={SPACES_PATH} label="Spaces" icon={LayoutGrid} />
        <NavLink
          to={ADD_PATH}
          aria-label={ADD_LABEL}
          className={cn(
            "flex min-h-16 flex-1 items-center justify-center rounded-full pt-2",
            FRAME_FOCUS_RING,
          )}
        >
          <span className="bg-frame-foreground text-frame flex size-14 items-center justify-center rounded-full">
            <Plus aria-hidden="true" strokeWidth={2.4} className="size-6.5" />
          </span>
        </NavLink>
        <TabLink {...MANAGE_SPACES} />
        <TabLink {...RECENTLY_DELETED} />
      </nav>
    </div>
  );
}

function Wordmark({ className }: { className?: string }) {
  return (
    <Link
      to={SPACES_PATH}
      className={cn(
        "font-heading text-frame-foreground rounded-md font-normal",
        FRAME_FOCUS_RING,
        className,
      )}
    >
      commons
    </Link>
  );
}

function ColumnLink({ to, label, icon: Icon }: Destination) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cn(
          "flex items-center gap-3",
          isActive
            ? // Runs past the column padding and the gap so it meets the sheet.
              "sheet-join-x bg-background text-foreground -mr-6 min-h-13 rounded-l-full pr-10 pl-4 text-base font-bold"
            : "hover:bg-frame-foreground/10 min-h-11 rounded-full px-4",
          FRAME_FOCUS_RING,
        )
      }
    >
      <Icon aria-hidden="true" strokeWidth={1.8} className="size-5" />
      <span className="flex-1">{label}</span>
    </NavLink>
  );
}

function TabLink({ to, label, icon: Icon }: Destination) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cn(
          "flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-center text-tab leading-tight",
          isActive
            ? "sheet-join-y bg-background text-foreground rounded-b-tab font-bold"
            : "text-frame-foreground/86 rounded-tab",
          FRAME_FOCUS_RING,
        )
      }
    >
      <Icon aria-hidden="true" strokeWidth={1.8} className="size-5.5" />
      {label}
    </NavLink>
  );
}
