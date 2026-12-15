import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEMO_ITEMS, DEMO_SPACE_IDS } from "@/app/demo-data";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { SHARED_POLL_MS } from "@/features/sharing/shared-polling";
import { renderAt, stubDesktop } from "@/test/render-app";

const main = () => screen.getByRole("main");

describe("SpacePage in a shared space while others add items", () => {
  beforeEach(() => {
    stubDesktop();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows another member's new item after a poll without moving the top card", async () => {
    // Its own setup: user-event has to advance the fake clock the poll runs on.
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    // One repository stands for the server both members talk to.
    const itemsRepository = createInMemoryItemsRepository({
      // Far from expiring, so the new item is the most urgent one and would take the top if dealt by urgency.
      seed: DEMO_ITEMS.map((item) =>
        item.spaceId === DEMO_SPACE_IDS.travels
          ? { ...item, expiresAt: "2099-01-01T00:00:00.000Z" }
          : item,
      ),
    });
    await renderAt(`/s/${DEMO_SPACE_IDS.travels}`, { itemsRepository });
    // The workspace's <main> is replaced once the space loads, so wait for the deck first.
    await screen.findByRole("button", { name: "Later" });
    const topTitle = within(main()).getByRole("heading", {
      level: 2,
    }).textContent;

    await itemsRepository.save({
      spaceId: DEMO_SPACE_IDS.travels,
      url: "https://example.com/from-kamau",
      title: "Kamau's new find",
      source: "Example",
      kind: "article",
      meta: "4 min",
    });
    await act(() => vi.advanceTimersByTimeAsync(SHARED_POLL_MS + 100));

    // The card in front of the reader hasn't changed ...
    expect(within(main()).getByRole("heading", { level: 2 })).toHaveTextContent(
      topTitle ?? "",
    );
    // ... and the new one is waiting behind the rest.
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      const heading = within(main()).queryByRole("heading", { level: 2 });
      if (!heading) break;
      seen.push(heading.textContent ?? "");
      if (seen.at(-1) === "Kamau's new find") break;
      await user.click(within(main()).getByRole("button", { name: "Later" }));
    }
    expect(seen.at(-1)).toBe("Kamau's new find");
  });
});
