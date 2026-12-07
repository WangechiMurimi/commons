import { LayoutGrid, Plus, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./AccountMenu";
import { useTheme } from "./theme";

type Destination = { to: string; label: string; icon: LucideIcon };

const SPACES: Destination = { to: "/", label: "Spaces", icon: LayoutGrid };
const RECENTLY_DELETED: Destination = {
  to: "/deleted",
  label: "Recently Deleted",
  icon: Trash2,
};
const ADD_PATH = "/add";
const ADD_LABEL = "Add to Commons";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function AppShell() {
  const [theme, setTheme] = useTheme();

  return (
    <div className="bg-background text-foreground min-h-dvh md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#content"
        className={cn(
          "bg-primary text-primary-foreground sr-only z-50 rounded-lg px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3",
          FOCUS_RING,
        )}
      >
        Skip to content
      </a>

      <aside className="bg-card sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r px-4 pt-6 pb-4 md:flex">
        <Brand className="px-2" />
        <nav aria-label="Main" className="flex flex-col gap-6">
          <NavLink
            to={ADD_PATH}
            className={cn(
              "bg-primary text-primary-foreground hover:bg-primary/85 flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold",
              FOCUS_RING,
            )}
          >
            <Plus aria-hidden="true" className="size-4" />
            {ADD_LABEL}
          </NavLink>
          <ul role="list" className="flex flex-col gap-0.5">
            {[SPACES, RECENTLY_DELETED].map((destination) => (
              <li key={destination.to}>
                <SidebarLink {...destination} />
              </li>
            ))}
          </ul>
        </nav>

        <section aria-labelledby="your-spaces-heading" className="space-y-1.5">
          <h2
            id="your-spaces-heading"
            className="text-muted-foreground px-3 text-xs font-semibold tracking-wider uppercase"
          >
            Your spaces
          </h2>
          {/* TODO(SPC-1, SHR-1): list personal and shared spaces with item counts once spaces exist. */}
          <p className="text-muted-foreground px-3 text-sm">No spaces yet</p>
        </section>

        {/* TODO(LIFE-5): personal slots meter once the capacity limit is decided. */}
        <div className="mt-auto">
          <AccountMenu
            theme={theme}
            onThemeChange={setTheme}
            variant="sidebar"
          />
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="bg-card sticky top-0 z-10 flex items-center gap-3 border-b px-4 py-2 md:hidden">
          <Brand className="flex-1" />
          <AccountMenu
            theme={theme}
            onThemeChange={setTheme}
            variant="compact"
          />
        </header>

        <main
          id="content"
          tabIndex={-1}
          className="flex-1 px-4 pt-6 pb-28 outline-none md:px-12 md:pt-10 md:pb-12"
        >
          <div className="mx-auto w-full max-w-5xl">
            <Outlet />
          </div>
        </main>
      </div>

      <nav
        aria-label="Main"
        className="bg-card fixed inset-x-0 bottom-0 z-10 flex items-center border-t px-3 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <TabLink {...SPACES} />
        <NavLink
          to={ADD_PATH}
          aria-label={ADD_LABEL}
          className={cn("flex flex-1 justify-center rounded-2xl", FOCUS_RING)}
        >
          <span className="bg-primary text-primary-foreground flex size-13 items-center justify-center rounded-2xl">
            <Plus aria-hidden="true" className="size-6" />
          </span>
        </NavLink>
        <TabLink {...RECENTLY_DELETED} />
      </nav>
    </div>
  );
}

function Brand({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span
        aria-hidden="true"
        className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="size-4"
        >
          <path d="M5 7h14M5 12h14M5 17h9" />
        </svg>
      </span>
      <span className="text-xl font-semibold tracking-tight">Commons</span>
    </div>
  );
}

function SidebarLink({ to, label, icon: Icon }: Destination) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cn(
          "flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm",
          isActive
            ? "bg-accent text-link font-semibold"
            : "hover:bg-accent font-medium",
          FOCUS_RING,
        )
      }
    >
      <Icon aria-hidden="true" className="size-4.5" />
      {label}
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
          "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-xs",
          isActive
            ? "text-link font-semibold"
            : "text-muted-foreground font-medium",
          FOCUS_RING,
        )
      }
    >
      <Icon aria-hidden="true" className="size-5.5" />
      {label}
    </NavLink>
  );
}
