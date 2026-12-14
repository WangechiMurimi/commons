import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInMemorySpacesRepository } from "@/features/spaces/spaces-repository";
import type { Space } from "@/features/spaces/space-schema";
import { renderAt } from "@/test/render-app";
import { createSharingScene } from "./sharing-test-support";

describe("InvitePage", () => {
  it("previews the space and its owner before joining", async () => {
    const scene = createSharingScene();
    const { token } = await scene.ownerRepository.createInvite(scene.spaceId);
    await renderAt(`/invite/${token}`, {
      authRepository: scene.auth,
      sharingRepository: scene.sharing,
      spacesRepository: createInMemorySpacesRepository(),
    });

    expect(
      await screen.findByRole("heading", { name: "Join Our travels" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Wanjiru invited you/)).toBeInTheDocument();
    expect(await scene.sharing.listMembers(scene.spaceId)).toEqual([]);
  });

  it("joins the space and says so", async () => {
    const scene = createSharingScene();
    const { token } = await scene.ownerRepository.createInvite(scene.spaceId);
    await renderAt(`/invite/${token}`, {
      authRepository: scene.auth,
      sharingRepository: scene.sharing,
      spacesRepository: createInMemorySpacesRepository(),
    });

    await userEvent.click(
      await screen.findByRole("button", { name: "Join space" }),
    );

    expect(
      await screen.findByRole("heading", { name: "You've joined Our travels" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open Our travels" }),
    ).toHaveAttribute("href", `/s/${scene.spaceId}`);
    expect(await scene.sharing.listMembers(scene.spaceId)).toHaveLength(2);
  });

  it("explains a link that no longer works, without saying why", async () => {
    const scene = createSharingScene();
    const { token, inviteId } = await scene.ownerRepository.createInvite(
      scene.spaceId,
    );
    await scene.ownerRepository.revokeInvite(inviteId);
    await renderAt(`/invite/${token}`, {
      authRepository: scene.auth,
      sharingRepository: scene.sharing,
      spacesRepository: createInMemorySpacesRepository(),
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This invite link isn't valid any more.",
    );
    expect(
      screen.queryByRole("button", { name: "Join space" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to my spaces" }),
    ).toBeInTheDocument();
  });

  it("turns away a malformed link without asking the repository", async () => {
    const scene = createSharingScene();
    const preview = vi.spyOn(scene.sharing, "previewInvite");
    await renderAt("/invite/%20%20", {
      authRepository: scene.auth,
      sharingRepository: scene.sharing,
      spacesRepository: createInMemorySpacesRepository(),
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This invite link isn't valid any more.",
    );
    expect(preview).not.toHaveBeenCalled();
  });

  it("returns to the invite after signing in", async () => {
    const scene = createSharingScene({ signedIn: false });
    const { token } = await scene.ownerRepository.createInvite(scene.spaceId);
    await renderAt(`/invite/${token}`, {
      authRepository: scene.auth,
      sharingRepository: scene.sharing,
      spacesRepository: createInMemorySpacesRepository(),
    });

    await userEvent.type(
      await screen.findByLabelText("Email"),
      scene.reader.email,
    );
    await userEvent.type(
      screen.getByLabelText("Password"),
      scene.reader.password,
    );
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByRole("heading", { name: "Join Our travels" }),
    ).toBeInTheDocument();
  });

  it("moves focus to the heading once joined", async () => {
    const scene = createSharingScene();
    const { token } = await scene.ownerRepository.createInvite(scene.spaceId);
    await renderAt(`/invite/${token}`, {
      authRepository: scene.auth,
      sharingRepository: scene.sharing,
      spacesRepository: createInMemorySpacesRepository(),
    });

    await userEvent.click(
      await screen.findByRole("button", { name: "Join space" }),
    );

    expect(
      await screen.findByRole("heading", { name: "You've joined Our travels" }),
    ).toHaveFocus();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("names the owner as 'The owner' when they have no display name", async () => {
    const scene = createSharingScene();
    const unnamed = { id: crypto.randomUUID(), name: "" };
    const spaceId = scene.world.addSpace(unnamed, "Quiet corner", "shared");
    const { token } = await scene.world
      .repositoryFor(unnamed)
      .createInvite(spaceId);
    await renderAt(`/invite/${token}`, {
      authRepository: scene.auth,
      sharingRepository: scene.sharing,
      spacesRepository: createInMemorySpacesRepository(),
    });

    expect(
      await screen.findByRole("heading", { name: "Join Quiet corner" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("The owner invited you to this space."),
    ).toBeInTheDocument();
  });

  describe("a space the visitor is already in", () => {
    function listed(id: string, role: "owner" | "member"): Space {
      return {
        id,
        name: role === "owner" ? "Reading group" : "Our travels",
        colour: "clay",
        createdAt: "2026-12-10T12:00:00.000Z",
        shared: true,
        role,
      };
    }

    it("says so, with a way in, when a member opens a forwarded link", async () => {
      const scene = createSharingScene();
      const id = await scene.readerJoinedSpace();
      const { token } = await scene.ownerRepository.createInvite(id);
      await renderAt(`/invite/${token}`, {
        authRepository: scene.auth,
        sharingRepository: scene.sharing,
        spacesRepository: createInMemorySpacesRepository({
          seed: [listed(id, "member")],
        }),
      });

      expect(
        await screen.findByRole("heading", {
          name: "You're already in Our travels",
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Open Our travels" }),
      ).toHaveAttribute("href", `/s/${id}`);
      expect(
        screen.queryByRole("button", { name: "Join space" }),
      ).not.toBeInTheDocument();
    });

    it("says so when the owner opens their own link", async () => {
      const scene = createSharingScene();
      const id = await scene.readerOwnedSpace();
      const { token } = await scene.sharing.createInvite(id);
      await renderAt(`/invite/${token}`, {
        authRepository: scene.auth,
        sharingRepository: scene.sharing,
        spacesRepository: createInMemorySpacesRepository({
          seed: [listed(id, "owner")],
        }),
      });

      expect(
        await screen.findByRole("heading", {
          name: "You're already in Reading group",
        }),
      ).toBeInTheDocument();
    });

    // The name match is a guess, so a real member can say "different" and press Join.
    it("says so, with a way in, when a member presses Join after all", async () => {
      const scene = createSharingScene();
      const id = await scene.readerJoinedSpace();
      const { token } = await scene.ownerRepository.createInvite(id);
      await renderAt(`/invite/${token}`, {
        authRepository: scene.auth,
        sharingRepository: scene.sharing,
        spacesRepository: createInMemorySpacesRepository({
          seed: [listed(id, "member")],
        }),
      });

      await userEvent.click(
        await screen.findByRole("button", {
          name: "This is a different space",
        }),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Join space" }),
      );

      expect(
        await screen.findByRole("heading", {
          name: "You're already in Our travels",
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Open Our travels" }),
      ).toHaveAttribute("href", `/s/${id}`);
      expect(screen.queryByText(/isn't valid/)).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "This is a different space" }),
      ).not.toBeInTheDocument();
    });

    it("says so without a link when the space isn't in the list yet", async () => {
      const scene = createSharingScene();
      const id = await scene.readerJoinedSpace();
      const { token } = await scene.ownerRepository.createInvite(id);
      await renderAt(`/invite/${token}`, {
        authRepository: scene.auth,
        sharingRepository: scene.sharing,
        spacesRepository: createInMemorySpacesRepository(),
      });

      await userEvent.click(
        await screen.findByRole("button", { name: "Join space" }),
      );

      expect(
        await screen.findByRole("heading", {
          name: "You're already in Our travels",
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Open Our travels" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Back to my spaces" }),
      ).toBeInTheDocument();
    });

    it("still lets the visitor join a different space with the same name", async () => {
      const scene = createSharingScene();
      const { token } = await scene.ownerRepository.createInvite(scene.spaceId);
      await renderAt(`/invite/${token}`, {
        authRepository: scene.auth,
        sharingRepository: scene.sharing,
        spacesRepository: createInMemorySpacesRepository({
          seed: [listed("c0000000-0000-4000-8000-000000000009", "member")],
        }),
      });

      await userEvent.click(
        await screen.findByRole("button", {
          name: "This is a different space",
        }),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Join space" }),
      );

      expect(
        await screen.findByRole("heading", {
          name: "You've joined Our travels",
        }),
      ).toBeInTheDocument();
    });
  });
});
