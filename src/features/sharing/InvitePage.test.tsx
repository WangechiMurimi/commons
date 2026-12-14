import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "@/test/render-app";
import { createSharingScene } from "./sharing-test-support";

describe("InvitePage", () => {
  it("previews the space and its owner before joining", async () => {
    const scene = createSharingScene();
    const { token } = await scene.ownerRepository.createInvite(scene.spaceId);
    await renderAt(`/invite/${token}`, {
      authRepository: scene.auth,
      sharingRepository: scene.sharing,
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

  it("returns to the invite after signing in", async () => {
    const scene = createSharingScene({ signedIn: false });
    const { token } = await scene.ownerRepository.createInvite(scene.spaceId);
    await renderAt(`/invite/${token}`, {
      authRepository: scene.auth,
      sharingRepository: scene.sharing,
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
});
