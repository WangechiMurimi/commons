import { ZodError } from "zod";
import { SPACE_NOTE_MAX } from "./space-note-schema";
import { SpaceNoteConflictError } from "./space-notes-repository";
import type { SpaceNotesRepository } from "./space-notes-repository";

export type SpaceNotesContractSubject = {
  repository: SpaceNotesRepository;
  /** Two spaces the caller can write in. Their notes may already hold text. */
  spaceA: string;
  spaceB: string;
  cleanup?: () => Promise<void>;
};

const isTimestamp = (value: string) => !Number.isNaN(Date.parse(value));

// Every SpaceNotesRepository implementation runs this suite (AGENTS.md, Testing).
export function describeSpaceNotesRepositoryContract(
  name: string,
  setup: () => Promise<SpaceNotesContractSubject>,
) {
  describe(`${name} (space notes contract)`, () => {
    let repo: SpaceNotesRepository;
    let A: string;
    let B: string;
    let cleanup: (() => Promise<void>) | undefined;

    beforeEach(async () => {
      ({ repository: repo, spaceA: A, spaceB: B, cleanup } = await setup());
    });

    afterEach(async () => {
      await cleanup?.();
    });

    /** Empties a note through the repository and returns its version, so a test starts from a blank note. */
    async function blank(spaceId: string) {
      const version = (await repo.get(spaceId))?.version ?? 0;
      return (await repo.save(spaceId, "", version)).version;
    }

    it("saves a note and reads it back", async () => {
      const v = await blank(A);
      const saved = await repo.save(A, "First thought", v);
      expect(saved).toMatchObject({
        spaceId: A,
        body: "First thought",
        version: v + 1,
      });
      expect(isTimestamp(saved.updatedAt)).toBe(true);
      expect(await repo.get(A)).toEqual(saved);
    });

    it("replaces the note on a later save", async () => {
      const v = await blank(A);
      await repo.save(A, "Draft", v);
      await repo.save(A, "Draft, revised", v + 1);
      expect((await repo.get(A))?.body).toBe("Draft, revised");
    });

    it("raises the version by one on every save and append, so replies can be put in order", async () => {
      const v = await blank(A);
      const entry = { text: "Why", title: "T", url: "https://example.com/a" };
      expect((await repo.save(A, "One", v)).version).toBe(v + 1);
      expect((await repo.save(A, "Two", v + 1)).version).toBe(v + 2);
      expect((await repo.append(A, entry)).version).toBe(v + 3);
      expect((await repo.get(A))?.version).toBe(v + 3);
    });

    it("keeps each space's note separate", async () => {
      const v = await blank(A);
      await blank(B);
      await repo.save(A, "About A", v);
      expect((await repo.get(B))?.body).toBe("");
    });

    it("rejects a note that is too long and keeps the old one", async () => {
      const v = await blank(A);
      await repo.save(A, "Kept", v);
      await expect(
        repo.save(A, "a".repeat(SPACE_NOTE_MAX + 1), v + 1),
      ).rejects.toBeInstanceOf(ZodError);
      expect((await repo.get(A))?.body).toBe("Kept");
    });

    describe("a save from a version that is no longer current (#141)", () => {
      it("is refused after another save, and the note stays as it was", async () => {
        const v = await blank(A);
        await repo.save(A, "Theirs", v);
        await expect(repo.save(A, "Mine", v)).rejects.toBeInstanceOf(
          SpaceNoteConflictError,
        );
        expect(await repo.get(A)).toMatchObject({
          body: "Theirs",
          version: v + 1,
        });
      });

      it("is refused after an entry was appended, so the entry isn't lost", async () => {
        const v = await blank(A);
        const appended = await repo.append(A, {
          text: "Keep me",
          title: "Card",
          url: "https://example.com/card",
        });
        await expect(repo.save(A, "Typed before it", v)).rejects.toBeInstanceOf(
          SpaceNoteConflictError,
        );
        expect(await repo.get(A)).toEqual(appended);
      });
    });

    describe("append", () => {
      const entry = {
        text: "Revisit the idea of intentional design.",
        title: "The art of slowing down",
        url: "https://example.com/a",
      };
      const header = 'From "The art of slowing down" · https://example.com/a';

      it("starts the note with the entry when it is empty", async () => {
        const v = await blank(A);
        const saved = await repo.append(A, entry);
        expect(saved).toMatchObject({
          spaceId: A,
          body: `${header}\n${entry.text}`,
          version: v + 1,
        });
        expect(await repo.get(A)).toEqual(saved);
      });

      it("names the writer in the header when the entry has an author", async () => {
        await blank(A);
        const saved = await repo.append(A, {
          ...entry,
          author: "Wangechi",
        });
        expect(saved.body).toBe(`${header} · Wangechi\n${entry.text}`);
      });

      it("keeps a writer's quote or line break from reshaping the header", async () => {
        await blank(A);
        const saved = await repo.append(A, {
          ...entry,
          author: 'Wan\n"gechi"',
        });
        expect(saved.body).toBe(
          `${header} · Wan \u201Dgechi\u201D\n${entry.text}`,
        );
      });

      it("adds the entry after what is already written, after a blank line", async () => {
        const v = await blank(A);
        await repo.save(A, "My own thoughts.", v);
        const saved = await repo.append(A, entry);
        expect(saved.body).toBe(`My own thoughts.\n\n${header}\n${entry.text}`);
      });

      it("adds entries in the order they were made", async () => {
        await blank(A);
        await repo.append(A, entry);
        const saved = await repo.append(A, {
          text: "Second",
          title: "Other",
          url: "https://example.com/b",
        });
        expect(saved.body).toBe(
          `${header}\n${entry.text}\n\nFrom "Other" · https://example.com/b\nSecond`,
        );
      });

      it("trims the text", async () => {
        await blank(A);
        const saved = await repo.append(A, {
          ...entry,
          text: `  ${entry.text}\n\n`,
        });
        expect(saved.body).toBe(`${header}\n${entry.text}`);
      });

      it("leaves other spaces alone", async () => {
        await blank(A);
        await blank(B);
        await repo.append(A, entry);
        expect((await repo.get(B))?.body).toBe("");
      });

      it("rejects a blank entry and keeps the note", async () => {
        const v = await blank(A);
        await repo.save(A, "Kept", v);
        await expect(
          repo.append(A, { ...entry, text: "  \n" }),
        ).rejects.toBeInstanceOf(ZodError);
        expect((await repo.get(A))?.body).toBe("Kept");
      });

      it("rejects an entry that would take the note past its limit, and keeps the note", async () => {
        const v = await blank(A);
        const nearlyFull = "a".repeat(SPACE_NOTE_MAX - 10);
        await repo.save(A, nearlyFull, v);
        await expect(repo.append(A, entry)).rejects.toBeInstanceOf(ZodError);
        expect((await repo.get(A))?.body).toBe(nearlyFull);
      });
    });
  });
}
