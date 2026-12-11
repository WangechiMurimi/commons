import type { Item } from "./item-schema";

// Sample values from the design canvas; the real numbers are open PRD questions
// (docs/design-prd-backlog.md), so they live here in one place.
export const PERSONAL_CAPACITY = 30;
export const SHELF_SIZE = 8;
export const EXPIRING_SOON_DAYS = 7;
export const SWAP_BONUS_DAYS = 15;
export const LET_GO_RETENTION_DAYS = 30;
/** "90 days" on the canvas save sheet; the timer length is an open question. */
export const ITEM_TIMER_DAYS = 90;

export function isExpiringSoon(item: Pick<Item, "daysLeft">) {
  return item.daysLeft <= EXPIRING_SOON_DAYS;
}

/** Fewest days left first; ties keep their existing order. */
export function byUrgency(items: Item[]) {
  return items.toSorted((a, b) => a.daysLeft - b.daysLeft);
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
