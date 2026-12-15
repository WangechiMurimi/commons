import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { normalizeUrl } from "../../../supabase/functions/_shared/normalize-url.ts";
import { ItemNoteRowSchema, UpdateItemNoteSchema } from "./item-note-schema";
import { ITEM_KINDS, NewItemSchema, StopSchema } from "./item-schema";
import type { Item, LetGoReason } from "./item-schema";
import {
  DuplicateItemError,
  ItemActionError,
  ItemNoteError,
  ItemNotFoundError,
  RestoreNotAllowedError,
} from "./items-repository";
import type { ItemsRepository } from "./items-repository";
import { DAY_MS, LET_GO_RETENTION_DAYS, restoreOptions } from "./rules";

// guid, not uuid: seeded and test ids don't carry an RFC version digit.
const IdSchema = z.guid();
// Postgres returns timestamptz with an offset, such as +00:00.
const TimestampSchema = z.iso.datetime({ offset: true });

const DeletedReasonSchema = z.enum([
  "released",
  "finished",
  "expired",
  "space_deleted",
]);

/**
 * One row of list_items: an item in one of the caller's spaces with the
 * caller's progress on it. An item they haven't seen yet has no
 * member_item_state row, so it comes back waiting (ADR 0015).
 */
const ItemRowSchema = z.object({
  item_id: IdSchema,
  space_id: IdSchema,
  url: z.url(),
  title: z.string().nullable(),
  source: z.string().nullable(),
  kind: z.enum(ITEM_KINDS),
  meta: z.string().nullable(),
  excerpt: z.string().nullable(),
  status: z.enum(["unopened", "read_later", "in_progress", "finished"]),
  note: z.string().nullable(),
  stop_point: z.string().nullable(),
  expires_at: TimestampSchema,
  opened_at: TimestampSchema.nullable(),
  deleted_at: TimestampSchema.nullable(),
  deleted_reason: DeletedReasonSchema.nullable(),
  created_at: TimestampSchema,
  swap_bonus_used: z.boolean(),
  not_finished_bonus_used: z.boolean(),
  // The allowance lives in app_config; restoreOptions applies it.
  restore_days_used: z.int().min(0),
});

type ItemRow = z.infer<typeof ItemRowSchema>;

const SaveResultSchema = z.tuple([
  z.object({
    item_id: IdSchema,
    outcome: z.enum(["saved", "already_saved", "revisited"]),
  }),
]);

// Let go has no reason of its own for a deleted space; restoring such an item
// fails with space_deleted, which says why.
const LET_GO_REASONS: Record<
  z.infer<typeof DeletedReasonSchema>,
  LetGoReason
> = {
  released: "Released",
  finished: "Finished",
  expired: "Expired",
  space_deleted: "Released",
};

const iso = (timestamp: string) => new Date(timestamp).toISOString();

function siteOf(url: string) {
  return new URL(url).hostname.replace(/^www\./, "");
}

function toItem(row: ItemRow): Item {
  const site = siteOf(row.url);
  const item: Item = {
    id: row.item_id,
    spaceId: row.space_id,
    url: row.url,
    title: row.title || site,
    source: row.source || site,
    kind: row.kind,
    meta: row.meta ?? "",
    expiresAt: iso(row.expires_at),
    note: row.note ?? undefined,
    excerpt: row.excerpt ?? undefined,
    status: "waiting",
    swapBonusUsed: row.swap_bonus_used,
    notFinishedBonusUsed: row.not_finished_bonus_used,
    restoreDaysUsed: row.restore_days_used,
  };
  if (row.deleted_at) {
    return {
      ...item,
      status: "let-go",
      letGoReason: row.deleted_reason
        ? LET_GO_REASONS[row.deleted_reason]
        : "Released",
      deletedAt: iso(row.deleted_at),
    };
  }
  if (row.status === "in_progress") {
    return {
      ...item,
      status: "in-progress",
      stop: row.stop_point ?? undefined,
    };
  }
  return item;
}

/**
 * Shows a waiting item past its timer as the daily expiry job (#50, ADR 0014)
 * will leave it, as the in-memory repository does. Until that job runs, the
 * server still has it waiting, so restoring it reports it not found.
 */
function asExpiryJobWould(item: Item, now: number): Item | null {
  if (item.status !== "waiting" || Date.parse(item.expiresAt) > now) {
    return item;
  }
  const gone =
    Date.parse(item.expiresAt) + LET_GO_RETENTION_DAYS * DAY_MS <= now;
  if (gone || restoreOptions(item).length === 0) return null;
  return {
    ...item,
    status: "let-go",
    letGoReason: "Expired",
    deletedAt: item.expiresAt,
  };
}

/** When the member last moved the item, as far as the row records it. */
function changedAt(row: ItemRow) {
  return Math.max(
    ...[row.created_at, row.opened_at, row.deleted_at]
      .filter((t) => t !== null)
      .map((t) => Date.parse(t)),
  );
}

// The lifecycle functions raise these messages (supabase/migrations); nothing
// else from the database reaches the user. Without an item id, as when saving,
// an item error can't be about the caller's item, so it is a server error.
function errorFor(error: { message: string }, id?: string): Error {
  switch (error.message) {
    case "item not found":
      return id
        ? new ItemNotFoundError(id)
        : new ItemActionError("server_error");
    case "restore not allowed":
      return id
        ? new RestoreNotAllowedError(id)
        : new ItemActionError("server_error");
    case "space not found":
      return new ItemActionError("space_not_found");
    case "space full":
      return new ItemActionError("space_full");
    case "space deleted":
      return new ItemActionError("space_deleted");
    case "shelf full":
      return new ItemActionError("shelf_full");
    default:
      return new ItemActionError("server_error");
  }
}

function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new ItemActionError("server_error");
  return result.data;
}

/**
 * Parses each row on its own and leaves out any that doesn't fit, so one
 * unexpected row costs one card rather than the whole deck.
 */
function toItems(data: unknown): ItemRow[] {
  if (!Array.isArray(data)) throw new ItemActionError("server_error");
  return data.flatMap((raw) => {
    const row = ItemRowSchema.safeParse(raw);
    return row.success ? [row.data] : [];
  });
}

// The update reaches only the caller's own row, so at most one comes back;
// none means the item is unknown, someone else's or not yet seen.
const UpdatedRowsSchema = z.array(ItemNoteRowSchema).max(1);

export function createSupabaseItemsRepository(
  client: SupabaseClient,
  opts: { now?: () => Date } = {},
): ItemsRepository {
  const now = opts.now ?? (() => new Date());

  // Asks nothing of the database without a signed-in user.
  async function requireSignedIn() {
    const { data, error } = await client.auth.getSession();
    if (error || !data.session?.user.id) {
      throw new ItemActionError("server_error");
    }
  }

  // list_items reads only the signed-in member's spaces and progress. Let go
  // keeps items for 30 days, so nothing deleted earlier is asked for.
  async function listRows(time: number, targetItemId?: string) {
    const { data, error } = await client.rpc("list_items", {
      deleted_after: new Date(
        time - LET_GO_RETENTION_DAYS * DAY_MS,
      ).toISOString(),
      ...(targetItemId ? { target_item_id: targetItemId } : {}),
    });
    if (error) throw new ItemActionError("server_error");
    return toItems(data);
  }

  async function readItem(id: string) {
    const [row] = await listRows(now().getTime(), id);
    if (!row) throw new ItemNotFoundError(id);
    return toItem(row);
  }

  /** Calls one lifecycle function on the caller's row, then reads it back. */
  async function change(
    id: string,
    fn: string,
    args: Record<string, unknown> = {},
  ) {
    if (!IdSchema.safeParse(id).success) throw new ItemNotFoundError(id);
    await requireSignedIn();
    const { error } = await client.rpc(fn, { target_item_id: id, ...args });
    if (error) throw errorFor(error, id);
    return readItem(id);
  }

  return {
    async list() {
      await requireSignedIn();
      const time = now().getTime();
      return (await listRows(time))
        .toSorted((a, b) => changedAt(b) - changedAt(a))
        .map((row) => asExpiryJobWould(toItem(row), time))
        .filter((item) => item !== null);
    },

    async save(input) {
      const parsed = NewItemSchema.parse(input);
      let link: ReturnType<typeof normalizeUrl>;
      try {
        link = normalizeUrl(parsed.url);
      } catch {
        throw new ItemActionError("invalid_link");
      }
      await requireSignedIn();
      const { data, error } = await client.rpc("save_item", {
        target_space_id: parsed.spaceId,
        item_url: link.url,
        item_normalized_url: link.normalizedUrl,
        item_source: parsed.source,
        item_note: parsed.note || null,
        item_title: parsed.title,
        item_kind: parsed.kind,
        item_meta: parsed.meta || null,
      });
      if (error) throw errorFor(error);
      const [result] = parse(SaveResultSchema, data);
      if (result.outcome === "already_saved") {
        throw new DuplicateItemError(link.url);
      }
      return readItem(result.item_id);
    },

    async release(id) {
      return change(id, "release_item");
    },

    async finish(id) {
      return change(id, "finish_item");
    },

    async markUnfinished(id, stop) {
      return change(id, "mark_item_not_finished", {
        stopped_at: StopSchema.parse(stop),
      });
    },

    async setBack(id) {
      return change(id, "set_item_back");
    },

    async restore(id, days) {
      return change(id, "restore_item", { restore_days: days ?? null });
    },

    async updateNote(input) {
      const { itemId, note } = UpdateItemNoteSchema.parse(input);
      const { data: auth } = await client.auth.getSession();
      const userId = auth.session?.user.id;
      if (!userId) throw new ItemNoteError("item_not_found");

      const { data, error } = await client
        .from("member_item_state")
        .update({ note })
        .eq("item_id", itemId)
        .eq("user_id", userId)
        .select("item_id, note");
      if (error) throw new ItemNoteError("server_error");

      const rows = UpdatedRowsSchema.safeParse(data);
      if (!rows.success) throw new ItemNoteError("server_error");

      const [row] = rows.data;
      if (!row) throw new ItemNoteError("item_not_found");
      return { itemId: row.item_id, note: row.note };
    },
  };
}
