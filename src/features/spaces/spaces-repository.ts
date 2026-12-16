import { NewSpaceSchema, SpaceNameSchema } from "./space-schema";
import type { NewSpace, Space } from "./space-schema";

export class SpaceNotFoundError extends Error {
  constructor(id: string) {
    super(`No space with id ${id}`);
    this.name = "SpaceNotFoundError";
  }
}

/** A failure the server reported; `message` is safe to show the user. */
export class SpacesServerError extends Error {
  constructor() {
    super("Couldn't reach your spaces. Try again.");
    this.name = "SpacesServerError";
  }
}

export interface SpacesRepository {
  /** Oldest first. */
  list(): Promise<Space[]>;
  /** Validates with NewSpaceSchema; throws ZodError on invalid input. */
  create(input: NewSpace): Promise<Space>;
  /** Throws ZodError on an invalid name, SpaceNotFoundError on an unknown id. */
  rename(id: string, name: string): Promise<Space>;
  /**
   * Throws SpaceNotFoundError on an unknown id. The Supabase implementation must call
   * delete_space() so the server sets the deletion time (#85); a client-written
   * deleted_at could backdate permanent deletion of members' items.
   */
  remove(id: string): Promise<void>;
}

export function createInMemorySpacesRepository(
  opts: { seed?: Space[]; now?: () => Date } = {},
): SpacesRepository {
  const now = opts.now ?? (() => new Date());
  // Insertion order is creation order, so ties in createdAt can't reorder the list.
  let spaces: Space[] = [...(opts.seed ?? [])];

  function find(id: string) {
    const index = spaces.findIndex((s) => s.id === id);
    const space = spaces[index];
    if (!space) throw new SpaceNotFoundError(id);
    return { index, space };
  }

  return {
    async list() {
      return [...spaces];
    },
    async create(input) {
      const { name, colour, kind } = NewSpaceSchema.parse(input);
      const space: Space = {
        id: crypto.randomUUID(),
        name,
        colour,
        createdAt: now().toISOString(),
        ...(kind === "shared" && { shared: true, role: "owner" }),
      };
      spaces.push(space);
      return space;
    },
    async rename(id, name) {
      const parsed = SpaceNameSchema.parse(name);
      const { index, space } = find(id);
      const renamed: Space = { ...space, name: parsed };
      spaces = spaces.with(index, renamed);
      return renamed;
    },
    async remove(id) {
      find(id);
      spaces = spaces.filter((s) => s.id !== id);
    },
  };
}
