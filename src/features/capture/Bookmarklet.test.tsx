import { render, screen } from "@testing-library/react";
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
    render(<Bookmarklet />);
    const link = screen.getByRole("link", { name: "+ Send to Commons" });
    expect(link).toHaveAttribute(
      "href",
      bookmarkletHref(window.location.origin),
    );
    expect(link).toHaveAttribute("draggable", "true");
  });
});
