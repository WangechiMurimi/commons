import { ITEM_KIND_LABEL } from "@/features/items/item-schema";
import type { Item } from "@/features/items/item-schema";
import type { Space } from "@/features/spaces/space-schema";

/** "Video · 12 min": the kind label the canvas puts before the source's own length. */
export const kindMeta = (item: Pick<Item, "kind" | "meta">) =>
  `${ITEM_KIND_LABEL[item.kind]} · ${item.meta}`;

/**
 * Who sees Rename: a space's owner, and anyone for what they added themselves.
 * `addedBy` names only other members, so an item without it is the viewer's own;
 * a space with no role is a personal one. The database enforces the rule. It can differ
 * for an item whose adder deleted their account: `addedBy` is empty then too, so a
 * member sees Rename and the database refuses, which the form announces.
 */
export const canRenameItem = (item: Pick<Item, "addedBy">, space: Space) =>
  space.role !== "member" || !item.addedBy;
