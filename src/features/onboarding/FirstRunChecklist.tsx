import { useId } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

type Steps = { space: boolean; link: boolean; deck: boolean };

const LINK_CLASS =
  "focus-visible:outline-ring flex min-h-11 items-center gap-2.5 rounded-lg font-bold focus-visible:outline-2 focus-visible:outline-offset-2";

export function FirstRunChecklist({
  steps,
  firstSpaceId,
  onSkip,
}: {
  steps: Steps;
  firstSpaceId: string | undefined;
  onSkip: () => void;
}) {
  const baseId = useId();
  const headingId = `${baseId}-heading`;
  const rows = [
    {
      label: "Create your first space",
      hint: "Spaces are your own categories, each with limited slots.",
      to: "/spaces",
      done: steps.space,
    },
    {
      label: "Save a link",
      hint: "Paste a link, or use the bookmarklet or share sheet.",
      to: "/save",
      done: steps.link,
    },
    {
      label: "Try the deck",
      hint: "Swipe right to read later, left to let go, tap to open.",
      to: firstSpaceId === undefined ? undefined : `/s/${firstSpaceId}`,
      done: steps.deck,
    },
  ];

  return (
    <section
      aria-labelledby={headingId}
      className="bg-card border-line rounded-panel mb-5 border p-4"
    >
      <h2 id={headingId} className="font-heading text-title-sm">
        Welcome to Commons
      </h2>
      <p className="text-muted-foreground mb-3">Three steps to get going.</p>
      <ol className="space-y-3">
        {rows.map((row, index) => {
          const marker = (
            <span
              aria-hidden="true"
              className={cn(
                "border-line flex size-6 shrink-0 items-center justify-center rounded-full border text-sm",
                row.done && "bg-progress border-progress",
              )}
            >
              {row.done ? "✓" : index + 1}
            </span>
          );
          const hintId = `${baseId}-${index}-hint`;
          return (
            <li key={row.label}>
              {row.to === undefined ? (
                <span
                  aria-describedby={hintId}
                  className={cn(LINK_CLASS, "text-muted-foreground")}
                >
                  {marker}
                  {row.label}
                  {row.done && <span className="sr-only">, done</span>}
                </span>
              ) : (
                // An sr-only child of this flex link becomes a flex item, and Chromium
                // then puts a space before the comma; aria-label avoids that.
                <Link
                  to={row.to}
                  aria-label={row.done ? `${row.label}, done` : undefined}
                  aria-describedby={hintId}
                  className={cn(LINK_CLASS, "text-link")}
                >
                  {marker}
                  {row.label}
                </Link>
              )}
              <p id={hintId} className="text-muted-foreground ml-8.5 text-sm">
                {row.hint}
              </p>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        onClick={onSkip}
        className="text-link focus-visible:outline-ring mt-3 min-h-11 rounded-lg px-1 font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        Skip for now
      </button>
    </section>
  );
}
