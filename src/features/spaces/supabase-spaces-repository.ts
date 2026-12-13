import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  NewSpaceSchema,
  SpaceColourSchema,
  SpaceNameSchema,
} from "./space-schema";
import type { Space } from "./space-schema";
import { SpaceNotFoundError, SpacesServerError } from "./spaces-repository";
import type { SpacesRepository } from "./spaces-repository";

// guid, not uuid: seeded and test ids don't carry an RFC version digit.
const IdSchema = z.guid();

const SPACE_COLUMNS = "id, name, kind, colour, created_at";

/** A spaces row as the database returns it (ADR 0015, ADR 0017). */
const SpaceRowSchema = z.object({
  id: IdSchema,
  name: z.string(),
  kind: z.enum(["personal", "shared"]),
  colour: SpaceColourSchema,
  // Postgres returns timestamptz with an offset, such as +00:00.
  created_at: z.iso.datetime({ offset: true }),
});

const MemberRoleSchema = z.enum(["owner", "member"]);

const ListedRowSchema = SpaceRowSchema.extend({
  // Filtered to the caller's own membership, so exactly one.
  space_members: z.tuple([z.object({ role: MemberRoleSchema })]),
});

type SpaceRow = z.infer<typeof SpaceRowSchema>;

function toSpace(row: SpaceRow, role: Space["role"]): Space {
  return {
    id: row.id,
    name: row.name,
    colour: row.colour,
    createdAt: new Date(row.created_at).toISOString(),
    shared: row.kind === "shared",
    role,
  };
}

function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new SpacesServerError();
  return result.data;
}

export function createSupabaseSpacesRepository(
  client: SupabaseClient,
): SpacesRepository {
  async function signedInUserId() {
    const { data, error } = await client.auth.getSession();
    const userId = data.session?.user.id;
    if (error || !userId) throw new SpacesServerError();
    return userId;
  }

  return {
    async list() {
      const userId = await signedInUserId();
      // RLS shows co-members' rows too, so keep only the caller's membership.
      const { data, error } = await client
        .from("spaces")
        .select(`${SPACE_COLUMNS}, space_members!inner(role)`)
        .eq("space_members.user_id", userId)
        .is("deleted_at", null)
        .order("created_at")
        .order("id");
      if (error) throw new SpacesServerError();
      return parse(z.array(ListedRowSchema), data).map((row) =>
        toSpace(row, row.space_members[0].role),
      );
    },

    async create(input) {
      const { name, colour } = NewSpaceSchema.parse(input);
      // Personal only for now: shared spaces are created with invites (SHR-1).
      const { data, error } = await client.rpc("create_space", {
        space_name: name,
        space_kind: "personal",
        space_colour: colour,
      });
      if (error) throw new SpacesServerError();
      return toSpace(parse(SpaceRowSchema, data), "owner");
    },

    async rename(id, name) {
      const parsed = SpaceNameSchema.parse(name);
      if (!IdSchema.safeParse(id).success) throw new SpaceNotFoundError(id);
      // RLS lets only the owner update, so no row back means unknown, deleted
      // or someone else's space, all reported the same way.
      const { data, error } = await client
        .from("spaces")
        .update({ name: parsed })
        .eq("id", id)
        .is("deleted_at", null)
        .select(SPACE_COLUMNS);
      if (error) throw new SpacesServerError();
      const [row] = parse(z.array(SpaceRowSchema).max(1), data);
      if (!row) throw new SpaceNotFoundError(id);
      return toSpace(row, "owner");
    },

    async remove(id) {
      if (!IdSchema.safeParse(id).success) throw new SpaceNotFoundError(id);
      // delete_space() sets the deletion time on the server, so it can't be
      // backdated (#85).
      const { error } = await client.rpc("delete_space", {
        target_space_id: id,
      });
      if (!error) return;
      if (error.message === "space not found") throw new SpaceNotFoundError(id);
      throw new SpacesServerError();
    },
  };
}
