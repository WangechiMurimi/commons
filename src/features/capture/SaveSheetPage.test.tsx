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

function fillerItems(count: number): Item[] {
  const template = DEMO_ITEMS.find((i) => i.status === "waiting");
  if (!template) throw new Error("demo data has no waiting item");
  return Array.from({ length: count }, (_, n) => ({
    ...template,
    id: `00000000-0000-4000-8000-f${String(n).padStart(11, "0")}`,
    spaceId: DEMO_SPACE_IDS.design,
    url: `https://example.com/filler-${n}`,
  }));
}

describe("SaveSheetPage", () => {
  it("shows a preview for a pasted YouTube link", async () => {
    const user = userEvent.setup();
    renderAt("/save");
    await user.type(await screen.findByLabelText("Link"), YOUTUBE);
    expect(screen.getByText("Slow design")).toBeInTheDocument();
    expect(screen.getByText("YouTube · Video")).toBeInTheDocument();
  });

  it("saves to a space, confirms, and resets on Save another", async () => {
    const user = userEvent.setup();
    renderAt("/save");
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
    renderAt("/save");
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

  it("disables full personal spaces and offers a review", async () => {
    const repo = createInMemoryItemsRepository({
      seed: [
        ...DEMO_ITEMS.filter((i) => i.spaceId === DEMO_SPACE_IDS.travels),
        ...fillerItems(30),
      ],
    });
    render(
      <AppProviders itemsRepository={repo}>
        <MemoryRouter initialEntries={["/save"]}>
          <App />
        </MemoryRouter>
      </AppProviders>,
    );
    expect(
      await screen.findByRole("link", { name: "Review a space →" }),
    ).toBeInTheDocument();
    const design = screen.getByRole("radio", { name: /Design/ });
    expect(design).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Our travels/ })).toBeEnabled();
  });

  it("prefills the link from ?url=", async () => {
    renderAt(`/save?url=${encodeURIComponent(YOUTUBE)}`);
    await waitFor(() =>
      expect(screen.getByLabelText("Link")).toHaveValue(YOUTUBE),
    );
  });

  it("ignores a ?url= that is not an http link", async () => {
    renderAt(`/save?url=${encodeURIComponent("javascript:alert(1)")}`);
    expect(await screen.findByLabelText("Link")).toHaveValue("");
  });
});
