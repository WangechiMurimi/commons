import type { Space } from "@/features/spaces/space-schema";
import type { Item } from "./item-schema";

// Sample values from the design canvas; the real numbers are open PRD questions
// (docs/prd.md, Open questions), so they live here in one place.
export const PERSONAL_CAPACITY = 30;
export const SHELF_SIZE = 8;
export const EXPIRING_SOON_DAYS = 7;
export const SWAP_BONUS_DAYS = 15;
/** "One month" for a not-finished item (LIFE-3). */
export const NOT_FINISHED_BONUS_DAYS = 30;
export const LET_GO_RETENTION_DAYS = 30;
/** "90 days" on the canvas save sheet; the timer length is an open question. */
export const ITEM_TIMER_DAYS = 90;
/** Restoring an expired item: 7 days twice, or 2 weeks once (ADR 0018). */
export const EXPIRED_RESTORE_DAYS = [7, 14] as const;
export const EXPIRED_RESTORE_ALLOWANCE_DAYS = 14;
export type RestoreDays = (typeof EXPIRED_RESTORE_DAYS)[number];

export const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(iso: string, days: number) {
  return new Date(Date.parse(iso) + days * DAY_MS).toISOString();
}

/** Whole days until `iso`, rounded up, so an item expiring later today still shows 1. */
function daysUntil(iso: string, now: Date) {
  return Math.max(0, Math.ceil((Date.parse(iso) - now.getTime()) / DAY_MS));
}

export function daysLeft(item: Pick<Item, "expiresAt">, now: Date) {
  return daysUntil(item.expiresAt, now);
}

export function isExpiringSoon(item: Pick<Item, "expiresAt">, now: Date) {
  return daysLeft(item, now) <= EXPIRING_SOON_DAYS;
}

/** Days a let-go item has before it is deleted for good. */
export function daysUntilDeleted(
  item: { deletedAt?: string | undefined },
  now: Date,
) {
  if (!item.deletedAt) return LET_GO_RETENTION_DAYS;
  return daysUntil(addDays(item.deletedAt, LET_GO_RETENTION_DAYS), now);
}

/** The restore lengths an expired item still has. */
export function restoreOptions(
  item: Pick<Item, "restoreDaysUsed">,
): RestoreDays[] {
  return EXPIRED_RESTORE_DAYS.filter(
    (days) => item.restoreDaysUsed + days <= EXPIRED_RESTORE_ALLOWANCE_DAYS,
  );
}

/** Soonest expiry first; ties keep their existing order. */
export function byUrgency(items: Item[]) {
  return items.toSorted(
    (a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt),
  );
}

export function itemsIn(items: Item[], spaceId: string) {
  const inSpace = items.filter((item) => item.spaceId === spaceId);
  return {
    waiting: inSpace.filter((item) => item.status === "waiting"),
    inProgress: inSpace.filter((item) => item.status === "in-progress"),
  };
}

/** Waiting and in-progress items both take a slot (ADR 0016). */
export function slotsUsed(items: Item[], spaceIds: string[]) {
  const ids = new Set(spaceIds);
  return items.filter(
    (item) => ids.has(item.spaceId) && item.status !== "let-go",
  ).length;
}

/**
 * Personal spaces draw on one shared pool; a shared space has its own limit.
 * TODO(LIFE-5): shared spaces use PERSONAL_CAPACITY until their limit is decided.
 */
export function hasFreeSlot(items: Item[], spaces: Space[], spaceId: string) {
  const space = spaces.find((s) => s.id === spaceId);
  const pool = space?.shared
    ? [spaceId]
    : spaces.filter((s) => !s.shared).map((s) => s.id);
  return slotsUsed(items, pool) < PERSONAL_CAPACITY;
}
