import { render, screen } from "@testing-library/react";
import { testItem } from "@/features/items/test-item";
import { ItemCard } from "./ItemCard";
import { ItemGrid } from "./ItemGrid";

const ADDED = {
  addedBy: { userId: "9b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8", name: "Wanjiru" },
  addedAt: "2026-12-12T09:00:00.000Z",
};

describe("Added by", () => {
  it("shows who added an item on its card", () => {
    render(
      <ItemCard
        item={testItem("a0000000-0000-0000-0000-000000000001", ADDED)}
        tint="clay"
      />,
    );
    expect(screen.getByText("Added by Wanjiru")).toBeInTheDocument();
  });

  it("shows who added an item in the list", () => {
    render(
      <ItemGrid
        items={[testItem("a0000000-0000-0000-0000-000000000001", ADDED)]}
        onRelease={() => {}}
        onOpen={() => {}}
      />,
    );
    expect(screen.getByText("Added by Wanjiru")).toBeInTheDocument();
  });

  it("says nothing for an item without an author", () => {
    render(
      <ItemCard
        item={testItem("a0000000-0000-0000-0000-000000000001")}
        tint="clay"
      />,
    );
    expect(screen.queryByText(/Added by/)).not.toBeInTheDocument();
  });

  it("says 'a member' when the author has no display name", () => {
    render(
      <ItemCard
        item={testItem("a0000000-0000-0000-0000-000000000001", {
          addedBy: { ...ADDED.addedBy, name: "" },
        })}
        tint="clay"
      />,
    );
    expect(screen.getByText("Added by a member")).toBeInTheDocument();
  });
});
