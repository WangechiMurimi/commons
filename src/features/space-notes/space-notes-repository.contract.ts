import { ZodError } from "zod";
import { SPACE_NOTE_MAX } from "./space-note-schema";
import type { SpaceNotesRepository } from "./space-notes-repository";

const SPACE_A = "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f";
const SPACE_B = "8b7e1f2a-3c4d-4e5f-9a0b-1c2d3e4f5a6b";

export function describeSpaceNotesRepositoryContract(
  name: string,
  makeRepository: (opts: { now: () => Date }) => SpaceNotesRepository,
) {
  describe(`${name} (space notes contract)`, () => {
    const now = new Date("2026-12-11T09:00:00.000Z");
    const make = () => makeRepository({ now: () => now });

    it("returns null for a space with no note yet", async () => {
      expect(await make().get(SPACE_A)).toBeNull();
    });

    it("saves a note with the time it was saved", async () => {
      const repo = make();
      const saved = await repo.save(SPACE_A, "First thought");
      expect(saved).toEqual({
        spaceId: SPACE_A,
        body: "First thought",
        updatedAt: now.toISOString(),
        version: 1,
      });
      expect(await repo.get(SPACE_A)).toEqual(saved);
    });

    it("replaces the note on a later save", async () => {
      const repo = make();
      await repo.save(SPACE_A, "Draft");
      await repo.save(SPACE_A, "Draft, revised");
      expect((await repo.get(SPACE_A))?.body).toBe("Draft, revised");
    });

    it("raises the version by one on every save and append, so replies can be put in order", async () => {
      const repo = make();
      const entry = { text: "Why", title: "T", url: "https://example.com/a" };
      expect((await repo.save(SPACE_A, "One")).version).toBe(1);
      expect((await repo.save(SPACE_A, "Two")).version).toBe(2);
      expect((await repo.append(SPACE_A, entry)).version).toBe(3);
      expect((await repo.get(SPACE_A))?.version).toBe(3);
      expect((await repo.save(SPACE_B, "Other")).version).toBe(1);
    });

    it("keeps each space's note separate", async () => {
      const repo = make();
      await repo.save(SPACE_A, "About A");
      expect(await repo.get(SPACE_B)).toBeNull();
    });

    it("rejects a note that is too long and keeps the old one", async () => {
      const repo = make();
      await repo.save(SPACE_A, "Kept");
      await expect(
        repo.save(SPACE_A, "a".repeat(100_001)),
      ).rejects.toBeInstanceOf(ZodError);
      expect((await repo.get(SPACE_A))?.body).toBe("Kept");
    });

    it("removes a space's note", async () => {
      const repo = make();
      await repo.save(SPACE_A, "Gone soon");
      await repo.remove(SPACE_A);
      expect(await repo.get(SPACE_A)).toBeNull();
    });

    describe("append", () => {
      const entry = {
        text: "Revisit the idea of intentional design.",
        title: "The art of slowing down",
        url: "https://example.com/a",
      };
      const header = 'From "The art of slowing down" · https://example.com/a';

      it("starts the note with the entry when there is none", async () => {
        const repo = make();
        const saved = await repo.append(SPACE_A, entry);
        expect(saved).toEqual({
          spaceId: SPACE_A,
          body: `${header}\n${entry.text}`,
          updatedAt: now.toISOString(),
          version: 1,
        });
        expect(await repo.get(SPACE_A)).toEqual(saved);
      });

      it("names the writer in the header when the entry has an author", async () => {
        const repo = make();
        const saved = await repo.append(SPACE_A, {
          ...entry,
          author: "Wangechi",
        });
        expect(saved.body).toBe(`${header} · Wangechi\n${entry.text}`);
      });

      it("keeps a writer's quote or line break from reshaping the header", async () => {
        const repo = make();
        const saved = await repo.append(SPACE_A, {
          ...entry,
          author: 'Wan\n"gechi"',
        });
        expect(saved.body).toBe(
          `${header} · Wan \u201Dgechi\u201D\n${entry.text}`,
        );
      });

      it("adds the entry after what is already written, after a blank line", async () => {
        const repo = make();
        await repo.save(SPACE_A, "My own thoughts.");
        const saved = await repo.append(SPACE_A, entry);
        expect(saved.body).toBe(`My own thoughts.\n\n${header}\n${entry.text}`);
      });

      it("adds entries in the order they were made", async () => {
        const repo = make();
        await repo.append(SPACE_A, entry);
        const saved = await repo.append(SPACE_A, {
          text: "Second",
          title: "Other",
          url: "https://example.com/b",
        });
        expect(saved.body).toBe(
          `${header}\n${entry.text}\n\nFrom "Other" · https://example.com/b\nSecond`,
        );
      });

      it("trims the text", async () => {
        const saved = await make().append(SPACE_A, {
          ...entry,
          text: `  ${entry.text}\n\n`,
        });
        expect(saved.body).toBe(`${header}\n${entry.text}`);
      });

      it("leaves other spaces alone", async () => {
        const repo = make();
        await repo.append(SPACE_A, entry);
        expect(await repo.get(SPACE_B)).toBeNull();
      });

      it("rejects a blank entry and keeps the note", async () => {
        const repo = make();
        await repo.save(SPACE_A, "Kept");
        await expect(
          repo.append(SPACE_A, { ...entry, text: "  \n" }),
        ).rejects.toBeInstanceOf(ZodError);
        expect((await repo.get(SPACE_A))?.body).toBe("Kept");
      });

      it("rejects an entry that would take the note past its limit, and keeps the note", async () => {
        const repo = make();
        const nearlyFull = "a".repeat(SPACE_NOTE_MAX - 10);
        await repo.save(SPACE_A, nearlyFull);
        await expect(repo.append(SPACE_A, entry)).rejects.toBeInstanceOf(
          ZodError,
        );
        expect((await repo.get(SPACE_A))?.body).toBe(nearlyFull);
      });
    });
  });
}
