import { ZodError } from "zod";
import { ItemNoteError } from "./items-repository";
import type { ItemNotesRepository } from "./items-repository";

export type ItemsContractSubject = {
  repository: ItemNotesRepository;
  /** An item the caller has a row for. */
  itemId: string;
  /** An item only another member has a row for. */
  othersItemId: string;
};

const UNKNOWN_ITEM_ID = "00000000-0000-0000-0000-00000000dead";

// Every ItemsRepository implementation runs this suite (AGENTS.md, Testing).
export function describeItemsRepositoryContract(
  name: string,
  setup: () => Promise<ItemsContractSubject>,
) {
  describe(`${name} (ItemsRepository contract)`, () => {
    let subject: ItemsContractSubject;
    // A fresh note per test, so runs against a real database can't pass on
    // a value an earlier run left behind.
    let note: string;

    beforeEach(async () => {
      subject = await setup();
      note = `Contract note ${crypto.randomUUID()}`;
    });

    it("adds a note, trimmed", async () => {
      await expect(
        subject.repository.updateNote({
          itemId: subject.itemId,
          note: `  ${note}  `,
        }),
      ).resolves.toEqual({ itemId: subject.itemId, note });
    });

    it("replaces an existing note", async () => {
      await subject.repository.updateNote({ itemId: subject.itemId, note });
      await expect(
        subject.repository.updateNote({
          itemId: subject.itemId,
          note: `${note} (edited)`,
        }),
      ).resolves.toMatchObject({ note: `${note} (edited)` });
    });

    it("removes the note when it is blank", async () => {
      await subject.repository.updateNote({ itemId: subject.itemId, note });
      await expect(
        subject.repository.updateNote({ itemId: subject.itemId, note: "  " }),
      ).resolves.toEqual({ itemId: subject.itemId, note: null });
    });

    it("rejects a note over 2,000 characters", async () => {
      await expect(
        subject.repository.updateNote({
          itemId: subject.itemId,
          note: "a".repeat(2001),
        }),
      ).rejects.toBeInstanceOf(ZodError);
    });

    it.each([
      ["an unknown item", () => UNKNOWN_ITEM_ID],
      ["another member's item", () => subject.othersItemId],
    ])("treats %s as not found", async (_, itemId) => {
      const update = subject.repository.updateNote({ itemId: itemId(), note });
      await expect(update).rejects.toBeInstanceOf(ItemNoteError);
      await expect(update).rejects.toMatchObject({ code: "item_not_found" });
    });
  });
}
