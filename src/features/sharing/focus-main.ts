/**
 * Puts focus on the page's main area once the route has stopped changing. After a
 * redirect (such as "/" going on to the first space) the main area is replaced, so
 * focusing it straight away would land on an element that is already gone. If the route
 * hasn't settled after `maxFrames`, it focuses whatever main area is there. It gives up
 * once the user clicks, types or moves focus, so it never pulls focus back from them.
 */
export function focusMainOnceSettled(maxFrames = 20) {
  let frames = 0;
  let last: HTMLElement | null = null;
  let stable = 0;
  // Focus still on the control that started this (about to be removed) isn't the user's doing.
  const start = document.activeElement;
  let cancelled = false;
  const cancel = () => {
    cancelled = true;
  };
  const events = ["pointerdown", "keydown"] as const;
  for (const type of events)
    document.addEventListener(type, cancel, { capture: true, once: true });

  function stop() {
    for (const type of events)
      document.removeEventListener(type, cancel, { capture: true });
  }

  function movedOn() {
    const active = document.activeElement;
    return (
      cancelled ||
      (active !== null && active !== document.body && active !== start)
    );
  }

  function tick() {
    if (movedOn()) return stop();
    const main = document.getElementById("content");
    stable = main !== null && main === last ? stable + 1 : 0;
    last = main;
    if (main && stable >= 2) {
      main.focus();
      return stop();
    }
    if (++frames < maxFrames) requestAnimationFrame(tick);
    else {
      // A slow redirect: better the main area as it is now than focus left on the body.
      main?.focus();
      stop();
    }
  }
  requestAnimationFrame(tick);
}
