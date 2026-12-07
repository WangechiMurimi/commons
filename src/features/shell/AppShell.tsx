import { LayoutGrid, Plus, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./AccountMenu";
import { useTheme } from "./use-theme";

const MAIN_ID = "main-content";

type Section = { to: string; label: string; icon: LucideIcon; end?: boolean };

const SPACES: Section = {
  to: "/",
  label: "Spaces",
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

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function AppShell() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="bg-background text-foreground min-h-dvh md:flex">
      <a
        href={`#${MAIN_ID}`}
        className="bg-primary text-primary-foreground sr-only z-50 rounded-lg px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      <nav
        aria-label="Main"
        className="bg-sidebar text-sidebar-foreground border-sidebar-border sticky top-0 hidden h-dvh w-62 shrink-0 flex-col gap-6 overflow-y-auto border-r px-4 pt-6 pb-4 md:flex"
      >
        <div className="px-2">
          <Brand />
        </div>
        <Button asChild className="h-11 rounded-xl text-sm font-semibold">
          <Link to={ADD_PATH}>
            <Plus aria-hidden="true" />
            {ADD_LABEL}
          </Link>
        </Button>
        <ul role="list" className="flex flex-col gap-0.5">
          {[SPACES, RECENTLY_DELETED].map((section) => (
            <li key={section.to}>
              <SidebarLink section={section} />
            </li>
          ))}
        </ul>
        {/* TODO(SPC-1, SHR-1): list "Your spaces" and "Shared with you" with item counts once spaces exist. */}
        {/* TODO(LIFE-5): show the personal slots meter once capacity numbers are decided. */}
        <div className="mt-auto">
          <AccountMenu theme={theme} onThemeChange={setTheme} />
        </div>
      </nav>

      <header className="bg-card border-border sticky top-0 z-10 flex items-center gap-3 border-b px-4 py-2 md:hidden">
        <Brand />
        <div className="ml-auto">
          <AccountMenu compact theme={theme} onThemeChange={setTheme} />
        </div>
      </header>

      <main
        id={MAIN_ID}
        tabIndex={-1}
        className="min-w-0 flex-1 px-4 pt-4 pb-28 outline-none md:px-12 md:pt-10 md:pb-12"
      >
        <div className="mx-auto w-full max-w-5xl">
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="Main"
        className="bg-card border-border fixed inset-x-0 bottom-0 z-10 border-t px-3 pt-1.5 pb-[max(--spacing(3),env(safe-area-inset-bottom))] md:hidden"
      >
        <ul role="list" className="flex items-center">
          <li className="flex-1">
            <TabLink section={SPACES} />
          </li>
          <li className="flex flex-1 justify-center">
            <Link
              to={ADD_PATH}
              aria-label={ADD_LABEL}
              className={cn(
                "bg-primary text-primary-foreground flex size-13 items-center justify-center rounded-2xl",
                FOCUS_RING,
              )}
            >
              <Plus aria-hidden="true" className="size-6" />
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

function Brand() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="bg-primary text-primary-foreground flex size-7.5 items-center justify-center rounded-lg">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <path d="M5 7h14M5 12h14M5 17h9" />
        </svg>
      </span>
      <span className="font-heading text-xl font-semibold tracking-tight">
        Commons
      </span>
    </span>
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
          "flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium",
          isActive
            ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
            : "hover:bg-sidebar-accent/60",
          FOCUS_RING,
        )
      }
    >
      <Icon aria-hidden="true" className="size-4.5" />
      {section.label}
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
          "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs",
          isActive
            ? "text-link font-semibold"
            : "text-muted-foreground font-medium",
          FOCUS_RING,
        )
      }
    >
      <Icon aria-hidden="true" className="size-5.5" />
      {section.label}
    </NavLink>
  );
}
