import { useId } from "react";
import type { ReactNode } from "react";
import type { Item } from "@/features/items/item-schema";
import { daysLeft, isExpiringSoon } from "@/features/items/rules";
import type { SpaceColour } from "@/features/spaces/space-schema";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { kindMeta } from "./item-display";

// Full class names so Tailwind can find them: the video placeholder takes the space's colour.
const VIDEO_TINT: Record<SpaceColour, string> = {
  sage: "via-space-sage",
  sand: "via-space-sand",
  mist: "via-space-mist",
  heather: "via-space-heather",
  clay: "via-space-clay",
  straw: "via-space-straw",
};

const AUDIO_BARS = [
  10, 22, 34, 18, 28, 40, 24, 14, 30, 36, 20, 12, 26, 38, 22, 16, 32, 18, 28,
  12,
];

export function DaysLeft({ item }: { item: Pick<Item, "expiresAt"> }) {
  const now = useNow();
  const days = daysLeft(item, now);
  return isExpiringSoon(item, now) ? (
    <span className="bg-expiring text-expiring-foreground rounded-chip px-2.5 py-0.75 text-xs whitespace-nowrap">
      Expiring soon · {days}d
    </span>
  ) : (
    <span className="text-muted-foreground text-sm whitespace-nowrap">
      {days} days left
    </span>
  );
}

/** Shown when the source no longer returns the content (EMB-3); the item can only be let go. */
export function GoneNotice({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("bg-muted mt-2.5 rounded-lg p-2.5", className)}>
      <b className="block">Gone from the source</b>
      <span className="text-muted-foreground text-sm">{children}</span>
    </div>
  );
}

export function PlayMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-card text-foreground relative grid size-10 shrink-0 place-items-center rounded-full",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" className="size-3.5">
        <path d="M7 4l13 8-13 8z" />
      </svg>
    </span>
  );
}

function CardMedia({ item, tint }: { item: Item; tint: SpaceColour }) {
  if (item.kind === "video")
    return (
      <div
        aria-hidden="true"
        className={cn(
          "from-accent to-progress relative my-2.5 grid h-32 place-items-center overflow-hidden rounded-xl bg-linear-155 from-40% via-41% to-78% sm:h-40 xl:h-56",
          VIDEO_TINT[tint],
        )}
      >
        <div className="border-card/60 absolute bottom-0 h-21 w-16 rounded-t-full border-12 border-b-0" />
        <PlayMark />
      </div>
    );
  if (item.kind === "visual")
    return (
      <div
        aria-hidden="true"
        className="from-space-heather/70 to-space-heather relative my-2.5 h-32 rounded-xl bg-linear-135 sm:h-40 xl:h-56"
      >
        <div className="absolute inset-x-0 bottom-2.5 flex justify-center gap-1.25">
          <span className="bg-card size-1.75 rounded-full" />
          <span className="bg-card/60 size-1.75 rounded-full" />
          <span className="bg-card/60 size-1.75 rounded-full" />
        </div>
      </div>
    );
  if (item.kind === "audio")
    return (
      <div
        aria-hidden="true"
        className="bg-muted my-2.5 flex items-center gap-3 rounded-xl px-3.5 py-4.5"
      >
        <PlayMark className="bg-primary text-primary-foreground" />
        <div className="flex h-10 flex-1 items-center gap-0.75 overflow-hidden">
          {AUDIO_BARS.map((height, i) => (
            <span
              key={i}
              className="bg-progress w-1 shrink-0 rounded-xs"
              style={{ height }}
            />
          ))}
        </div>
      </div>
    );
  return null;
}

/** The front of a card: what a person needs to decide release, open or later. */
export function ItemCard({ item, tint }: { item: Item; tint: SpaceColour }) {
  const titleId = useId();
  return (
    <article
      aria-labelledby={titleId}
      className="bg-card text-card-foreground border-line shadow-raised rounded-chip border p-4.5"
    >
      <div className="flex items-center justify-between gap-2">
        <b>{item.source}</b>
        <DaysLeft item={item} />
      </div>
      <CardMedia item={item} tint={tint} />
      <h2
        id={titleId}
        className="font-heading text-title-sm mt-3 mb-1 font-normal"
      >
        {item.title}
      </h2>
      {item.kind === "article" && (
        <>
          {item.excerpt && (
            <p className="text-muted-foreground mt-1.5 mb-2.5">
              {item.excerpt}
            </p>
          )}
          <div
            aria-hidden="true"
            className="bg-space-sand/70 mb-2 h-1.5 w-2/5 rounded-full"
          />
        </>
      )}
      <small className="text-muted-foreground text-sm">{kindMeta(item)}</small>
      {item.addedBy && (
        <small className="text-muted-foreground mt-1 block text-sm">
          Added by {item.addedBy.name || "a member"}
        </small>
      )}
      {item.goneAt && <GoneNotice>Release it to free the slot.</GoneNotice>}
      {item.note && (
        <div className="bg-muted mt-2.5 rounded-lg p-2.5">
          <small className="text-label text-muted-foreground block uppercase">
            My note
          </small>
          {item.note}
        </div>
      )}
    </article>
  );
}
