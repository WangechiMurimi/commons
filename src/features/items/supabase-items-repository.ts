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

const ITEM_COLUMNS = [
  "item_id",
  "status",
  "note",
  "stop_point",
  "expires_at",
  "opened_at",
  "deleted_at",
  "deleted_reason",
  "created_at",
  "swap_bonus_used",
  "not_finished_bonus_used",
  "restore_days_used",
  "items!inner(space_id, url, title, source, kind, meta, excerpt)",
].join(", ");

/** One member's member_item_state row joined to its item (ADR 0015). */
const ItemRowSchema = z.object({
  item_id: IdSchema,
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
  restore_days_used: z.int().min(0).max(14),
  items: z.object({
    space_id: IdSchema,
    url: z.url(),
    title: z.string().nullable(),
    source: z.string().nullable(),
    kind: z.enum(ITEM_KINDS),
    meta: z.string().nullable(),
    excerpt: z.string().nullable(),
  }),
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
  const site = siteOf(row.items.url);
  const item: Item = {
    id: row.item_id,
    spaceId: row.items.space_id,
    url: row.items.url,
    title: row.items.title || site,
    source: row.items.source || site,
    kind: row.items.kind,
    meta: row.items.meta ?? "",
    expiresAt: iso(row.expires_at),
    note: row.note ?? undefined,
    excerpt: row.items.excerpt ?? undefined,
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
// else from the database reaches the user.
function errorFor(error: { message: string }, id: string): Error {
  switch (error.message) {
    case "item not found":
      return new ItemNotFoundError(id);
    case "restore not allowed":
      return new RestoreNotAllowedError(id);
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

// The update reaches only the caller's own row, so at most one comes back;
// none means the item is unknown, someone else's or not yet seen.
const UpdatedRowsSchema = z.array(ItemNoteRowSchema).max(1);

export function createSupabaseItemsRepository(
  client: SupabaseClient,
  opts: { now?: () => Date } = {},
): ItemsRepository {
  const now = opts.now ?? (() => new Date());

  async function signedInUserId() {
    const { data, error } = await client.auth.getSession();
    const userId = data.session?.user.id;
    if (error || !userId) throw new ItemActionError("server_error");
    return userId;
  }

  // RLS already limits reads to the caller's rows; filtering on the user too
  // means the client never asks for more than that.
  async function readItem(userId: string, id: string) {
    const { data, error } = await client
      .from("member_item_state")
      .select(ITEM_COLUMNS)
      .eq("user_id", userId)
      .eq("item_id", id);
    if (error) throw new ItemActionError("server_error");
    const [row] = parse(z.array(ItemRowSchema).max(1), data);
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
    const userId = await signedInUserId();
    const { error } = await client.rpc(fn, { target_item_id: id, ...args });
    if (error) throw errorFor(error, id);
    return readItem(userId, id);
  }

  return {
    async list() {
      const userId = await signedInUserId();
      const time = now().getTime();
      const cutoff = new Date(
        time - LET_GO_RETENTION_DAYS * DAY_MS,
      ).toISOString();
      const { data, error } = await client
        .from("member_item_state")
        .select(ITEM_COLUMNS)
        .eq("user_id", userId)
        .or(`deleted_at.is.null,deleted_at.gt."${cutoff}"`);
      if (error) throw new ItemActionError("server_error");
      return parse(z.array(ItemRowSchema), data)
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
      const userId = await signedInUserId();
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
      if (error) throw errorFor(error, parsed.spaceId);
      const [result] = parse(SaveResultSchema, data);
      if (result.outcome === "already_saved") {
        throw new DuplicateItemError(link.url);
      }
      return readItem(userId, result.item_id);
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
