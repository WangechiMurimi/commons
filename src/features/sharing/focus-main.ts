/**
 * Puts focus on the page's main area once the route has stopped changing. After a
 * redirect (such as "/" going on to the first space) the main area is replaced, so
 * focusing it straight away would land on an element that is already gone. If the route
 * hasn't settled after `maxFrames`, it focuses whatever main area is there.
 */
export function focusMainOnceSettled(maxFrames = 20) {
  let frames = 0;
  let last: HTMLElement | null = null;
  let stable = 0;

  function tick() {
    const main = document.getElementById("content");
    stable = main !== null && main === last ? stable + 1 : 0;
    last = main;
    if (main && stable >= 2) {
      main.focus();
      return;
    }
    if (++frames < maxFrames) requestAnimationFrame(tick);
    // A slow redirect: better the main area as it is now than focus left on the body.
    else main?.focus();
  }
  requestAnimationFrame(tick);
}
