import { ZodError } from "zod";
import type { NewItem } from "./item-schema";
import {
  DuplicateItemError,
  ItemActionError,
  ItemNotFoundError,
} from "./items-repository";
import type { ItemsRepository } from "./items-repository";
import {
  DAY_MS,
  ITEM_TIMER_DAYS,
  NOT_FINISHED_BONUS_DAYS,
  SWAP_BONUS_DAYS,
} from "./rules";

export type ItemsContractSubject = {
  repository: ItemsRepository;
  /** A space the caller can save into, with room for a few more items. */
  spaceId: string;
  /** An item the caller has a row for. */
  itemId: string;
  /** An item the caller can see but may not rename, such as another member's in a space they don't own. */
  notRenamableItemId?: string;
};

const UNKNOWN_ITEM_ID = "00000000-0000-0000-0000-00000000dead";
// A real database's clock and this one can differ by a little.
const CLOCK_SLACK_MS = 60_000;

const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / DAY_MS;

// Every ItemsRepository implementation runs this suite (AGENTS.md, Testing).
export function describeItemsRepositoryContract(
  name: string,
  setup: () => Promise<ItemsContractSubject>,
) {
  describe(`${name} (ItemsRepository contract)`, () => {
    let subject: ItemsContractSubject;
    let saved: string[];

    beforeEach(async () => {
      subject = await setup();
      saved = [];
    });

    // Release what each test saved, so repeated runs against a real database
    // don't fill the space.
    afterEach(async () => {
      const items = await subject.repository.list();
      for (const item of items) {
        if (saved.includes(item.id) && item.status !== "let-go") {
          await subject.repository.release(item.id);
        }
      }
    });

    /** Saves a link no earlier run has used. */
    async function saveFresh(extra: Partial<NewItem> = {}) {
      const item = await subject.repository.save({
        spaceId: subject.spaceId,
        url: `https://example.com/contract/${crypto.randomUUID()}`,
        title: "Contract item",
        source: "example.com",
        kind: "video",
        meta: "3 min",
        ...extra,
      });
      saved.push(item.id);
      return item;
    }

    async function listed(id: string) {
      return (await subject.repository.list()).find((i) => i.id === id);
    }

    describe("saving", () => {
      it("saves a waiting item with a fresh timer and lists it", async () => {
        const before = Date.now();
        const item = await saveFresh();
        const after = Date.now();

        expect(item).toMatchObject({
          spaceId: subject.spaceId,
          title: "Contract item",
          source: "example.com",
          kind: "video",
          meta: "3 min",
          status: "waiting",
          swapBonusUsed: false,
          notFinishedBonusUsed: false,
          restoreDaysUsed: 0,
        });
        const expires = Date.parse(item.expiresAt);
        expect(expires).toBeGreaterThanOrEqual(
          before + ITEM_TIMER_DAYS * DAY_MS - CLOCK_SLACK_MS,
        );
        expect(expires).toBeLessThanOrEqual(
          after + ITEM_TIMER_DAYS * DAY_MS + CLOCK_SLACK_MS,
        );
        expect(await listed(item.id)).toEqual(item);
      });

      it("refuses a link already waiting in the space", async () => {
        const item = await saveFresh();
        await expect(saveFresh({ url: item.url })).rejects.toBeInstanceOf(
          DuplicateItemError,
        );
      });

      it("rejects an invalid item before saving", async () => {
        await expect(saveFresh({ url: "not a link" })).rejects.toBeInstanceOf(
          ZodError,
        );
      });

      it("rejects a link that is not a web link", async () => {
        await expect(
          saveFresh({ url: "ftp://example.com/file" }),
        ).rejects.toBeInstanceOf(ZodError);
      });
    });

    describe("lifecycle", () => {
      it("releases an item to Let go", async () => {
        const item = await saveFresh();
        const released = await subject.repository.release(item.id);
        expect(released).toMatchObject({
          id: item.id,
          status: "let-go",
          letGoReason: "Released",
        });
        expect(released.deletedAt).toBeDefined();
        expect(await listed(item.id)).toEqual(released);
      });

      it("finishes an item to Let go, off the shelf", async () => {
        const item = await saveFresh();
        await subject.repository.markUnfinished(item.id, "Halfway");
        const finished = await subject.repository.finish(item.id);
        expect(finished).toMatchObject({
          status: "let-go",
          letGoReason: "Finished",
        });
        expect(finished.stop).toBeUndefined();
      });

      it("shelves an item with its stop and adds the month once", async () => {
        const item = await saveFresh();
        const shelved = await subject.repository.markUnfinished(
          item.id,
          " At 2:10 ",
        );
        expect(shelved).toMatchObject({
          status: "in-progress",
          stop: "At 2:10",
          notFinishedBonusUsed: true,
        });
        expect(daysBetween(item.expiresAt, shelved.expiresAt)).toBe(
          NOT_FINISHED_BONUS_DAYS,
        );

        const again = await subject.repository.markUnfinished(item.id, "");
        expect(again.stop).toBe("Partway through");
        expect(again.expiresAt).toBe(shelved.expiresAt);
      });

      it("sets an item back into the deck with the swap bonus once", async () => {
        const item = await saveFresh();
        const shelved = await subject.repository.markUnfinished(item.id, "");
        const back = await subject.repository.setBack(item.id);
        expect(back).toMatchObject({ status: "waiting", swapBonusUsed: true });
        expect(back.stop).toBeUndefined();
        expect(daysBetween(shelved.expiresAt, back.expiresAt)).toBe(
          SWAP_BONUS_DAYS,
        );

        await subject.repository.markUnfinished(item.id, "");
        const backAgain = await subject.repository.setBack(item.id);
        expect(backAgain.expiresAt).toBe(back.expiresAt);
      });

      it("restores a released item with its timer unchanged", async () => {
        const item = await saveFresh();
        await subject.repository.release(item.id);
        const restored = await subject.repository.restore(item.id);
        expect(restored).toMatchObject({
          status: "waiting",
          expiresAt: item.expiresAt,
        });
        expect(restored.letGoReason).toBeUndefined();
        expect(restored.deletedAt).toBeUndefined();
      });

      it("lists the most recently changed item first", async () => {
        const first = await saveFresh();
        await saveFresh();
        await subject.repository.release(first.id);
        const [top] = await subject.repository.list();
        expect(top?.id).toBe(first.id);
      });

      it.each([
        ["release", (id: string) => subject.repository.release(id)],
        ["finish", (id: string) => subject.repository.finish(id)],
        [
          "markUnfinished",
          (id: string) => subject.repository.markUnfinished(id, ""),
        ],
        ["setBack", (id: string) => subject.repository.setBack(id)],
        ["restore", (id: string) => subject.repository.restore(id)],
        ["rename", (id: string) => subject.repository.rename(id, "Renamed")],
      ])("%s treats an unknown item as not found", async (_, act) => {
        await expect(act(UNKNOWN_ITEM_ID)).rejects.toBeInstanceOf(
          ItemNotFoundError,
        );
      });
    });

    describe("renaming", () => {
      it("renames an item, trimmed, keeping its timer and status", async () => {
        const item = await saveFresh();
        const renamed = await subject.repository.rename(item.id, "  New name ");
        expect(renamed).toMatchObject({
          id: item.id,
          title: "New name",
          status: "waiting",
          expiresAt: item.expiresAt,
        });
        expect((await listed(item.id))?.title).toBe("New name");
      });

      it("keeps the item's place in the list", async () => {
        const first = await saveFresh();
        const second = await saveFresh();
        await subject.repository.rename(first.id, "Renamed");
        const [top] = await subject.repository.list();
        expect(top?.id).toBe(second.id);
      });

      it.each(["   ", "a".repeat(501)])(
        "rejects the title %j before renaming",
        async (title) => {
          const item = await saveFresh();
          await expect(
            subject.repository.rename(item.id, title),
          ).rejects.toBeInstanceOf(ZodError);
          expect((await listed(item.id))?.title).toBe("Contract item");
        },
      );

      it("refuses an item the caller may not rename, and leaves its title", async ({
        skip,
      }) => {
        const id = subject.notRenamableItemId;
        if (!id) return skip();
        const before = await listed(id);
        const error = await subject.repository
          .rename(id, "Not mine")
          .catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ItemActionError);
        expect(error).toMatchObject({ code: "rename_not_allowed" });
        expect((await listed(id))?.title).toBe(before?.title);
      });

      it("refuses an item in Let go as not found", async () => {
        const item = await saveFresh();
        await subject.repository.release(item.id);
        await expect(
          subject.repository.rename(item.id, "Too late"),
        ).rejects.toBeInstanceOf(ItemNotFoundError);
      });
    });
  });
}
