import { useEffect, useRef, useState } from "react";
import { useSession } from "@/features/auth/use-session";
import { useItems } from "@/features/items/use-items";
import type { Space } from "@/features/spaces/space-schema";
import { SpacePeople } from "./SpacePeople";
import { useMarkOpened } from "./use-sharing";

/** What a shared space adds to its page: who is in it, and what is new since the last visit. */
export function SharedSpaceBar({ space }: { space: Space }) {
  if (!space.shared) return null;
  return <SharedBar space={space} />;
}

function SharedBar({ space }: { space: Space }) {
  const { session } = useSession();
  const items = useItems().data;
  const markOpened = useMarkOpened(space.id);
  // undefined until the visit is recorded; null when there was no earlier visit.
  const [previous, setPrevious] = useState<string | null | undefined>();
  // One call per visit, even when effects run twice in development.
  const recorded = useRef(false);

  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    markOpened.mutate(undefined, {
      onSuccess: ({ previousOpenedAt }) => setPrevious(previousOpenedAt),
    });
  }, [markOpened]);

  const newCount =
    previous === undefined || !session
      ? 0
      : (items ?? []).filter(
          (item) =>
            item.spaceId === space.id &&
            item.addedBy !== undefined &&
            item.addedBy.userId !== session.userId &&
            item.addedAt !== undefined &&
            (previous === null || item.addedAt > previous),
        ).length;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {newCount > 0 && (
        <p className="text-muted-foreground text-sm">
          {newCount} new since you last opened
        </p>
      )}
      <SpacePeople space={space} />
    </div>
  );
}
