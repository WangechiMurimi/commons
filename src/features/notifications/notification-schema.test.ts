import {
  DEFAULT_NOTIFICATION_PREFS,
  NotificationPrefsPatchSchema,
  NotificationPrefsSchema,
} from "./notification-schema";

describe("notification preferences", () => {
  it("defaults to expiring-soon only, as the database does", () => {
    expect(NotificationPrefsSchema.parse(DEFAULT_NOTIFICATION_PREFS)).toEqual({
      expiring: true,
      shelf: false,
      letGo: false,
    });
  });

  it("accepts a patch of any one switch", () => {
    expect(NotificationPrefsPatchSchema.parse({ letGo: true })).toEqual({
      letGo: true,
    });
  });

  it("rejects an unknown or non-boolean value", () => {
    expect(NotificationPrefsPatchSchema.safeParse({ shelf: 1 }).success).toBe(
      false,
    );
  });
});
