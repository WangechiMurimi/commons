import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { AppProviders } from "@/app/providers";
import { DEMO_SPACE_IDS } from "@/app/demo-data";
import type { Item } from "@/features/items/item-schema";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { PERSONAL_CAPACITY } from "@/features/items/rules";
import { RecentlyDeletedPage } from "./RecentlyDeletedPage";

const released: Item = {
  id: "00000000-0000-4000-8000-0000000000c1",
  spaceId: DEMO_SPACE_IDS.design,
  url: "https://example.com/a",
  title: "Defaults are decisions",
  source: "RSS",
  kind: "article",
  meta: "6 min read",
  expiresAt: "2099-01-01T00:00:00.000Z",
  status: "let-go",
  letGoReason: "Released",
  swapBonusUsed: false,
  notFinishedBonusUsed: false,
  restoreDaysUsed: 0,
};

function renderPage(seed: Item[]) {
  const repository = createInMemoryItemsRepository({ seed });
  render(
    <AppProviders itemsRepository={repository}>
      <MemoryRouter>
        <RecentlyDeletedPage />
      </MemoryRouter>
    </AppProviders>,
  );
  return repository;
}

describe("RecentlyDeletedPage", () => {
  it("shows an empty state", async () => {
    renderPage([]);
    expect(
      screen.getByRole("heading", { name: "Let go", level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Nothing here.")).toBeInTheDocument();
  });

  it("lists a released item with its reason and restores it", async () => {
    const user = userEvent.setup();
    const repository = renderPage([released]);
    const row = await screen.findByRole("listitem");
    expect(row).toHaveTextContent("Defaults are decisions");
    expect(row).toHaveTextContent("Design · Released");
    expect(row).toHaveTextContent("30 days left");

    await user.click(
      screen.getByRole("button", { name: "Restore Defaults are decisions" }),
    );
    expect(await screen.findByText("Nothing here.")).toBeInTheDocument();
    expect((await repository.list())[0]?.status).toBe("waiting");
  });

  it("keeps the item in Let go and says so when its space has no free slot", async () => {
    const user = userEvent.setup();
    const personal = Array.from(
      { length: PERSONAL_CAPACITY },
      (_, n): Item => ({
        ...released,
        id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
        url: `https://example.com/full-${n}`,
        status: "waiting",
        letGoReason: undefined,
      }),
    );
    const repository = renderPage([released, ...personal]);
    const spy = vi.spyOn(repository, "restore");

    await user.click(
      await screen.findByRole("button", {
        name: "Restore Defaults are decisions",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Design is full. Defaults are decisions stays in Let go.",
    );
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByRole("listitem")).toHaveTextContent(
      "Defaults are decisions",
    );
  });

  it("keeps the item in Let go when its space has been deleted", async () => {
    const user = userEvent.setup();
    const repository = renderPage([
      { ...released, spaceId: "00000000-0000-4000-8000-00000000dead" },
    ]);
    const spy = vi.spyOn(repository, "restore");

    await user.click(
      await screen.findByRole("button", {
        name: "Restore Defaults are decisions",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Its space was deleted. Defaults are decisions stays in Let go.",
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it("counts down each item's own days until it is deleted for good", async () => {
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    renderPage([{ ...released, deletedAt: tenDaysAgo.toISOString() }]);
    expect(await screen.findByRole("listitem")).toHaveTextContent(
      "20 days left",
    );
  });

  describe("an expired item", () => {
    const expired = (restoreDaysUsed: number): Item => ({
      ...released,
      letGoReason: "Expired",
      restoreDaysUsed,
    });

    it("offers to restore it for 7 days or 2 weeks", async () => {
      const user = userEvent.setup();
      const repository = renderPage([expired(0)]);
      const spy = vi.spyOn(repository, "restore");
      expect(
        await screen.findByRole("button", {
          name: "Restore Defaults are decisions for 7 days",
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", {
          name: "Restore Defaults are decisions",
        }),
      ).not.toBeInTheDocument();

      await user.click(
        screen.getByRole("button", {
          name: "Restore Defaults are decisions for 2 weeks",
        }),
      );
      expect(spy).toHaveBeenCalledWith(released.id, 14);
      expect(await screen.findByText("Nothing here.")).toBeInTheDocument();
    });

    it("offers only 7 days after one 7-day restore", async () => {
      renderPage([expired(7)]);
      expect(
        await screen.findByRole("button", {
          name: "Restore Defaults are decisions for 7 days",
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", {
          name: "Restore Defaults are decisions for 2 weeks",
        }),
      ).not.toBeInTheDocument();
    });

    it("says when no restores are left", async () => {
      renderPage([expired(14)]);
      const row = await screen.findByRole("listitem");
      expect(row).toHaveTextContent("No restores left");
      expect(screen.queryByRole("button", { name: /^Restore / })).toBeNull();
    });
  });
});
