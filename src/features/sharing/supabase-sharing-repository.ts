import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  AlreadyMemberError,
  InvalidInviteError,
  InviteNotRevocableError,
  SharingNotAllowedError,
  SharingServerError,
} from "./sharing-repository";
import type { SharingRepository } from "./sharing-repository";
import { DisplayNameSchema } from "@/lib/display-name";
import { InviteTokenSchema, MemberRoleSchema } from "./sharing-schema";
import type { Member } from "./sharing-schema";

// guid, not uuid: seeded and test ids don't carry an RFC version digit.
const IdSchema = z.guid();
// Postgres returns timestamptz with an offset, such as +00:00.
const TimestampSchema = z.iso.datetime({ offset: true });

const CreatedInviteSchema = z.tuple([
  z.object({
    invite_id: IdSchema,
    token: z.string().min(20),
    expires_at: TimestampSchema,
  }),
]);

const InviteRowSchema = z.object({ id: IdSchema });

// No row means the owner has no profile; treated as an invalid link.
const PreviewRowsSchema = z
  .array(z.object({ space_name: z.string().min(1), owner_name: z.string() }))
  .max(1);

const MemberRowSchema = z.object({
  user_id: IdSchema,
  role: MemberRoleSchema,
  joined_at: TimestampSchema,
  last_opened_at: TimestampSchema.nullable(),
});

const ProfileRowSchema = z.object({
  id: IdSchema,
  display_name: DisplayNameSchema,
});

// Postgres error codes the sharing functions raise (supabase/migrations).
const INSUFFICIENT_PRIVILEGE = "42501"; // create_invite, mark_space_opened
const UNIQUE_VIOLATION = "23505"; // accept_invite: already a member
const NO_DATA_FOUND = "P0002"; // revoke_invite
const RAISE_EXCEPTION = "P0001";

const iso = (timestamp: string) => new Date(timestamp).toISOString();

function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new SharingServerError();
  return result.data;
}

/**
 * find_valid_invite raises a bare `raise exception`, whose code P0001 any
 * plpgsql error shares, so the message is checked as well. Changing its code
 * would change every pgTAP test of a failed link.
 */
function isInvalidInvite(error: PostgrestError) {
  return error.code === RAISE_EXCEPTION && error.message === "invalid invite";
}

export function createSupabaseSharingRepository(
  client: SupabaseClient,
): SharingRepository {
  // Asks nothing of the database without a signed-in user.
  async function signedInUserId() {
    const { data, error } = await client.auth.getSession();
    const userId = data.session?.user.id;
    if (error || !userId) throw new SharingServerError();
    return userId;
  }

  function parseToken(token: string) {
    const parsed = InviteTokenSchema.safeParse(token);
    if (!parsed.success) throw new InvalidInviteError();
    return parsed.data;
  }

  /**
   * Deletes one space_members row. RLS removes nothing, without an error, when
   * the caller may not, so the deleted count tells.
   */
  async function deleteMembership(
    spaceId: string,
    userId: string,
    onlyOwner = false,
  ) {
    let query = client
      .from("space_members")
      .delete({ count: "exact" })
      .eq("space_id", spaceId)
      .eq("user_id", userId);
    if (onlyOwner) query = query.eq("role", "owner");
    const { error, count } = await query;
    if (error) throw new SharingServerError();
    if (count !== 1) throw new SharingNotAllowedError();
  }

  return {
    async createInvite(spaceId) {
      if (!IdSchema.safeParse(spaceId).success) {
        throw new SharingNotAllowedError();
      }
      await signedInUserId();
      const { data, error } = await client.rpc("create_invite", {
        target_space_id: spaceId,
      });
      if (error) {
        throw error.code === INSUFFICIENT_PRIVILEGE
          ? new SharingNotAllowedError()
          : new SharingServerError();
      }
      const [row] = parse(CreatedInviteSchema, data);
      return {
        inviteId: row.invite_id,
        token: row.token,
        expiresAt: iso(row.expires_at),
      };
    },

    async hasInvited(spaceId) {
      if (!IdSchema.safeParse(spaceId).success) return false;
      await signedInUserId();
      // RLS shows invite rows only to the space's owner, so a member, an
      // outsider and an unknown space all see none: false, not an error.
      const { data, error } = await client
        .from("space_invites")
        .select("id")
        .eq("space_id", spaceId)
        .limit(1);
      if (error) throw new SharingServerError();
      return parse(z.array(InviteRowSchema).max(1), data).length > 0;
    },

    async previewInvite(token) {
      const inviteToken = parseToken(token);
      await signedInUserId();
      const { data, error } = await client.rpc("preview_invite", {
        invite_token: inviteToken,
      });
      if (error) {
        throw isInvalidInvite(error)
          ? new InvalidInviteError()
          : new SharingServerError();
      }
      const [row] = parse(PreviewRowsSchema, data);
      if (!row) throw new InvalidInviteError();
      return { spaceName: row.space_name, ownerName: row.owner_name };
    },

    async acceptInvite(token) {
      const inviteToken = parseToken(token);
      await signedInUserId();
      const { data, error } = await client.rpc("accept_invite", {
        invite_token: inviteToken,
      });
      if (error) {
        if (isInvalidInvite(error)) throw new InvalidInviteError();
        const spaceId = IdSchema.safeParse(error.details);
        if (error.code === UNIQUE_VIOLATION && spaceId.success) {
          throw new AlreadyMemberError(spaceId.data);
        }
        throw new SharingServerError();
      }
      return parse(IdSchema, data);
    },

    async revokeInvite(inviteId) {
      if (!IdSchema.safeParse(inviteId).success) {
        throw new InviteNotRevocableError();
      }
      await signedInUserId();
      const { error } = await client.rpc("revoke_invite", {
        target_invite_id: inviteId,
      });
      if (!error) return;
      throw error.code === NO_DATA_FOUND
        ? new InviteNotRevocableError()
        : new SharingServerError();
    },

    async listMembers(spaceId) {
      if (!IdSchema.safeParse(spaceId).success) return [];
      await signedInUserId();
      // RLS shows a space's members only to its members, so an outsider gets none.
      const { data, error } = await client
        .from("space_members")
        .select("user_id, role, joined_at, last_opened_at")
        .eq("space_id", spaceId)
        .order("joined_at")
        .order("user_id");
      if (error) throw new SharingServerError();
      const rows = parse(z.array(MemberRowSchema), data);
      if (rows.length === 0) return [];

      // space_members points at auth.users, not profiles, so names are a
      // second read. Co-members may read each other's profiles (RLS); the
      // display name is all that is asked for, never the email.
      const { data: profiles, error: profilesError } = await client
        .from("profiles")
        .select("id, display_name")
        .in(
          "id",
          rows.map((row) => row.user_id),
        );
      if (profilesError) throw new SharingServerError();
      const names = new Map(
        parse(z.array(ProfileRowSchema), profiles).map((p) => [
          p.id,
          p.display_name,
        ]),
      );

      return rows.map((row): Member => ({
        userId: row.user_id,
        name: names.get(row.user_id) ?? "",
        role: row.role,
        joinedAt: iso(row.joined_at),
        lastOpenedAt: row.last_opened_at ? iso(row.last_opened_at) : null,
      }));
    },

    async removeMember(spaceId, userId) {
      if (
        !IdSchema.safeParse(spaceId).success ||
        !IdSchema.safeParse(userId).success
      ) {
        throw new SharingNotAllowedError();
      }
      // The delete policy also lets members delete their own row, which is
      // leaving, not removing: only the owner may remove themselves here.
      const me = await signedInUserId();
      await deleteMembership(spaceId, userId, userId === me);
    },

    async leaveSpace(spaceId) {
      if (!IdSchema.safeParse(spaceId).success) {
        throw new SharingNotAllowedError();
      }
      // The delete policy refuses a personal space, so leaving one removes nothing.
      await deleteMembership(spaceId, await signedInUserId());
    },

    async markOpened(spaceId) {
      if (!IdSchema.safeParse(spaceId).success) {
        throw new SharingNotAllowedError();
      }
      await signedInUserId();
      const { data, error } = await client.rpc("mark_space_opened", {
        target_space_id: spaceId,
      });
      if (error) {
        throw error.code === INSUFFICIENT_PRIVILEGE
          ? new SharingNotAllowedError()
          : new SharingServerError();
      }
      const previous = parse(TimestampSchema.nullable(), data);
      return { previousOpenedAt: previous ? iso(previous) : null };
    },
  };
}
