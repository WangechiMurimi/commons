import { render, screen } from "@testing-library/react";
import { testItem } from "@/features/items/test-item";
import { ItemCard } from "./ItemCard";

describe("ItemCard gone state", () => {
  it("says when the source no longer has the content", () => {
    render(
      <ItemCard
        item={testItem("g1", { goneAt: "2026-12-10T08:00:00.000Z" })}
        tint="sage"
      />,
    );
    expect(screen.getByText(/gone from the source/i)).toBeVisible();
    expect(screen.getByText(/release it to free the slot/i)).toBeVisible();
  });

  it.each([
    ["no goneAt", undefined],
    ["a null goneAt", null],
  ])("shows nothing about it with %s", (_, goneAt) => {
    render(<ItemCard item={testItem("g2", { goneAt })} tint="sage" />);
    expect(screen.queryByText(/gone from the source/i)).not.toBeInTheDocument();
  });

  it("loads no frame for a gone item whose link would embed", () => {
    const { container } = render(
      <ItemCard
        item={testItem("g3", {
          kind: "video",
          url: "https://youtu.be/dQw4w9WgXcQ",
          goneAt: "2026-12-10T08:00:00.000Z",
        })}
        tint="sage"
      />,
    );
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByText(/gone from the source/i)).toBeVisible();
  });
});
