import { z } from "zod";

// Mirrors profiles.notify_expiring, notify_shelf and notify_let_go.
export const NotificationPrefsSchema = z.object({
  expiring: z.boolean(),
  shelf: z.boolean(),
  letGo: z.boolean(),
});

export type NotificationPrefs = z.infer<typeof NotificationPrefsSchema>;

export const NotificationPrefsPatchSchema = NotificationPrefsSchema.partial();

export type NotificationPrefsPatch = z.infer<
  typeof NotificationPrefsPatchSchema
>;

// The database column defaults: which events notify is still an open question (PRD).
export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  expiring: true,
  shelf: false,
  letGo: false,
};
