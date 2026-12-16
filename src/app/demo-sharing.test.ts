import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import { createInMemorySpacesRepository } from "@/features/spaces/spaces-repository";
import { DEMO_ITEMS, DEMO_SPACE_IDS, DEMO_SPACES } from "./demo-data";
import { SharingNotAllowedError } from "@/features/sharing/sharing-repository";
import { createDemoSharingRepository } from "./demo-sharing";

const ACCOUNT = { email: "reader@commons.example", password: "commons-demo" };

function setUp() {
  const auth = createInMemoryAuthRepository({
    accounts: [ACCOUNT],
    signedInAs: ACCOUNT.email,
  });
  const spaces = createInMemorySpacesRepository({ seed: DEMO_SPACES });
  const sharing = createDemoSharingRepository({
    auth,
    spaces,
    accountEmail: ACCOUNT.email,
  });
  return { spaces, sharing };
}

const SHARED = DEMO_SPACES.filter((s) => s.shared);

describe("createDemoSharingRepository", () => {
  it.each(SHARED.map((s) => [s.name, s.id]))(
    "records a visit to %s",
    async (_name, id) => {
      const { sharing } = setUp();
      await expect(sharing.markOpened(id)).resolves.toBeDefined();
    },
  );

  it.each(SHARED.map((s) => [s.name, s.id]))(
    "has everyone who added an item to %s as a member",
    async (_name, id) => {
      const { sharing } = setUp();
      const members = (await sharing.listMembers(id)).map((m) => m.userId);
      const adders = DEMO_ITEMS.filter((i) => i.spaceId === id).flatMap((i) =>
        i.addedBy ? [i.addedBy.userId] : [],
      );
      expect(adders).not.toHaveLength(0);
      expect(members).toEqual(expect.arrayContaining(adders));
    },
  );

  describe("a space the reader creates as shared", () => {
    it("lets the reader invite people, with a link that names the space", async () => {
      const { spaces, sharing } = setUp();
      const created = await spaces.create({
        name: "Furniture",
        colour: "mist",
        kind: "shared",
      });
      expect(await sharing.hasInvited(created.id)).toBe(false);

      const invite = await sharing.createInvite(created.id);
      expect(await sharing.hasInvited(created.id)).toBe(true);
      expect(await sharing.previewInvite(invite.token)).toMatchObject({
        spaceName: "Furniture",
      });
      expect(await sharing.listMembers(created.id)).toHaveLength(1);
    });

    it("keeps refusing invites to a personal space", async () => {
      const { spaces, sharing } = setUp();
      const created = await spaces.create({ name: "Notes", colour: "sage" });
      await expect(sharing.createInvite(created.id)).rejects.toBeInstanceOf(
        SharingNotAllowedError,
      );
    });
  });

  it("takes a space the reader leaves out of their spaces", async () => {
    const { spaces, sharing } = setUp();
    await sharing.leaveSpace(DEMO_SPACE_IDS.club);
    expect((await spaces.list()).map((s) => s.id)).not.toContain(
      DEMO_SPACE_IDS.club,
    );
  });
});
