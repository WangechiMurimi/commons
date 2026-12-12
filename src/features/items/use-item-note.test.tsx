import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AppProviders } from "@/app/providers";
import {
  createInMemoryItemsRepository,
  ItemNoteError,
} from "./items-repository";
import { testItem } from "./test-item";
import { useUpdateItemNote } from "./use-item-note";

const ITEM_ID = "c0000000-0000-0000-0000-000000000001";
const UNKNOWN_ID = "c0000000-0000-0000-0000-000000000009";

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <AppProviders
        itemsRepository={createInMemoryItemsRepository({
          seed: [testItem(ITEM_ID)],
        })}
        queryClient={queryClient}
      >
        {children}
      </AppProviders>
    );
  }
  return { wrapper, invalidate };
}

describe("useUpdateItemNote", () => {
  it("saves the note and refreshes item queries", async () => {
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useUpdateItemNote(), { wrapper });
    act(() => {
      result.current.mutate({ itemId: ITEM_ID, note: "Watch the ending" });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({
      itemId: ITEM_ID,
      note: "Watch the ending",
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["items"] });
  });

  it("exposes a refused update as an ItemNoteError", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useUpdateItemNote(), { wrapper });
    act(() => {
      result.current.mutate({ itemId: UNKNOWN_ID, note: "Hi" });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ItemNoteError);
  });

  it("needs AppProviders", () => {
    expect(() => renderHook(() => useUpdateItemNote())).toThrow(
      "Item hooks must be used inside <AppProviders>",
    );
  });
});
