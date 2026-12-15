import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { testItem } from "@/features/items/test-item";
import { ItemGrid } from "./ItemGrid";

describe("ItemGrid gone items", () => {
  const live = testItem("l1", { title: "Still there" });
  const gone = testItem("g1", {
    title: "Taken down",
    goneAt: "2026-12-10T08:00:00.000Z",
  });

  it("marks a gone row and still offers Release on it", async () => {
    const onRelease = vi.fn();
    render(
      <ItemGrid items={[live, gone]} onRelease={onRelease} onOpen={vi.fn()} />,
    );

    const [liveRow, goneRow] = screen.getAllByRole("listitem");
    if (!liveRow || !goneRow) throw new Error("expected two rows");
    expect(within(liveRow).queryByText(/gone from the source/i)).toBeNull();
    expect(within(goneRow).getByText(/gone from the source/i)).toBeVisible();

    await userEvent.click(
      within(goneRow).getByRole("button", { name: "Release Taken down" }),
    );
    expect(onRelease).toHaveBeenCalledWith(gone);
  });

  it("loads no frame for a gone row whose link would embed", () => {
    const { container } = render(
      <ItemGrid
        items={[
          testItem("g2", {
            kind: "video",
            title: "Taken down video",
            url: "https://youtu.be/dQw4w9WgXcQ",
            goneAt: "2026-12-10T08:00:00.000Z",
          }),
        ]}
        onRelease={vi.fn()}
        onOpen={vi.fn()}
      />,
    );
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByText(/gone from the source/i)).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Release Taken down video" }),
    ).toBeVisible();
  });
});
