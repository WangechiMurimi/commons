import { ZodError } from "zod";
import { SpaceNotFoundError } from "./spaces-repository";
import type { SpacesRepository } from "./spaces-repository";

/**
 * One suite for every SpacesRepository implementation. The factory may sign in
 * first, so it can be async; each test needs a repository with no spaces yet.
 */
export function describeSpacesRepositoryContract(
  name: string,
  makeRepository: () => SpacesRepository | Promise<SpacesRepository>,
) {
  describe(`${name} SpacesRepository contract`, () => {
    let repo: SpacesRepository;
    beforeEach(async () => {
      repo = await makeRepository();
    });

    it("lists nothing on a new repository", async () => {
      expect(await repo.list()).toEqual([]);
    });

    it("creates a space with a trimmed name and its colour", async () => {
      const space = await repo.create({ name: "  Design ", colour: "sage" });
      expect(space).toMatchObject({ name: "Design", colour: "sage" });
      expect(await repo.list()).toEqual([space]);
    });

    it("creates a personal space unless asked for a shared one", async () => {
      const space = await repo.create({ name: "Design", colour: "sage" });
      expect(space.shared).toBeFalsy();
    });

    it("creates a shared space owned by the creator", async () => {
      const space = await repo.create({
        name: "Furniture",
        colour: "mist",
        kind: "shared",
      });
      expect(space).toMatchObject({
        name: "Furniture",
        shared: true,
        role: "owner",
      });
      expect(await repo.list()).toEqual([space]);
    });

    it("rejects a kind that is neither personal nor shared", async () => {
      await expect(
        repo.create({
          name: "Design",
          colour: "sage",
          kind: "public",
        } as never),
      ).rejects.toBeInstanceOf(ZodError);
    });

    it("lists spaces oldest first", async () => {
      await repo.create({ name: "Design", colour: "sage" });
      await repo.create({ name: "Little joys", colour: "heather" });
      expect((await repo.list()).map((s) => s.name)).toEqual([
        "Design",
        "Little joys",
      ]);
    });

    it("rejects an invalid space and saves nothing", async () => {
      await expect(
        repo.create({ name: " ", colour: "sage" }),
      ).rejects.toBeInstanceOf(ZodError);
      expect(await repo.list()).toEqual([]);
    });

    it("renames a space and keeps its colour", async () => {
      const space = await repo.create({ name: "Design", colour: "mist" });
      const renamed = await repo.rename(space.id, " Visual design ");
      expect(renamed).toMatchObject({
        id: space.id,
        name: "Visual design",
        colour: "mist",
      });
      expect(await repo.list()).toEqual([renamed]);
    });

    it("rejects an invalid new name and keeps the old one", async () => {
      const space = await repo.create({ name: "Design", colour: "sage" });
      await expect(repo.rename(space.id, "")).rejects.toBeInstanceOf(ZodError);
      expect((await repo.list())[0]?.name).toBe("Design");
    });

    it("throws SpaceNotFoundError when renaming a missing space", async () => {
      await expect(
        repo.rename("00000000-0000-4000-8000-000000000000", "Design"),
      ).rejects.toBeInstanceOf(SpaceNotFoundError);
    });

    it("deletes only the given space", async () => {
      const design = await repo.create({ name: "Design", colour: "sage" });
      const joys = await repo.create({ name: "Little joys", colour: "straw" });
      await repo.remove(design.id);
      expect(await repo.list()).toEqual([joys]);
    });

    it("throws SpaceNotFoundError when deleting a missing space", async () => {
      await expect(
        repo.remove("00000000-0000-4000-8000-000000000000"),
      ).rejects.toBeInstanceOf(SpaceNotFoundError);
    });
  });
}
