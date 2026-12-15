import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/lib/use-page-title";

const TITLE = "Send to Commons on iPhone and iPad";

export function ShortcutSetupPage() {
  usePageTitle(TITLE);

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
        Three steps, about a minute. After that, Send to Commons appears in the
        share sheet of any app.
      </p>
      <ol
        aria-label="Setup steps"
        className="flex list-none flex-col gap-3 p-0"
      >
        <li className="bg-card shadow-card rounded-panel flex flex-col items-start p-5">
          <h2 className="font-semibold">Get your key</h2>
          <p className="text-muted-foreground mt-1.5 mb-3">
            The key lets the shortcut save to your account and nobody
            else&apos;s.
          </p>
          <Button
            type="button"
            disabled
            aria-describedby="key-note"
            className="h-11 rounded-full px-5 text-sm font-semibold"
          >
            Get your key
          </Button>
          <span id="key-note" className="text-muted-foreground mt-2 text-sm">
            Available soon
          </span>
        </li>
        <li className="bg-card shadow-card rounded-panel p-5">
          <h2 className="font-semibold">Add the shortcut</h2>
          <p className="text-muted-foreground mt-1.5">
            Open the Send to Commons shortcut in the Shortcuts app, add it, and
            paste your key when it asks.
          </p>
        </li>
        <li className="bg-card shadow-card rounded-panel p-5">
          <h2 className="font-semibold">Share a link</h2>
          <p className="text-muted-foreground mt-1.5">
            In Safari or any app, tap Share, then Send to Commons.
          </p>
        </li>
      </ol>
    </div>
  );
}
