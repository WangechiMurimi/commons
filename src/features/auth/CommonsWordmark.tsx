import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Ball diameter, in em. */
const BALL = 0.095;
/** Gap between the visible edge of the c and the ball, in em. */
const GAP = 0.11;
const REST = ["m", "m", "o", "n", "s"];
/** Seconds after the play starts that each of "mmons" fades in. */
const REST_DELAYS = [3.35, 3.46, 3.57, 3.68, 3.79];

type State = "measuring" | "playing" | "done";

function prefersReducedMotion() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function canAnimateAlongPath() {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("offset-path", "path('M 0 0')")
  );
}

type Parts = {
  word: HTMLElement;
  baseline: HTMLElement;
  c: HTMLElement;
  o: HTMLElement;
  rider: HTMLElement;
};

/**
 * Lays the ball's path over the rendered glyphs: it lands beside the c, loops
 * once around it, then curves into the o. Canvas metrics give the ink edges of
 * each glyph, which layout boxes don't. Returns false where they're missing.
 */
function layOutPath({ word, baseline, c, o, rider }: Parts) {
  const style = getComputedStyle(word);
  const fs = parseFloat(style.fontSize);
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx || !fs) return false;
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${fs}px ${style.fontFamily}`;
  const mc = ctx.measureText("c");
  const mo = ctx.measureText("o");
  if (!mc.actualBoundingBoxRight) return false;

  const base = baseline.offsetTop;
  const cl = c.offsetLeft - mc.actualBoundingBoxLeft;
  const cr = c.offsetLeft + mc.actualBoundingBoxRight;
  const cx = (cl + cr) / 2;
  const cy =
    base - (mc.actualBoundingBoxAscent - mc.actualBoundingBoxDescent) / 2;
  const r0 = (BALL / 2) * fs;
  const sx = cr + GAP * fs + r0;
  const sy = base - r0;
  const ox =
    o.offsetLeft + (mo.actualBoundingBoxRight - mo.actualBoundingBoxLeft) / 2;
  const oy =
    base - (mo.actualBoundingBoxAscent - mo.actualBoundingBoxDescent) / 2;
  const r = Math.hypot(sx - cx, sy - cy);
  // The far side of the loop, and the loop's direction where the ball lands.
  const px = 2 * cx - sx;
  const py = 2 * cy - sy;
  const tx = (sy - cy) / r;
  const ty = -(sx - cx) / r;
  const k = 0.55 * Math.hypot(ox - sx, oy - sy);
  const f = (n: number) => n.toFixed(1);
  const d =
    `M ${f(sx)} ${f(sy)} A ${f(r)} ${f(r)} 0 1 0 ${f(px)} ${f(py)} ` +
    `A ${f(r)} ${f(r)} 0 1 0 ${f(sx)} ${f(sy)} ` +
    `Q ${f(sx + tx * k)} ${f(sy + ty * k)} ${f(ox)} ${f(oy)}`;
  rider.style.offsetPath = `path('${d}')`;
  o.style.transformOrigin = `${f(ox - o.offsetLeft)}px ${f(oy - o.offsetTop)}px`;
  return true;
}

// Reduced motion switched on mid-play jumps straight to the finished word.
const LETTER_MOTION = "inline-block motion-reduce:animate-none";
const LETTER_FINISHED = "motion-reduce:opacity-100";

/**
 * The animated Commons wordmark: a ball drops beside the c, loops around it and
 * opens into the o as "mmons" fades in. Plays once on mount; reduced motion, or
 * a browser that can't animate along a path, gets the finished word.
 */
export function CommonsWordmark({ className }: { className?: string }) {
  const [state, setState] = useState<State>(() =>
    prefersReducedMotion() ? "done" : "measuring",
  );
  const word = useRef<HTMLSpanElement>(null);
  const baseline = useRef<HTMLSpanElement>(null);
  const c = useRef<HTMLSpanElement>(null);
  const o = useRef<HTMLSpanElement>(null);
  const rider = useRef<HTMLSpanElement>(null);
  const lastLetter = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (state !== "measuring") return;
    let cancelled = false;
    // Measuring before the font loads would trace the fallback font's glyphs.
    const fontsReady =
      typeof document.fonts === "undefined"
        ? Promise.resolve()
        : document.fonts.ready;
    void fontsReady.then(() => {
      if (cancelled) return;
      const [w, b, cc, oo, rr] = [
        word.current,
        baseline.current,
        c.current,
        o.current,
        rider.current,
      ];
      const measured =
        w !== null &&
        b !== null &&
        cc !== null &&
        oo !== null &&
        rr !== null &&
        canAnimateAlongPath() &&
        layOutPath({ word: w, baseline: b, c: cc, o: oo, rider: rr });
      setState(measured ? "playing" : "done");
    });
    return () => {
      cancelled = true;
    };
  }, [state]);

  // A native listener: React maps onAnimationEnd to a vendor-prefixed event
  // where AnimationEvent is missing, as in jsdom.
  useEffect(() => {
    const letter = lastLetter.current;
    if (state !== "playing" || !letter) return;
    const finish = () => setState("done");
    letter.addEventListener("animationend", finish);
    return () => letter.removeEventListener("animationend", finish);
  }, [state]);

  const measuring = state === "measuring";
  const playing = state === "playing";
  // Hidden while measuring so the c doesn't paint, then blink as its fade starts.
  const hidden = measuring && "opacity-0";

  return (
    <span
      ref={word}
      role="img"
      aria-label="Commons"
      data-state={state}
      className={cn(
        "font-heading text-foreground relative inline-block leading-none whitespace-nowrap italic",
        className,
      )}
    >
      <span ref={baseline} aria-hidden="true" className="inline-block size-0" />
      <span
        ref={c}
        aria-hidden="true"
        className={cn(
          LETTER_MOTION,
          LETTER_FINISHED,
          hidden,
          playing && "animate-wordmark-fade",
        )}
      >
        c
      </span>
      <span
        ref={o}
        aria-hidden="true"
        className={cn(
          LETTER_MOTION,
          LETTER_FINISHED,
          "text-brand",
          hidden,
          playing && "animate-wordmark-grow",
        )}
      >
        o
      </span>
      {REST.map((letter, i) => (
        <span
          key={i}
          ref={i === REST.length - 1 ? lastLetter : undefined}
          aria-hidden="true"
          className={cn(
            LETTER_MOTION,
            LETTER_FINISHED,
            hidden,
            playing && "animate-wordmark-rise",
          )}
          style={playing ? { animationDelay: `${REST_DELAYS[i] ?? 0}s` } : {}}
        >
          {letter}
        </span>
      ))}
      {state !== "done" && (
        <span
          ref={rider}
          aria-hidden="true"
          className={cn(
            "absolute top-0 left-0 [offset-anchor:0_0] [offset-rotate:0deg] motion-reduce:hidden",
            playing && "animate-wordmark-path",
          )}
        >
          <span
            className={cn(
              "absolute top-0 left-0",
              playing && "animate-wordmark-drop",
            )}
          >
            <span
              className={cn(
                "bg-brand absolute top-0 left-0 -translate-1/2 rounded-full",
                hidden,
                playing && "animate-wordmark-shrink",
              )}
              style={{ width: `${BALL}em`, height: `${BALL}em` }}
            />
          </span>
        </span>
      )}
    </span>
  );
}
