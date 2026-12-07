import { ChevronDown, Moon, Settings, User } from "lucide-react";
import { Link, useNavigate } from "react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeSchema, type Theme } from "./theme";

const THEME_LABELS: Record<Theme, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

const ITEM_CLASS = "min-h-10 gap-2.5 px-3 text-sm";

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
        className={
          compact
            ? "focus-visible:outline-ring flex size-11 items-center justify-center rounded-full focus-visible:outline-2"
            : "border-border hover:bg-accent focus-visible:outline-ring aria-expanded:bg-accent flex h-13 w-full items-center gap-2.5 rounded-xl border px-2.5 text-left focus-visible:outline-2"
        }
      >
        {/* TODO(ACC-1): show the signed-in user's initial and name once a session exists. */}
        <span
          aria-hidden="true"
          className="bg-link text-background flex size-8 shrink-0 items-center justify-center rounded-full"
        >
          <User className="size-4" />
        </span>
        {!compact && (
          <>
            <span className="flex-1 text-sm font-medium">Account</span>
            <ChevronDown
              aria-hidden="true"
              className="text-muted-foreground size-4"
            />
          </>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align={compact ? "end" : "start"}
        side={compact ? "bottom" : "top"}
        className="w-64 rounded-xl p-2"
      >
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

        <DropdownMenuSeparator />

        <DropdownMenuLabel className="text-muted-foreground flex items-center gap-2.5 px-3 text-sm font-medium">
          <Moon aria-hidden="true" className="size-4" />
          Theme
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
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
              className="min-h-10 pl-9.5 text-sm"
            >
              {THEME_LABELS[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          variant="destructive"
          className={ITEM_CLASS}
          // TODO(ACC-1): end the session through the auth repository once sessions exist.
          onSelect={() => void navigate("/login")}
        >
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
