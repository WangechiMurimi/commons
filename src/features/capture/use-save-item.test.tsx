import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AppProviders } from "@/app/providers";
import {
  createInMemoryCaptureRepository,
  SaveItemError,
} from "./capture-repository";
import { useSaveItem } from "./use-save-item";

const ANIMALS = "a0000000-0000-0000-0000-000000000001";

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return (
    <AppProviders
      captureRepository={createInMemoryCaptureRepository({
        spaces: [{ id: ANIMALS, kind: "personal" }],
        personalCapacity: 1,
      })}
      queryClient={queryClient}
    >
      {children}
    </AppProviders>
  );
}

describe("useSaveItem", () => {
  it("saves a link and returns the outcome", async () => {
    const { result } = renderHook(() => useSaveItem(), { wrapper });
    act(() => {
      result.current.mutate({ spaceId: ANIMALS, url: "https://e.com/a" });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.outcome).toBe("saved");
  });

  it("exposes a refused save as a SaveItemError", async () => {
    const { result } = renderHook(() => useSaveItem(), { wrapper });
    await act(async () => {
      await result.current
        .mutateAsync({ spaceId: ANIMALS, url: "https://e.com/a" })
        .catch(() => undefined);
    });
    act(() => {
      result.current.mutate({ spaceId: ANIMALS, url: "https://e.com/b" });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(SaveItemError);
    expect(result.current.error).toMatchObject({ code: "space_full" });
  });

  it("needs AppProviders", () => {
    expect(() => renderHook(() => useSaveItem())).toThrow(
      "useSaveItem must be used inside <AppProviders>",
    );
  });
});
