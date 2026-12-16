import { InviteTokenSchema } from "./sharing-schema";
import type {
  Invite,
  InvitePreview,
  Member,
  MemberRole,
  Opened,
} from "./sharing-schema";

/** Every reason a link fails; one error so a guesser learns nothing (see find_valid_invite). */
export class InvalidInviteError extends Error {
  constructor() {
    super("This invite link isn't valid any more.");
    this.name = "InvalidInviteError";
  }
}

/**
 * A valid link to a space the caller is already in. Only someone holding a working link
 * learns this, and only about their own membership, so it tells a guesser nothing.
 */
export class AlreadyMemberError extends Error {
  readonly spaceId: string;
  constructor(spaceId: string) {
    super("You're already in this space.");
    this.spaceId = spaceId;
    this.name = "AlreadyMemberError";
  }
}

/** The caller may not do this; RLS refuses it without an error, so implementations must detect it. */
export class SharingNotAllowedError extends Error {
  constructor() {
    super("You can't do that in this space.");
    this.name = "SharingNotAllowedError";
  }
}

/** revoke_invite raises no_data_found for an unknown, used or already revoked invite. */
export class InviteNotRevocableError extends Error {
  constructor() {
    super("This invite can't be revoked.");
    this.name = "InviteNotRevocableError";
  }
}

/** Anything else the server answers: no details, so nothing about the database leaks. */
export class SharingServerError extends Error {
  constructor() {
    super("Couldn't reach this space. Try again.");
    this.name = "SharingServerError";
  }
}

/**
 * Timestamps are ISO 8601 with an offset, as Postgres writes them ("...00.123456+00:00"),
 * so compare them with Date.parse, never as strings. Supabase mappers normalise timestamps
 * with new Date(x).toISOString(): this applies to addedAt, lastOpenedAt and previousOpenedAt.
 * Names may be empty (profiles.display_name).
 */
export interface SharingRepository {
  /**
   * RPC create_invite. Owner of a shared space only; the link works once and expires
   * in 7 days. Throws SharingNotAllowedError otherwise (personal space, not the owner).
   */
  createInvite(spaceId: string): Promise<Invite>;
  /**
   * Whether the owner has ever made an invite link for the space, cancelled, used or
   * expired ones included. Later invites skip the question about showing the space note
   * (ADR 0019). `space_invites` already records it: `select exists (select 1 from
   * space_invites where space_id = $1)`. RLS shows only the owner those rows, so anyone
   * else, and an unknown space, gets false rather than an error.
   */
  hasInvited(spaceId: string): Promise<boolean>;
  /** RPC preview_invite. Throws InvalidInviteError for any link that can't be accepted. */
  previewInvite(token: string): Promise<InvitePreview>;
  /**
   * RPC accept_invite. Joins the caller as a member and resolves the space id.
   * Throws InvalidInviteError for any link that can't be accepted, checked first, and
   * AlreadyMemberError (with the space id) when a valid link leads to a space the
   * caller is in; the link stays unused. accept_invite raises unique_violation with
   * the space id as its detail for that (#145).
   */
  acceptInvite(token: string): Promise<string>;
  /** RPC revoke_invite. Throws InviteNotRevocableError, including for a non-owner. */
  revokeInvite(inviteId: string): Promise<void>;
  /** Table space_members joined to profiles. Empty for a space the caller isn't in. */
  listMembers(spaceId: string): Promise<Member[]>;
  /**
   * Table space_members, delete by the owner (policy "Members leave and owners remove
   * members of shared spaces"). Throws SharingNotAllowedError for anyone but the owner.
   * RLS removes 0 rows without an error, so check the deleted row count.
   */
  removeMember(spaceId: string, userId: string): Promise<void>;
  /**
   * Table space_members, delete of the caller's own row, shared spaces only. Items the
   * member added stay. Throws SharingNotAllowedError for a personal space or a non-member;
   * RLS removes 0 rows without an error, so check the deleted row count.
   */
  leaveSpace(spaceId: string): Promise<void>;
  /**
   * RPC mark_space_opened: sets the caller's last_opened_at to the server's time and
   * resolves the value from before this call. Throws SharingNotAllowedError for a
   * non-member.
   */
  markOpened(spaceId: string): Promise<Opened>;
}

export type Person = { id: string; name: string; email?: string };

type Space = { id: string; name: string; kind: "personal" | "shared" };
type Membership = {
  userId: string;
  role: MemberRole;
  joinedAt: string;
  lastOpenedAt: string | null;
};
type StoredInvite = {
  id: string;
  spaceId: string;
  token: string;
  expiresAt: string;
  revoked: boolean;
  accepted: boolean;
};

export type SeededSpace = { id: string; name: string } & (
  | { ownerEmail: string; lastOpenedAt?: string; members?: Person[] }
  | { owner: Person; memberEmails: string[] }
);

export const INVITE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The shared state behind every user's SharingRepository, so two users in one test
 * (or one browser) see the same spaces. Each `repositoryFor` call acts as one user.
 */
export interface InMemorySharingWorld {
  /** Creates a space the person owns, as create_space does. */
  addSpace(owner: Person, name: string, kind: "personal" | "shared"): string;
  /**
   * Makes a shared space that was created elsewhere (a spaces repository with its own ids)
   * known here, with the person as its owner. Does nothing when the space is already known,
   * so a seeded space keeps its members.
   */
  ensureSharedSpace(owner: Person, name: string, id: string): void;
  repositoryFor(
    who: Person | (() => Person | Promise<Person>),
  ): SharingRepository;
}

export function createInMemorySharingWorld(
  opts: {
    now?: () => Date;
    /**
     * Shared spaces for the demo build. The first person to sign in with `ownerEmail`
     * owns theirs, with `members` already in it; for the other kind, `owner` is someone else and each of
     * `memberEmails` joins as a member on their first sign-in.
     */
    seed?: SeededSpace[];
  } = {},
): InMemorySharingWorld {
  const now = opts.now ?? (() => new Date());
  const spaces = new Map<string, Space>();
  const members = new Map<string, Membership[]>();
  const people = new Map<string, Person>();
  const invites: StoredInvite[] = [];
  const pendingOwners: {
    id: string;
    name: string;
    ownerEmail: string;
    lastOpenedAt?: string;
    members?: Person[];
  }[] = [];
  const pendingMembers: { spaceId: string; email: string }[] = [];
  for (const seeded of opts.seed ?? []) {
    if ("ownerEmail" in seeded) pendingOwners.push(seeded);
    else {
      addSpace(seeded.owner, seeded.name, "shared", seeded.id);
      for (const email of seeded.memberEmails)
        pendingMembers.push({ spaceId: seeded.id, email });
    }
  }

  function remember(person: Person) {
    people.set(person.id, person);
    const email = person.email?.toLowerCase();
    if (email === undefined) return;
    // The first sign-in of a seeded owner or member claims their place.
    for (const seeded of pendingOwners.filter(
      (s) => s.ownerEmail.toLowerCase() === email,
    )) {
      pendingOwners.splice(pendingOwners.indexOf(seeded), 1);
      addSpace(person, seeded.name, "shared", seeded.id);
      const owner = members.get(seeded.id)?.[0];
      if (owner) owner.lastOpenedAt = seeded.lastOpenedAt ?? null;
      for (const member of seeded.members ?? []) {
        people.set(member.id, member);
        members.get(seeded.id)?.push({
          userId: member.id,
          role: "member",
          joinedAt: now().toISOString(),
          lastOpenedAt: null,
        });
      }
    }
    for (const pending of pendingMembers.filter(
      (m) => m.email.toLowerCase() === email,
    )) {
      pendingMembers.splice(pendingMembers.indexOf(pending), 1);
      members.get(pending.spaceId)?.push({
        userId: person.id,
        role: "member",
        joinedAt: now().toISOString(),
        lastOpenedAt: null,
      });
    }
  }

  function addSpace(
    owner: Person,
    name: string,
    kind: "personal" | "shared",
    id: string = crypto.randomUUID(),
  ) {
    people.set(owner.id, owner);
    spaces.set(id, { id, name, kind });
    members.set(id, [
      {
        userId: owner.id,
        role: "owner",
        joinedAt: now().toISOString(),
        lastOpenedAt: null,
      },
    ]);
    return id;
  }

  function isOwner(spaceId: string, userId: string) {
    return (members.get(spaceId) ?? []).some(
      (m) => m.userId === userId && m.role === "owner",
    );
  }

  function validInvite(rawToken: string) {
    const token = InviteTokenSchema.safeParse(rawToken);
    const invite = token.success
      ? invites.find((i) => i.token === token.data)
      : undefined;
    if (
      !invite ||
      invite.revoked ||
      invite.accepted ||
      new Date(invite.expiresAt) <= now() ||
      !spaces.has(invite.spaceId)
    )
      throw new InvalidInviteError();
    return invite;
  }

  function repositoryFor(
    who: Person | (() => Person | Promise<Person>),
  ): SharingRepository {
    async function me() {
      const person = typeof who === "function" ? await who() : who;
      remember(person);
      return person;
    }

    return {
      async createInvite(spaceId) {
        const user = await me();
        if (
          spaces.get(spaceId)?.kind !== "shared" ||
          !isOwner(spaceId, user.id)
        )
          throw new SharingNotAllowedError();
        const invite: StoredInvite = {
          id: crypto.randomUUID(),
          spaceId,
          token: `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll(
            "-",
            "",
          ),
          expiresAt: new Date(
            now().getTime() + INVITE_DAYS * DAY_MS,
          ).toISOString(),
          revoked: false,
          accepted: false,
        };
        invites.push(invite);
        return {
          inviteId: invite.id,
          token: invite.token,
          expiresAt: invite.expiresAt,
        };
      },
      async hasInvited(spaceId) {
        const user = await me();
        return (
          isOwner(spaceId, user.id) &&
          invites.some((i) => i.spaceId === spaceId)
        );
      },
      async previewInvite(token) {
        await me();
        const invite = validInvite(token);
        const space = spaces.get(invite.spaceId);
        const owner = (members.get(invite.spaceId) ?? []).find(
          (m) => m.role === "owner",
        );
        const ownerName = owner && people.get(owner.userId)?.name;
        if (!space || ownerName === undefined) throw new InvalidInviteError();
        return { spaceName: space.name, ownerName };
      },
      async acceptInvite(token) {
        const user = await me();
        const invite = validInvite(token);
        const list = members.get(invite.spaceId) ?? [];
        if (list.some((m) => m.userId === user.id))
          throw new AlreadyMemberError(invite.spaceId);
        invite.accepted = true;
        list.push({
          userId: user.id,
          role: "member",
          joinedAt: now().toISOString(),
          lastOpenedAt: null,
        });
        return invite.spaceId;
      },
      async revokeInvite(inviteId) {
        const user = await me();
        const invite = invites.find((i) => i.id === inviteId);
        if (
          !invite ||
          invite.revoked ||
          invite.accepted ||
          !isOwner(invite.spaceId, user.id)
        )
          throw new InviteNotRevocableError();
        invite.revoked = true;
      },
      async listMembers(spaceId) {
        const user = await me();
        const list = members.get(spaceId) ?? [];
        if (!list.some((m) => m.userId === user.id)) return [];
        return list.map((m) => ({
          userId: m.userId,
          name: people.get(m.userId)?.name ?? "",
          role: m.role,
          joinedAt: m.joinedAt,
          lastOpenedAt: m.lastOpenedAt,
        }));
      },
      async removeMember(spaceId, userId) {
        const user = await me();
        const list = members.get(spaceId) ?? [];
        if (
          spaces.get(spaceId)?.kind !== "shared" ||
          !isOwner(spaceId, user.id) ||
          !list.some((m) => m.userId === userId)
        )
          throw new SharingNotAllowedError();
        removeFrom(spaceId, userId);
      },
      async leaveSpace(spaceId) {
        const user = await me();
        const list = members.get(spaceId) ?? [];
        if (
          spaces.get(spaceId)?.kind !== "shared" ||
          !list.some((m) => m.userId === user.id)
        )
          throw new SharingNotAllowedError();
        removeFrom(spaceId, user.id);
      },
      async markOpened(spaceId) {
        const user = await me();
        const mine = (members.get(spaceId) ?? []).find(
          (m) => m.userId === user.id,
        );
        if (!mine) throw new SharingNotAllowedError();
        const previousOpenedAt = mine.lastOpenedAt;
        mine.lastOpenedAt = now().toISOString();
        return { previousOpenedAt };
      },
    };
  }

  // Mirrors handle_member_removed: the earliest remaining member takes over an
  // owner's place, and a shared space nobody is left in is deleted.
  function removeFrom(spaceId: string, userId: string) {
    const list = members.get(spaceId) ?? [];
    const removed = list.find((m) => m.userId === userId);
    const rest = list.filter((m) => m.userId !== userId);
    members.set(spaceId, rest);
    if (removed?.role !== "owner") return;
    const next = [...rest].sort(
      (a, b) =>
        a.joinedAt.localeCompare(b.joinedAt) ||
        a.userId.localeCompare(b.userId),
    )[0];
    if (next) next.role = "owner";
    else spaces.delete(spaceId);
  }

  return {
    addSpace: (owner, name, kind) => addSpace(owner, name, kind),
    ensureSharedSpace(owner, name, id) {
      // A seeded owner claims their space on first sight, so do that before looking.
      remember(owner);
      if (!spaces.has(id)) addSpace(owner, name, "shared", id);
    },
    repositoryFor,
  };
}
