import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { createInMemoryFeedsRepository } from "./feeds-repository";
import {
  FeedsRepositoryContext,
  useAddFeed,
  useFeeds,
  useRemoveFeed,
} from "./use-feeds";

const SPACE = "a0000000-0000-0000-0000-000000000001";

function setup() {
  const repository = createInMemoryFeedsRepository();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <FeedsRepositoryContext.Provider value={repository}>
        {children}
      </FeedsRepositoryContext.Provider>
    </QueryClientProvider>
  );
  return { repository, wrapper };
}

describe("feed hooks", () => {
  it("lists nothing at first", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useFeeds(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([]));
  });

  it("shows a feed once it has been added, and not after it is removed", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(
      () => ({
        feeds: useFeeds(),
        add: useAddFeed(),
        remove: useRemoveFeed(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.feeds.data).toEqual([]));

    await act(() =>
      result.current.add.mutateAsync({
        url: "https://example.com/feed.xml",
        spaceId: SPACE,
      }),
    );
    await waitFor(() => expect(result.current.feeds.data).toHaveLength(1));

    const id = result.current.feeds.data?.[0]?.id ?? "";
    await act(() => result.current.remove.mutateAsync(id));
    await waitFor(() => expect(result.current.feeds.data).toEqual([]));
  });

  it("reports a duplicate as the mutation's error", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useAddFeed(), { wrapper });
    const feed = { url: "https://example.com/feed.xml", spaceId: SPACE };
    await act(() => result.current.mutateAsync(feed));
    await act(async () => {
      await result.current.mutateAsync(feed).catch(() => {});
    });
    await waitFor(() =>
      expect(result.current.error?.name).toBe("DuplicateFeedError"),
    );
  });

  it("needs a provider", () => {
    const client = new QueryClient();
    expect(() =>
      renderHook(() => useFeeds(), {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      }),
    ).toThrow("inside <AppProviders>");
  });
});
