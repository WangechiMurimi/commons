import { QueryClient } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AppProviders } from "@/app/providers";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { testItem } from "@/features/items/test-item";
import type { Space } from "@/features/spaces/space-schema";
import { SharedSpaceBar } from "./SharedSpaceBar";
import { createSharingScene, OWNER } from "./sharing-test-support";

const KAMAU = { userId: OWNER.id, name: "Wanjiru" };

async function renderBar(
  scene: ReturnType<typeof createSharingScene>,
  spaceId: string,
  items: ReturnType<typeof testItem>[],
  shared = true,
) {
  const space: Space = {
    id: spaceId,
    name: "Our travels",
    colour: "clay",
    createdAt: "2026-12-10T12:00:00.000Z",
    shared,
    role: "member",
  };
  render(
    <AppProviders
      authRepository={scene.auth}
      sharingRepository={scene.sharing}
      itemsRepository={createInMemoryItemsRepository({ seed: items })}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <SharedSpaceBar space={space} />
      </MemoryRouter>
    </AppProviders>,
  );
}

describe("SharedSpaceBar", () => {
  it("counts items others added since the member last opened the space", async () => {
    const scene = createSharingScene();
    const id = await scene.readerJoinedSpace();
    await scene.sharing.markOpened(id);
    const items = [
      testItem("b0000000-0000-0000-0000-000000000001", {
        spaceId: id,
        addedBy: KAMAU,
        addedAt: "2020-01-01T00:00:00.000Z",
      }),
      testItem("b0000000-0000-0000-0000-000000000002", {
        spaceId: id,
        addedBy: KAMAU,
        addedAt: "2099-01-01T00:00:00.000Z",
      }),
      testItem("b0000000-0000-0000-0000-000000000003", {
        spaceId: id,
        addedBy: KAMAU,
        addedAt: "2099-01-02T00:00:00.000Z",
      }),
    ];
    await renderBar(scene, id, items);

    expect(
      await screen.findByText("2 new since you last opened"),
    ).toBeInTheDocument();
  });

  it("doesn't count the member's own items or items in another space", async () => {
    const scene = createSharingScene();
    const id = await scene.readerJoinedSpace();
    await scene.sharing.markOpened(id);
    const session = await scene.auth.getSession();
    const mine = { userId: session?.userId ?? "", name: "Reader" };
    const items = [
      testItem("b0000000-0000-0000-0000-000000000001", {
        spaceId: id,
        addedBy: mine,
        addedAt: "2099-01-01T00:00:00.000Z",
      }),
      testItem("b0000000-0000-0000-0000-000000000002", {
        spaceId: "c0000000-0000-0000-0000-000000000009",
        addedBy: KAMAU,
        addedAt: "2099-01-01T00:00:00.000Z",
      }),
      // The one that should count. Waiting for its count means the visit has been
      // recorded, so the two above really were filtered out rather than not yet counted.
      testItem("b0000000-0000-0000-0000-000000000003", {
        spaceId: id,
        addedBy: KAMAU,
        addedAt: "2099-01-01T00:00:00.000Z",
      }),
    ];
    await renderBar(scene, id, items);

    expect(
      await screen.findByText("1 new since you last opened"),
    ).toBeInTheDocument();
  });

  it("doesn't count released items", async () => {
    const scene = createSharingScene();
    const id = await scene.readerJoinedSpace();
    await scene.sharing.markOpened(id);
    const items = [
      testItem("b0000000-0000-0000-0000-000000000001", {
        spaceId: id,
        addedBy: KAMAU,
        addedAt: "2099-01-01T00:00:00.000Z",
        status: "let-go",
      }),
      testItem("b0000000-0000-0000-0000-000000000002", {
        spaceId: id,
        addedBy: KAMAU,
        addedAt: "2099-01-01T00:00:00.000Z",
      }),
    ];
    await renderBar(scene, id, items);

    expect(
      await screen.findByText("1 new since you last opened"),
    ).toBeInTheDocument();
  });

  // With no earlier visit there is nothing to be new since, and the deck shows it all.
  it("says nothing about new items on a first visit", async () => {
    const scene = createSharingScene();
    const id = await scene.readerJoinedSpace();
    const items = [
      testItem("b0000000-0000-0000-0000-000000000001", {
        spaceId: id,
        addedBy: KAMAU,
        addedAt: "2020-01-01T00:00:00.000Z",
      }),
    ];
    await renderBar(scene, id, items);

    await screen.findByRole("button", { name: "People" });
    await vi.waitFor(async () => {
      const mine = (await scene.sharing.listMembers(id)).find(
        (m) => m.name === "Reader",
      );
      expect(mine?.lastOpenedAt).not.toBeNull();
    });
    expect(screen.queryByText(/new since/)).not.toBeInTheDocument();
  });

  it("records the visit, so the next one counts from now", async () => {
    const scene = createSharingScene();
    const id = await scene.readerJoinedSpace();
    await renderBar(scene, id, []);

    await screen.findByRole("button", { name: "People" });
    await vi.waitFor(async () => {
      const mine = (await scene.sharing.listMembers(id)).find(
        (m) => m.name === "Reader",
      );
      expect(mine?.lastOpenedAt).not.toBeNull();
    });
  });

  it("renders nothing in a space that isn't shared", async () => {
    const scene = createSharingScene();
    await renderBar(scene, "d0000000-0000-0000-0000-000000000001", [], false);
    expect(screen.queryByRole("button", { name: "People" })).toBeNull();
  });
});
