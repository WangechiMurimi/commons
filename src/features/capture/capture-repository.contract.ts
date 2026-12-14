import { ZodError } from "zod";
import { SaveItemError } from "./capture-repository";
import type { CaptureRepository } from "./capture-repository";

export type ContractSubject = {
  repository: CaptureRepository;
  /** A space the caller belongs to, with at least one free slot. */
  spaceId: string;
};

const UNKNOWN_SPACE_ID = "00000000-0000-0000-0000-00000000dead";

// Every CaptureRepository implementation runs this suite (AGENTS.md, Testing).
export function describeCaptureRepositoryContract(
  name: string,
  setup: () => Promise<ContractSubject>,
) {
  describe(`${name} (CaptureRepository contract)`, () => {
    let subject: ContractSubject;
    // A fresh link per test, so repeated runs against a real database don't
    // collide with earlier saves.
    let link: string;

    beforeEach(async () => {
      subject = await setup();
      link = `https://example.com/contract/${crypto.randomUUID()}`;
    });

    it("saves a new link", async () => {
      const result = await subject.repository.saveItem({
        spaceId: subject.spaceId,
        url: link,
        note: "Saved by the contract suite",
      });
      expect(result.outcome).toBe("saved");
      expect(new Date(result.expiresAt).getTime()).toBeGreaterThan(Date.now());
    });

    it("reports a link already in the space, however it is written", async () => {
      const first = await subject.repository.saveItem({
        spaceId: subject.spaceId,
        url: link,
      });
      const again = await subject.repository.saveItem({
        spaceId: subject.spaceId,
        url: `${link.replace("https://", "http://www.")}/?utm_source=share#top`,
      });
      expect(again).toMatchObject({
        outcome: "already_saved",
        itemId: first.itemId,
      });
    });

    it("rejects a space the caller can't save to", async () => {
      const save = subject.repository.saveItem({
        spaceId: UNKNOWN_SPACE_ID,
        url: link,
      });
      await expect(save).rejects.toBeInstanceOf(SaveItemError);
      await expect(save).rejects.toMatchObject({ code: "space_not_found" });
    });

    // The Edge Function checks the link before asking the database about the
    // space, so a bad link is reported first.
    it("checks the link before the space", async () => {
      const save = subject.repository.saveItem({
        spaceId: UNKNOWN_SPACE_ID,
        url: "ftp://example.com/file",
      });
      await expect(save).rejects.toMatchObject({ code: "invalid_request" });
    });

    it("rejects invalid input before saving", async () => {
      await expect(
        subject.repository.saveItem({ spaceId: subject.spaceId, url: " " }),
      ).rejects.toBeInstanceOf(ZodError);
    });
  });
}
