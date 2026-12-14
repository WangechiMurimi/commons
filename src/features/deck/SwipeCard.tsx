import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { PointerEvent, ReactNode } from "react";
import { useMediaQuery } from "@/features/shell/use-media-query";
import { cn } from "@/lib/utils";
import {
  TAP_SLOP,
  swipeOutcome,
  swipeProgress,
  swipeSlide,
  swipeTilt,
} from "./swipe";
import type { SwipeOutcome } from "./swipe";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
// Matches `duration-200` below, so the action lands as the card leaves the screen.
const FLY_OFF_MS = 200;
const FLY_OFF_WIDTHS = 1.5;
// Controls on the card keep their own pointer behaviour instead of starting a drag.
const INTERACTIVE =
  "a, button, input, select, textarea, label, summary, [contenteditable], [role='button']";

// Only pinch-zoom shows in the visual viewport's scale. A low-vision user zoomed in
// drags sideways to pan, so that must never release a card or put it off.
function pinchZoomed() {
  return (window.visualViewport?.scale ?? 1) > 1;
}

function subscribeToViewport(onChange: () => void) {
  const viewport = window.visualViewport;
  viewport?.addEventListener("resize", onChange);
  return () => viewport?.removeEventListener("resize", onChange);
}

type Drag = {
  pointerId: number;
  x: number;
  y: number;
  at: number;
  width: number;
  moved: boolean;
};

export type SwipeCardProps = {
  children: ReactNode;
  onLater: () => void;
  onRelease: () => void;
  onOpen: () => void;
  /** Called as the card starts flying off, before its action runs. */
  onFlyOff?: () => void;
};

/**
 * Lets the top card be swiped right (later), left (release) or tapped (open).
 * The deck's buttons and keys stay the accessible path; this only adds the gesture.
 */
export function SwipeCard({
  children,
  onLater,
  onRelease,
  onOpen,
  onFlyOff,
}: SwipeCardProps) {
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const zoomed = useSyncExternalStore(
    subscribeToViewport,
    pinchZoomed,
    () => false,
  );
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [dx, setDx] = useState(0);
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [flyTo, setFlyTo] = useState<number | null>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function act(outcome: SwipeOutcome) {
    if (outcome === "later") onLater();
    else if (outcome === "release") onRelease();
    else if (outcome === "open") onOpen();
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (drag.current || flyTo !== null || event.button !== 0) return;
    const control =
      event.target instanceof Element && event.target.closest(INTERACTIVE);
    if (control && ref.current?.contains(control)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const cardWidth = event.currentTarget.offsetWidth;
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      at: event.timeStamp,
      width: cardWidth,
      moved: false,
    };
    setWidth(cardWidth);
    setDragging(true);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || event.pointerId !== start.pointerId) return;
    const moveX = event.clientX - start.x;
    const moveY = event.clientY - start.y;
    if (Math.abs(moveX) > TAP_SLOP || Math.abs(moveY) > TAP_SLOP)
      start.moved = true;
    setDx(pinchZoomed() ? 0 : swipeSlide(moveX, moveY));
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || event.pointerId !== start.pointerId) return;
    drag.current = null;
    setDragging(false);
    setDx(0);
    const outcome = swipeOutcome({
      dx: event.clientX - start.x,
      dy: event.clientY - start.y,
      width: start.width,
      ms: event.timeStamp - start.at,
    });
    // A pointer that wandered off and came back is a drag let go, not a tap.
    if (outcome === "none" || (outcome === "open" && start.moved)) return;
    // Checked on release too, since the user may have zoomed in mid-drag.
    if (outcome !== "open" && pinchZoomed()) return;
    if (outcome === "open" || reducedMotion) {
      act(outcome);
      return;
    }
    onFlyOff?.();
    setFlyTo(
      (outcome === "later" ? 1 : -1) *
        Math.max(start.width, 1) *
        FLY_OFF_WIDTHS,
    );
    timer.current = window.setTimeout(() => {
      setFlyTo(null);
      act(outcome);
    }, FLY_OFF_MS);
  }

  function onPointerCancel(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerId !== drag.current?.pointerId) return;
    drag.current = null;
    setDragging(false);
    setDx(0);
  }

  const x = flyTo ?? dx;
  const tilt = reducedMotion ? 0 : swipeTilt(x, width);
  const progress = swipeProgress(x, width);

  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className={cn(
        "relative cursor-grab select-none active:cursor-grabbing",
        // touch-action is read when a touch starts, so it must change with the zoom
        // for the browser to pan sideways; pointer capture alone doesn't decide that.
        zoomed ? "touch-auto" : "touch-pan-y touch-pinch-zoom",
        !dragging &&
          !reducedMotion &&
          "transition-transform duration-200 ease-out",
      )}
      style={
        x === 0
          ? undefined
          : { transform: `translateX(${x}px) rotate(${tilt}deg)` }
      }
    >
      {children}
      <SwipeHint
        label="Read later"
        className="bg-primary text-primary-foreground left-4"
        opacity={x > 0 ? progress : 0}
      />
      <SwipeHint
        label="Let go"
        className="bg-warn text-primary-foreground right-4"
        opacity={x < 0 ? progress : 0}
      />
    </div>
  );
}

// Screen readers already have the Later and Release buttons, so the hint is visual only.
function SwipeHint({
  label,
  className,
  opacity,
}: {
  label: string;
  className: string;
  opacity: number;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "rounded-chip shadow-raised pointer-events-none absolute top-1/2 -translate-y-1/2 px-3.5 py-1.5 text-sm font-medium",
        className,
      )}
      style={{ opacity }}
    >
      {label}
    </span>
  );
}
