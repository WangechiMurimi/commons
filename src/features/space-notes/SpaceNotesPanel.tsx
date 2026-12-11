import type { Item } from "@/features/items/item-schema";
import type { Space } from "@/features/spaces/space-schema";

export type SpaceNotesPanelProps = {
  space: Space;
  /** This space's in-progress items, newest first. */
  shelf: Item[];
  /** True while a card is waiting to open and the shelf is full: the shelf asks which item to set back. */
  swapping: boolean;
  onResume: (itemId: string) => void;
  onSetBack: (itemId: string) => void;
  onCancelSwap: () => void;
};

// TODO(#92): replaced by the Main.dc.html "Space notes and in progress" panel.
export function SpaceNotesPanel({ space }: SpaceNotesPanelProps) {
  return (
    <aside aria-label="Space notes and in progress">
      <h2>Space notes</h2>
      <p className="sr-only">{space.name}</p>
    </aside>
  );
}
