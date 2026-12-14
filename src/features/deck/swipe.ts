/** Share of the card's width a drag must cover to commit. */
export const COMMIT_RATIO = 0.3;
/** Pixels a pointer may wander and still count as a tap. */
export const TAP_SLOP = 8;
/** A flick shorter than this springs back, however fast. */
export const FLICK_MIN_DISTANCE = 40;
/** Pixels per millisecond, averaged over the gesture. */
export const FLICK_VELOCITY = 0.5;
/** Degrees the card leans at a full card-width drag. */
export const MAX_TILT = 8;

export type SwipeOutcome = "later" | "release" | "open" | "none";

export type SwipeGesture = {
  dx: number;
  dy: number;
  width: number;
  ms: number;
};

export function commitDistance(width: number) {
  return Math.max(width * COMMIT_RATIO, FLICK_MIN_DISTANCE);
}

/** What lifting the pointer does: the same actions as the deck's buttons. */
export function swipeOutcome({
  dx,
  dy,
  width,
  ms,
}: SwipeGesture): SwipeOutcome {
  const distance = Math.abs(dx);
  if (distance <= TAP_SLOP && Math.abs(dy) <= TAP_SLOP) return "open";
  // A drag at least as steep as it is wide is someone scrolling, not swiping.
  if (distance <= Math.abs(dy)) return "none";
  const side = dx > 0 ? "later" : "release";
  if (distance >= commitDistance(width)) return side;
  const flick =
    distance >= FLICK_MIN_DISTANCE &&
    distance / Math.max(ms, 1) >= FLICK_VELOCITY;
  return flick ? side : "none";
}

/**
 * How far the card follows the pointer. A drag at least as steep as it is wide
 * can't commit, so the card stays put and no hint promises otherwise.
 */
export function swipeSlide(dx: number, dy: number) {
  return Math.abs(dx) > Math.abs(dy) ? dx : 0;
}

export function swipeTilt(dx: number, width: number) {
  const tilt = (dx / Math.max(width, 1)) * MAX_TILT;
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, tilt));
}

/** How far toward committing a drag is, from 0 to 1, for the side hints. */
export function swipeProgress(dx: number, width: number) {
  return Math.min(1, Math.abs(dx) / commitDistance(width));
}
