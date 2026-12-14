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
});
