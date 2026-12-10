import { cn } from "@/lib/utils";
import type { SpaceColour } from "./space-schema";

// Full class names so Tailwind can find them; one per --space-* token (ADR 0016).
const SWATCH_CLASS: Record<SpaceColour, string> = {
  sage: "bg-space-sage",
  sand: "bg-space-sand",
  mist: "bg-space-mist",
  heather: "bg-space-heather",
  clay: "bg-space-clay",
  straw: "bg-space-straw",
};

/** Decorative: a space is always named next to its swatch. */
export function SpaceSwatch({
  colour,
  className,
}: {
  colour: SpaceColour;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-5.5 shrink-0 rounded-md",
        SWATCH_CLASS[colour],
        className,
      )}
    />
  );
}
