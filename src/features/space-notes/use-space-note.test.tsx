import { act, renderHook, waitFor } from "@testing-library/react";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AppProviders } from "@/app/providers";
import type { SpaceNote } from "./space-note-schema";
import { createInMemorySpaceNotesRepository } from "./space-notes-repository";
import { useSaveSpaceNote, useSpaceNote } from "./use-space-note";

const SPACE_ID = "00000000-0000-4000-8000-000000000001";
const note = (body: string, updatedAt: string): SpaceNote => ({
  spaceId: SPACE_ID,
  body,
  updatedAt,
});

describe("writing a saved note to the cache", () => {
  it("ignores a reply that is older than what the cache already holds", async () => {
    const inner = createInMemorySpaceNotesRepository();
    const late = note("old", "2026-12-02T09:00:00.000Z");
    const repository = { ...inner, save: vi.fn().mockResolvedValue(late) };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AppProviders spaceNotesRepository={repository}>{children}</AppProviders>
    );
    const { result } = renderHook(
      () => ({
        client: useQueryClient(),
        saved: useSaveSpaceNote(SPACE_ID),
        read: useSpaceNote(SPACE_ID),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.read.isSuccess).toBe(true));
    const newer = note("new", "2026-12-02T09:00:05.000Z");
    act(() =>
      result.current.client.setQueryData(["space-note", SPACE_ID], newer),
    );

    await act(() => result.current.saved.mutateAsync("old"));

    await waitFor(() => expect(result.current.saved.isSuccess).toBe(true));
    expect(
      result.current.client.getQueryData(["space-note", SPACE_ID]),
    ).toEqual(newer);
  });
});
