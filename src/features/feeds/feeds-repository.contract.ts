import { ZodError } from "zod";
import { DuplicateFeedError, FeedNotFoundError } from "./feeds-repository";
import type { FeedsRepository } from "./feeds-repository";

export type ContractSubject = {
  repository: FeedsRepository;
  /** Two spaces the caller belongs to. */
  spaceId: string;
  otherSpaceId: string;
};

const UNKNOWN_FEED_ID = "00000000-0000-0000-0000-00000000dead";

const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

// Every FeedsRepository implementation runs this suite (AGENTS.md, Testing).
export function describeFeedsRepositoryContract(
  name: string,
  setup: () => Promise<ContractSubject>,
) {
  describe(`${name} (FeedsRepository contract)`, () => {
    let subject: ContractSubject;
    let url: string;

    beforeEach(async () => {
      subject = await setup();
      // A fresh address per test, so repeated runs against a real database
      // don't collide with earlier feeds.
      url = `https://example.com/${crypto.randomUUID()}/feed.xml`;
    });

    it("adds a feed with no title yet, and lists it", async () => {
      const feed = await subject.repository.add({
        url,
        spaceId: subject.spaceId,
      });
      expect(feed).toMatchObject({
        url,
        spaceId: subject.spaceId,
        title: null,
      });
      expect(await subject.repository.list()).toContainEqual(feed);
    });

    it("lists the newest feed first", async () => {
      const first = await subject.repository.add({
        url: `${url}?a`,
        spaceId: subject.spaceId,
      });
      await pause();
      const second = await subject.repository.add({
        url: `${url}?b`,
        spaceId: subject.spaceId,
      });
      const ids = (await subject.repository.list()).map((feed) => feed.id);
      expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id));
    });

    it("rejects the same address in the same space", async () => {
      await subject.repository.add({ url, spaceId: subject.spaceId });
      const again = subject.repository.add({ url, spaceId: subject.spaceId });
      await expect(again).rejects.toBeInstanceOf(DuplicateFeedError);
      await expect(again).rejects.toMatchObject({ spaceId: subject.spaceId });
    });

    it("allows the same address in another space", async () => {
      await subject.repository.add({ url, spaceId: subject.spaceId });
      await expect(
        subject.repository.add({ url, spaceId: subject.otherSpaceId }),
      ).resolves.toMatchObject({ url, spaceId: subject.otherSpaceId });
    });

    it.each(["ftp://example.com/feed", "example.com/feed", ""])(
      "rejects %j as not a web address",
      async (bad) => {
        await expect(
          subject.repository.add({ url: bad, spaceId: subject.spaceId }),
        ).rejects.toBeInstanceOf(ZodError);
      },
    );

    it("removes a feed", async () => {
      const feed = await subject.repository.add({
        url,
        spaceId: subject.spaceId,
      });
      await subject.repository.remove(feed.id);
      const ids = (await subject.repository.list()).map((f) => f.id);
      expect(ids).not.toContain(feed.id);
    });

    it("lets the same address be added again after it is removed", async () => {
      const feed = await subject.repository.add({
        url,
        spaceId: subject.spaceId,
      });
      await subject.repository.remove(feed.id);
      await expect(
        subject.repository.add({ url, spaceId: subject.spaceId }),
      ).resolves.toMatchObject({ url });
    });

    it("rejects removing a feed that isn't there", async () => {
      await expect(
        subject.repository.remove(UNKNOWN_FEED_ID),
      ).rejects.toBeInstanceOf(FeedNotFoundError);
    });
  });
}
