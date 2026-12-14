import { useEffect, useRef } from "react";
import { bookmarkletHref } from "./bookmarklet-href";

/**
 * A link people drag to their bookmarks bar to save the page they are on (CAP-3).
 * `describedBy` names the visible text that tells them to drag it.
 */
export function Bookmarklet({ describedBy }: { describedBy: string }) {
  const anchor = useRef<HTMLAnchorElement>(null);
  // React 19 swaps a javascript: href in JSX for one that throws, so the real
  // href goes straight onto the node. It is built only from our own origin.
  useEffect(() => {
    anchor.current?.setAttribute(
      "href",
      bookmarkletHref(window.location.origin),
    );
  }, []);
  return (
    <a
      ref={anchor}
      href="/save"
      draggable="true"
      aria-describedby={describedBy}
      // Clicked here, it would only save Commons' own page; dragging still works.
      onClick={(event) => event.preventDefault()}
      className="border-border bg-background rounded-chip focus-visible:outline-ring inline-flex min-h-11 items-center border border-dashed px-3.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      + Send to Commons
    </a>
  );
}
