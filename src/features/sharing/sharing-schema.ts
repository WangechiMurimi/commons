import { z } from "zod";

// profiles.display_name is `not null default ''`, so a person without a name is normal.
export const DisplayNameSchema = z.string().max(80);

/** Postgres writes timestamptz with an offset ("+00:00"), not a trailing "Z". */
const TimestampSchema = z.iso.datetime({ offset: true });

export const MemberRoleSchema = z.enum(["owner", "member"]);

/** What create_invite returns. The token is shown once; only its hash is stored. */
export const InviteSchema = z.object({
  inviteId: z.uuid(),
  token: z.string().min(20),
  expiresAt: TimestampSchema,
});

/** What preview_invite returns: where the link leads, before the invitee accepts. */
export const InvitePreviewSchema = z.object({
  spaceName: z.string().min(1),
  ownerName: DisplayNameSchema,
});

/** A space_members row joined to the member's profile name. */
export const MemberSchema = z.object({
  userId: z.uuid(),
  name: DisplayNameSchema,
  role: MemberRoleSchema,
  joinedAt: TimestampSchema,
  lastOpenedAt: TimestampSchema.nullable(),
});

/** The member's last_opened_at from before this visit, which the "new" count is measured from. */
export const OpenedSchema = z.object({
  previousOpenedAt: TimestampSchema.nullable(),
});

export const InviteTokenSchema = z.string().trim().min(1);

export type Invite = z.infer<typeof InviteSchema>;
export type InvitePreview = z.infer<typeof InvitePreviewSchema>;
export type Member = z.infer<typeof MemberSchema>;
export type MemberRole = z.infer<typeof MemberRoleSchema>;
export type Opened = z.infer<typeof OpenedSchema>;
