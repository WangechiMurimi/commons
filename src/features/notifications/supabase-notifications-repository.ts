import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NotificationPrefsPatchSchema } from "./notification-schema";
import type {
  NotificationPrefs,
  NotificationPrefsPatch,
} from "./notification-schema";
import type { NotificationsRepository } from "./notifications-repository";

const ProfileRowSchema = z.object({
  notify_expiring: z.boolean(),
  notify_shelf: z.boolean(),
  notify_let_go: z.boolean(),
});

const COLUMNS = "notify_expiring,notify_shelf,notify_let_go";

function toPrefs(row: unknown): NotificationPrefs {
  const parsed = ProfileRowSchema.parse(row);
  return {
    expiring: parsed.notify_expiring,
    shelf: parsed.notify_shelf,
    letGo: parsed.notify_let_go,
  };
}

function toColumns(patch: NotificationPrefsPatch) {
  return {
    ...(patch.expiring !== undefined && { notify_expiring: patch.expiring }),
    ...(patch.shelf !== undefined && { notify_shelf: patch.shelf }),
    ...(patch.letGo !== undefined && { notify_let_go: patch.letGo }),
  };
}

// Codes, not message text, so nothing from the database reaches the screen.
function failure(error: PostgrestError): Error {
  return new Error(`Notification settings request failed (${error.code})`);
}

/**
 * The switches on the signed-in user's own profiles row. The `id` filter is what
 * limits this to that row: RLS also lets co-members read each other's profiles,
 * so a read can't lean on the policy alone. Updates are limited to the user's
 * own row by the policy, and PostgREST wants the filter regardless.
 */
export function createSupabaseNotificationsRepository(
  client: SupabaseClient,
): NotificationsRepository {
  async function currentUserId() {
    const { data, error } = await client.auth.getSession();
    if (error) throw new Error("Could not read the session");
    const id = data.session?.user.id;
    if (!id) throw new Error("Not signed in");
    return id;
  }

  async function get() {
    const id = await currentUserId();
    const { data, error } = await client
      .from("profiles")
      .select(COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (error) throw failure(error);
    if (data === null) throw new Error("Notification settings not found");
    return toPrefs(data);
  }

  return {
    get,
    async update(patch) {
      const columns = toColumns(NotificationPrefsPatchSchema.parse(patch));
      if (Object.keys(columns).length === 0) return get();
      const id = await currentUserId();
      const { data, error } = await client
        .from("profiles")
        .update(columns)
        .eq("id", id)
        .select(COLUMNS)
        .maybeSingle();
      if (error) throw failure(error);
      // RLS turns a denied update into zero rows and no error.
      if (data === null) throw new Error("Notification settings not found");
      return toPrefs(data);
    },
  };
}
