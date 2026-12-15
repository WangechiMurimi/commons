import { CirclePlus, Layers, LayoutGrid, Rss, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { useFeedsEnabled } from "@/features/feeds/feeds-enabled";
import { FailedNoteNotice } from "@/features/space-notes/FailedNoteNotice";
import { cn } from "@/lib/utils";
import { useTheme } from "./theme";

type Destination = { to: string; label: string; icon: LucideIcon };

const DESTINATIONS: Destination[] = [
  { to: "/", label: "Spaces", icon: LayoutGrid },
  { to: "/save", label: "Save a link", icon: CirclePlus },
  { to: "/spaces", label: "Manage spaces", icon: Layers },
  { to: "/feeds", label: "Feeds", icon: Rss },
  { to: "/settings", label: "Profile and settings", icon: UserRound },
];

export const FRAME_FOCUS_RING =
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-frame-foreground";

export function AppShell() {
  // Applies the stored theme on every page; Settings changes it.
  useTheme();
  const feedsEnabled = useFeedsEnabled();
  const destinations = DESTINATIONS.filter(
    ({ to }) => feedsEnabled || to !== "/feeds",
  );

  return (
    <div className="bg-background text-foreground min-h-dvh md:h-dvh">
      <a
        href="#content"
        className="bg-primary text-primary-foreground focus-visible:outline-ring sr-only z-50 rounded-lg px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        Skip to content
      </a>
      <div className="flex min-h-dvh flex-col md:h-full md:min-h-0 md:flex-row md:gap-4 md:p-4">
        <nav
          aria-label="Main"
          className="bg-frame text-frame-foreground fixed bottom-5.5 left-1/2 z-40 flex -translate-x-1/2 gap-1.5 rounded-full p-2 md:static md:w-16 md:shrink-0 md:translate-x-0 md:flex-col md:items-center md:gap-7.5 md:rounded-rail md:px-0 md:py-4"
        >
          {/* Decorative, as on the canvas: the Spaces link is the way home. */}
          <span
            aria-hidden="true"
            className="font-heading text-title-sm hidden md:block"
          >
            c.
          </span>
          {destinations.map((destination) => (
            <RailLink key={destination.to} {...destination} />
          ))}
        </nav>
        <div className="flex min-w-0 flex-1 flex-col gap-4 px-5 pt-7 pb-28 md:min-h-0 md:p-0">
          {/* Above the page's row, so it spans the width even where the row is lg:flex-row. */}
          <FailedNoteNotice />
          <div className="flex min-w-0 flex-1 flex-col gap-4 md:min-h-0 lg:flex-row">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}

// Spaces stays current inside a space and in Let go, which are reached from it.
function isCurrent(to: string, pathname: string) {
  if (to !== "/") return pathname === to;
  return (
    pathname === "/" || pathname.startsWith("/s/") || pathname === "/let-go"
  );
}

function RailLink({ to, label, icon: Icon }: Destination) {
  const { pathname } = useLocation();
  const current = isCurrent(to, pathname);
  return (
    <Link
      to={to}
      aria-label={label}
      title={label}
      aria-current={current ? "page" : undefined}
      className={cn(
        "grid h-12 w-13 place-items-center rounded-full md:size-11",
        // The profile link sits at the foot of the rail.
        to === "/settings" && "md:mt-auto",
        current && "bg-frame-foreground/15",
        FRAME_FOCUS_RING,
      )}
    >
      <Icon aria-hidden="true" strokeWidth={1.8} className="size-5" />
    </Link>
  );
}

/** The page's main landmark. Pages with side panels render those as siblings. */
export function Workspace({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <main
      id="content"
      tabIndex={-1}
      className={cn(
        "flex min-w-0 flex-1 flex-col outline-none md:overflow-y-auto md:p-4",
        className,
      )}
    >
      {children}
    </main>
  );
}
