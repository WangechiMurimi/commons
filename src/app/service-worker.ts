/**
 * Registers the install-only worker in public/sw.js. Development builds skip it
 * so a stale worker never sits between Vite's dev server and the page.
 */
export function registerServiceWorker(production: boolean) {
  if (!production || !("serviceWorker" in navigator)) return;
  // Installability is a bonus; a failed registration must not break the app.
  navigator.serviceWorker.register("/sw.js").catch(() => undefined);
}
