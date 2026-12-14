import type { Item } from "@/features/items/item-schema";

/**
 * Items other members added to a space since the viewer's previous visit
 * (null: no earlier visit). Released and finished items don't count: the viewer
 * can't act on them any more. Timestamps are compared as instants, because
 * Postgres writes "+00:00" where JavaScript writes "Z".
 */
export function countNewSince(
  items: Item[],
  spaceId: string,
  viewerId: string,
  previousOpenedAt: string | null,
) {
  const since = previousOpenedAt === null ? null : Date.parse(previousOpenedAt);
  return items.filter(
    (item) =>
      item.spaceId === spaceId &&
      item.status !== "let-go" &&
      item.addedBy !== undefined &&
      item.addedBy.userId !== viewerId &&
      item.addedAt !== undefined &&
      (since === null || Date.parse(item.addedAt) > since),
  ).length;
}
