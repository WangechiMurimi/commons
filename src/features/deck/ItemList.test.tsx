import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { testItem } from "@/features/items/test-item";
import { ItemList } from "./ItemList";

describe("ItemList gone items", () => {
  const live = testItem("l1", { title: "Still there" });
  const gone = testItem("g1", {
    title: "Taken down",
    goneAt: "2026-12-10T08:00:00.000Z",
  });

  it("marks a gone row and still offers Release on it", async () => {
    const onRelease = vi.fn();
    render(
      <ItemList items={[live, gone]} onRelease={onRelease} onOpen={vi.fn()} />,
    );

    const rows = screen.getAllByRole("listitem");
    expect(within(rows[0]!).queryByText(/gone from the source/i)).toBeNull();
    expect(within(rows[1]!).getByText(/gone from the source/i)).toBeVisible();

    await userEvent.click(
      within(rows[1]!).getByRole("button", { name: "Release Taken down" }),
    );
    expect(onRelease).toHaveBeenCalledWith(gone);
  });

  it("loads no frame for a gone row whose link would embed", () => {
    const { container } = render(
      <ItemList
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
