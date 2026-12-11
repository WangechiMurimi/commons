import type { Item } from "@/features/items/item-schema";
import { itemsIn, slotsUsed } from "@/features/items/rules";
import type { Space } from "./space-schema";

export function spaceCounts(items: Item[], spaceId: string) {
  const { waiting, inProgress } = itemsIn(items, spaceId);
  return { waiting: waiting.length, inProgress: inProgress.length };
}

/** "6 waiting · 7 in progress", or just "4 waiting" when nothing is in progress. */
export function countLabel({
  waiting,
  inProgress,
}: ReturnType<typeof spaceCounts>) {
  return inProgress > 0
    ? `${waiting} waiting · ${inProgress} in progress`
    : `${waiting} waiting`;
}

export function personalSlotsUsed(items: Item[], spaces: Space[]) {
  return slotsUsed(
    items,
    spaces.filter((s) => !s.shared).map((s) => s.id),
  );
}
