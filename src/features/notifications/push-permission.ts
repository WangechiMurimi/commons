export type PushPermission = NotificationPermission | "unsupported";

// Notification alone isn't enough: iOS exposes it only to home-screen installs,
// and PushManager is what web push (NOT-1) actually needs.
function isSupported() {
  return typeof Notification !== "undefined" && "PushManager" in globalThis;
}

export function getPushPermission(): PushPermission {
  return isSupported() ? Notification.permission : "unsupported";
}

export async function requestPushPermission(): Promise<PushPermission> {
  if (!isSupported()) return "unsupported";
  return Notification.requestPermission();
}
