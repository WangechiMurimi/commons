import {
  DEFAULT_NOTIFICATION_PREFS,
  NotificationPrefsPatchSchema,
} from "./notification-schema";
import type {
  NotificationPrefs,
  NotificationPrefsPatch,
} from "./notification-schema";

/**
 * The signed-in user's notification switches (NOT-1). They map to
 * notify_expiring, notify_shelf and notify_let_go on the user's own profiles
 * row, so RLS already limits them to the user and no method filters by user.
 */
export interface NotificationsRepository {
  /** select the three notify_* columns from the user's profile. */
  get(): Promise<NotificationPrefs>;
  /**
   * Validates with NotificationPrefsPatchSchema (throws ZodError), then updates
   * only the given columns and returns all three. The columns are granted for
   * update to authenticated users.
   */
  update(patch: NotificationPrefsPatch): Promise<NotificationPrefs>;
}

export function createInMemoryNotificationsRepository(): NotificationsRepository {
  let prefs = DEFAULT_NOTIFICATION_PREFS;

  return {
    async get() {
      return prefs;
    },
    async update(patch) {
      prefs = { ...prefs, ...NotificationPrefsPatchSchema.parse(patch) };
      return prefs;
    },
  };
}
