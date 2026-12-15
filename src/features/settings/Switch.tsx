import { cn } from "@/lib/utils";

export function Switch({
  checked,
  onCheckedChange,
  label,
  describedBy,
  busy = false,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  describedBy?: string;
  /** Ignores clicks while a save is pending. aria-disabled, not disabled, so keyboard focus stays put. */
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      aria-disabled={busy || undefined}
      onClick={() => {
        if (!busy) onCheckedChange(!checked);
      }}
      className={cn(
        // The 44px height is the target size; the visible track is drawn inside it.
        "focus-visible:outline-ring relative h-11 w-14 shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2",
        busy && "cursor-progress opacity-60",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 top-2 block h-7.5 rounded-full transition-colors",
          checked ? "bg-primary" : "bg-toggle-off",
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "bg-card absolute top-2.75 block size-6 rounded-full transition-[left]",
          checked ? "left-7.5" : "left-1",
        )}
      />
    </button>
  );
}
