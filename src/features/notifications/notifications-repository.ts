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
 * row. RLS also lets co-members read each other's profiles, so an
 * implementation must filter by the signed-in user's id and not lean on the
 * policy for reads.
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

/**
 * `userId` keys the switches by account, so signing in as someone else on the
 * same page never shows the previous user's choices. `null` means signed out.
 */
export function createInMemoryNotificationsRepository(
  opts: { userId?: () => Promise<string | null> } = {},
): NotificationsRepository {
  const userId = opts.userId ?? (async () => "demo");
  const byUser = new Map<string, NotificationPrefs>();

  return {
    async get() {
      const id = await userId();
      return (id && byUser.get(id)) || DEFAULT_NOTIFICATION_PREFS;
    },
    async update(patch) {
      const parsed = NotificationPrefsPatchSchema.parse(patch);
      const id = await userId();
      if (!id) throw new Error("Not signed in");
      const next = {
        ...(byUser.get(id) ?? DEFAULT_NOTIFICATION_PREFS),
        ...parsed,
      };
      byUser.set(id, next);
      return next;
    },
  };
}
