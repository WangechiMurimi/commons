// Exists only so browsers offer to install Commons (ADR 0004). It caches
// nothing and has no fetch handler, so every request goes to the network and
// per-user data is never served stale.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
