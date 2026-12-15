import { useId } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { NOT_AVAILABLE, PILL } from "@/features/settings/shared";
import { usePageTitle } from "@/lib/use-page-title";

const TITLE = "Send to Commons on iPhone and iPad";

function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="bg-card shadow-card rounded-panel flex items-start gap-4 p-5">
      <span
        aria-hidden="true"
        className="bg-accent font-heading grid size-9 shrink-0 place-items-center rounded-full text-lg"
      >
        {number}
      </span>
      <div className="flex min-w-0 flex-col items-start">
        <h2 className="font-semibold">{title}</h2>
        {children}
      </div>
    </li>
  );
}

export function ShortcutSetupPage() {
  usePageTitle(TITLE);
  const keyNoteId = useId();

  return (
    <div className="max-w-2xl space-y-5">
      <Link
        to="/settings"
        className="text-muted-foreground focus-visible:outline-ring inline-flex min-h-11 items-center text-sm underline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        Back to settings
      </Link>
      <h1 className="font-heading text-title-sm md:text-title font-normal">
        {TITLE}
      </h1>
      <p className="text-muted-foreground">
        {NOT_AVAILABLE}. These are the three steps setup will involve, which
        should take under a minute.
      </p>
      <ol
        role="list"
        aria-label="Setup steps"
        className="flex list-none flex-col gap-3 p-0"
      >
        <Step number={1} title="Create your key">
          <p className="text-muted-foreground mt-1.5 mb-3">
            The key lets the shortcut save to your account and nobody
            else&apos;s.
          </p>
          <Button
            type="button"
            disabled
            aria-describedby={keyNoteId}
            className={PILL}
          >
            Create key
          </Button>
          <span id={keyNoteId} className="text-muted-foreground mt-2 text-sm">
            {NOT_AVAILABLE}
          </span>
        </Step>
        <Step number={2} title="Add the shortcut">
          <p className="text-muted-foreground mt-1.5">
            Add the Send to Commons shortcut in the Shortcuts app and paste your
            key when it asks.
          </p>
          <span className="text-muted-foreground mt-2 text-sm">
            {NOT_AVAILABLE}
          </span>
        </Step>
        <Step number={3} title="Share a link">
          <p className="text-muted-foreground mt-1.5">
            In Safari or any app, tap Share, then Send to Commons.
          </p>
        </Step>
      </ol>
    </div>
  );
}
