import { render, screen } from "@testing-library/react";
import { CommonsWordmark } from "./CommonsWordmark";

function preferReducedMotion() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CommonsWordmark", () => {
  it("reads as Commons to assistive tech", () => {
    render(<CommonsWordmark />);
    expect(screen.getByRole("img", { name: "Commons" })).toBeInTheDocument();
  });

  it("shows the finished word at once when motion is reduced", () => {
    preferReducedMotion();
    render(<CommonsWordmark />);
    const wordmark = screen.getByRole("img", { name: "Commons" });
    expect(wordmark).toHaveAttribute("data-state", "done");
    expect(wordmark).toHaveTextContent(/^commons$/);
  });

  // jsdom can't measure glyphs or animate along a path, like an old browser.
  it("falls back to the finished word where it can't animate", async () => {
    render(<CommonsWordmark />);
    const wordmark = screen.getByRole("img", { name: "Commons" });
    await vi.waitFor(() => {
      expect(wordmark).toHaveAttribute("data-state", "done");
    });
    expect(wordmark).toHaveTextContent(/^commons$/);
  });
});
