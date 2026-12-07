import { ChevronDown, LogOut, Settings, UserRound } from "lucide-react";
import { useNavigate } from "react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ThemeSchema } from "./theme";
import type { Theme } from "./theme";

const THEME_LABELS: Record<Theme, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

const ITEM_CLASS = "min-h-10 gap-2.5 rounded-lg px-3 text-sm";

type AccountMenuProps = {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  /** `sidebar` shows the full account row; `compact` shows the avatar only, for the phone top bar. */
  variant: "sidebar" | "compact";
};

export function AccountMenu({
  theme,
  onThemeChange,
  variant,
}: AccountMenuProps) {
  const navigate = useNavigate();

  // TODO(ACC-1): show the signed-in user's name, initial and email once auth keeps a session.
  const avatar = (
    <span
      aria-hidden="true"
      className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full"
    >
      <UserRound className="size-4" />
    </span>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={variant === "compact" ? "Account" : undefined}
        className={
          variant === "compact"
            ? "focus-visible:outline-ring flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
            : "hover:bg-accent aria-expanded:bg-accent focus-visible:outline-ring flex h-13 w-full items-center gap-2.5 rounded-xl border border-transparent px-2.5 text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 aria-expanded:border-border"
        }
      >
        {avatar}
        {variant === "sidebar" && (
          <>
            <span className="flex-1">Account</span>
            <ChevronDown
              aria-hidden="true"
              className="text-muted-foreground size-4"
            />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={variant === "sidebar" ? "top" : "bottom"}
        align={variant === "sidebar" ? "start" : "end"}
        sideOffset={8}
        className={cn(
          "rounded-2xl p-2 shadow-lg",
          variant === "compact" && "w-64",
        )}
      >
        {/* TODO(ACC-1): Profile and Settings have no pages yet. */}
        <DropdownMenuItem disabled className={ITEM_CLASS}>
          <UserRound aria-hidden="true" />
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem disabled className={ITEM_CLASS}>
          <Settings aria-hidden="true" />
          Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="px-3 pt-2 pb-1">Theme</DropdownMenuLabel>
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
              className={ITEM_CLASS}
            >
              {THEME_LABELS[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          className={ITEM_CLASS}
          // TODO(ACC-1): end the session through the auth repository once it keeps one.
          onSelect={() => void navigate("/login")}
        >
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
