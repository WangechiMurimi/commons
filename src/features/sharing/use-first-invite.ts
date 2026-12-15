import {
  useAppendSpaceNote,
  useSaveSpaceNote,
} from "@/features/space-notes/use-space-note";
import { SPACE_COLOURS } from "@/features/spaces/space-schema";
import type { Space } from "@/features/spaces/space-schema";
import { useCreateSpace, useDeleteSpace } from "@/features/spaces/use-spaces";
import { useCreateInvite } from "./use-sharing";

export const NEW_SPACE = "new";

/** Where a shared space's note goes: a personal space's id, or NEW_SPACE for "Notes from <space>". */
export type NoteTarget = string;

export const notesSpaceName = (spaceName: string) =>
  `Notes from ${spaceName}`.slice(0, 60).trim();

/**
 * The move stopped. `copy`: nothing changed. `clear`: the note was copied into
 * `targetName` but is still in the shared space, so the text now exists twice.
 * `invite`: the note moved and was cleared; only the link failed.
 */
export class NoteMoveError extends Error {
  readonly stage: "copy" | "clear" | "invite";
  readonly targetName: string;

  constructor(stage: "copy" | "clear" | "invite", targetName: string) {
    super(
      {
        copy: "The note wasn't copied.",
        clear: "The note wasn't cleared.",
        invite: "The link wasn't made.",
      }[stage],
    );
    this.name = "NoteMoveError";
    this.stage = stage;
    this.targetName = targetName;
  }
}

/**
 * Moves a shared space's note into a personal space, then makes the first invite link
 * (ADR 0019). The order matters: copy, clear, and only then the link, so a link never
 * exists while the note is still readable by whoever follows it. Any failure makes no link.
 */
export function useMoveNoteThenInvite(space: { id: string; name: string }) {
  const append = useAppendSpaceNote();
  const clear = useSaveSpaceNote(space.id);
  const createSpace = useCreateSpace();
  const removeSpace = useDeleteSpace();
  const createInvite = useCreateInvite();

  /**
   * `note` is the shared note as it was read: its body is what gets copied, and its version
   * guards the clear. If anything reached the note after that read, the clear is refused and
   * the move stops at "clear", so nothing that wasn't copied is wiped.
   */
  return async function move(
    note: { body: string; version: number },
    target: NoteTarget,
    personal: Space[],
  ) {
    let targetId = target;
    let targetName = personal.find((s) => s.id === target)?.name ?? "";
    let made = false;
    try {
      if (target === NEW_SPACE) {
        const used = new Set(personal.map((s) => s.colour));
        const created = await createSpace.mutateAsync({
          name: notesSpaceName(space.name),
          colour: SPACE_COLOURS.find((c) => !used.has(c)) ?? "sage",
        });
        targetId = created.id;
        targetName = created.name;
        made = true;
      }
      await append.mutateAsync({
        spaceId: targetId,
        entry: {
          text: note.body,
          title: space.name,
          url: `${window.location.origin}/s/${space.id}`,
        },
      });
    } catch {
      // A space made only for this note shouldn't be left empty behind a failed move.
      if (made) await removeSpace.mutateAsync(targetId).catch(() => {});
      throw new NoteMoveError("copy", targetName);
    }
    try {
      await clear.mutateAsync({ body: "", expectedVersion: note.version });
    } catch {
      throw new NoteMoveError("clear", targetName);
    }
    try {
      return await createInvite.mutateAsync(space.id);
    } catch {
      throw new NoteMoveError("invite", targetName);
    }
  };
}
