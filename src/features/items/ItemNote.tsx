import { useId } from "react";

/** The member's note on the front of an item's card (SPC-4). */
export function ItemNote({ note }: { note: string | null }) {
  const labelId = useId();
  if (!note) return null;

  return (
    <div
      role="note"
      aria-labelledby={labelId}
      className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm"
    >
      <p
        id={labelId}
        className="text-xs tracking-wider text-muted-foreground uppercase"
      >
        My note
      </p>
      <p className="break-words whitespace-pre-wrap">{note}</p>
    </div>
  );
}
