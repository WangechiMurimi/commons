import { act, renderHook, waitFor } from "@testing-library/react";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AppProviders } from "@/app/providers";
import type { SpaceNote } from "./space-note-schema";
import { createInMemorySpaceNotesRepository } from "./space-notes-repository";
import { useSaveSpaceNote, useSpaceNote } from "./use-space-note";

const SPACE_ID = "00000000-0000-4000-8000-000000000001";
const SAME_TIME = "2026-12-02T09:00:00.000Z";
const note = (body: string, version: number): SpaceNote => ({
  spaceId: SPACE_ID,
  body,
  updatedAt: SAME_TIME,
  version,
});

describe("writing a saved note to the cache", () => {
  // Every note here shares one updatedAt: only the version says which came later.
  async function replyTo(cachedVersion: number, reply: SpaceNote) {
    const inner = createInMemorySpaceNotesRepository();
    const repository = { ...inner, save: vi.fn().mockResolvedValue(reply) };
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
    act(() =>
      result.current.client.setQueryData(
        ["space-note", SPACE_ID],
        note("cached", cachedVersion),
      ),
    );

    await act(() =>
      result.current.saved.mutateAsync({
        body: "reply",
        expectedVersion: cachedVersion,
      }),
    );

    await waitFor(() => expect(result.current.saved.isSuccess).toBe(true));
    return result.current.client.getQueryData<SpaceNote>([
      "space-note",
      SPACE_ID,
    ]);
  }

  it.each([
    ["older than", 2],
    ["the same version as", 3],
  ])("ignores a reply that is %s what the cache holds", async (_, version) => {
    expect((await replyTo(3, note("reply", version)))?.body).toBe("cached");
  });

  it("takes a reply with a later version", async () => {
    expect((await replyTo(3, note("reply", 4)))?.body).toBe("reply");
  });
});
