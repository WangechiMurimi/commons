import {
  AlreadyMemberError,
  InvalidInviteError,
  InviteNotRevocableError,
  SharingNotAllowedError,
} from "./sharing-repository";
import type { SharingRepository } from "./sharing-repository";
import {
  InvitePreviewSchema,
  InviteSchema,
  MemberSchema,
  OpenedSchema,
} from "./sharing-schema";

export type SharingPerson = { id: string; name: string };

/**
 * Everything one test needs, built fresh by the implementation under test.
 * `owner` owns `sharedSpaceId` and `personalSpaceId`; `member` and `outsider`
 * belong to neither yet. Each repository acts as its own signed-in user, so the
 * suite runs the same under row-level security as it does in memory.
 */
export type SharingFixture = {
  owner: SharingRepository;
  member: SharingRepository;
  outsider: SharingRepository;
  people: {
    owner: SharingPerson;
    member: SharingPerson;
    outsider: SharingPerson;
  };
  sharedSpaceId: string;
  personalSpaceId: string;
  /** Someone whose profile has no display name, who owns a shared space of their own. */
  unnamed: {
    repository: SharingRepository;
    person: SharingPerson;
    sharedSpaceId: string;
  };
  /** Moves the implementation's clock on. A database version backdates invite expiry instead. */
  advanceDays(days: number): Promise<void>;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

export function describeSharingRepositoryContract(
  name: string,
  makeFixture: () => SharingFixture | Promise<SharingFixture>,
) {
  describe(`${name} SharingRepository contract`, () => {
    let f: SharingFixture;
    beforeEach(async () => {
      f = await makeFixture();
    });

    async function joinAsMember() {
      const { token } = await f.owner.createInvite(f.sharedSpaceId);
      return f.member.acceptInvite(token);
    }

    describe("createInvite", () => {
      it("returns a link token that expires in 7 days", async () => {
        const invite = InviteSchema.parse(
          await f.owner.createInvite(f.sharedSpaceId),
        );
        const days = (Date.parse(invite.expiresAt) - Date.now()) / DAY_MS;
        expect(days).toBeGreaterThan(6.99);
        expect(days).toBeLessThan(7.01);
      });

      it("gives each invite its own token", async () => {
        const first = await f.owner.createInvite(f.sharedSpaceId);
        const second = await f.owner.createInvite(f.sharedSpaceId);
        expect(second.token).not.toBe(first.token);
        expect(second.inviteId).not.toBe(first.inviteId);
      });

      it("refuses a personal space", async () => {
        await expect(
          f.owner.createInvite(f.personalSpaceId),
        ).rejects.toBeInstanceOf(SharingNotAllowedError);
      });

      it("refuses a member who isn't the owner", async () => {
        await joinAsMember();
        await expect(
          f.member.createInvite(f.sharedSpaceId),
        ).rejects.toBeInstanceOf(SharingNotAllowedError);
      });

      it("refuses someone outside the space", async () => {
        await expect(
          f.outsider.createInvite(f.sharedSpaceId),
        ).rejects.toBeInstanceOf(SharingNotAllowedError);
      });
    });

    describe("hasInvited", () => {
      it("is false until the owner has made a link", async () => {
        expect(await f.owner.hasInvited(f.sharedSpaceId)).toBe(false);
        await f.owner.createInvite(f.sharedSpaceId);
        expect(await f.owner.hasInvited(f.sharedSpaceId)).toBe(true);
      });

      it("stays true after the link is cancelled", async () => {
        const cancelled = await f.owner.createInvite(f.sharedSpaceId);
        await f.owner.revokeInvite(cancelled.inviteId);
        expect(await f.owner.hasInvited(f.sharedSpaceId)).toBe(true);
      });

      it("stays true after the link is used", async () => {
        await joinAsMember();
        expect(await f.owner.hasInvited(f.sharedSpaceId)).toBe(true);
      });

      it("is per space", async () => {
        await f.owner.createInvite(f.sharedSpaceId);
        expect(await f.owner.hasInvited(f.personalSpaceId)).toBe(false);
        expect(await f.owner.hasInvited(UNKNOWN_ID)).toBe(false);
      });

      it("tells nobody but the owner", async () => {
        await joinAsMember();
        expect(await f.member.hasInvited(f.sharedSpaceId)).toBe(false);
        expect(await f.outsider.hasInvited(f.sharedSpaceId)).toBe(false);
      });
    });

    describe("previewInvite", () => {
      it("names the space and its owner before anyone accepts", async () => {
        const { token } = await f.owner.createInvite(f.sharedSpaceId);
        const preview = InvitePreviewSchema.parse(
          await f.member.previewInvite(token),
        );
        expect(preview.ownerName).toBe(f.people.owner.name);
        expect(preview.spaceName.length).toBeGreaterThan(0);
        expect(await f.member.listMembers(f.sharedSpaceId)).toEqual([]);
      });

      it("rejects a token that doesn't exist", async () => {
        await expect(
          f.member.previewInvite("not-a-real-invite-token-at-all"),
        ).rejects.toBeInstanceOf(InvalidInviteError);
      });

      it("rejects a revoked, used or expired link with the same error", async () => {
        const revoked = await f.owner.createInvite(f.sharedSpaceId);
        await f.owner.revokeInvite(revoked.inviteId);
        const used = await f.owner.createInvite(f.sharedSpaceId);
        await f.member.acceptInvite(used.token);
        const stale = await f.owner.createInvite(f.sharedSpaceId);
        await f.advanceDays(8);

        for (const { token } of [revoked, used, stale]) {
          await expect(f.outsider.previewInvite(token)).rejects.toBeInstanceOf(
            InvalidInviteError,
          );
        }
      });
    });

    describe("acceptInvite", () => {
      it("joins the invitee to the space and resolves its id", async () => {
        const spaceId = await joinAsMember();
        expect(spaceId).toBe(f.sharedSpaceId);
        const members = await f.member.listMembers(f.sharedSpaceId);
        expect(members.map((m) => m.userId)).toContain(f.people.member.id);
      });

      it("works once", async () => {
        const { token } = await f.owner.createInvite(f.sharedSpaceId);
        await f.member.acceptInvite(token);
        await expect(f.outsider.acceptInvite(token)).rejects.toBeInstanceOf(
          InvalidInviteError,
        );
        expect(await f.outsider.listMembers(f.sharedSpaceId)).toEqual([]);
      });

      it("rejects a link after 7 days", async () => {
        const { token } = await f.owner.createInvite(f.sharedSpaceId);
        await f.advanceDays(8);
        await expect(f.member.acceptInvite(token)).rejects.toBeInstanceOf(
          InvalidInviteError,
        );
      });

      it("rejects a revoked link", async () => {
        const { inviteId, token } = await f.owner.createInvite(f.sharedSpaceId);
        await f.owner.revokeInvite(inviteId);
        await expect(f.member.acceptInvite(token)).rejects.toBeInstanceOf(
          InvalidInviteError,
        );
      });

      it("tells someone who is already a member which space, without using the link", async () => {
        await joinAsMember();
        const { token } = await f.owner.createInvite(f.sharedSpaceId);
        const refused = f.member.acceptInvite(token);
        await expect(refused).rejects.toBeInstanceOf(AlreadyMemberError);
        await expect(refused).rejects.toMatchObject({
          spaceId: f.sharedSpaceId,
        });
        await f.outsider.acceptInvite(token);
      });

      it("checks the link before membership, so the owner's used link is invalid", async () => {
        const { token } = await f.owner.createInvite(f.sharedSpaceId);
        await f.member.acceptInvite(token);
        await expect(f.owner.acceptInvite(token)).rejects.toBeInstanceOf(
          InvalidInviteError,
        );
      });
    });

    describe("revokeInvite", () => {
      it("lets the owner cancel an unused link", async () => {
        const { inviteId, token } = await f.owner.createInvite(f.sharedSpaceId);
        await f.owner.revokeInvite(inviteId);
        await expect(f.member.previewInvite(token)).rejects.toBeInstanceOf(
          InvalidInviteError,
        );
      });

      it("refuses a used invite", async () => {
        const { inviteId, token } = await f.owner.createInvite(f.sharedSpaceId);
        await f.member.acceptInvite(token);
        await expect(f.owner.revokeInvite(inviteId)).rejects.toBeInstanceOf(
          InviteNotRevocableError,
        );
      });

      it("refuses anyone but the owner, and an unknown invite", async () => {
        const { inviteId } = await f.owner.createInvite(f.sharedSpaceId);
        await expect(f.outsider.revokeInvite(inviteId)).rejects.toBeInstanceOf(
          InviteNotRevocableError,
        );
        await expect(f.owner.revokeInvite(UNKNOWN_ID)).rejects.toBeInstanceOf(
          InviteNotRevocableError,
        );
      });
    });

    describe("listMembers", () => {
      it("shows the owner alone in a new space", async () => {
        const members = (await f.owner.listMembers(f.sharedSpaceId)).map((m) =>
          MemberSchema.parse(m),
        );
        expect(members).toHaveLength(1);
        expect(members[0]).toMatchObject({
          userId: f.people.owner.id,
          name: f.people.owner.name,
          role: "owner",
          lastOpenedAt: null,
        });
      });

      it("shows every member to every member", async () => {
        await joinAsMember();
        for (const viewer of [f.owner, f.member]) {
          const members = await viewer.listMembers(f.sharedSpaceId);
          expect(members.map((m) => [m.userId, m.role]).sort()).toEqual(
            [
              [f.people.owner.id, "owner"],
              [f.people.member.id, "member"],
            ].sort(),
          );
        }
      });

      it("shows nothing to someone outside the space", async () => {
        expect(await f.outsider.listMembers(f.sharedSpaceId)).toEqual([]);
      });
    });

    describe("removeMember", () => {
      it("lets the owner remove a member", async () => {
        await joinAsMember();
        await f.owner.removeMember(f.sharedSpaceId, f.people.member.id);
        expect(
          (await f.owner.listMembers(f.sharedSpaceId)).map((m) => m.userId),
        ).toEqual([f.people.owner.id]);
        expect(await f.member.listMembers(f.sharedSpaceId)).toEqual([]);
      });

      it("refuses a member removing someone else", async () => {
        await joinAsMember();
        await expect(
          f.member.removeMember(f.sharedSpaceId, f.people.owner.id),
        ).rejects.toBeInstanceOf(SharingNotAllowedError);
        expect(await f.owner.listMembers(f.sharedSpaceId)).toHaveLength(2);
      });

      it("refuses someone outside the space", async () => {
        await joinAsMember();
        await expect(
          f.outsider.removeMember(f.sharedSpaceId, f.people.member.id),
        ).rejects.toBeInstanceOf(SharingNotAllowedError);
      });
    });

    describe("leaveSpace", () => {
      it("lets a member leave", async () => {
        await joinAsMember();
        await f.member.leaveSpace(f.sharedSpaceId);
        expect(await f.member.listMembers(f.sharedSpaceId)).toEqual([]);
        expect(
          (await f.owner.listMembers(f.sharedSpaceId)).map((m) => m.userId),
        ).toEqual([f.people.owner.id]);
      });

      it("lets someone who left rejoin with a new link", async () => {
        await joinAsMember();
        await f.member.leaveSpace(f.sharedSpaceId);
        expect(await joinAsMember()).toBe(f.sharedSpaceId);
      });

      it("passes ownership to the earliest member when the owner leaves", async () => {
        await joinAsMember();
        await f.owner.leaveSpace(f.sharedSpaceId);
        const members = await f.member.listMembers(f.sharedSpaceId);
        expect(members).toHaveLength(1);
        expect(members[0]).toMatchObject({
          userId: f.people.member.id,
          role: "owner",
        });
      });

      it("refuses a personal space", async () => {
        await expect(
          f.owner.leaveSpace(f.personalSpaceId),
        ).rejects.toBeInstanceOf(SharingNotAllowedError);
      });

      it("refuses someone who isn't a member", async () => {
        await expect(
          f.outsider.leaveSpace(f.sharedSpaceId),
        ).rejects.toBeInstanceOf(SharingNotAllowedError);
      });
    });

    describe("people without a display name", () => {
      it("lists a member whose name is empty", async () => {
        const { token } = await f.owner.createInvite(f.sharedSpaceId);
        await f.unnamed.repository.acceptInvite(token);
        const members = (await f.owner.listMembers(f.sharedSpaceId)).map((m) =>
          MemberSchema.parse(m),
        );
        expect(
          members.find((m) => m.userId === f.unnamed.person.id)?.name,
        ).toBe("");
      });

      it("previews an invite from an owner whose name is empty", async () => {
        const { token } = await f.unnamed.repository.createInvite(
          f.unnamed.sharedSpaceId,
        );
        const preview = InvitePreviewSchema.parse(
          await f.member.previewInvite(token),
        );
        expect(preview.ownerName).toBe("");
      });
    });

    describe("markOpened", () => {
      it("reports no earlier visit the first time, then the one before", async () => {
        const first = OpenedSchema.parse(
          await f.owner.markOpened(f.sharedSpaceId),
        );
        expect(first.previousOpenedAt).toBeNull();

        const second = OpenedSchema.parse(
          await f.owner.markOpened(f.sharedSpaceId),
        );
        expect(second.previousOpenedAt).not.toBeNull();

        const [me] = await f.owner.listMembers(f.sharedSpaceId);
        expect(me?.lastOpenedAt).not.toBeNull();
      });

      it("keeps each member's visits separate", async () => {
        await joinAsMember();
        await f.owner.markOpened(f.sharedSpaceId);
        expect(
          (await f.member.markOpened(f.sharedSpaceId)).previousOpenedAt,
        ).toBeNull();
      });

      it("refuses someone outside the space", async () => {
        await expect(
          f.outsider.markOpened(f.sharedSpaceId),
        ).rejects.toBeInstanceOf(SharingNotAllowedError);
      });
    });
  });
}
