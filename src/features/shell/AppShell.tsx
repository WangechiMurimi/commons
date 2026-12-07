import { LayoutGrid, Plus, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./AccountMenu";
import { FRAME_FOCUS_RING, SHEET_FOCUS_RING } from "./focus-ring";
import { useTheme } from "./use-theme";

const MAIN_ID = "main-content";

type Section = {
  to: string;
  label: string;
  tabLabel?: string;
  icon: LucideIcon;
  end?: boolean;
};

const SPACES: Section = {
  to: "/",
  label: "All spaces",
  tabLabel: "Spaces",
  icon: LayoutGrid,
  end: true,
};
const RECENTLY_DELETED: Section = {
  to: "/deleted",
  label: "Recently Deleted",
  icon: Trash2,
};
const ADD_PATH = "/add";
const ADD_LABEL = "Add to Commons";

export function AppShell() {
  const { theme, setTheme } = useTheme();

  return (
    // TODO(SPC-1): use the space's frame colour (e.g. bg-frame-green) on a space's routes.
    <div className="bg-frame frame-grain text-frame-foreground flex h-dvh flex-col px-2.5 md:h-auto md:min-h-dvh md:flex-row md:py-3.5 md:pr-3.5 md:pl-0">
      <a
        href={`#${MAIN_ID}`}
        className="bg-primary text-primary-foreground sr-only z-50 rounded-lg px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      {/* The right padding spans the gap to the sheet, so the active item can reach it. */}
      <nav
        aria-label="Main"
        className="sticky top-3.5 hidden h-[calc(100dvh-(--spacing(7)))] w-75 shrink-0 flex-col gap-7 overflow-y-auto pt-5.5 pr-6 pb-2.5 pl-6 md:flex"
      >
        <Wordmark className="self-start px-3.5 text-5xl" />
        <Link
          to={ADD_PATH}
          className={cn(
            "bg-frame-foreground text-frame flex min-h-13.5 shrink-0 items-center justify-center gap-2.5 rounded-full text-base font-bold",
            FRAME_FOCUS_RING,
          )}
        >
          <Plus aria-hidden="true" strokeWidth={2.4} className="size-4.5" />
          {ADD_LABEL}
        </Link>
        <ul role="list" className="flex flex-col gap-1">
          <li>
            <SidebarLink section={SPACES} />
          </li>
        </ul>
        {/* TODO(SPC-1, SHR-1): list "Your spaces" and "Shared with you", each space with its colour dot and item count. */}
        {/* TODO(LIFE-5): show "[used] of [limit] personal slots" with a meter once capacity numbers are decided. */}
        <div className="mt-auto flex flex-col gap-1">
          <ul role="list">
            <li>
              {/* TODO(LIFE-4): show how many items are waiting in Recently Deleted. */}
              <SidebarLink section={RECENTLY_DELETED} />
            </li>
          </ul>
          <AccountMenu theme={theme} onThemeChange={setTheme} />
        </div>
      </nav>

      <header className="flex items-center gap-3 pt-[max(--spacing(3),env(safe-area-inset-top))] pr-1.5 pb-3.5 pl-3 md:hidden">
        <Wordmark className="text-4xl" />
        <div className="ml-auto">
          <AccountMenu compact theme={theme} onThemeChange={setTheme} />
        </div>
      </header>

      <main
        id={MAIN_ID}
        tabIndex={-1}
        className="bg-background text-foreground rounded-sheet-compact md:rounded-sheet min-h-0 min-w-0 flex-1 overflow-y-auto px-5 py-6.5 outline-none md:overflow-visible md:px-15 md:py-13"
      >
        <div className="mx-auto w-full max-w-5xl">
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="Main"
        className="px-11 pb-[max(--spacing(6.5),env(safe-area-inset-bottom))] md:hidden"
      >
        <ul role="list" className="flex items-start gap-1.5">
          <li className="flex-1">
            <TabLink section={SPACES} />
          </li>
          <li className="flex flex-1 justify-center pt-2">
            <Link
              to={ADD_PATH}
              aria-label={ADD_LABEL}
              className={cn(
                "bg-frame-foreground text-frame flex size-14 items-center justify-center rounded-full",
                FRAME_FOCUS_RING,
              )}
            >
              <Plus aria-hidden="true" strokeWidth={2.4} className="size-6.5" />
            </Link>
          </li>
          <li className="flex-1">
            <TabLink section={RECENTLY_DELETED} />
          </li>
        </ul>
      </nav>
    </div>
  );
}

function Wordmark({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cn(
        "text-frame-foreground font-heading rounded-md leading-none font-extrabold tracking-tighter",
        FRAME_FOCUS_RING,
        className,
      )}
    >
      commons
    </Link>
  );
}

function SidebarLink({ section }: { section: Section }) {
  const Icon = section.icon;
  return (
    <NavLink
      to={section.to}
      end={section.end}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-3 rounded-full px-4 text-base",
          isActive
            ? cn(
                "join-sheet-x bg-background text-foreground -mr-6 min-h-13 rounded-r-none pr-10 font-bold",
                SHEET_FOCUS_RING,
              )
            : cn("hover:bg-frame-foreground/10 min-h-11", FRAME_FOCUS_RING),
        )
      }
    >
      <Icon aria-hidden="true" className="size-5" />
      <span className="flex-1">{section.label}</span>
    </NavLink>
  );
}

function TabLink({ section }: { section: Section }) {
  const Icon = section.icon;
  return (
    <NavLink
      to={section.to}
      end={section.end}
      className={({ isActive }) =>
        cn(
          "flex min-h-16 flex-col items-center justify-center gap-1 text-center text-xs leading-tight",
          isActive
            ? cn(
                "join-sheet-y bg-background text-foreground rounded-b-tab font-bold",
                SHEET_FOCUS_RING,
              )
            : cn("text-frame-muted-foreground rounded-tab", FRAME_FOCUS_RING),
        )
      }
    >
      <Icon aria-hidden="true" className="size-5.5" />
      {section.tabLabel ?? section.label}
    </NavLink>
  );
}
