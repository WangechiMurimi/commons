import { render, screen } from "@testing-library/react";
import { ItemNote } from "./ItemNote";

describe("ItemNote", () => {
  it("shows nothing when there is no note", () => {
    const { container } = render(<ItemNote note={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the note under a My note label", () => {
    render(<ItemNote note="Revisit the idea of intentional design." />);
    const note = screen.getByRole("note", { name: "My note" });
    expect(note).toHaveTextContent("Revisit the idea of intentional design.");
  });

  it("keeps the note's line breaks", () => {
    render(<ItemNote note={"Line one\nLine two"} />);
    expect(screen.getByText(/Line one/)).toHaveClass("whitespace-pre-wrap");
  });
});
