import { fireEvent, render, screen } from "@testing-library/react";
import { Bookmarklet } from "./Bookmarklet";
import { bookmarkletHref } from "./bookmarklet-href";

describe("bookmarkletHref", () => {
  it("opens the save sheet with the current page's link and title", () => {
    expect(bookmarkletHref("https://commons.example")).toBe(
      'javascript:void(window.open("https://commons.example/save?url="+encodeURIComponent(location.href)+"&title="+encodeURIComponent(document.title)))',
    );
  });
});

describe("Bookmarklet", () => {
  it("renders a draggable link pointing at this origin's save sheet", () => {
    render(<Bookmarklet describedBy="hint" />);
    const link = screen.getByRole("link", { name: "+ Send to Commons" });
    expect(link).toHaveAttribute(
      "href",
      bookmarkletHref(window.location.origin),
    );
    expect(link).toHaveAttribute("draggable", "true");
  });

  it("does nothing when clicked inside Commons, and says to drag it", () => {
    render(
      <>
        <Bookmarklet describedBy="hint" />
        <p id="hint">Drag this to your bookmarks bar.</p>
      </>,
    );
    const link = screen.getByRole("link", { name: "+ Send to Commons" });
    expect(link).toHaveAccessibleDescription(
      "Drag this to your bookmarks bar.",
    );
    expect(fireEvent.click(link)).toBe(false);
  });
});
