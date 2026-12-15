import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { ItemsRepositoryContext, useItems } from "@/features/items/use-items";
import { createInMemorySpacesRepository } from "@/features/spaces/spaces-repository";
import type { Space } from "@/features/spaces/space-schema";
import {
  SpacesRepositoryContext,
  useSpaces,
} from "@/features/spaces/use-spaces";
import { SHARED_POLL_MS } from "./shared-polling";
import { createInMemorySharingWorld } from "./sharing-repository";
import { SharingRepositoryContext, useMembers } from "./use-sharing";

const PERSONAL: Space = {
  id: "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f",
  name: "Reading",
  colour: "sage",
  createdAt: "2026-12-10T12:00:00.000Z",
};
const SHARED: Space = {
  id: "5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f",
  name: "Our travels",
  colour: "clay",
  createdAt: "2026-12-10T12:00:00.000Z",
  shared: true,
  role: "member",
};

function setup(spaces: Space[]) {
  const itemsRepository = createInMemoryItemsRepository();
  const spacesRepository = createInMemorySpacesRepository({ seed: spaces });
  const world = createInMemorySharingWorld();
  const owner = { id: "9b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8", name: "Wanjiru" };
  const sharedId = world.addSpace(owner, "Our travels", "shared");
  const listItems = vi.spyOn(itemsRepository, "list");
  const listSpaces = vi.spyOn(spacesRepository, "list");
  const sharing = world.repositoryFor(owner);
  const listMembers = vi.spyOn(sharing, "listMembers");
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <SpacesRepositoryContext.Provider value={spacesRepository}>
        <ItemsRepositoryContext.Provider value={itemsRepository}>
          <SharingRepositoryContext.Provider value={sharing}>
            {children}
          </SharingRepositoryContext.Provider>
        </ItemsRepositoryContext.Provider>
      </SpacesRepositoryContext.Provider>
    </QueryClientProvider>
  );
  return {
    client,
    wrapper,
    itemsRepository,
    sharedId,
    listItems,
    listSpaces,
    listMembers,
  };
}

const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("polling shared data (ADR 0012)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows another member's new item after one interval", async () => {
    const { wrapper, itemsRepository } = setup([PERSONAL, SHARED]);
    const { result } = renderHook(
      () => ({ items: useItems(), spaces: useSpaces() }),
      { wrapper },
    );
    await tick(0);
    expect(result.current.items.data).toEqual([]);

    // Another member's device writes; this one only sees it by asking again.
    await itemsRepository.save({
      spaceId: SHARED.id,
      url: "https://example.com/theirs",
      title: "Theirs",
      source: "Example",
      kind: "article",
      meta: "5 min",
    });
    await tick(SHARED_POLL_MS - 1);
    expect(result.current.items.data).toHaveLength(0);
    // The poll fires at the interval; react-query hands the result on a tick later.
    await tick(10);
    expect(result.current.items.data).toHaveLength(1);
  });

  it("asks for the space list again each interval while one is shared", async () => {
    const { wrapper, listSpaces } = setup([PERSONAL, SHARED]);
    renderHook(() => useSpaces(), { wrapper });
    await tick(0);
    expect(listSpaces).toHaveBeenCalledTimes(1);
    await tick(SHARED_POLL_MS);
    expect(listSpaces).toHaveBeenCalledTimes(2);
  });

  it("leaves personal spaces alone", async () => {
    const { wrapper, listItems, listSpaces } = setup([PERSONAL]);
    renderHook(() => ({ items: useItems(), spaces: useSpaces() }), { wrapper });
    await tick(0);
    await tick(SHARED_POLL_MS * 3);
    expect(listItems).toHaveBeenCalledTimes(1);
    expect(listSpaces).toHaveBeenCalledTimes(1);
  });

  it("asks for the members again each interval", async () => {
    const { wrapper, listMembers, sharedId } = setup([SHARED]);
    renderHook(() => useMembers(sharedId), { wrapper });
    await tick(0);
    expect(listMembers).toHaveBeenCalledTimes(1);
    await tick(SHARED_POLL_MS);
    expect(listMembers).toHaveBeenCalledTimes(2);
  });

  it("pauses while the page is hidden, and refetches on focus", async () => {
    const { wrapper, client, sharedId } = setup([SHARED]);
    renderHook(
      () => ({
        items: useItems(),
        spaces: useSpaces(),
        m: useMembers(sharedId),
      }),
      { wrapper },
    );
    await tick(0);
    for (const key of [["items"], ["spaces"], ["members", sharedId]]) {
      const options = client.getQueryCache().find({ queryKey: key })
        ?.observers[0]?.options;
      expect(options?.refetchIntervalInBackground).toBe(false);
      expect(options?.refetchOnWindowFocus).not.toBe(false);
    }
  });
});
