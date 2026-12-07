import { ChevronDown, LogOut, Moon, Settings, User } from "lucide-react";
import { Link, useNavigate } from "react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { FRAME_FOCUS_RING } from "./focus-ring";
import { ThemeSchema, type Theme } from "./theme";

const THEME_LABELS: Record<Theme, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

const ITEM_CLASS = "min-h-11 gap-3 rounded-xl px-3 text-base [&_svg]:size-4.5";

type AccountMenuProps = {
  compact?: boolean;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
};

export function AccountMenu({
  compact = false,
  theme,
  onThemeChange,
}: AccountMenuProps) {
  const navigate = useNavigate();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={compact ? "Account" : undefined}
        className={cn(
          compact
            ? "flex size-11 items-center justify-center rounded-full"
            : "hover:bg-frame-foreground/10 aria-expanded:bg-frame-foreground/16 flex min-h-13.5 w-full items-center gap-3 rounded-full px-2.5 text-left",
          FRAME_FOCUS_RING,
        )}
      >
        {/* TODO(ACC-1): show the signed-in user's initial and name once a session exists. */}
        <span
          aria-hidden="true"
          className="bg-frame-foreground text-frame flex size-9 shrink-0 items-center justify-center rounded-full"
        >
          <User className="size-4.5" />
        </span>
        {!compact && (
          <>
            <span className="flex-1 text-base">Account</span>
            <ChevronDown aria-hidden="true" className="size-4.5" />
          </>
        )}
      </DropdownMenuTrigger>

      {/* Opens beside the sidebar, over the sheet, so nothing on the frame is covered. */}
      <DropdownMenuContent
        align="end"
        side={compact ? "bottom" : "right"}
        sideOffset={compact ? 8 : 28}
        className="rounded-popover w-75 p-2 shadow-lg"
      >
        {/* TODO(ACC-1): head the menu with the signed-in user's name and email. */}
        <DropdownMenuGroup>
          <DropdownMenuItem asChild className={ITEM_CLASS}>
            <Link to="/profile">
              <User aria-hidden="true" />
              Profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className={ITEM_CLASS}>
            <Link to="/settings">
              <Settings aria-hidden="true" />
              Settings
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <div className="flex min-h-12 items-center gap-3 pr-2 pl-3 text-base">
          <Moon aria-hidden="true" className="size-4.5" />
          <span aria-hidden="true" className="flex-1">
            Theme
          </span>
          <DropdownMenuRadioGroup
            aria-label="Theme"
            className="bg-muted flex rounded-full p-0.75"
            value={theme}
            onValueChange={(value) => {
              const parsed = ThemeSchema.safeParse(value);
              if (parsed.success) onThemeChange(parsed.data);
            }}
          >
            {ThemeSchema.options.map((option) => (
              <DropdownMenuRadioItem
                key={option}
                value={option}
                className="data-[state=checked]:bg-foreground data-[state=checked]:text-background data-[state=checked]:focus:bg-foreground data-[state=checked]:focus:text-background focus:outline-ring h-7.5 rounded-full px-2.5 py-0 text-xs font-bold focus:outline-2 focus:outline-offset-1 [&>[data-slot=dropdown-menu-radio-item-indicator]]:hidden"
              >
                {THEME_LABELS[option]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </div>

        <DropdownMenuItem
          variant="destructive"
          className={ITEM_CLASS}
          // TODO(ACC-1): end the session through the auth repository once sessions exist.
          onSelect={() => void navigate("/login")}
        >
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
