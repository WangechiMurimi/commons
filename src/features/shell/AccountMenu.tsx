import { ChevronDown, LogOut, Moon, Settings, UserRound } from "lucide-react";
import { useNavigate } from "react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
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

const ITEM_CLASS = "min-h-11 gap-3 rounded-xl px-3 text-sm";
const THEME_LABEL_ID = "account-menu-theme-label";

const FRAME_FOCUS_RING =
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-frame-foreground";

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

  // TODO(ACC-1): show the signed-in user's initial, name and email (also as a menu header) once auth keeps a session.
  const avatar = (
    <span
      aria-hidden="true"
      className="bg-frame-foreground text-frame flex size-9 shrink-0 items-center justify-center rounded-full"
    >
      <UserRound className="size-4.5" />
    </span>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={variant === "compact" ? "Account" : undefined}
        className={cn(
          variant === "compact"
            ? "flex size-11 items-center justify-center rounded-full"
            : "hover:bg-frame-foreground/10 aria-expanded:bg-frame-foreground/16 flex min-h-13.5 w-full items-center gap-3 rounded-full px-2.5 text-left",
          FRAME_FOCUS_RING,
        )}
      >
        {avatar}
        {variant === "sidebar" && (
          <>
            <span className="flex-1">Account</span>
            <ChevronDown
              aria-hidden="true"
              strokeWidth={1.8}
              className="size-4.5"
            />
          </>
        )}
      </DropdownMenuTrigger>
      {/* Desktop opens to the side, over the sheet, so nothing in the frame is covered. */}
      <DropdownMenuContent
        side={variant === "sidebar" ? "right" : "bottom"}
        align="end"
        sideOffset={variant === "sidebar" ? 28 : 8}
        className="rounded-menu w-75 p-2 shadow-xl"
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
        <div className="flex min-h-12 items-center gap-3 pr-2 pl-3 text-sm">
          <Moon aria-hidden="true" className="size-4" />
          <span id={THEME_LABEL_ID} className="flex-1">
            Theme
          </span>
          <DropdownMenuRadioGroup
            aria-labelledby={THEME_LABEL_ID}
            value={theme}
            onValueChange={(value) => {
              const parsed = ThemeSchema.safeParse(value);
              if (parsed.success) onThemeChange(parsed.data);
            }}
            className="bg-muted flex rounded-full p-0.75"
          >
            {ThemeSchema.options.map((option) => (
              <DropdownMenuRadioItem
                key={option}
                value={option}
                // The filled segment shows the choice, so the generated check indicator is hidden.
                className="data-[state=checked]:bg-foreground data-[state=checked]:text-background data-[state=checked]:focus:bg-foreground data-[state=checked]:focus:text-background h-7.5 rounded-full px-2.5 text-xs font-bold *:data-[slot=dropdown-menu-radio-item-indicator]:hidden"
              >
                {THEME_LABELS[option]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </div>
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
