import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { DEMO_ITEMS, DEMO_SPACE_IDS } from "@/app/demo-data";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import type { Item } from "@/features/items/item-schema";
import { renderAt } from "@/test/render-app";

const YOUTUBE = "https://www.youtube.com/watch?v=slow-design";

function fillerItems(count: number, spaceId: string): Item[] {
  const template = DEMO_ITEMS.find((i) => i.status === "waiting");
  if (!template) throw new Error("demo data has no waiting item");
  return Array.from({ length: count }, (_, n) => ({
    ...template,
    id: `00000000-0000-4000-8000-f${String(n).padStart(11, "0")}`,
    spaceId,
    url: `https://example.com/filler-${n}`,
  }));
}

function renderFull(extra: Item[]) {
  const repo = createInMemoryItemsRepository({
    seed: [...DEMO_ITEMS, ...extra],
  });
  render(
    <AppProviders itemsRepository={repo}>
      <MemoryRouter initialEntries={["/save"]}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  );
}

describe("SaveSheetPage", () => {
  it("shows a preview for a pasted YouTube link", async () => {
    const user = userEvent.setup();
    await renderAt("/save");
    await user.type(await screen.findByLabelText("Link"), YOUTUBE);
    expect(screen.getByText("Slow design")).toBeInTheDocument();
    expect(screen.getByText("YouTube · Video")).toBeInTheDocument();
  });

  it("saves to a space, confirms, and resets on Save another", async () => {
    const user = userEvent.setup();
    await renderAt("/save");
    await user.type(await screen.findByLabelText("Link"), YOUTUBE);
    await user.click(screen.getByRole("radio", { name: /Little joys/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByRole("heading", { name: "Saved to Little joys" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to Little joys" }),
    ).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Save another" }));
    expect(await screen.findByLabelText("Link")).toHaveValue("");
  });

  it("refuses a link already in the chosen space", async () => {
    const user = userEvent.setup();
    await renderAt("/save");
    await user.type(await screen.findByLabelText("Link"), YOUTUBE);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: /Saved to/ });
    await user.click(screen.getByRole("button", { name: "Save another" }));
    await user.type(await screen.findByLabelText("Link"), YOUTUBE);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This link is already in Design.",
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("blocks Save on a full personal space and offers to review it", async () => {
    const user = userEvent.setup();
    renderFull(fillerItems(30, DEMO_SPACE_IDS.design));
    await user.type(await screen.findByLabelText("Link"), YOUTUBE);
    await user.click(await screen.findByRole("radio", { name: /Design/ }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Design is full. Review it to make room.",
    );
    expect(
      screen.getByRole("link", { name: "Review Design →" }),
    ).toHaveAttribute("href", `/s/${DEMO_SPACE_IDS.design}`);
  });

  it("blocks Save on a shared space at its limit while others stay open", async () => {
    const user = userEvent.setup();
    renderFull(fillerItems(30, DEMO_SPACE_IDS.travels));
    await user.type(await screen.findByLabelText("Link"), YOUTUBE);
    await user.click(await screen.findByRole("radio", { name: /Our travels/ }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(
      screen.getByRole("link", { name: "Review Our travels →" }),
    ).toHaveAttribute("href", `/s/${DEMO_SPACE_IDS.travels}`);

    await user.click(screen.getByRole("radio", { name: /Design/ }));
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(screen.queryByRole("link", { name: /^Review/ })).toBeNull();
  });

  it("prefills the link from ?url=", async () => {
    await renderAt(`/save?url=${encodeURIComponent(YOUTUBE)}`);
    await waitFor(() =>
      expect(screen.getByLabelText("Link")).toHaveValue(YOUTUBE),
    );
  });

  it("prefills the link from a share's ?text= when url is missing", async () => {
    await renderAt(
      `/save?title=Slow&text=${encodeURIComponent(`Look ${YOUTUBE}`)}`,
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Link")).toHaveValue(YOUTUBE),
    );
    expect(screen.getByText("Slow")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("saves a shared title as the item's title", async () => {
    const user = userEvent.setup();
    const repo = createInMemoryItemsRepository({ seed: DEMO_ITEMS });
    await renderAt(
      `/save?url=${encodeURIComponent(YOUTUBE)}&title=${encodeURIComponent("  A talk on\n slow design ")}`,
      { itemsRepository: repo },
    );
    expect(await screen.findByText("A talk on slow design")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: /Saved to/ });
    const saved = (await repo.list()).find((i) => i.url === YOUTUBE);
    expect(saved?.title).toBe("A talk on slow design");
  });

  it("guesses the title again once the shared link is replaced", async () => {
    const user = userEvent.setup();
    await renderAt(
      `/save?url=${encodeURIComponent("https://example.com/x")}&title=Shared+page`,
    );
    const link = await screen.findByLabelText("Link");
    await user.clear(link);
    await user.type(link, YOUTUBE);
    expect(screen.getByText("Slow design")).toBeInTheDocument();
    expect(screen.queryByText("Shared page")).toBeNull();
  });

  it("leaves the link empty, with no error, when ?text= has no link", async () => {
    await renderAt("/save?text=nothing+to+see");
    expect(await screen.findByLabelText("Link")).toHaveValue("");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("saves a pasted link", async () => {
    const user = userEvent.setup();
    await renderAt("/save");
    await user.click(await screen.findByLabelText("Link"));
    await user.paste(YOUTUBE);
    expect(screen.getByLabelText("Link")).toHaveValue(YOUTUBE);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByRole("heading", { name: /Saved to/ }),
    ).toBeInTheDocument();
  });

  it("tells people to drag the bookmarklet to their bookmarks bar", async () => {
    await renderAt("/save");
    expect(
      await screen.findByRole("link", { name: "+ Send to Commons" }),
    ).toHaveAccessibleDescription(/Drag this to your bookmarks bar/);
  });

  it("ignores a ?url= that is not an http link", async () => {
    await renderAt(`/save?url=${encodeURIComponent("javascript:alert(1)")}`);
    expect(await screen.findByLabelText("Link")).toHaveValue("");
  });
});
