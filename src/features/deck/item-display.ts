import { ITEM_KIND_LABEL } from "@/features/items/item-schema";
import type { Item } from "@/features/items/item-schema";

/** "Video · 12 min": the kind label the canvas puts before the source's own length. */
export const kindMeta = (item: Pick<Item, "kind" | "meta">) =>
  `${ITEM_KIND_LABEL[item.kind]} · ${item.meta}`;
