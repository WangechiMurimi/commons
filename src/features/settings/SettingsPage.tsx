import { useId } from "react";
import { Link } from "react-router";
import { ThemeSchema, useTheme } from "@/features/shell/theme";
import type { Theme } from "@/features/shell/theme";
import { usePageTitle } from "@/lib/use-page-title";

const THEME_LABELS: Record<Theme, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

// TODO(#92): the rest of Settings.dc.html arrives with the Settings screen.
export function SettingsPage() {
  usePageTitle("Profile and settings");
  const [theme, setTheme] = useTheme();
  const name = useId();

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="font-heading text-title-sm md:text-title font-normal">
        Profile and settings
      </h1>
      <fieldset className="bg-card shadow-card rounded-panel p-5">
        <legend className="font-heading float-left mb-3 text-xl">
          Appearance
        </legend>
        <div className="clear-left flex flex-wrap gap-2">
          {ThemeSchema.options.map((option) => (
            <label
              key={option}
              className="has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-ring bg-muted flex min-h-11 items-center rounded-full px-4 has-focus-visible:outline-2"
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={theme === option}
                onChange={() => setTheme(option)}
                className="sr-only"
              />
              {THEME_LABELS[option]}
            </label>
          ))}
        </div>
      </fieldset>
      <Link to="/login" className="text-link underline">
        Sign out
      </Link>
    </div>
  );
}
