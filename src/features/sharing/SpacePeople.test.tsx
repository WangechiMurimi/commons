import { QueryClient } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { AppProviders } from "@/app/providers";
import type { Space } from "@/features/spaces/space-schema";
import { SpacePeople } from "./SpacePeople";
import { createSharingScene } from "./sharing-test-support";

function spaceOf(id: string, role: "owner" | "member"): Space {
  return {
    id,
    name: role === "owner" ? "Reading group" : "Our travels",
    colour: "clay",
    createdAt: "2026-12-10T12:00:00.000Z",
    shared: true,
    role,
  };
}

function renderPeople(
  scene: ReturnType<typeof createSharingScene>,
  space: Space,
) {
  render(
    <AppProviders
      authRepository={scene.auth}
      sharingRepository={scene.sharing}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={["/s/x"]}>
        <Routes>
          <Route path="/s/x" element={<SpacePeople space={space} />} />
          <Route path="/" element={<h1>Home</h1>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

async function openDialog() {
  await userEvent.click(screen.getByRole("button", { name: "People" }));
  return screen.findByRole("dialog", { name: /People in/ });
}

describe("SpacePeople", () => {
  it("lists the members, owner first", async () => {
    const scene = createSharingScene();
    const id = await scene.readerJoinedSpace();
    renderPeople(scene, spaceOf(id, "member"));

    const dialog = await openDialog();
    const members = await within(dialog).findAllByRole("listitem");
    expect(members).toHaveLength(2);
    expect(members[0]).toHaveTextContent("Wanjiru");
    expect(members[0]).toHaveTextContent("Owner");
    expect(members[1]).toHaveTextContent("Reader");
  });

  it("lets the owner create a single-use link that expires in 7 days", async () => {
    const scene = createSharingScene();
    const id = await scene.readerOwnedSpace();
    renderPeople(scene, spaceOf(id, "owner"));
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });

    const dialog = await openDialog();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create invite link" }),
    );

    const link = await within(dialog).findByLabelText("Invite link");
    expect((link as HTMLInputElement).value).toMatch(/\/invite\/\S{20,}$/);
    expect(dialog).toHaveTextContent("works once");
    expect(dialog).toHaveTextContent("7 days");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Copy link" }),
    );
    expect(writeText).toHaveBeenCalledWith((link as HTMLInputElement).value);
    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      "Link copied",
    );
  });

  it("cancels the link so it no longer works", async () => {
    const scene = createSharingScene();
    const id = await scene.readerOwnedSpace();
    renderPeople(scene, spaceOf(id, "owner"));

    const dialog = await openDialog();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create invite link" }),
    );
    const link = await within(dialog).findByLabelText("Invite link");
    const token = (link as HTMLInputElement).value.split("/invite/")[1] ?? "";
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel this link" }),
    );

    expect(
      await within(dialog).findByRole("button", { name: "Create invite link" }),
    ).toBeInTheDocument();
    await expect(scene.ownerRepository.previewInvite(token)).rejects.toThrow();
  });

  it("offers a member no way to invite or remove anyone", async () => {
    const scene = createSharingScene();
    const id = await scene.readerJoinedSpace();
    renderPeople(scene, spaceOf(id, "member"));

    const dialog = await openDialog();
    await within(dialog).findAllByRole("listitem");
    expect(
      within(dialog).queryByRole("button", { name: "Create invite link" }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: /^Remove/ }),
    ).not.toBeInTheDocument();
  });

  it("lets the owner remove a member", async () => {
    const scene = createSharingScene();
    const id = await scene.readerOwnedSpace();
    const { token } = await scene.sharing.createInvite(id);
    await scene.world
      .repositoryFor({
        id: "d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f70",
        name: "Kamau",
      })
      .acceptInvite(token);
    renderPeople(scene, spaceOf(id, "owner"));

    const dialog = await openDialog();
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Remove Kamau" }),
    );

    expect(await within(dialog).findAllByRole("listitem")).toHaveLength(1);
    expect(dialog).not.toHaveTextContent("Kamau");
  });

  it("asks before leaving, says the member's items stay, then leaves", async () => {
    const scene = createSharingScene();
    const id = await scene.readerJoinedSpace();
    renderPeople(scene, spaceOf(id, "member"));

    const dialog = await openDialog();
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Leave space" }),
    );
    expect(dialog).toHaveTextContent("Items you added stay");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Leave Our travels" }),
    );

    expect(
      await screen.findByRole("heading", { name: "Home" }),
    ).toBeInTheDocument();
    expect(await scene.ownerRepository.listMembers(id)).toHaveLength(1);
  });

  it("keeps the member in the space when they back out of leaving", async () => {
    const scene = createSharingScene();
    const id = await scene.readerJoinedSpace();
    renderPeople(scene, spaceOf(id, "member"));

    const dialog = await openDialog();
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Leave space" }),
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Stay" }));

    expect(
      within(dialog).getByRole("button", { name: "Leave space" }),
    ).toBeInTheDocument();
    expect(await scene.ownerRepository.listMembers(id)).toHaveLength(2);
  });

  it("renders nothing for a space that isn't shared", () => {
    const scene = createSharingScene();
    renderPeople(scene, { ...spaceOf("x", "owner"), shared: false });
    expect(
      screen.queryByRole("button", { name: "People" }),
    ).not.toBeInTheDocument();
  });
});
